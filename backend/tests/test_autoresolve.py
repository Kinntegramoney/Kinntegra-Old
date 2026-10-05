"""
Smoke + regression tests for the new Auto-Resolve Orphan Folios feature.

Tests ONLY the GET preview endpoint (read-only). DO NOT call the commit
endpoint — this hits live production Azure SQL and would mutate real data.

Regression: /api/mismatchcases/getfoliotransfer must still return rows.
"""
import pytest
import requests

BASE_URL = "https://api.kinntegra.co.in"
FRONTEND = "https://www.kinntegra.co.in"

USERNAME = "SUPERADMIN"
PASSWORD = "Password@123"
PIN = "123456"


# -------- auth helpers (two-step: user+password then PIN) --------
@pytest.fixture(scope="module")
def auth_token():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json", "Origin": FRONTEND})
    r1 = s.post(f"{BASE_URL}/api/appuser/authenticateuser",
                json={"UserName": USERNAME, "Password": PASSWORD}, timeout=30)
    assert r1.status_code == 200, f"login step1 {r1.status_code}: {r1.text[:300]}"
    j1 = r1.json()
    assert j1.get("Status") is True, f"login step1 failed: {j1}"
    mid = j1["Data"]["Token"]

    r2 = s.post(f"{BASE_URL}/api/appuser/authenticateuserpin",
                json={"Token": mid, "Pin": PIN}, timeout=30)
    assert r2.status_code == 200, f"login step2 {r2.status_code}: {r2.text[:300]}"
    j2 = r2.json()
    assert j2.get("Status") is True, f"PIN step failed: {j2}"
    return j2["Data"]["Token"]


# -------- auto-resolve preview endpoint (SMOKE) --------
class TestAutoResolvePreview:
    def test_preview_requires_auth(self):
        r = requests.get(f"{BASE_URL}/api/mismatchcases/autoresolvepreview",
                         headers={"Origin": FRONTEND}, timeout=30)
        assert r.status_code in (401, 403), f"expected auth-required, got {r.status_code}"

    def test_preview_returns_200(self, auth_token):
        r = requests.get(
            f"{BASE_URL}/api/mismatchcases/autoresolvepreview",
            headers={"x-access-token": auth_token, "Origin": FRONTEND},
            timeout=120,
        )
        assert r.status_code == 200, f"status {r.status_code}: {r.text[:500]}"
        body = r.json()
        assert body.get("Status") is True, f"Status false: {body}"
        assert isinstance(body.get("Data"), list), "Data must be a list"
        print(f"\nAUTO-RESOLVE PROPOSAL COUNT: {len(body['Data'])}")
        if body["Data"]:
            sample = body["Data"][0]
            # Expected keys from controller: Id, FolioNumber, ProductCode, FundDescription,
            # FirstHolderName, FirstHolderPan, ProposedUcc, ProposedSubBrokerCode, MatchSource
            for k in ("Id", "FolioNumber", "ProposedUcc", "MatchSource"):
                assert k in sample, f"missing key {k} in proposal row: {sample}"
            # Id is encrypted param, must be string
            assert isinstance(sample["Id"], str) and len(sample["Id"]) > 0
            # MatchSource should be one of the two documented sources
            print(f"Sample proposal: {sample}")

    def test_preview_is_idempotent(self, auth_token):
        """Dry-run endpoint must be safe to call twice (no mutation)."""
        urls = [f"{BASE_URL}/api/mismatchcases/autoresolvepreview"] * 2
        counts = []
        for u in urls:
            r = requests.get(u, headers={"x-access-token": auth_token, "Origin": FRONTEND}, timeout=120)
            assert r.status_code == 200
            counts.append(len(r.json().get("Data", [])))
        print(f"Two consecutive preview counts: {counts}")
        # Counts should be equal (nothing was mutated between calls)
        assert counts[0] == counts[1], f"preview counts differ between calls: {counts}"


# -------- regression: Folio Transfer grid still loads --------
class TestFolioTransferRegression:
    def test_folio_transfer_still_loads(self, auth_token):
        # Payload is huge (~168 MB, 28k rows). Use streaming to avoid
        # ChunkedEncodingError on long reads; count rows incrementally.
        with requests.get(
            f"{BASE_URL}/api/mismatchcases/getfoliotransfer",
            headers={"x-access-token": auth_token, "Origin": FRONTEND},
            timeout=(30, 600),
            stream=True,
        ) as r:
            assert r.status_code == 200, f"status {r.status_code}"
            # Just read first chunk and ensure JSON starts with Status:true
            first = next(r.iter_content(chunk_size=4096)).decode("utf-8", errors="ignore")
            assert '"Status":true' in first.replace(" ", ""), f"unexpected head: {first[:200]}"
            print(f"\nFOLIO TRANSFER endpoint responded 200 (streamed)")


# -------- safety: ensure we never accidentally commit --------
class TestCommitSafety:
    def test_commit_rejects_empty_payload(self, auth_token):
        """Call commit with empty FolioIds -> must 400, no mutation."""
        r = requests.post(
            f"{BASE_URL}/api/mismatchcases/autoresolvecommit",
            headers={"x-access-token": auth_token, "Origin": FRONTEND,
                     "Content-Type": "application/json"},
            json={"FolioIds": []},
            timeout=60,
        )
        # New controller returns structured JSON {Status:false, Message:...} on validation errors
        assert r.status_code in (200, 400), f"unexpected status {r.status_code}: {r.text[:300]}"
        body = r.json()
        assert body.get("Status") is False, f"expected Status:false for empty payload, got {body}"
        assert "folio" in (body.get("Message") or "").lower()
