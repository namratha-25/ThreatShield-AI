"""
Four demo cases whose evidence files share phone numbers, UPI IDs and a link.

Everything in them is invented, and .example sites cannot exist. How they connect:
  101 and 102 share a phone and a link, 101 and 103 a UPI ID, 103 and 104 another phone.
"""
import hashlib
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.services import storage_service
from backend.app.config import settings
from backend.app.models.case import Case
from backend.app.models.case_file import CaseFile
from backend.app.models.user import User
from backend.app.services.entity_service import store_file_entities

DEMO_CASES = [
    {
        "case_number": "DEMO-2026-101", "title": "[DEMO DATA] Electricity bill disconnection scam",
        "description": "Complainant was told on WhatsApp that the power would be cut the same night and paid Rs 4,850. The chat export is attached.",
        "category": "upi_fraud", "severity": "high", "day": 3, "filename": "whatsapp_chat.txt", "kind": "Chat Log",
        "text": "[03/11/26, 6:41 pm] Bijli Office: Mee current bill pending undi, ee rathri 9.30 ki power cut chestaru\n"
                "[03/11/26, 6:43 pm] Bijli Office: Officer number 90000 00101 ki call cheyandi\n"
                "[03/11/26, 6:52 pm] Bijli Office: Ikkada update cheyandi https://www.demo-bill-update.example/pay\n"
                "[03/11/26, 6:58 pm] Bijli Office: UPI lo pampandi demo.billdesk@ybl\n"
                "[03/11/26, 7:05 pm] Me: 4850 pampanu, UTR 630700000101\n",
    },
    {
        "case_number": "DEMO-2026-102", "title": "[DEMO DATA] Fake bank KYC update call",
        "description": "Caller claimed to be a bank officer and asked the complainant to complete KYC through a link. The complainant's statement is attached.",
        "category": "phishing", "severity": "high", "day": 6, "filename": "complainant_statement.txt", "kind": "Other",
        "text": "నాకు +91-90000-00101 నుండి కాల్ వచ్చింది. బ్యాంకు అధికారి అని చెప్పి, KYC పూర్తి చేయకపోతే ఖాతా బ్లాక్ అవుతుందని అన్నారు.\n"
                "hxxps://demo-bill-update[.]example/pay లింక్‌లో కార్డు వివరాలు నింపాను. తర్వాత రూ. 22,400 పోయాయి.\n",
    },
    {
        "case_number": "DEMO-2026-103", "title": "[DEMO DATA] QR code fraud on a second-hand sale",
        "description": "Seller of a used sofa scanned a QR code sent by a fake buyer. The bank statement extract is attached.",
        "category": "upi_fraud", "severity": "medium", "day": 11, "filename": "statement_extract.csv", "kind": "Bank Statement",
        "text": "date,description,debit\n2026-11-11,UPI to demo.billdesk@ybl,9000.00\n2026-11-11,UPI to demo.billdesk@ybl,9000.00\n"
                "note,Buyer called from 9000000202,\n",
    },
    {
        "case_number": "DEMO-2026-104", "title": "[DEMO DATA] Part-time job deposit scam",
        "description": "Complainant paid a refundable deposit for an online rating job and was then blocked. The email is attached.",
        "category": "financial_cybercrime", "severity": "medium", "day": 15, "filename": "job_offer.eml", "kind": "Email Header / EML",
        "text": "From: HR Team <hr@demo-jobs.example>\nSubject: Part time work, earn Rs 3,000 daily\nContent-Type: text/plain; charset=utf-8\n\n"
                "Pay the refundable deposit of Rs 1,500 to demo.hrteam@okaxis and send the screenshot on WhatsApp to 090000 00202.\n",
    },
]


async def seed_linked_cases(db: AsyncSession, investigator: User) -> None:
    """Adds the demo cases that do not exist yet. The caller commits."""
    existing = set((await db.execute(select(Case.case_number))).scalars())
    for demo in DEMO_CASES:
        if demo["case_number"] in existing:
            continue
        created = datetime(2026, 11, demo["day"], 10, 0, tzinfo=timezone.utc)
        case = Case(
            case_number=demo["case_number"], title=demo["title"], description=demo["description"], category=demo["category"],
            severity=demo["severity"], portal_type="cyber_defense", lifecycle_stage="evidence", investigation_status="Under Investigation",
            assigned_investigator=investigator.full_name, assigned_investigator_id=investigator.id,
            assigned_investigator_name=investigator.full_name, assigned_investigator_badge=investigator.badge_number,
            acknowledgement_status="acknowledged", acknowledged_at=created, assigned_at=created,
            created_by_id=investigator.id, created_at=created, updated_at=created,
        )
        db.add(case)
        await db.flush()

        data = demo["text"].encode("utf-8")
        if storage_service.is_configured():
            stored = storage_service.upload_bytes_sync(data, f"cases/{case.id}/{demo['filename']}", "text/plain")
        else:
            path = Path(settings.UPLOAD_DIR) / "cases" / case.id / demo["filename"]
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            stored = str(path)
        item = CaseFile(
            case_id=case.id, filename=demo["filename"], file_path=stored, file_size_bytes=len(data),
            file_hash_sha256=hashlib.sha256(data).hexdigest(), mime_type="text/plain", category=demo["kind"],
            description="Invented demo evidence", uploaded_by_id=investigator.id, uploaded_by_name=investigator.full_name,
            uploaded_by_role=investigator.role, created_at=created,
        )
        db.add(item)
        await db.flush()
        await store_file_entities(db, case.id, demo["filename"], data, "case_file", item.id)
