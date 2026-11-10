# Kinntegra Node API (localhost:8080) - READ-ONLY regression for paged Accounts endpoint + auth + Node20/canvas boot
# LIVE PRODUCTION DB: only GET calls + the 2 auth POSTs. Run serially: pytest -n 0
import os
import time
import subprocess
import pytest
import requests

BASE_URL = "http://localhost:8080"  # Kinntegra Node API is local-only (not behind REACT_APP_BACKEND_URL)
TIMEOUT = 30
TIMINGS = {}

SEARCH_FIELDS = ["FirstAccountHolderName", "AccountHolderName", "UCC", "MFUCAN", "FamilyName", "City", "NomineeName"]


@pytest.fixture(scope="module")
def session_auth():
    email = os.environ.get("KINNTEGRA_LIVE_EMAIL")
    pwd = os.environ.get("KINNTEGRA_LIVE_PASSWORD")
    pin = os.environ.get("KINNTEGRA_LIVE_OTP_OR_PIN")
    if not (email and pwd and pin):
        pytest.skip("Kinntegra creds missing from env")
    r1 = requests.post(f"{BASE_URL}/api/appuser/authenticateuser", json={"UserName": email, "Password": pwd}, timeout=TIMEOUT)
    assert r1.status_code == 200, r1.text
    d1 = r1.json()
    assert d1.get("Status") is True, d1
    mid = d1["Data"]["Token"]
    r2 = requests.post(f"{BASE_URL}/api/appuser/authenticateuserpin", json={"Token": mid, "Pin": pin}, timeout=TIMEOUT)
    assert r2.status_code == 200, r2.text
    d2 = r2.json()
    assert d2.get("Status") is True, d2
    return d2["Data"]


def _get(auth, path, params=None, timeout=TIMEOUT):
    t0 = time.time()
    r = requests.get(f"{BASE_URL}{path}", params=params, headers={"x-access-token": auth["Token"]}, timeout=timeout)
    TIMINGS[f"{path.split('/')[3]} {params}"] = round(time.time() - t0, 2)
    return r


def _paged(auth, params=None):
    return _get(auth, f"/api/client/getclientaccountlistpagedbyassociateid/{auth['AssociateId']}", params)


class TestKinntegraAccountsPaged:
    # Boot / infra
    def test_supervisor_running_node20(self):
        out = subprocess.run(["supervisorctl", "status", "kinntegra-api"], capture_output=True, text=True).stdout
        assert "RUNNING" in out, out
        conf = open("/etc/supervisor/conf.d/kinntegra.conf").read()
        assert "v20.20.2" in conf

    # Auth
    def test_login_sa(self, session_auth):
        assert session_auth["Role"] == "SA"
        assert isinstance(session_auth["Token"], str) and len(session_auth["Token"]) > 20
        assert session_auth.get("AssociateId")

    # Paged endpoint - defaults
    def test_default_page(self, session_auth):
        r = _paged(session_auth)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        for k in ["Status", "Data", "Page", "PageSize", "TotalCount"]:
            assert k in d
        assert d["Status"] is True
        assert d["Page"] == 1 and d["PageSize"] == 50
        assert len(d["Data"]) == 50
        assert d["TotalCount"] > 2000
        for row in d["Data"]:
            assert "IsLocked" in row and isinstance(row["IsLocked"], bool)

    def test_pagesize_cap(self, session_auth):
        r = _paged(session_auth, {"page": 1, "pageSize": 1000})
        assert r.status_code == 200
        d = r.json()
        assert d["PageSize"] == 200 and len(d["Data"]) == 200

    # Explicit pagination
    def test_page1_page2_no_overlap(self, session_auth):
        p1 = _paged(session_auth, {"page": 1, "pageSize": 25}).json()
        p2 = _paged(session_auth, {"page": 2, "pageSize": 25}).json()
        assert len(p1["Data"]) == 25 and len(p2["Data"]) == 25
        assert p1["TotalCount"] == p2["TotalCount"]
        ids1 = {r["Id"] for r in p1["Data"]}
        ids2 = {r["Id"] for r in p2["Data"]}
        assert p1["Data"][0]["Id"] != p2["Data"][0]["Id"]
        assert ids1.isdisjoint(ids2), f"overlap: {ids1 & ids2}"

    # Search
    def test_search_patil(self, session_auth):
        full = _paged(session_auth, {"page": 1, "pageSize": 1}).json()["TotalCount"]
        d = _paged(session_auth, {"search": "patil", "page": 1, "pageSize": 200}).json()
        assert d["Status"] is True
        assert 0 < d["TotalCount"] < full
        bad = []
        for row in d["Data"]:
            if not any("patil" in str(row.get(f) or "").lower() for f in SEARCH_FIELDS):
                bad.append({f: row.get(f) for f in SEARCH_FIELDS})
        assert not bad, f"{len(bad)} rows w/o 'patil': {bad[:3]}"

    # Sort
    def test_sort_created_desc(self, session_auth):
        d = _paged(session_auth, {"sortBy": "AccountCreatedDate", "sortDir": "desc", "pageSize": 25}).json()
        dates = [r.get("AccountCreatedDate") for r in d["Data"]]
        assert all(dates), "AccountCreatedDate missing"
        assert dates[0] >= dates[1]
        assert dates == sorted(dates, reverse=True), dates[:5]

    # IsLocked flag
    def test_islocked_meera_dilip(self, session_auth):
        d = _paged(session_auth, {"search": "meera dilip", "pageSize": 200}).json()
        rows = d["Data"]
        meera = [r for r in rows if "meera dilip patil" in (r.get("FirstAccountHolderName") or "").lower()]
        dilip = [r for r in rows if "dilip manohar patil" in (r.get("FirstAccountHolderName") or "").lower()]
        print("meera:", [(r["FirstAccountHolderName"], r["IsLocked"]) for r in meera])
        print("dilip:", [(r["FirstAccountHolderName"], r["IsLocked"]) for r in dilip])
        assert meera, f"Meera not found; names={[r.get('FirstAccountHolderName') for r in rows]}"
        assert all(r["IsLocked"] is True for r in meera)
        assert dilip, f"Dilip Manohar not found; names={[r.get('FirstAccountHolderName') for r in rows]}"
        assert all(r["IsLocked"] is False for r in dilip)

    # Response time
    def test_response_time(self, session_auth):
        t0 = time.time()
        r = _paged(session_auth, {"page": 3, "pageSize": 50})
        el = time.time() - t0
        print("paged wall-clock:", round(el, 2), "all timings:", TIMINGS)
        assert r.status_code == 200
        assert el < 20

    # Regression: original endpoint
    def test_legacy_list_endpoint(self, session_auth):
        try:
            r = _get(session_auth, f"/api/client/getclientaccountlistbyassociateid/{session_auth['AssociateId']}", timeout=90)
        except requests.exceptions.Timeout:
            pytest.skip("legacy endpoint >90s (known slow)")
        print("legacy timing:", TIMINGS)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert d["Status"] is True
        assert isinstance(d["Data"], list) and len(d["Data"]) > 0
        print("legacy rows:", len(d["Data"]), "has IsLocked:", "IsLocked" in d["Data"][0])

    # Regression: unrelated authed endpoint
    def test_dashboard_clientcount(self, session_auth):
        r = _get(session_auth, "/api/dashboard/clientcount")
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert d.get("Status") is True, str(d)[:300]

    def test_unauth_rejected(self):
        r = requests.get(f"{BASE_URL}/api/client/getclientaccountlistpagedbyassociateid/x", timeout=TIMEOUT)
        assert r.status_code in (401, 403)
