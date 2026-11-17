import pytest
from httpx import AsyncClient, ASGITransport
from backend.app.main import app


@pytest.mark.asyncio
async def test_case_overview_and_status_audit_history():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_login = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        assert res_login.status_code == 200
        headers = {"Authorization": f"Bearer {res_login.json()['access_token']}"}

        # 1. Create a direct case without complaint link
        res_create = await client.post("/api/cases", headers=headers, json={
            "title": "Operation Apex Sentinel: Direct SOC Triage",
            "description": "Internal detection of brute-force API access and credential enumeration.",
            "portal_type": "cyber_defense",
            "severity": "high",
            "category": "network_intrusion"
        })
        assert res_create.status_code == 201
        case_data = res_create.json()["case"]
        case_id = case_data["id"]

        # Verify initial case overview values
        assert case_data["case_number"].startswith("CAS-2026-")
        assert case_data["severity"] == "high"
        assert case_data["investigation_status"] == "New"
        assert case_data["complaint_reference_id"] is None
        assert len(case_data["checklist_tasks"]) == 12

        # 2. Update status to 'Under Investigation' with recorded reason
        res_status = await client.patch(f"/api/cases/{case_id}/status", headers=headers, json={
            "status": "Under Investigation",
            "reason": "SOC Analyst assigned to correlate firewall telemetry."
        })
        assert res_status.status_code == 200
        updated = res_status.json()["case"]
        assert updated["investigation_status"] == "Under Investigation"
        assert len(updated["status_history"]) >= 2
        latest_audit = updated["status_history"][-1]
        assert latest_audit["to_status"] == "Under Investigation"
        assert latest_audit["from_status"] == "New"
        assert "SOC Analyst assigned" in latest_audit["reason"]

        # 3. Transition to 'Pending Evidence'
        res_status2 = await client.patch(f"/api/cases/{case_id}/status", headers=headers, json={
            "status": "Pending Evidence",
            "reason": "Awaiting ISP response on source IP subnet."
        })
        assert res_status2.status_code == 200
        assert res_status2.json()["case"]["investigation_status"] == "Pending Evidence"
        assert len(res_status2.json()["case"]["status_history"]) >= 3


@pytest.mark.asyncio
async def test_12_tasks_checklist_lifecycle_and_attribution():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_login = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_login.json()['access_token']}"}

        res_create = await client.post("/api/cases", headers=headers, json={
            "title": "Checklist Verification Case",
            "description": "Verifying 12-task checklist execution.",
            "portal_type": "cyber_defense",
            "severity": "critical"
        })
        case_id = res_create.json()["case"]["id"]

        # Verify 12 tasks titles
        res_case = await client.get(f"/api/cases/{case_id}", headers=headers)
        tasks = res_case.json()["checklist_tasks"]
        assert len(tasks) == 12
        assert tasks[0]["title"] == "Review incident description"
        assert tasks[1]["title"] == "Identify sender and communication details"
        assert tasks[2]["title"] == "Extract suspicious URLs and domains"
        assert tasks[3]["title"] == "Review email headers and available metadata"
        assert tasks[4]["title"] == "Identify suspicious attachments"
        assert tasks[5]["title"] == "Analyse supplied logs"
        assert tasks[6]["title"] == "Perform authorized reconnaissance"
        assert tasks[7]["title"] == "Review scanning and enumeration results"
        assert tasks[8]["title"] == "Correlate evidence and indicators"
        assert tasks[9]["title"] == "Review AI-assisted findings"
        assert tasks[10]["title"] == "Prepare investigation report"
        assert tasks[11]["title"] == "Complete investigation"

        # Update task-1 to In Progress
        res_t1 = await client.patch(f"/api/cases/{case_id}/checklist/task-1", headers=headers, json={
            "status": "In Progress",
            "notes": "Reviewing initial victim incident log."
        })
        assert res_t1.status_code == 200
        t1 = [t for t in res_t1.json()["case"]["checklist_tasks"] if t["id"] == "task-1"][0]
        assert t1["status"] == "In Progress"

        # Complete task-1
        res_t1_comp = await client.patch(f"/api/cases/{case_id}/checklist/task-1", headers=headers, json={
            "status": "Completed",
            "notes": "Victim loss verified at Rs 45,000."
        })
        assert res_t1_comp.status_code == 200
        t1_c = [t for t in res_t1_comp.json()["case"]["checklist_tasks"] if t["id"] == "task-1"][0]
        assert t1_c["status"] == "Completed"
        assert t1_c["completed_by"] is not None
        assert t1_c["completed_at"] is not None


@pytest.mark.asyncio
async def test_ai_investigation_plan_and_investigator_decisions():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_login = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_login.json()['access_token']}"}

        res_create = await client.post("/api/cases", headers=headers, json={
            "title": "AI Planning Verification Case",
            "description": "Suspicious email claiming urgent KYC suspension with phishing link.",
            "portal_type": "cyber_defense",
            "severity": "high"
        })
        case_id = res_create.json()["case"]["id"]

        # Generate AI Plan
        res_plan = await client.post(f"/api/cases/{case_id}/ai-plan", headers=headers)
        assert res_plan.status_code == 200
        plan = res_plan.json()
        assert plan["is_simulated"] is True
        recs = plan["recommendations"]
        assert len(recs) == 5

        categories = [r["category"] for r in recs]
        assert "Sender and Communication Analysis" in categories
        assert "Suspicious Links and Domain Inspection" in categories
        assert "Threat & Urgency Assessment" in categories
        assert "Suspicious Attachment Evaluation" in categories
        assert "Case-Specific Investigation Plan" in categories

        # Check types: fact, indicator, hypothesis
        types = {r["type"] for r in recs}
        assert "confirmed_fact" in types
        assert "suspicious_indicator" in types
        assert "hypothesis" in types

        # Investigator accepts rec-comm-1
        res_dec = await client.patch(f"/api/cases/{case_id}/ai-recommendations/rec-comm-1/decision", headers=headers, json={
            "decision": "accept",
            "notes": "Verified sender SPF mismatch in SMTP logs."
        })
        assert res_dec.status_code == 200
        ai_data = res_dec.json()["case"]["ai_analysis"]
        rec1 = [r for r in ai_data["recommendations"] if r["id"] == "rec-comm-1"][0]
        assert rec1["decision"] == "accept"
        assert "Verified sender SPF" in rec1["investigator_notes"]


@pytest.mark.asyncio
async def test_reconnaissance_recording_and_disclaimer():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_login = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_login.json()['access_token']}"}

        res_create = await client.post("/api/cases", headers=headers, json={
            "title": "Recon Test Case",
            "description": "Domain reconnaissance demonstration.",
            "portal_type": "cyber_defense"
        })
        case_id = res_create.json()["case"]["id"]

        res_recon = await client.post(f"/api/cases/{case_id}/recon", headers=headers, json={
            "target": "secure-apex-login.com",
            "command": "dig +short A secure-apex-login.com",
            "notes": "Authorized passive DNS lookup",
            "scope_confirmed": True
        })
        assert res_recon.status_code == 200
        recon = res_recon.json()
        assert recon["is_simulated"] is True
        assert "198.51.100.24" in recon["raw_output"]
        assert "LIMITATION" in recon["disclaimer"]
        assert "does NOT prove" in recon["disclaimer"]


@pytest.mark.asyncio
async def test_13_section_report_generation_and_complaint_link():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_login = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_login.json()['access_token']}"}

        # 1. Citizen complaint creation
        res_comp = await client.post("/api/complaints", json={
            "incident_type": "Phishing & Fake Banking Website",
            "victim_name": "Rohan Deshmukh",
            "contact_email": "rohan.d@example.com",
            "financial_loss_amount": 75000.0,
            "description": "Received SMS asking to update KYC or account will be frozen.",
            "suspect_vpa": "quickrefunder99@okaxis",
            "suspect_url": "secure-apex-login.com"
        })
        assert res_comp.status_code == 201
        ref_id = res_comp.json()["reference_id"]
        assert ref_id.startswith("CMP-2026-")

        # 2. Promote complaint to case
        res_promote = await client.post(f"/api/complaints/{ref_id}/promote", headers=headers, json={
            "title": f"Phishing Syndicate Case: {ref_id}",
            "severity": "critical"
        })
        assert res_promote.status_code == 200
        promoted_case = res_promote.json()["case"]
        case_id = promoted_case["id"]
        assert promoted_case["complaint_reference_id"] == ref_id

        # 3. Generate 13-section report
        res_rpt = await client.post(f"/api/cases/{case_id}/report", headers=headers, json={
            "custom_notes": "Comprehensive final report for judicial filing."
        })
        assert res_rpt.status_code == 200
        report = res_rpt.json()
        sections = report["sections"]
        assert len(sections) == 13

        # Verify section titles
        expected_titles = [
            "1. Cover Page and Case Details",
            "2. Executive Summary",
            "3. Incident Background",
            "4. Scope and Authorization",
            "5. Investigation Methodology",
            "6. Tools and Techniques Used",
            "7. Technical Findings",
            "8. Evidence and Timeline Correlation",
            "9. AI-Assisted Analysis",
            "10. Risk and Impact Assessment",
            "11. Response and Recommendations",
            "12. Conclusion",
            "13. Appendices"
        ]
        for idx, expected in enumerate(expected_titles):
            assert sections[idx]["title"] == expected

        # Check that Linked Complaint ID is exactly ref_id
        cover_page = sections[0]["content"]
        assert cover_page["linked_complaint_id"] == ref_id

        # 4. Now test an unlinked case: must be strictly "Not Linked"
        res_unlinked = await client.post("/api/cases", headers=headers, json={
            "title": "Standalone Unlinked Case",
            "description": "Perimeter intrusion without complaint."
        })
        unlinked_id = res_unlinked.json()["case"]["id"]
        res_unlinked_rpt = await client.post(f"/api/cases/{unlinked_id}/report", headers=headers, json={})
        unlinked_cover = res_unlinked_rpt.json()["sections"][0]["content"]
        assert unlinked_cover["linked_complaint_id"] == "Not Linked"
