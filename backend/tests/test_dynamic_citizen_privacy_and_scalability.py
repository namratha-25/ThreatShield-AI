import pytest
import random
from httpx import AsyncClient, ASGITransport
from backend.app.main import app


async def _auth_citizen_with_otp(ac: AsyncClient, mobile: str):
    send_res = await ac.post("/api/auth/citizen/send-otp", json={"mobile_number": mobile})
    assert send_res.status_code == 200
    server_otp = send_res.json()["demo_otp"]
    verify_res = await ac.post("/api/auth/citizen/verify-otp", json={
        "mobile_number": mobile,
        "otp": server_otp
    })
    assert verify_res.status_code == 200
    return verify_res


@pytest.mark.asyncio
async def test_dynamic_citizens_arbitrary_registration_and_otp():
    """
    Verifies that ANY arbitrary citizen can independently register and authenticate
    using an arbitrary 10-digit mobile number and receive a valid JWT session.
    Proves no hardcoding to specific test accounts.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # Generate 3 completely random 10-digit mobile numbers
        citizens = [
            {"mobile": f"98{random.randint(10000000, 99999999)}", "name": f"Citizen {random.randint(100, 999)}"}
            for _ in range(3)
        ]

        tokens = {}
        for c in citizens:
            # 1. Send OTP
            send_res = await ac.post("/api/auth/citizen/send-otp", json={"mobile_number": c["mobile"]})
            assert send_res.status_code == 200
            assert send_res.json()["success"] is True
            server_otp = send_res.json()["demo_otp"]

            # 2. Verify OTP
            verify_res = await ac.post("/api/auth/citizen/verify-otp", json={
                "mobile_number": c["mobile"],
                "otp": server_otp
            })
            assert verify_res.status_code == 200
            data = verify_res.json()
            assert "access_token" in data
            assert data["user"]["role"] == "citizen"
            assert data["user"]["mobile_number"] == c["mobile"]
            assert data["user"]["id"] is not None
            tokens[c["mobile"]] = (data["access_token"], data["user"]["id"])

        # Ensure all user IDs and tokens are distinct
        user_ids = [uid for _, uid in tokens.values()]
        assert len(set(user_ids)) == 3, "Each dynamically registered citizen must receive a unique user ID."


@pytest.mark.asyncio
async def test_dynamic_citizens_can_submit_multiple_complaints_with_unique_references():
    """
    Verifies that any citizen can submit multiple complaints, receive unique reference IDs,
    and have all complaints linked dynamically to their authenticated user ID.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        mobile_a = f"98{random.randint(10000000, 99999999)}"
        auth_res = await _auth_citizen_with_otp(ac, mobile_a)
        token_a = auth_res.json()["access_token"]
        user_id_a = auth_res.json()["user"]["id"]
        headers_a = {"Authorization": f"Bearer {token_a}"}

        # Citizen submits 3 different complaints
        complaints_payloads = [
            {
                "incident_type": "UPI Payment Collect Trap",
                "victim_name": "Synthetic Citizen Alpha",
                "contact_phone": mobile_a,
                "contact_email": f"{mobile_a}@citizen.test",
                "financial_loss_amount": 15000,
                "description": "Scammer requested UPI PIN to receive refund for an erroneous debit.",
                "consent_declaration": True
            },
            {
                "incident_type": "Telegram Task Investment Scam",
                "victim_name": "Synthetic Citizen Alpha",
                "contact_phone": mobile_a,
                "contact_email": f"{mobile_a}@citizen.test",
                "financial_loss_amount": 75000,
                "description": "Lured into rating hotels on Telegram group; funds blocked after deposit.",
                "consent_declaration": True
            },
            {
                "incident_type": "Aadhaar / KYC Impersonation SMS",
                "victim_name": "Synthetic Citizen Alpha",
                "contact_phone": mobile_a,
                "contact_email": f"{mobile_a}@citizen.test",
                "financial_loss_amount": 5000,
                "description": "SMS threatening bank account suspension with malicious APK download link.",
                "consent_declaration": True
            }
        ]

        ref_ids = []
        for payload in complaints_payloads:
            res = await ac.post("/api/complaints", json=payload, headers=headers_a)
            assert res.status_code == 201
            data = res.json()
            assert "reference_id" in data
            assert data["complaint"]["citizen_user_id"] == user_id_a
            ref_ids.append(data["reference_id"])

        # Verify all 3 reference IDs are unique
        assert len(set(ref_ids)) == 3, "Every submitted complaint must generate a unique reference ID."

        # Fetch citizen's complaints list
        list_res = await ac.get("/api/complaints", headers=headers_a)
        assert list_res.status_code == 200
        listed_refs = [c["reference_id"] for c in list_res.json()["complaints"]]
        for r in ref_ids:
            assert r in listed_refs, f"Complaint {r} must be listed for its authenticated owner."


@pytest.mark.asyncio
async def test_dynamic_citizens_pairwise_isolation_and_rejection():
    """
    Generates two completely random citizens (Citizen 1 and Citizen 2).
    Verifies that Citizen 2 is strictly forbidden from accessing, messaging,
    or uploading evidence to Citizen 1's complaints across all endpoints.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        mobile_1 = f"98{random.randint(10000000, 99999999)}"
        mobile_2 = f"98{random.randint(10000000, 99999999)}"

        # Authenticate Citizen 1
        res1 = await _auth_citizen_with_otp(ac, mobile_1)
        token_1 = res1.json()["access_token"]
        headers_1 = {"Authorization": f"Bearer {token_1}"}

        # Authenticate Citizen 2
        res2 = await _auth_citizen_with_otp(ac, mobile_2)
        token_2 = res2.json()["access_token"]
        headers_2 = {"Authorization": f"Bearer {token_2}"}

        # Citizen 1 files a complaint
        cmp1_res = await ac.post("/api/complaints", json={
            "incident_type": "Bank KYC Extortion",
            "victim_name": "Citizen One",
            "contact_phone": mobile_1,
            "financial_loss_amount": 42000,
            "description": "Threatened with imminent SIM deactivation unless remote APK installed.",
            "consent_declaration": True
        }, headers=headers_1)
        assert cmp1_res.status_code == 201
        ref_1 = cmp1_res.json()["reference_id"]

        # Citizen 2 files a complaint
        cmp2_res = await ac.post("/api/complaints", json={
            "incident_type": "Electricity Bill Threat SMS",
            "victim_name": "Citizen Two",
            "contact_phone": mobile_2,
            "financial_loss_amount": 12000,
            "description": "Urgent SMS claiming power will be disconnected at 9:30 PM.",
            "consent_declaration": True
        }, headers=headers_2)
        assert cmp2_res.status_code == 201
        ref_2 = cmp2_res.json()["reference_id"]

        # 1. Citizen 2 list complaints: must NOT include Citizen 1's complaint
        c2_list = await ac.get("/api/complaints", headers=headers_2)
        c2_refs = [c["reference_id"] for c in c2_list.json()["complaints"]]
        assert ref_1 not in c2_refs
        assert ref_2 in c2_refs

        # 2. Citizen 2 tries to GET Citizen 1's messages -> 403 Forbidden
        c2_msg_get = await ac.get(f"/api/complaints/{ref_1}/messages", headers=headers_2)
        assert c2_msg_get.status_code == 403, "Citizen 2 must be forbidden from viewing Citizen 1's messages."

        # 3. Citizen 2 tries to POST a message to Citizen 1's complaint -> 403 Forbidden
        c2_msg_post = await ac.post(f"/api/complaints/{ref_1}/messages", headers=headers_2, json={
            "message": "Snooping attempt by Citizen 2"
        })
        assert c2_msg_post.status_code == 403, "Citizen 2 must be forbidden from posting to Citizen 1's complaint."

        # 4. Citizen 2 tries to upload evidence to Citizen 1's complaint -> 403 Forbidden
        c2_upload = await ac.post(
            f"/api/complaints/{ref_1}/evidence",
            headers=headers_2,
            files={"file": ("fake_proof.png", b"\x89PNG\r\n\x1a\nfake bytes", "image/png")},
            data={"description": "Unauthorized citizen file upload"}
        )
        assert c2_upload.status_code == 403, "Citizen 2 must be forbidden from uploading evidence to Citizen 1."

        # 5. Citizen 2 tries to view Citizen 1's full complaint details -> 403 Forbidden
        c2_detail = await ac.get(f"/api/complaints/{ref_1}", headers=headers_2)
        assert c2_detail.status_code == 403, "Citizen 2 must be forbidden from viewing Citizen 1's complaint details."

        # 6. Citizen 2 tries to view Citizen 1's tracking dossier -> 403 Forbidden
        c2_tracking = await ac.get(f"/api/complaints/{ref_1}/tracking", headers=headers_2)
        assert c2_tracking.status_code == 403, "Citizen 2 must be forbidden from viewing Citizen 1's tracking dossier."


@pytest.mark.asyncio
async def test_dynamic_investigator_citizen_conversation_flow():
    """
    Verifies that:
    1. A dynamic citizen can message the assigned investigator.
    2. The investigator's public replies reach the dynamic citizen.
    3. Other citizens cannot see this conversation.
    4. Internal notes are hidden from the citizen.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        mobile_citizen = f"98{random.randint(10000000, 99999999)}"
        mobile_intruder = f"98{random.randint(10000000, 99999999)}"

        # Authenticate citizen
        c_res = await _auth_citizen_with_otp(ac, mobile_citizen)
        c_token = c_res.json()["access_token"]
        c_headers = {"Authorization": f"Bearer {c_token}"}

        # Authenticate intruder citizen
        i_res = await _auth_citizen_with_otp(ac, mobile_intruder)
        i_token = i_res.json()["access_token"]
        i_headers = {"Authorization": f"Bearer {i_token}"}

        # Authenticate investigator Alex Mercer (INV-001)
        inv_res = await ac.post("/api/auth/demo-login", json={"role": "inv-001"})
        inv_token = inv_res.json()["access_token"]
        inv_headers = {"Authorization": f"Bearer {inv_token}"}

        # Citizen files a complaint
        cmp_res = await ac.post("/api/complaints", json={
            "incident_type": "Investment Group Fraud",
            "victim_name": "Dynamic Complainant Delta",
            "contact_phone": mobile_citizen,
            "financial_loss_amount": 50000,
            "description": "Funds transferred to mule UPI account via Telegram instructions.",
            "consent_declaration": True
        }, headers=c_headers)
        ref_id = cmp_res.json()["reference_id"]

        # 1. Citizen posts message to assigned investigator
        c_msg_res = await ac.post(f"/api/complaints/{ref_id}/messages", headers=c_headers, json={
            "message": "I have collected the suspect's bank account IFSC and UTR reference number."
        })
        assert c_msg_res.status_code == 200

        # 2. Investigator posts a public reply
        inv_public_reply = await ac.post(f"/api/complaints/{ref_id}/messages", headers=inv_headers, json={
            "message": "Thank you. Our cyber unit has issued a section 91 notice to the acquiring bank.",
            "is_internal": False
        })
        assert inv_public_reply.status_code == 200

        # 3. Investigator posts an internal confidential note
        inv_internal_note = await ac.post(f"/api/complaints/{ref_id}/messages", headers=inv_headers, json={
            "message": "INTERNAL ONLY: Subpoena dispatched for server logs at 194.26.29.112.",
            "is_internal": True
        })
        assert inv_internal_note.status_code == 200

        # 4. Citizen retrieves messages: sees public reply, does NOT see internal note
        c_thread = await ac.get(f"/api/complaints/{ref_id}/messages", headers=c_headers)
        assert c_thread.status_code == 200
        c_msgs = c_thread.json()["messages"]
        c_texts = [m["message"] for m in c_msgs]
        assert any("section 91 notice" in t for t in c_texts), "Citizen must see investigator's public update."
        assert not any("INTERNAL ONLY" in t for t in c_texts), "Citizen must NOT see internal confidential note."

        # 5. Investigator retrieves messages: sees BOTH public and internal note
        inv_thread = await ac.get(f"/api/complaints/{ref_id}/messages", headers=inv_headers)
        assert inv_thread.status_code == 200
        inv_msgs = inv_thread.json()["messages"]
        inv_texts = [m["message"] for m in inv_msgs]
        assert any("INTERNAL ONLY" in t for t in inv_texts), "Investigator must see internal notes."

        # 6. Intruder citizen attempts to access the thread: receives 403 Forbidden
        intruder_thread = await ac.get(f"/api/complaints/{ref_id}/messages", headers=i_headers)
        assert intruder_thread.status_code == 403, "Unrelated citizen must receive 403 Forbidden."


@pytest.mark.asyncio
async def test_case_promotion_links_case_to_actual_citizen_owner():
    """
    Verifies that when a complaint is promoted to an active Case, the Case is linked
    directly to the complainant via citizen_user_id, and appears in the citizen's /safety/my-cases.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        mobile_citizen = f"98{random.randint(10000000, 99999999)}"
        mobile_other = f"98{random.randint(10000000, 99999999)}"

        # Citizen 1
        c1_res = await _auth_citizen_with_otp(ac, mobile_citizen)
        c1_token = c1_res.json()["access_token"]
        c1_id = c1_res.json()["user"]["id"]
        c1_headers = {"Authorization": f"Bearer {c1_token}"}

        # Citizen 2
        c2_res = await _auth_citizen_with_otp(ac, mobile_other)
        c2_token = c2_res.json()["access_token"]
        c2_headers = {"Authorization": f"Bearer {c2_token}"}

        # Staff (SOC Analyst)
        soc_res = await ac.post("/api/auth/demo-login", json={"role": "soc_analyst"})
        soc_token = soc_res.json()["access_token"]
        soc_headers = {"Authorization": f"Bearer {soc_token}"}

        # Citizen 1 files a complaint
        cmp_res = await ac.post("/api/complaints", json={
            "incident_type": "Advance-Fee Job Scam",
            "victim_name": "Citizen Case Owner",
            "contact_phone": mobile_citizen,
            "financial_loss_amount": 35000,
            "description": "Promoted case link test.",
            "consent_declaration": True
        }, headers=c1_headers)
        cmp_id = cmp_res.json()["complaint"]["id"]

        # SOC promotes complaint to Case
        promote_res = await ac.post(f"/api/complaints/{cmp_id}/promote", headers=soc_headers, json={
            "portal_type": "cyber_defense",
            "severity": "high",
            "category": "financial_cybercrime",
            "assigned_investigator_name": "Chief Investigator Alex Mercer",
            "assigned_investigator_badge": "INV-001"
        })
        assert promote_res.status_code == 200
        case_data = promote_res.json()["case"]
        assert case_data["citizen_user_id"] == c1_id, "Promoted case must retain the citizen owner user ID."

        # Citizen 1 checks my-cases: sees the promoted case
        c1_cases = await ac.get("/api/safety/my-cases", headers=c1_headers)
        assert c1_cases.status_code == 200
        c1_case_nums = [c["case_number"] for c in c1_cases.json()]
        assert case_data["case_number"] in c1_case_nums

        # Citizen 2 checks my-cases: does NOT see Citizen 1's promoted case
        c2_cases = await ac.get("/api/safety/my-cases", headers=c2_headers)
        assert c2_cases.status_code == 200
        c2_case_nums = [c["case_number"] for c in c2_cases.json()]
        assert case_data["case_number"] not in c2_case_nums
