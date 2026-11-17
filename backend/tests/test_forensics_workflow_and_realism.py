import pytest
import io
import tempfile
import os
from httpx import AsyncClient, ASGITransport
from PIL import Image

from backend.app.main import app
from backend.app.services.forensics_engine import ForensicsEngine
from backend.app.services.df_report_pdf_service import DigitalForensicsReportPDFGenerator


@pytest.mark.asyncio
async def test_forensic_hashing_endpoints():
    """Verify cryptographic hashing endpoints for text, file, and integrity verification."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login_res = await client.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        assert login_res.status_code == 200
        headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        # 1. Text hashing
        sample_text = "THREATSHIELD_FORENSIC_INTEGRITY_2026"
        res_text = await client.post(
            "/api/forensics/hash/text",
            headers=headers,
            json={"text": sample_text, "expected_hash": ""}
        )
        assert res_text.status_code == 200
        data_text = res_text.json()
        assert data_text["md5"] is not None
        assert data_text["sha1"] is not None
        assert data_text["sha256"] is not None
        assert data_text["sha512"] is not None
        assert len(data_text["sha512"]) == 128
        assert len(data_text["sha256"]) == 64

        # 2. Hash verification
        expected_sha256 = data_text["sha256"]
        res_verify = await client.post(
            "/api/forensics/hash/verify",
            headers=headers,
            json={"calculated_hash": expected_sha256, "expected_hash": expected_sha256}
        )
        assert res_verify.status_code == 200
        data_verify = res_verify.json()
        assert data_verify["is_match"] is True
        assert data_verify["status"] == "VERIFIED"

        # Verification with mismatch
        res_mismatch = await client.post(
            "/api/forensics/hash/verify",
            headers=headers,
            json={"calculated_hash": expected_sha256, "expected_hash": "0000000000000000000000000000000000000000000000000000000000000000"}
        )
        assert res_mismatch.status_code == 200
        assert res_mismatch.json()["is_match"] is False
        assert res_mismatch.json()["status"] == "DISCREPANCY_DETECTED"


@pytest.mark.asyncio
async def test_forensic_evidence_upload_with_sha512():
    """Verify evidence upload generates unique EV-FOR ID and computes MD5, SHA-256, SHA-512."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login_res = await client.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        assert login_res.status_code == 200
        headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        # Create a small in-memory PNG
        img = Image.new("RGB", (64, 64), color=(255, 0, 0))
        img_bytes = io.BytesIO()
        img.save(img_bytes, format="PNG")
        img_bytes.seek(0)

        files = {"file": ("seized_device_artifact.png", img_bytes.getvalue(), "image/png")}
        data = {"case_id": "CAS-FOR-DEMO", "notes": "Seized external media image"}

        upload_res = await client.post("/api/forensics/evidence/upload", headers=headers, files=files, data=data)
        assert upload_res.status_code == 200
        ev = upload_res.json()

        assert ev["id"].startswith("EV-FOR-2026-")
        assert ev["filename"] == "seized_device_artifact.png"
        assert ev["file_hash_sha256"] is not None
        assert ev["file_hash_sha512"] is not None
        assert len(ev["file_hash_sha512"]) == 128
        assert ev["metadata"] is not None


def test_exif_and_no_gps_reporting():
    """Verify ForensicsEngine explicitly reports absence of GPS geolocation."""
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
        img = Image.new("RGB", (32, 32), color=(0, 128, 0))
        img.save(f, format="PNG")
        tmp_name = f.name

    try:
        meta, _ = ForensicsEngine.extract_metadata(tmp_name, "sample.png")
        assert meta["gps"]["has_gps"] is False
        assert meta["gps"]["message"] == "No GPS geolocation metadata found in this evidence file."
    finally:
        if os.path.exists(tmp_name):
            os.remove(tmp_name)


def test_document_metadata_parsing():
    """Verify ForensicsEngine extracts text document properties."""
    sample_text = b"CONFIDENTIAL CASE REPORT\nLine 2: Suspect observed transferring cryptocurrency.\nLine 3: End of file."
    with tempfile.NamedTemporaryFile(suffix=".txt", delete=False) as f:
        f.write(sample_text)
        tmp_name = f.name

    try:
        meta, _ = ForensicsEngine.extract_metadata(tmp_name, "report.txt")
        doc_meta = meta["document_properties"]
        assert doc_meta["text_encoding"] == "UTF-8"
        assert doc_meta["total_lines"] == 3
        assert doc_meta["character_count"] == len(sample_text)
    finally:
        if os.path.exists(tmp_name):
            os.remove(tmp_name)


@pytest.mark.asyncio
async def test_complaint_auto_routing_to_digital_forensics():
    """Verify citizen complaint with altered image/metadata keywords auto-routes to digital forensics."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        payload = {
            "incident_type": "Digital Evidence Tampering",
            "victim_name": "Kavita Rao",
            "contact_email": "kavita.rao@example.com",
            "contact_phone": "+91-9876543299",
            "description": "Suspect provided a fabricated screenshot and forged document. Requesting forensic analysis of image manipulation, metadata, and EXIF geotag.",
            "category": "digital_evidence"
        }
        res = await client.post("/api/complaints", json=payload)
        assert res.status_code == 201
        data = res.json()
        assert data["success"] is True
        ref_id = data["reference_id"]

        # Track complaint
        track_res = await client.get(f"/api/complaints/{ref_id}")
        assert track_res.status_code == 200
        track_data = track_res.json()
        assert track_data["status"] == "PROMOTED_TO_CASE"
        assert track_data["assigned_investigator"] == "Senior Forensic Analyst Dr. Elena Vance"
        assert any(r.get("target_portal") == "digital_forensics" for r in track_data.get("routing_history", []))


def test_digital_forensics_pdf_report_generation():
    """Verify 20-section statutory report PDF generation."""
    inv_data = {
        "id": "FOR-TEST-001",
        "case_id": "CAS-2026-FOR-001",
        "title": "State vs. Cybercrime Syndicate (Digital Media Forgery)",
        "case_type": "Digital Media & Integrity Forensic Examination",
        "priority": "HIGH",
        "investigator_name": "Dr. Elena Vance",
        "assigned_team": "Digital Forensics Laboratory (DEU-01)",
        "created_at": "2026-11-17 10:00:00 UTC",
        "is_closed": False,
        "current_stage": 8,
        "stage_1_intake": {
            "title": "State vs. Cybercrime Syndicate",
            "complainant": "Cybercrime Cell New Delhi",
            "allegation": "Forgery of electronic documents and digital evidence tampering."
        },
        "stage_2_plan": {
            "objectives": ["Identify evidence authenticity", "Detect EXIF modifications"],
            "key_questions": ["Were image timestamps altered?"],
            "checklist": [{"task": "Acquire bitstream image", "status": "completed"}]
        },
        "stage_8_findings": {
            "established_facts": ["Evidence artifact EV-FOR-2026-001 exhibits no valid camera EXIF profile."],
            "case_conclusion": "The evidence artifact exhibits confirmed signs of post-acquisition manipulation.",
            "statutory_violations": ["IT Act Section 65: Tampering with computer source documents"]
        }
    }
    evidence_items = [
        {
            "id": "EV-FOR-2026-001",
            "filename": "forged_transaction_receipt.png",
            "file_size_bytes": 1048576,
            "file_hash_sha256": "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
            "file_hash_sha512": "a" * 128,
            "file_hash_md5": "0123456789abcdef0123456789abcdef",
            "mime_type": "image/png",
            "entropy_score": 7.82,
            "metadata": {
                "has_exif": False,
                "has_gps": False,
                "gps_status_message": "No GPS geolocation metadata found in this evidence file."
            }
        }
    ]
    coc_records = [
        {
            "timestamp": "2026-11-17 10:15:00 UTC",
            "action": "EVIDENCE_INGESTION",
            "transferee_name": "Dr. Elena Vance",
            "location": "Forensic Evidence Vault A-1",
            "custody_hash": "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
            "hash_verified": True,
            "reason": "Statutory Intake"
        }
    ]

    pdf_bytes = DigitalForensicsReportPDFGenerator.generate_pdf(inv_data, evidence_items, coc_records)
    assert isinstance(pdf_bytes, bytes)
    assert pdf_bytes.startswith(b"%PDF-1.4")
    assert len(pdf_bytes) > 2000
    assert b"DIGITAL FORENSIC EXAMINATION REPORT" in pdf_bytes


@pytest.mark.asyncio
async def test_auth_security_enforcement():
    """Verify rejection of empty or incorrect credentials and successful department authentication."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Reject invalid credentials
        res_fail = await client.post("/api/auth/login", json={
            "email": "inv001@threatshield.demo",
            "password": "WrongPassword123!"
        })
        assert res_fail.status_code == 401

        # 2. Reject non-existent user
        res_none = await client.post("/api/auth/login", json={
            "email": "hacker@evil.com",
            "password": "password"
        })
        assert res_none.status_code == 401

        # 3. Successful department login
        res_ok = await client.post("/api/auth/login", json={
            "email": "inv001@threatshield.demo",
            "password": "TS-Inv001-2026!"
        })
        assert res_ok.status_code == 200
        data = res_ok.json()
        assert "access_token" in data
        assert data["user"]["role"] == "cyber_defense"
