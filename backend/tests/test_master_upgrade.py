import pytest
from httpx import AsyncClient, ASGITransport
from backend.app.main import app


@pytest.mark.asyncio
async def test_citizen_complaint_and_privacy_filter():
    """Verifies citizen complaint filing, tracking, and role-based message privacy."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Citizen submits a public complaint
        payload = {
            "incident_type": "UPI Payment Fraud",
            "victim_name": "Priya Patel",
            "contact_email": "priya.patel@example.com",
            "contact_phone": "+91-9823456789",
            "suspect_phone": "+91-9876543210",
            "suspect_vpa": "quickrefunder99@okaxis",
            "financial_loss_amount": 15000.0,
            "description": "Scammer sent fake electricity bill notice and QR code asking for immediate ₹15,000 transfer."
        }
        res_post = await client.post("/api/complaints", json=payload)
        assert res_post.status_code == 201
        data = res_post.json()
        assert data["success"] is True
        ref_id = data["reference_id"]
        assert ref_id.startswith("CMP-2026-")

        # 2. The complainant logs in with the same mobile number and reads the complaint
        assert (await client.get(f"/api/complaints/{ref_id}")).status_code == 401
        res_owner = await client.post("/api/auth/demo-login", json={"role": "citizen_9823456789"})
        owner = {"Authorization": f"Bearer {res_owner.json()['access_token']}"}
        res_track = await client.get(f"/api/complaints/{ref_id}", headers=owner)
        assert res_track.status_code == 200
        track_data = res_track.json()
        assert track_data["victim_name"] == "Priya Patel"
        assert track_data["status"] in ("SUBMITTED", "PROMOTED_TO_CASE")

        # 3. Investigator logs in and posts an internal note AND a public update
        res_auth = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        assert res_auth.status_code == 200
        token = res_auth.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Post public message
        await client.post(
            f"/api/complaints/{ref_id}/messages",
            headers=headers,
            json={"sender_name": "Investigator Alex", "message": "Case has been acknowledged by Cyber Cell.", "is_internal": False}
        )
        # Post internal confidential note
        await client.post(
            f"/api/complaints/{ref_id}/messages",
            headers=headers,
            json={"sender_name": "Investigator Alex", "message": "INTERNAL: Suspect VPA matches Russian bulletproof hosting cluster.", "is_internal": True}
        )

        # 4. The complainant fetches messages -> internal note MUST be filtered out!
        res_cit_msgs = await client.get(f"/api/complaints/{ref_id}/messages", headers=owner)
        assert res_cit_msgs.status_code == 200
        cit_data = res_cit_msgs.json()
        assert cit_data["is_investigator_view"] is False
        for msg in cit_data["messages"]:
            assert msg["is_internal"] is False
            assert "INTERNAL" not in msg["message"]

        # 5. Authenticated investigator fetches messages -> sees internal note!
        res_inv_msgs = await client.get(f"/api/complaints/{ref_id}/messages", headers=headers)
        assert res_inv_msgs.status_code == 200
        inv_data = res_inv_msgs.json()
        assert inv_data["is_investigator_view"] is True
        internal_found = any(m["is_internal"] is True for m in inv_data["messages"])
        assert internal_found is True


@pytest.mark.asyncio
async def test_complaint_promotion_and_case_lifecycle():
    """Verifies promoting a citizen complaint to a formal Case and advancing lifecycle stages."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Auth as defense investigator
        res_auth = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        token = res_auth.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Submit complaint
        comp_payload = {
            "incident_type": "Fake Investment Scam",
            "victim_name": "Devendra Joshi",
            "financial_loss_amount": 50000.0,
            "suspect_vpa": "invest-apex@ybl",
            "description": "Telegram trading bot scam promised 400% daily returns."
        }
        res_comp = await client.post("/api/complaints", json=comp_payload)
        ref_id = res_comp.json()["reference_id"]

        # Promote to Case
        promote_payload = {
            "title": "Operation Apex Returns: Fraudulent Telegram Bot",
            "portal_type": "cyber_defense",
            "severity": "high",
            "category": "financial_cybercrime"
        }
        res_prom = await client.post(f"/api/complaints/{ref_id}/promote", headers=headers, json=promote_payload)
        assert res_prom.status_code == 200
        case_data = res_prom.json()["case"]
        case_id = case_data["id"]
        assert case_data["case_number"].startswith("CAS-2026-")
        assert case_data["lifecycle_stage"] == "reported"

        # Advance stage to 'triage' then 'analysis'
        stage_res = await client.patch(
            f"/api/cases/{case_id}/stage",
            headers=headers,
            json={"lifecycle_stage": "analysis", "notes": "Initial telemetry confirmed active Telegram bot C2."}
        )
        assert stage_res.status_code == 200
        assert stage_res.json()["case"]["lifecycle_stage"] == "analysis"

        # Add a confirmed finding
        finding_payload = {
            "title": "C2 Bot Server Located in Bulletproof Subnet",
            "evidence_reference": "EVD-TELEGRAM-01",
            "details": "Reverse IP mapping confirmed IP 198.51.100.24 is hosting bot listener.",
            "severity": "critical"
        }
        find_res = await client.post(f"/api/cases/{case_id}/findings", headers=headers, json=finding_payload)
        assert find_res.status_code == 200
        findings = find_res.json()["case"]["findings"]
        assert len(findings) >= 1
        assert findings[0]["title"] == "C2 Bot Server Located in Bulletproof Subnet"

        # Check Timeline
        timeline_res = await client.get(f"/api/cases/{case_id}/timeline", headers=headers)
        assert timeline_res.status_code == 200
        timeline = timeline_res.json()["events"]
        assert len(timeline) >= 2


@pytest.mark.asyncio
async def test_contextual_ai_assistant_and_narrative():
    """Verifies that the AI Detective Assistant provides grounded citations and narrative."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_auth = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_auth.json()['access_token']}"}

        # Query AI assistant on seeded master case CAS-2026-7820
        query_payload = {"prompt": "What do we know so far about this case?"}
        res_ai = await client.post("/api/cases/CAS-2026-7820/ai-assistant", headers=headers, json=query_payload)
        assert res_ai.status_code == 200
        ai_data = res_ai.json()
        assert "response" in ai_data
        assert "citations" in ai_data
        assert len(ai_data["citations"]) >= 1
        assert "suggested_actions" in ai_data
        assert ai_data["evidence_citations_count"] >= 1
        assert "confidence_score" not in ai_data

        # Query executive narrative
        res_nar = await client.get("/api/cases/CAS-2026-7820/narrative", headers=headers)
        assert res_nar.status_code == 200
        nar_data = res_nar.json()
        assert "executive_summary" in nar_data
        assert "milestones" in nar_data


@pytest.mark.asyncio
async def test_cross_case_intelligence_and_containment():
    """Verifies the cross-case correlation graph and simulated containment action."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_auth = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_auth.json()['access_token']}"}

        # 1. Cross-Case Intelligence Graph
        res_intel = await client.get("/api/intelligence/correlations", headers=headers)
        assert res_intel.status_code == 200
        intel_data = res_intel.json()
        assert "graph" in intel_data
        assert "nodes" in intel_data["graph"]
        assert "edges" in intel_data["graph"]
        assert "correlations" in intel_data
        # Only real links are reported; test_link_analysis.py checks their content
        assert "CAS-2026-9014" not in res_intel.text and "Apex Shadow Syndicate" not in res_intel.text

        # 2. Simulated Containment Action
        contain_payload = {
            "action_type": "block_ip",
            "target": "198.51.100.24",
            "notes": "Emergency simulated firewall block deployed on perimeter router."
        }
        res_cont = await client.post("/api/cases/CAS-2026-7820/containment/simulate", headers=headers, json=contain_payload)
        assert res_cont.status_code == 200
        cont_data = res_cont.json()
        assert cont_data["simulated"] is True
        assert cont_data["status"] == "SIMULATED_SUCCESS"
        assert cont_data["case"]["containment_status"] == "simulated_block_ip"
