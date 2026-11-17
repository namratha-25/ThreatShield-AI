import io
import pytest
from httpx import AsyncClient, ASGITransport
from backend.app.main import app


@pytest.mark.asyncio
async def test_cyber_defense_investigation_workflow_end_to_end():
    """
    Comprehensive integration test covering the realistic cybercrime investigation workflow:
    1. Supervisor login & Investigator login
    2. Supervisor creates case assigned to investigator
    3. Verification of assignment and notification generation
    4. Investigator marks notification read and acknowledges case
    5. Case file upload, preview, SHA-256 integrity check, and test-tamper detection
    6. Case messaging between supervisor and investigator with read tracking
    7. Case task creation, status update, and completion
    8. AI Document Analysis and investigative assistant citations
    9. Status progression across investigation lifecycle
    10. 13-section report generation, supervisory review submission, and approval
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # Step 1: Supervisor and Investigator Login
        sup_login = await ac.post("/api/auth/demo-login", json={"role": "supervisor"})
        assert sup_login.status_code == 200, sup_login.text
        sup_data = sup_login.json()
        sup_token = sup_data["access_token"]
        sup_user = sup_data["user"]
        assert sup_user["role"] == "supervisor"
        sup_headers = {"Authorization": f"Bearer {sup_token}"}

        inv_login = await ac.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        assert inv_login.status_code == 200, inv_login.text
        inv_data = inv_login.json()
        inv_token = inv_data["access_token"]
        inv_user = inv_data["user"]
        assert inv_user["role"] == "cyber_defense"
        inv_headers = {"Authorization": f"Bearer {inv_token}"}

        # Step 2: Supervisor creates a case assigned to Chief Investigator Alex Mercer
        create_resp = await ac.post(
            "/api/cases",
            headers=sup_headers,
            json={
                "title": "Operation ShadowNet - State-Sponsored Data Exfiltration",
                "description": "Suspected breach of internal payroll gateway and unauthorized exfiltration to offshore C2 servers.",
                "category": "state_sponsored_espionage",
                "severity": "critical",
                "affected_assets": "Payroll DB cluster, AWS VPC peering router, Bastion gateway",
                "primary_suspect": "Threat Actor APT-44 (Viper Group)",
                "suspect_identifiers": {
                    "c2_ips": ["198.51.100.22", "203.0.113.77"],
                    "malicious_domains": ["update-syncer-corp.net"],
                    "crypto_wallets": ["0x71C...B82"],
                    "hashes": ["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"]
                },
                "assigned_investigator": inv_user["full_name"],
                "assigned_investigator_id": inv_user["id"],
                "assigned_investigator_name": inv_user["full_name"],
                "assigned_by_id": sup_user["id"],
                "assigned_by_name": sup_user["full_name"],
                "due_date": "2026-12-31",
                "initial_status": "Newly Assigned"
            }
        )
        assert create_resp.status_code == 201, create_resp.text
        case_info = create_resp.json()["case"]
        case_id = case_info["id"]
        assert case_info["investigation_status"] == "Newly Assigned"
        assert case_info["acknowledgement_status"] == "pending"
        assert case_info["assigned_investigator_name"] == inv_user["full_name"]
        assert case_info["assigned_by_name"] == sup_user["full_name"]

        # Step 3: Investigator checks notifications
        notif_resp = await ac.get("/api/notifications", headers=inv_headers)
        assert notif_resp.status_code == 200, notif_resp.text
        notifications = notif_resp.json()["notifications"]
        assert len(notifications) >= 1
        case_notif = next((n for n in notifications if n.get("case_id") == case_id), None)
        assert case_notif is not None
        assert case_notif["notification_type"] == "case_assignment"
        assert case_notif["is_read"] is False

        # Step 4: Investigator marks notification read
        mark_read = await ac.patch(f"/api/notifications/{case_notif['id']}/read", headers=inv_headers)
        assert mark_read.status_code == 200
        assert mark_read.json()["notification"]["is_read"] is True

        # Step 5: Investigator acknowledges case
        ack_resp = await ac.post(
            f"/api/cases/{case_id}/acknowledge",
            headers=inv_headers,
            json={"notes": "Case acknowledged. Commencing perimeter forensic triage."}
        )
        assert ack_resp.status_code == 200, ack_resp.text
        ack_data = ack_resp.json()["case"]
        assert ack_data["acknowledgement_status"] == "acknowledged"
        assert ack_data["investigation_status"] == "Acknowledged"
        assert ack_data["acknowledged_at"] is not None

        # Verify notification created for supervisor regarding acknowledgement
        sup_notif_resp = await ac.get("/api/notifications", headers=sup_headers)
        assert sup_notif_resp.status_code == 200
        sup_notifications = sup_notif_resp.json()["notifications"]
        ack_notif = next((n for n in sup_notifications if n.get("case_id") == case_id and "Acknowledged" in n.get("title", "")), None)
        assert ack_notif is not None

        # Step 6: Case File Upload & Cryptographic Verification
        sample_log_content = b"2026-11-03 12:00:01 [WARN] Unauthorized SSH brute force attempt from 198.51.100.22 to port 22. User: admin.\n"
        upload_resp = await ac.post(
            f"/api/cases/{case_id}/files",
            headers=inv_headers,
            files=[("files", ("auth_audit.log", io.BytesIO(sample_log_content), "text/plain"))],
            data={
                "category": "log_file",
                "description": "Gateway authentication logs from perimeter router"
            }
        )
        assert upload_resp.status_code == 201, upload_resp.text
        file_record = upload_resp.json()["files"][0]
        file_id = file_record["id"]
        assert file_record["filename"] == "auth_audit.log"
        assert file_record["category"] == "log_file"
        assert file_record["is_tampered"] is False
        assert len(file_record["file_hash_sha256"]) == 64

        # Step 7: Case Files Listing, Preview & Download
        files_list = await ac.get(f"/api/cases/{case_id}/files", headers=inv_headers)
        assert files_list.status_code == 200
        assert len(files_list.json()["files"]) >= 1

        preview_resp = await ac.get(f"/api/cases/{case_id}/files/{file_id}/preview", headers=inv_headers)
        assert preview_resp.status_code == 200
        assert "Unauthorized SSH brute force" in preview_resp.json()["preview_data"]

        download_resp = await ac.get(f"/api/cases/{case_id}/files/{file_id}/download", headers=inv_headers)
        assert download_resp.status_code == 200
        assert download_resp.content == sample_log_content

        # Step 8: Cryptographic SHA-256 Integrity Verification (Intact)
        verify_resp = await ac.post(f"/api/cases/{case_id}/files/{file_id}/verify", headers=inv_headers)
        assert verify_resp.status_code == 200
        assert verify_resp.json()["status"] == "VERIFIED_AUTHENTIC"

        # Step 9: Simulate Test-Tamper and Verify Integrity Fails
        tamper_resp = await ac.post(f"/api/cases/{case_id}/files/{file_id}/test-tamper", headers=inv_headers)
        assert tamper_resp.status_code == 200
        assert tamper_resp.json()["is_tampered"] is True

        verify_tampered = await ac.post(f"/api/cases/{case_id}/files/{file_id}/verify", headers=inv_headers)
        assert verify_tampered.status_code == 200
        assert verify_tampered.json()["status"] == "TAMPER_DETECTED"

        # Restore file integrity
        await ac.post(f"/api/cases/{case_id}/files/{file_id}/test-tamper", headers=inv_headers)
        verify_restored = await ac.post(f"/api/cases/{case_id}/files/{file_id}/verify", headers=inv_headers)
        assert verify_restored.json()["status"] == "VERIFIED_AUTHENTIC"

        # Step 10: Supervisor and Investigator Messaging
        sup_msg = await ac.post(
            f"/api/cases/{case_id}/messages",
            headers=sup_headers,
            json={
                "message": "Alex, prioritize tracing the inbound session from 198.51.100.22. Issue an emergency DNS sinkhole if domain is active.",
                "message_type": "supervisor_instruction"
            }
        )
        assert sup_msg.status_code == 201
        sup_msg_id = sup_msg.json()["message"]["id"]
        assert sup_msg.json()["message"]["message_type"] == "supervisor_instruction"

        inv_msg = await ac.post(
            f"/api/cases/{case_id}/messages",
            headers=inv_headers,
            json={
                "message": "Understood Inspector. Sinkhole configured. Auth logs have been ingested and verified.",
                "message_type": "general"
            }
        )
        assert inv_msg.status_code == 201

        # Mark messages read
        read_resp = await ac.patch(
            f"/api/cases/{case_id}/messages/read",
            headers=inv_headers,
            json={"message_ids": [sup_msg_id]}
        )
        assert read_resp.status_code == 200

        # Step 11: Task Management
        task_create = await ac.post(
            f"/api/cases/{case_id}/tasks",
            headers=sup_headers,
            json={
                "title": "Subpoena AWS CloudTrail Logs",
                "description": "Formally request cross-account peering VPC Flow Logs for forensic chain of custody.",
                "assigned_to_name": inv_user["full_name"],
                "assigned_to_id": inv_user["id"],
                "priority": "high",
                "due_date": "2026-11-10"
            }
        )
        assert task_create.status_code == 201
        task_id = task_create.json()["task"]["id"]
        assert task_create.json()["task"]["status"] == "Pending"

        # Update task status to in_progress and then completed
        task_update = await ac.patch(
            f"/api/cases/{case_id}/tasks/{task_id}",
            headers=inv_headers,
            json={
                "status": "Completed",
                "completion_notes": "CloudTrail archives obtained and hash-verified."
            }
        )
        assert task_update.status_code == 200
        assert task_update.json()["task"]["status"] == "Completed"

        # Step 12: AI Document Analysis
        ai_doc_analysis = await ac.post(f"/api/cases/{case_id}/ai-assistant/analyze-documents", headers=inv_headers)
        assert ai_doc_analysis.status_code == 200, ai_doc_analysis.text
        ai_doc_data = ai_doc_analysis.json()
        assert "extracted_indicators" in ai_doc_data
        assert "suggested_leads" in ai_doc_data
        assert "missing_evidence" in ai_doc_data
        assert len(ai_doc_data["extracted_indicators"]) >= 1

        # Step 13: Status Progression
        status_prog = await ac.patch(
            f"/api/cases/{case_id}/status",
            headers=inv_headers,
            json={
                "status": "Investigation in Progress",
                "reason": "Perimeter logs processed and actor IP mapped."
            }
        )
        assert status_prog.status_code == 200
        assert status_prog.json()["case"]["investigation_status"] == "Investigation in Progress"

        # Step 14: 13-Section Report Generation
        rep_gen = await ac.post(
            f"/api/cases/{case_id}/report",
            headers=inv_headers,
            json={"custom_notes": "Initial draft ready for supervisory inspection."}
        )
        assert rep_gen.status_code == 200, rep_gen.text
        report_data = rep_gen.json()
        assert len(report_data["sections"]) == 13
        report_id = report_data["report_id"]

        # Step 15: Submit Report for Supervisory Review
        submit_review = await ac.post(
            f"/api/cases/{case_id}/report/submit-review",
            headers=inv_headers,
            json={"report_id": report_id, "notes": "Requesting supervisory sign-off on findings."}
        )
        assert submit_review.status_code == 200, submit_review.text

        # Verify supervisor received notification
        sup_notifs = await ac.get("/api/notifications", headers=sup_headers)
        assert any("Report Awaiting Review" in n.get("title", "") for n in sup_notifs.json()["notifications"])

        # Step 16: Supervisor Reviews and Approves Report
        review_resp = await ac.post(
            f"/api/cases/{case_id}/report/{report_id}/supervisor-review",
            headers=sup_headers,
            json={
                "decision": "approved",
                "supervisor_notes": "Forensic rigor verified. Cryptographic hashes align with judicial evidence standards."
            }
        )
        assert review_resp.status_code == 200, review_resp.text
        rev_data = review_resp.json()
        assert rev_data["case"]["investigation_status"] == "Completed"

        # Verify investigator received approval notification
        inv_notifs = await ac.get("/api/notifications", headers=inv_headers)
        assert any("Report Approved" in n.get("title", "") for n in inv_notifs.json()["notifications"])
