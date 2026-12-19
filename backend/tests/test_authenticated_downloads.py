import pytest
import io
import time
from datetime import timedelta
from httpx import AsyncClient, ASGITransport
from backend.app.main import app
from backend.tests.test_r2_demo_flow import pdf_text
from backend.app.core.security import create_access_token


@pytest.mark.asyncio
async def test_cybercrime_investigation_report_pdf_download():
    """Verify Cybercrime Investigation report PDF download works with Bearer authentication."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Login as cyber defense investigator
        login_res = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        assert login_res.status_code == 200
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Fetch cases to get a case ID
        cases_res = await client.get("/api/cases", headers=headers)
        assert cases_res.status_code == 200
        cases_data = cases_res.json()
        assert "cases" in cases_data and len(cases_data["cases"]) > 0
        case_id = cases_data["cases"][0]["id"]

        # Request report PDF
        pdf_res = await client.get(f"/api/cases/{case_id}/reports/latest/pdf", headers=headers)
        assert pdf_res.status_code == 200
        assert "application/pdf" in pdf_res.headers.get("content-type", "")
        assert pdf_res.content.startswith(b"%PDF-1.4")
        assert len(pdf_res.content) > 500


@pytest.mark.asyncio
async def test_df_lab_report_pdf_download_bearer_and_query_token():
    """Verify Digital Forensics Laboratory 20-section report PDF download with Bearer & query token."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Login as digital forensics investigator
        login_res = await client.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        assert login_res.status_code == 200
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Get active forensic investigation
        act_res = await client.get("/api/forensics/investigations/active", headers=headers)
        assert act_res.status_code == 200
        inv_id = act_res.json()["id"]

        # 1. Test Bearer header download
        res_bearer = await client.get(f"/api/forensics/investigations/{inv_id}/report/pdf", headers=headers)
        assert res_bearer.status_code == 200
        assert "application/pdf" in res_bearer.headers.get("content-type", "")
        assert res_bearer.content.startswith(b"%PDF-1.4")
        assert "Digitalforensicexaminationreport" in pdf_text(res_bearer.content)
        assert "attachment" in res_bearer.headers.get("content-disposition", "")

        # 2. Test query parameter ?token= download
        res_query = await client.get(f"/api/forensics/investigations/{inv_id}/report/pdf?token={token}")
        assert res_query.status_code == 200
        assert "application/pdf" in res_query.headers.get("content-type", "")
        assert res_query.content.startswith(b"%PDF-1.4")

        # 3. Test alias endpoint /investigations/{id}/pdf
        res_alias = await client.get(f"/api/forensics/investigations/{inv_id}/pdf", headers=headers)
        assert res_alias.status_code == 200
        assert res_alias.content.startswith(b"%PDF-1.4")


@pytest.mark.asyncio
async def test_steganography_pdf_and_payload_downloads():
    """Verify Steganography Studio PDF dossier and carved payload downloads."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Login as steganography analyst
        login_res = await client.post("/api/auth/demo-login", json={"role": "steganography_analyst"})
        assert login_res.status_code == 200
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Create this test's own investigation from a demo fixture with an extractable
        # payload, so the test does not depend on data left by other tests or runs.
        analyze_res = await client.post(
            "/api/steganography/demo-fixtures/fixture_lsb_encoded/analyze", headers=headers
        )
        assert analyze_res.status_code == 200, f"Analysis failed: {analyze_res.text}"
        inv = analyze_res.json()["investigation"]
        assert inv["payload_extraction"]["extracted"] is True
        inv_id = inv["id"]

        # The new investigation must appear in the analyst's list
        invs_res = await client.get("/api/steganography/investigations", headers=headers)
        assert invs_res.status_code == 200
        inv_list = invs_res.json()["investigations"]
        assert any(i["id"] == inv_id for i in inv_list)

        # 1. Download Judicial PDF Dossier via Bearer
        pdf_res = await client.get(f"/api/steganography/investigations/{inv_id}/report/pdf", headers=headers)
        assert pdf_res.status_code == 200
        assert "application/pdf" in pdf_res.headers.get("content-type", "")
        assert pdf_res.content.startswith(b"%PDF-1.4")
        assert b"OFFICIAL STATUTORY DIGITAL STEGANALYSIS REPORT" in pdf_res.content

        # 2. Download Judicial PDF Dossier via ?token=
        pdf_query_res = await client.get(f"/api/steganography/investigations/{inv_id}/report/pdf?token={token}")
        assert pdf_query_res.status_code == 200
        assert pdf_query_res.content.startswith(b"%PDF-1.4")

        # 3. Download Carved Payload via Bearer
        payload_res = await client.get(f"/api/steganography/investigations/{inv_id}/payload/download", headers=headers)
        assert payload_res.status_code == 200
        assert "attachment" in payload_res.headers.get("content-disposition", "")
        # Must not be HTML or JSON error
        assert not payload_res.content.startswith(b"<html")
        assert not payload_res.content.startswith(b'{"detail"')
        assert len(payload_res.content) > 0

        # 4. Download Carved Payload via query parameter ?token=
        payload_query = await client.get(f"/api/steganography/investigations/{inv_id}/payload/download?token={token}")
        assert payload_query.status_code == 200
        assert payload_query.content == payload_res.content

        # 5. Download Carved Payload via alias route /investigations/{id}/payload
        payload_alias = await client.get(f"/api/steganography/investigations/{inv_id}/payload", headers=headers)
        assert payload_alias.status_code == 200
        assert payload_alias.content == payload_res.content

        # 6. Test investigation-detail endpoint with ?download=payload returns file, not JSON
        dispatch_res = await client.get(f"/api/steganography/investigations/{inv_id}?download=payload", headers=headers)
        assert dispatch_res.status_code == 200
        assert "attachment" in dispatch_res.headers.get("content-disposition", "")
        assert dispatch_res.content == payload_res.content


@pytest.mark.asyncio
async def test_download_security_rejections():
    """Verify security controls: missing token, expired token, unauthorized role, invalid ID."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        inv_id = "test-inv-id"

        # 1. Missing authentication (no header, no query param)
        res_no_auth_df = await client.get(f"/api/forensics/investigations/{inv_id}/report/pdf")
        assert res_no_auth_df.status_code == 401
        assert res_no_auth_df.json()["detail"] == "Authentication required. Please log in."

        res_no_auth_stego_pdf = await client.get(f"/api/steganography/investigations/{inv_id}/report/pdf")
        assert res_no_auth_stego_pdf.status_code == 401
        assert res_no_auth_stego_pdf.json()["detail"] == "Authentication required. Please log in."

        res_no_auth_stego_payload = await client.get(f"/api/steganography/investigations/{inv_id}/payload/download")
        assert res_no_auth_stego_payload.status_code == 401
        assert res_no_auth_stego_payload.json()["detail"] == "Authentication required. Please log in."

        # 2. Expired / Malformed token
        expired_token = create_access_token({"sub": "user-123"}, expires_delta=timedelta(seconds=-10))
        res_expired = await client.get(
            f"/api/forensics/investigations/{inv_id}/report/pdf",
            headers={"Authorization": f"Bearer {expired_token}"}
        )
        assert res_expired.status_code == 401
        assert "expired" in res_expired.json()["detail"].lower()

        res_malformed = await client.get(
            f"/api/forensics/investigations/{inv_id}/report/pdf",
            headers={"Authorization": "Bearer not-a-valid-jwt-token"}
        )
        assert res_malformed.status_code == 401

        # 3. Role-Based Access Control: Unauthorized role (citizen cannot download staff reports)
        citizen_login = await client.post("/api/auth/demo-login", json={"role": "safety"})
        assert citizen_login.status_code == 200
        citizen_headers = {"Authorization": f"Bearer {citizen_login.json()['access_token']}"}

        res_citizen_df = await client.get(f"/api/forensics/investigations/{inv_id}/report/pdf", headers=citizen_headers)
        assert res_citizen_df.status_code == 403

        res_citizen_stego = await client.get(f"/api/steganography/investigations/{inv_id}/report/pdf", headers=citizen_headers)
        assert res_citizen_stego.status_code == 403

        # 4. Non-existent investigation ID with valid investigator token
        forensics_login = await client.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        forensics_headers = {"Authorization": f"Bearer {forensics_login.json()['access_token']}"}
        res_not_found = await client.get("/api/forensics/investigations/NON-EXISTENT-UUID/report/pdf", headers=forensics_headers)
        assert res_not_found.status_code == 404
