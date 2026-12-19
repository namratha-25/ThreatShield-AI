import pytest
import io
import zipfile
from pypdf import PdfReader
from httpx import AsyncClient, ASGITransport
from backend.app.main import app


@pytest.mark.asyncio
async def test_full_cyber_defense_investigation_and_citizen_lifecycle():
    """
    End-to-End Test of the complete Cyber Defense Investigation Workflow:
    - Citizen filing with UPI fraud details
    - Automated AI Triage & Routing
    - Supervisor assignment to INV-001 and reassignment to INV-002
    - Separate investigator login & acknowledgement
    - USB evidence ingestion & SHA-256 seal (no fabricated IP)
    - 12-Stage Investigation Process execution
    - 15-Section judicial report synthesis & PDF export
    - Citizen tracking privacy protection
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:

        # -------------------------------------------------------------
        # 1. Citizen registers UPI fraud complaint via Citizen Portal
        # -------------------------------------------------------------
        complaint_payload = {
            "incident_type": "UPI Collect & QR Code Payment Fraud",
            "victim_name": "Vikramaditya Singhania",
            "contact_email": "vikram.s@example.com",
            "contact_phone": "+91-9876543210",
            "suspect_phone": "+91-9811122233",
            "suspect_vpa": "fastclearance99@okhdfc",
            "suspect_url": "https://secure-clearance-desk.xyz",
            "financial_loss_amount": 68500.0,
            "incident_date": "2026-11-06",
            "discovery_date": "2026-11-06",
            "crime_category": "upi_fraud",
            "payment_mode": "UPI QR Scan",
            "transaction_id": "UPI/2026/889911223344",
            "bank_name": "HDFC Bank",
            "consent_declaration": True,
            "description": "Received urgent SMS to verify electricity KYC. Scanned QR code and ₹68,500 was debited to fastclearance99@okhdfc."
        }
        res_comp = await client.post("/api/complaints", json=complaint_payload)
        assert res_comp.status_code == 201
        comp_data = res_comp.json()
        assert comp_data["success"] is True
        ref_id = comp_data["reference_id"]
        assert ref_id.startswith("CMP-2026-")

        triage = comp_data.get("triage", {})
        assert triage["target_portal"] == "cyber_defense"
        assert triage["confidence"] >= 0.75

        # -------------------------------------------------------------
        # 2. Supervisor logs in and reviews available investigators
        # -------------------------------------------------------------
        res_sup_login = await client.post("/api/auth/demo-login", json={"role": "supervisor"})
        assert res_sup_login.status_code == 200
        sup_token = res_sup_login.json()["access_token"]
        sup_headers = {"Authorization": f"Bearer {sup_token}"}

        # Check investigator directory
        res_invs = await client.get("/api/auth/investigators", headers=sup_headers)
        assert res_invs.status_code == 200
        inv_list = res_invs.json()["investigators"]
        assert len(inv_list) >= 3
        badges = [i["badge_number"] for i in inv_list]
        assert "INV-001" in badges
        assert "INV-002" in badges
        assert "INV-003" in badges

        # -------------------------------------------------------------
        # 3. Promote complaint to Case and assign to INV-001
        # -------------------------------------------------------------
        res_promote = await client.post(
            f"/api/complaints/{ref_id}/promote",
            headers=sup_headers,
            json={
                "title": f"Operation FastClearance: {ref_id}",
                "portal_type": "cyber_defense",
                "severity": "critical",
                "assigned_investigator_badge": "INV-001",
                "assigned_investigator_name": "Chief Investigator Alex Mercer"
            }
        )
        assert res_promote.status_code == 200
        case_data = res_promote.json()["case"]
        case_id = case_data["id"]
        assert case_data["case_number"].startswith("CAS-2026-")
        assert case_data["assigned_investigator_badge"] == "INV-001"

        # -------------------------------------------------------------
        # 4. Supervisor reassigns case to INV-002 (Priya Sharma)
        # -------------------------------------------------------------
        res_reassign = await client.patch(
            f"/api/cases/{case_id}/assign",
            headers=sup_headers,
            json={
                "investigator_badge": "INV-002",
                "investigator_name": "Cyber Detective Priya Sharma",
                "reason": "Specialized in HDFC UPI fraud vectors and malicious QR infrastructure"
            }
        )
        assert res_reassign.status_code == 200
        updated_case = res_reassign.json()["case"]
        assert updated_case["assigned_investigator_badge"] == "INV-002"
        assert updated_case["assigned_investigator_name"] == "Cyber Detective Priya Sharma"
        assert updated_case["acknowledgement_status"] == "pending"

        # -------------------------------------------------------------
        # 5. INV-002 logs in directly with unique credentials
        # -------------------------------------------------------------
        res_inv2_login = await client.post("/api/auth/demo-login", json={"role": "inv-002"})
        assert res_inv2_login.status_code == 200
        inv2_token = res_inv2_login.json()["access_token"]
        inv2_headers = {"Authorization": f"Bearer {inv2_token}"}
        user_info = res_inv2_login.json()["user"]
        assert user_info["role"] == "cyber_defense"

        # INV-002 acknowledges case
        res_ack = await client.post(f"/api/cases/{case_id}/acknowledge", headers=inv2_headers)
        assert res_ack.status_code == 200
        assert res_ack.json()["case"]["acknowledgement_status"] == "acknowledged"

        # -------------------------------------------------------------
        # 6. Ingest USB Evidence Image & extract indicators
        # -------------------------------------------------------------
        # Create a sample synthetic USB zip image in memory
        usb_buf = io.BytesIO()
        with zipfile.ZipFile(usb_buf, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("syslogs/network_setup.log", "Interface eth0 lease 194.26.29.112 assigned from gateway 194.26.29.1\n")
            z.writestr("browser_cache/recent_urls.txt", "Visited: https://secure-clearance-desk.xyz/verify.php\n")
            z.writestr("config/settings.ini", "mule_vpa=fastclearance99@okhdfc\n")
        usb_bytes = usb_buf.getvalue()

        files_payload = {
            "file": ("evidence_flashdrive_image.dd.zip", usb_bytes, "application/zip")
        }
        data_payload = {
            "device_vendor": "Kingston DataTraveler 3.0",
            "device_serial": "KING-998811-SN",
            "filesystem": "FAT32",
            "volume_label": "SEIZED_USB"
        }
        res_usb = await client.post(
            f"/api/cases/{case_id}/usb/ingest",
            headers=inv2_headers,
            files=files_payload,
            data=data_payload
        )
        assert res_usb.status_code == 201
        usb_res_data = res_usb.json()
        assert usb_res_data["success"] is True
        assert usb_res_data["file"]["is_usb_evidence"] is True
        assert len(usb_res_data["file"]["file_hash_sha256"]) == 64

        # Verify extracted indicators from USB
        extracted = usb_res_data["extracted_indicators"]
        assert any(i["indicator"] == "194.26.29.112" for i in extracted)
        assert any("fastclearance99@okhdfc" in i["indicator"] for i in extracted)

        # -------------------------------------------------------------
        # 7. Guided 12-Stage Investigation Process
        # -------------------------------------------------------------
        res_stages = await client.get(f"/api/cases/{case_id}/investigation-process", headers=inv2_headers)
        assert res_stages.status_code == 200
        stages = res_stages.json()["stages"]
        assert len(stages) == 12
        assert "stage_1" in stages
        assert "stage_6" in stages  # Attack path mapping
        assert "stage_12" in stages  # Final report & closure

        # Nothing is recorded until an investigator works on a stage
        graph = stages["stage_6"]["graph"]
        assert graph == {"nodes": [], "edges": []}

        # Update Stage 3 (Port Scanning)
        res_update_stage = await client.patch(
            f"/api/cases/{case_id}/investigation-process/stage_3",
            headers=inv2_headers,
            json={
                "status": "Completed",
                "notes": "Verified open Nginx port 443 hosting reverse proxy phishing gateway."
            }
        )
        assert res_update_stage.status_code == 200
        assert res_update_stage.json()["stage"]["status"] == "Completed"

        # -------------------------------------------------------------
        # 8. Synthesize 15-Section Judicial Report
        # -------------------------------------------------------------
        res_formal_rpt = await client.post(
            f"/api/cases/{case_id}/report/formal-15",
            headers=inv2_headers,
            json={"custom_notes": "Statutory report filed under Information Technology Act 2000 Section 66D."}
        )
        assert res_formal_rpt.status_code == 200
        formal_rpt = res_formal_rpt.json()
        assert len(formal_rpt["sections"]) == 15
        assert formal_rpt["sections"][0]["title"] == "1. Executive Summary"
        assert formal_rpt["sections"][14]["title"] == "15. Investigator Declaration and Review"
        report_id = formal_rpt["report_id"]

        # -------------------------------------------------------------
        # 9. Download PDF Report
        # -------------------------------------------------------------
        res_pdf = await client.get(f"/api/cases/{case_id}/reports/{report_id}/pdf", headers=inv2_headers)
        assert res_pdf.status_code == 200
        assert res_pdf.headers["content-type"] == "application/pdf"
        assert res_pdf.content.startswith(b"%PDF-1.4")
        assert "ThreatShield-AI case report" in PdfReader(io.BytesIO(res_pdf.content)).pages[0].extract_text()

        # -------------------------------------------------------------
        # 10. Citizen Tracking & Privacy Protection
        # -------------------------------------------------------------
        res_cit_track = await client.get(f"/api/complaints/{ref_id}/tracking")
        assert res_cit_track.status_code == 200
        track_info = res_cit_track.json()
        assert track_info["reference_id"] == ref_id
        # Name should be masked for unauthenticated public tracker
        assert "V**** S****" in track_info["victim_name"] or "*" in track_info["victim_name"]
        assert track_info["financial_loss_amount"] == 68500.0
        assert track_info["citizen_status"] in ["Case Assigned", "Complaint Received", "Investigation in Progress"]
        assert len(track_info["citizen_notifications"]) >= 1

        # Citizen uploads supplementary document
        sample_receipt = b"--- TRANSACTION RECEIPT --- UTR: 889911223344 --- AMOUNT: 68500 ---"
        res_cit_login = await client.post("/api/auth/demo-login", json={"role": f"citizen_{complaint_payload['contact_phone'][-10:]}"})
        res_cit_upload = await client.post(
            f"/api/complaints/{ref_id}/evidence",
            headers={"Authorization": f"Bearer {res_cit_login.json()['access_token']}"},
            files={"file": ("bank_sms_receipt.txt", sample_receipt, "text/plain")},
            data={"description": "Original SMS receipt from HDFC"}
        )
        assert res_cit_upload.status_code == 200
        assert res_cit_upload.json()["success"] is True

        # -------------------------------------------------------------
        # 11. Verify Digital Forensics Triage Auto-Routing
        # -------------------------------------------------------------
        forensics_complaint = {
            "incident_type": "Physical Storage Device Examination",
            "victim_name": "Dr. Aris Thorne",
            "description": "Seized pen drive and hard drive disk image requiring memory dump analysis and deleted files recovery.",
            "evidence_metadata": {"device": "SanDisk USB flash drive"}
        }
        res_for_comp = await client.post("/api/complaints", json=forensics_complaint)
        assert res_for_comp.status_code == 201
        for_triage = res_for_comp.json()["triage"]
        assert for_triage["target_portal"] == "digital_forensics"
        assert "Digital Forensics" in for_triage["recommended_unit"]
