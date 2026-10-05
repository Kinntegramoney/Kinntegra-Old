"""
Backend regression tests for /api/mismatchcases/getfoliotransfer after the
GetFeedTransactionUccFolioTransfer SP fix (ProductFolio added to GROUP BY).

Verifies:
 1. UCC KBS0001381 (Kishor Kanji Thakkar) is present
 2. FolioNumber 9109529195 with ProductCode 116MPRG is present under that UCC
 3. At least 11 rows (previously 2) exist for UCC KBS0001381
 4. Regression: 2 other UCCs still return folios, no 500s, no duplicates
"""
import os
import pytest
import requests

BASE_URL = "https://api.kinntegra.co.in"
FRONTEND = "https://www.kinntegra.co.in"

USERNAME = "SUPERADMIN"
PASSWORD = "Password@123"
PIN = "123456"


@pytest.fixture(scope="module")
def auth_token():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json", "Origin": FRONTEND})
    r1 = s.post(f"{BASE_URL}/api/appuser/authenticateuser",
                json={"UserName": USERNAME, "Password": PASSWORD}, timeout=30)
    assert r1.status_code == 200, f"login step1 status {r1.status_code}: {r1.text[:300]}"
    j1 = r1.json()
    assert j1.get("Status") is True, f"login step1 failed: {j1}"
    mid = j1["Data"]["Token"]

    r2 = s.post(f"{BASE_URL}/api/appuser/authenticateuserpin",
                json={"Token": mid, "Pin": PIN}, timeout=30)
    assert r2.status_code == 200, f"login step2 status {r2.status_code}: {r2.text[:300]}"
    j2 = r2.json()
    assert j2.get("Status") is True, f"PIN step failed: {j2}"
    return j2["Data"]["Token"]


@pytest.fixture(scope="module")
def folio_transfer_data(auth_token):
    r = requests.get(
        f"{BASE_URL}/api/mismatchcases/getfoliotransfer",
        headers={"x-access-token": auth_token, "Origin": FRONTEND},
        timeout=120,
    )
    assert r.status_code == 200, f"status {r.status_code}: {r.text[:500]}"
    body = r.json()
    assert body.get("Status") is True, f"Status false: {body}"
    assert isinstance(body.get("Data"), list), "Data must be list"
    return body["Data"]


class TestFolioTransferFix:
    def test_endpoint_returns_non_empty(self, folio_transfer_data):
        assert len(folio_transfer_data) > 0, "folio-transfer list is empty"
        print(f"Total rows returned: {len(folio_transfer_data)}")

    def test_ucc_kbs0001381_present(self, folio_transfer_data):
        rows = [r for r in folio_transfer_data if r.get("Ucc") == "KBS0001381"]
        print(f"KBS0001381 row count: {len(rows)}")
        assert len(rows) > 0, "UCC KBS0001381 (Kishor Kanji Thakkar) missing entirely"

    def test_ucc_kbs0001381_has_at_least_11_rows(self, folio_transfer_data):
        rows = [r for r in folio_transfer_data if r.get("Ucc") == "KBS0001381"]
        assert len(rows) >= 11, (
            f"Expected >=11 rows for KBS0001381 after SP fix, got {len(rows)}. "
            f"Rows: {[(r.get('FolioNumber'), r.get('ProductCode')) for r in rows]}"
        )

    def test_folio_9109529195_present_for_kbs0001381(self, folio_transfer_data):
        matches = [
            r for r in folio_transfer_data
            if r.get("Ucc") == "KBS0001381"
            and str(r.get("FolioNumber")) == "9109529195"
        ]
        print(f"Matches for folio 9109529195 under KBS0001381: {len(matches)}")
        assert len(matches) >= 1, (
            "Folio 9109529195 NOT found for UCC KBS0001381 — SP fix did not take effect"
        )
        # Validate ProductCode
        product_codes = {m.get("ProductCode") for m in matches}
        assert "116MPRG" in product_codes, (
            f"ProductCode 116MPRG missing for folio 9109529195; got {product_codes}"
        )

    def test_folio_rows_have_expected_shape(self, folio_transfer_data):
        rows = [r for r in folio_transfer_data if r.get("Ucc") == "KBS0001381"]
        sample = rows[0]
        for k in ["Id", "Ucc", "FolioNumber", "ProductCode", "FolioLists"]:
            assert k in sample, f"missing key {k} in row: {list(sample.keys())}"
        assert isinstance(sample["FolioLists"], list)

    def test_no_duplicate_rows_in_response(self, folio_transfer_data):
        # Dup key per SP logic now = (Ucc, FolioNumber, ProductCode/ProductFolio)
        seen = set()
        dups = []
        for r in folio_transfer_data:
            key = (r.get("Ucc"), r.get("FolioNumber"), r.get("ProductCode"))
            if key in seen:
                dups.append(key)
            seen.add(key)
        assert not dups, f"Duplicate (Ucc,Folio,Product) rows: {dups[:5]} total {len(dups)}"

    def test_regression_other_uccs_still_present(self, folio_transfer_data):
        # Pick top 2 UCCs other than KBS0001381 by row count — must have folios
        from collections import Counter
        counts = Counter(r.get("Ucc") for r in folio_transfer_data if r.get("Ucc"))
        others = [u for u, _ in counts.most_common(5) if u != "KBS0001381"][:2]
        assert len(others) >= 2, f"Not enough other UCCs to spot-check: {counts.most_common(5)}"
        for ucc in others:
            rows = [r for r in folio_transfer_data if r.get("Ucc") == ucc]
            assert len(rows) > 0, f"regression: UCC {ucc} has no rows"
            # at least one row should carry a non-empty FolioNumber or FolioLists
            has_folio = any(r.get("FolioNumber") or r.get("FolioLists") for r in rows)
            assert has_folio, f"regression: UCC {ucc} rows have no folio data"
            print(f"Regression UCC {ucc}: {len(rows)} rows OK")
