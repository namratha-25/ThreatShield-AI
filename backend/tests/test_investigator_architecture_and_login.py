import pytest
from httpx import AsyncClient, ASGITransport
from backend.app.main import app

@pytest.mark.asyncio
async def test_public_personnel_directory_not_exposed():
    """Verify that unauthenticated callers cannot access the personnel directory."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Unauthenticated request to /api/auth/investigators MUST fail
        resp = await client.get("/api/auth/investigators")
        assert resp.status_code in [401, 403], f"Expected 401/403 but got {resp.status_code}"

@pytest.mark.asyncio
async def test_department_based_demo_logins_and_profiles():
    """Verify that department-based demo aliases log in the correct personas with complete profiles."""
    departments = [
        {
            "dept": "cybercrime_investigation",
            "expected_name": "Alex Mercer",
            "expected_badge": "INV-001",
            "expected_role": "cyber_defense",
            "expected_dept": "Cybercrime Investigation Division",
            "expected_specialization": "Financial Fraud, UPI Scams & Telegram Syndicates"
        },
        {
            "dept": "security_operations_centre",
            "expected_name": "Rohan Verma",
            "expected_badge": "SOC-001",
            "expected_role": "soc_analyst",
            "expected_dept": "Security Operations Centre (SOC)",
            "expected_specialization": "Threat Intelligence & Network Ingress Triage"
        },
        {
            "dept": "investigation_command",
            "expected_name": "Vikram Rathore",
            "expected_badge": "SUP-001",
            "expected_role": "supervisor",
            "expected_dept": "Investigation Command & Supervisory Operations",
            "expected_specialization": "Investigation Command & Caseload Balancing"
        },
        {
            "dept": "digital_forensics_laboratory",
            "expected_name": "Dr. Elena Vance",
            "expected_badge": "FOR-001",
            "expected_role": "digital_forensics",
            "expected_dept": "Digital Forensics Laboratory",
            "expected_specialization": "Digital Media Examination & Malware Steganography"
        }
    ]

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        for item in departments:
            # Login with department alias
            login_resp = await client.post(f"/api/auth/demo-login/{item['dept']}")
            assert login_resp.status_code == 200, f"Demo login failed for {item['dept']}: {login_resp.text}"
            data = login_resp.json()
            assert "access_token" in data
            token = data["access_token"]
            user = data["user"]

            assert item["expected_name"] in user["full_name"]
            assert user["badge_number"] == item["expected_badge"]
            assert user["role"] == item["expected_role"]
            assert user["department"] == item["expected_dept"]
            assert item["expected_specialization"] in user["specialization"]
            assert "permissions" in user
            assert len(user["permissions"]) > 0

            # Test /api/auth/me returns personnel profile with assigned cases
            me_resp = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
            assert me_resp.status_code == 200
            me_data = me_resp.json()
            assert item["expected_name"] in me_data["full_name"]
            assert "assigned_cases_count" in me_data
            assert "assigned_cases" in me_data
            assert isinstance(me_data["assigned_cases"], list)

            # Test that authenticated personnel CAN read the team directory
            team_resp = await client.get("/api/auth/investigators", headers={"Authorization": f"Bearer {token}"})
            assert team_resp.status_code == 200
            team_json = team_resp.json()
            team = team_json.get("investigators", team_json)
            assert isinstance(team, list)
            assert len(team) >= 3

@pytest.mark.asyncio
async def test_specialization_case_auto_assignment():
    """Verify that case auto-assignment inspects category and assigns to the right specialist."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Login as supervisor to manage cases
        sup_login = await client.post("/api/auth/demo-login/investigation_command")
        assert sup_login.status_code == 200
        sup_token = sup_login.json()["access_token"]
        headers = {"Authorization": f"Bearer {sup_token}"}

        # Create a new cyber financial scam case
        new_case_payload = {
            "title": "Operation Ghost Ledger - Multi-Account Money Mule Syndicate",
            "description": "Cross-jurisdiction UPI fraud targeting multiple banking accounts via Telegram mule networks.",
            "category": "financial_fraud",
            "priority": "P1",
            "severity": "critical",
            "modus_operandi": "Telegram mule operations and quick UPI dispersion",
            "affected_assets": "Banking API Gateway, UPI Switch"
        }
        create_resp = await client.post("/api/cases", json=new_case_payload, headers=headers)
        assert create_resp.status_code == 201, f"Case creation failed: {create_resp.text}"
        case_json = create_resp.json()
        case_data = case_json.get("case", case_json)
        case_id = case_data["id"]

        # Run auto-assignment by specialization
        auto_resp = await client.post(f"/api/cases/{case_id}/auto-assign", headers=headers)
        assert auto_resp.status_code == 200, f"Auto-assign failed: {auto_resp.text}"
        assignment_result = auto_resp.json()
        
        # Financial fraud should match Alex Mercer or Priya Sharma
        assert assignment_result["case"]["id"] == case_id
        assert assignment_result["assigned_investigator"] in ["Chief Investigator Alex Mercer", "Cyber Detective Priya Sharma"]
        assert "auto-assigned" in assignment_result["message"]

        # Batch auto-assign endpoint test
        batch_resp = await client.post("/api/cases/auto-assign-all", headers=headers)
        assert batch_resp.status_code == 200
        batch_data = batch_resp.json()
        assert "assigned_count" in batch_data

        # Ensure at least one unassigned case remains in database for other test suites
        await client.post("/api/cases", json={
            "title": "Unassigned Staging Queue Case for Supervisor Triage",
            "description": "Incoming reported cyber incident awaiting supervisor allocation.",
            "category": "financial_fraud",
            "assigned_investigator": "Unassigned",
            "assigned_investigator_name": "Unassigned",
            "assigned_investigator_badge": ""
        }, headers=headers)
