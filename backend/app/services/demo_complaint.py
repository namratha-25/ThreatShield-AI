"""
The demo complaint CMP-2026-4491: its updates, its messages and its two evidence files.

Earlier versions seeded these without a label, and with invented hashes for files that never existed.
upgrade_demo_complaint corrects such records once. Anything else in the database stays as it is, so
demo evidence that is changed or deleted later still fails its hash check.
"""
import json
import shutil
from pathlib import Path
from typing import Any, Dict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.services import storage_service
from backend.app.config import settings
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.conversation import CaseMessage
from backend.app.models.forensics import EvidenceItem
from backend.app.services.forensics_engine import ForensicsEngine

LABEL = "[DEMO DATA] "
REFERENCE = "CMP-2026-4491"
DEMO_FILES = Path(__file__).resolve().parent.parent / "content" / "demo_evidence"

# Evidence file -> the invented hash that earlier versions recorded for it
OLD_HASHES = {
    "fake_offer_letter.png": "4f8a8b12e89d1502b4d75471018db4a9b58309a7620fb7d30f4bb7e30d6bfec1",
    "payment_qr_receipt.png": "9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b",
}

UPDATES = [
    {
        "timestamp": "2026-10-26T09:00:00Z",
        "title": "Complaint Successfully Registered",
        "message": "Your complaint has been logged under official reference CMP-2026-4491.",
        "status_badge": "Complaint Submitted"
    },
    {
        "timestamp": "2026-10-26T09:15:00Z",
        "title": "Case Assigned to Investigating Officer",
        "message": "Formally escalated to Law Enforcement Case CAS-2026-7820. Assigned to specialized Cyber Crime Investigation Unit.",
        "status_badge": "Case Assigned"
    },
    {
        "timestamp": "2026-10-27T11:00:00Z",
        "title": "Evidentiary Review Complete",
        "message": "Cryptographic integrity verified. Freezing order dispatched to payment aggregator.",
        "status_badge": "Investigation in Progress"
    }
]

# (sender, role, internal, text)
MESSAGES = [
    ("Aarav Mehta", "citizen", False,
     "I have submitted the fake offer letter and my UPI payment screenshot. Please help recover the funds."),
    ("Chief Investigator Alex Mercer", "cyber_defense", False,
     "Your filing has been verified and escalated to an active SOC investigation (Case CAS-2026-7820). We have flagged the beneficiary VPA with Axis Bank fraud response."),
    ("Senior Forensic Analyst Dr. Elena Vance", "digital_forensics", True,
     "[INTERNAL SOC NOTE] LSB bit-plane analysis on EVD-2026-001 decoded campaign token 'OPERATION SHADOWVAULT'. This confirms the fraudster is operating out of the same syndicate as Case CAS-2026-9014."),
    ("Chief Investigator Alex Mercer", "cyber_defense", True,
     "[INTERNAL SOC NOTE] Simulated endpoint isolation executed on staging server. IP 198.51.100.24 scheduled for perimeter firewall block."),
    ("Chief Investigator Alex Mercer", "cyber_defense", False,
     "Investigative update for Aarav: Forensic analysis of the digital evidence is complete. A formal freezing request has been dispatched to the payment aggregator."),
]


def demo_updates() -> str:
    return json.dumps([{**u, "title": LABEL + u["title"]} for u in UPDATES])


def demo_evidence(name: str) -> Dict[str, Any]:
    """Stores the demo file like an upload and returns the fields measured from it."""
    path = Path(settings.UPLOAD_DIR) / "demo" / name
    path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(DEMO_FILES / name, path)
    content = path.read_bytes()
    metadata, mime_type = ForensicsEngine.extract_metadata(str(path), name)
    deepfake = ForensicsEngine.screen_deepfake(str(path), name)  # needs the local copy
    stored = storage_service.upload_bytes_sync(content, f"demo/{name}") if storage_service.is_configured() else str(path)
    return {
        "filename": LABEL + name,
        "file_path": stored,
        "file_size_bytes": len(content),
        "file_hash_sha256": ForensicsEngine.compute_hashes(content)["sha256"],
        "mime_type": mime_type,
        "entropy_score": ForensicsEngine.calculate_shannon_entropy(content),
        "metadata_json": json.dumps(metadata),
        "stego_analysis_json": json.dumps(ForensicsEngine.screen_steganography(content, name)),
        "deepfake_analysis_json": json.dumps(deepfake),
    }


async def upgrade_demo_complaint(db: AsyncSession) -> int:
    """Labels and repairs records seeded by earlier versions. Returns how many were changed. Does not commit."""
    changed = 0
    complaint = (await db.execute(select(CitizenComplaint).where(CitizenComplaint.reference_id == REFERENCE))).scalar_one_or_none()
    if complaint:
        seeded = {(u["timestamp"], u["title"]) for u in UPDATES}
        updates = json.loads(complaint.citizen_notifications or "[]")
        old = [u for u in updates if (u.get("timestamp"), u.get("title")) in seeded]
        for update in old:
            update["title"] = LABEL + update["title"]
        if old:
            complaint.citizen_notifications = json.dumps(updates)
            changed += len(old)
        messages = (await db.execute(select(CaseMessage).where(
            CaseMessage.complaint_id == complaint.id, CaseMessage.message.in_([m[3] for m in MESSAGES])
        ))).scalars().all()
        for message in messages:
            message.message = LABEL + message.message
        changed += len(messages)

    for name, old_hash in OLD_HASHES.items():
        items = (await db.execute(select(EvidenceItem).where(
            EvidenceItem.is_demo, EvidenceItem.filename == name, EvidenceItem.file_hash_sha256 == old_hash
        ))).scalars().all()
        for item in items:
            for field, value in demo_evidence(name).items():
                setattr(item, field, value)
        changed += len(items)
    return changed
