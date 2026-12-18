import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from backend.app.main import app


@pytest.mark.asyncio
async def test_01_citizen_send_otp_invalid_number():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # Invalid length (5 digits)
        res = await ac.post("/api/auth/citizen/send-otp", json={"mobile_number": "98765"})
        assert res.status_code == 400
        assert "valid 10-digit" in res.json()["detail"].lower()

        # Non-numeric
        res2 = await ac.post("/api/auth/citizen/send-otp", json={"mobile_number": "abcdefghij"})
        assert res2.status_code == 400


@pytest.mark.asyncio
async def test_02_citizen_send_otp_valid_number():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.post("/api/auth/citizen/send-otp", json={"mobile_number": "9876543210"})
        assert res.status_code == 200
        data = res.json()
        assert data["success"] is True
        assert data["mobile_number"] == "9876543210"
        assert "demo_otp" in data and len(data["demo_otp"]) == 6 and data["demo_otp"].isdigit()


@pytest.mark.asyncio
async def test_03_citizen_verify_otp_invalid_code():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        await ac.post("/api/auth/citizen/send-otp", json={"mobile_number": "9876543210"})
        res = await ac.post("/api/auth/citizen/verify-otp", json={"mobile_number": "9876543210", "otp": "000000"})
        assert res.status_code == 400
        assert "invalid otp" in res.json()["detail"].lower()


@pytest.mark.asyncio
async def test_04_citizen_verify_otp_success_returns_jwt():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        send_res = await ac.post("/api/auth/citizen/send-otp", json={"mobile_number": "9876543210"})
        assert send_res.status_code == 200
        server_otp = send_res.json()["demo_otp"]
        res = await ac.post("/api/auth/citizen/verify-otp", json={"mobile_number": "9876543210", "otp": server_otp})
        assert res.status_code == 200
        data = res.json()
        assert "access_token" in data
        assert data["user"]["role"] == "citizen"
        assert data["user"]["mobile_number"] == "9876543210"


@pytest.mark.asyncio
async def test_05_aarav_complaint_isolation():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # Login as Aarav Mehta
        login_res = await ac.post("/api/auth/demo-login", json={"role": "citizen_aarav"})
        assert login_res.status_code == 200
        aarav_token = login_res.json()["access_token"]

        # List complaints
        headers = {"Authorization": f"Bearer {aarav_token}"}
        res = await ac.get("/api/complaints", headers=headers)
        assert res.status_code == 200
        data = res.json()
        assert data["total"] >= 1
        for c in data["complaints"]:
            assert "9876543210" in (c["contact_phone"] or "") or "Aarav" in c["victim_name"]
            assert c["reference_id"] != "CMP-2026-5120"


@pytest.mark.asyncio
async def test_06_rahul_complaint_isolation():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # Login as Rahul Sharma
        login_res = await ac.post("/api/auth/demo-login", json={"role": "citizen_rahul"})
        assert login_res.status_code == 200
        rahul_token = login_res.json()["access_token"]

        # List complaints
        headers = {"Authorization": f"Bearer {rahul_token}"}
        res = await ac.get("/api/complaints", headers=headers)
        assert res.status_code == 200
        data = res.json()
        assert data["total"] >= 1
        for c in data["complaints"]:
            assert c["contact_phone"] == "9876543211" or "Rahul" in c["victim_name"]
            assert c["reference_id"] != "CMP-2026-4491"


@pytest.mark.asyncio
async def test_07_rahul_forbidden_from_viewing_aarav_messages():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "citizen_rahul"})
        rahul_token = login_res.json()["access_token"]

        # Attempt to access Aarav's complaint messages
        headers = {"Authorization": f"Bearer {rahul_token}"}
        res = await ac.get("/api/complaints/CMP-2026-4491/messages", headers=headers)
        assert res.status_code == 403
        assert "access denied" in res.json()["detail"].lower()


@pytest.mark.asyncio
async def test_08_rahul_forbidden_from_messaging_aarav_complaint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "citizen_rahul"})
        rahul_token = login_res.json()["access_token"]

        headers = {"Authorization": f"Bearer {rahul_token}"}
        res = await ac.post(
            "/api/complaints/CMP-2026-4491/messages",
            headers=headers,
            json={"sender_name": "Rahul Sharma", "message": "Trying to inject message"}
        )
        assert res.status_code == 403


@pytest.mark.asyncio
async def test_09_rahul_forbidden_from_uploading_evidence_to_aarav_complaint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "citizen_rahul"})
        rahul_token = login_res.json()["access_token"]

        headers = {"Authorization": f"Bearer {rahul_token}"}
        files = {"file": ("unauthorized.png", b"fake image bytes", "image/png")}
        res = await ac.post(
            "/api/complaints/CMP-2026-4491/evidence",
            headers=headers,
            files=files,
            data={"description": "Unauthorized upload attempt"}
        )
        assert res.status_code == 403


@pytest.mark.asyncio
async def test_10_aarav_cannot_see_internal_notes():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "citizen_aarav"})
        aarav_token = login_res.json()["access_token"]

        headers = {"Authorization": f"Bearer {aarav_token}"}
        res = await ac.get("/api/complaints/CMP-2026-4491/messages", headers=headers)
        assert res.status_code == 200
        msgs = res.json()["messages"]
        # Verify no message has is_internal == True
        for m in msgs:
            assert m["is_internal"] is False
            assert "INTERNAL SOC NOTE" not in m["message"]


@pytest.mark.asyncio
async def test_11_aarav_posting_message_succeeds_as_public():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "citizen_aarav"})
        aarav_token = login_res.json()["access_token"]

        headers = {"Authorization": f"Bearer {aarav_token}"}
        res = await ac.post(
            "/api/complaints/CMP-2026-4491/messages",
            headers=headers,
            json={"sender_name": "Aarav Mehta", "message": "Here is my updated transaction reference."}
        )
        assert res.status_code == 200
        msg_data = res.json()["message"]
        assert msg_data["is_internal"] is False
        assert msg_data["sender_role"] == "citizen"


@pytest.mark.asyncio
async def test_12_tracking_endpoint_masks_investigator_badge_id():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get("/api/complaints/CMP-2026-4491/tracking")
        assert res.status_code == 200
        data = res.json()
        assert "assigned_case" in data
        if data["assigned_case"]:
            assigned_officer = data["assigned_case"]["assigned_officer"]
            # Must NOT expose raw badge ID INV-001 in public view
            assert "INV-001" not in assigned_officer


@pytest.mark.asyncio
async def test_13_citizen_cannot_access_cases_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "citizen_aarav"})
        aarav_token = login_res.json()["access_token"]

        headers = {"Authorization": f"Bearer {aarav_token}"}
        res = await ac.get("/api/cases", headers=headers)
        assert res.status_code == 403


@pytest.mark.asyncio
async def test_14_investigator_alex_can_access_assigned_case_messages():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "inv-001"})
        alex_token = login_res.json()["access_token"]

        headers = {"Authorization": f"Bearer {alex_token}"}
        res = await ac.get("/api/cases/CAS-2026-7820/messages", headers=headers)
        assert res.status_code == 200
        assert len(res.json()["messages"]) >= 1


@pytest.mark.asyncio
async def test_15_investigator_priya_forbidden_from_restricted_case_messages():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "inv-002"})
        priya_token = login_res.json()["access_token"]

        # Priya attempts to access Alex Mercer's restricted case CAS-2026-7820
        headers = {"Authorization": f"Bearer {priya_token}"}
        res = await ac.get("/api/cases/CAS-2026-7820/messages", headers=headers)
        assert res.status_code == 403
        assert "restricted" in res.json()["detail"].lower()


@pytest.mark.asyncio
async def test_16_supervisor_can_access_all_case_messages():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "supervisor"})
        sup_token = login_res.json()["access_token"]

        headers = {"Authorization": f"Bearer {sup_token}"}
        # Supervisor views Case 1 (Alex Mercer)
        res1 = await ac.get("/api/cases/CAS-2026-7820/messages", headers=headers)
        assert res1.status_code == 200

        # Supervisor views Case 2 (Priya Sharma)
        res2 = await ac.get("/api/cases/CAS-2026-0814/messages", headers=headers)
        assert res2.status_code == 200


@pytest.mark.asyncio
async def test_17_metrics_summary_shows_true_db_counts():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "supervisor"})
        sup_token = login_res.json()["access_token"]

        headers = {"Authorization": f"Bearer {sup_token}"}
        res = await ac.get("/api/cases/metrics/summary", headers=headers)
        assert res.status_code == 200
        data = res.json()
        assert data["total_cases"] >= 5
        assert data["unassigned"] >= 1
        assert data["completed"] >= 1
        assert data["under_investigation"] >= 1


@pytest.mark.asyncio
async def test_18_notifications_are_user_specific():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "citizen_rahul"})
        rahul_token = login_res.json()["access_token"]

        headers = {"Authorization": f"Bearer {rahul_token}"}
        res = await ac.get("/api/notifications", headers=headers)
        assert res.status_code == 200
        # Rahul has no notifications assigned directly to him
        assert res.json()["total"] == 0


@pytest.mark.asyncio
async def test_19_citizen_forbidden_from_internal_staff_messages():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        login_res = await ac.post("/api/auth/demo-login", json={"role": "citizen_aarav"})
        aarav_token = login_res.json()["access_token"]

        headers = {"Authorization": f"Bearer {aarav_token}"}
        res = await ac.get("/api/internal/messages/conversations", headers=headers)
        assert res.status_code == 403


@pytest.mark.asyncio
async def test_20_internal_staff_messaging_access():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # Alex Mercer can access internal conversations
        login_res = await ac.post("/api/auth/demo-login", json={"role": "inv-001"})
        alex_token = login_res.json()["access_token"]

        headers = {"Authorization": f"Bearer {alex_token}"}
        res = await ac.get("/api/internal/messages/conversations", headers=headers)
        assert res.status_code == 200
        assert len(res.json()["conversations"]) >= 1
