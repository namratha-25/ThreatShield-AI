"""
Adds "[DEMO DATA]" to seeded text that has no label yet.

Runs after seeding, so new and older databases end up the same. Only the exact text written by the
seeder is changed: records made by users stay as they are, and labelled text no longer matches.
"""
import json
from typing import List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.case import Case
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.conversation import CaseMessage
from backend.app.models.firewall import FirewallRule
from backend.app.models.internal_message import InternalConversation, InternalMessage
from backend.app.services.demo_complaint import LABEL

_LSB_DONE = "Forensic confirmation of LSB steganography completed. C2 drop IP 198.51.100.24 isolated."
_NOTICE_SENT = "Section 91 CrPC notice signed and dispatched to Axis Bank compliance."

SEEDED_TEXT = [
    (FirewallRule, "rule_name", [
        "Block Ingress Brute-Force Botnet", "Block Known Tor Exit Node",
        "Block Cobalt Strike C2 Domain", "Block Ransomware Staging Host",
    ]),
    (CaseMessage, "message", [
        "Perimeter DNS telemetry shows 14 employees reached login-sso-verify.org before WAF block was applied.",
        "[SUPERVISOR DIRECTIVE] Mandate credential rotation for all 14 targeted employee identities immediately.",
    ]),
    (InternalConversation, "title", [
        "Tactical Consultation: Operation Apex Phish (CAS-2026-7820)",
        "Direct: Lead Investigator Alex Mercer & Supervisor Vikram Rathore",
    ]),
    (InternalConversation, "last_message_preview", [_LSB_DONE, _NOTICE_SENT]),
    (InternalMessage, "message", [_LSB_DONE, _NOTICE_SENT]),
]

# Titles inside the JSON lists of the demo case CAS-2026-7820
CASE_ITEMS = {
    "leads": ["UPI Ingress Node Analysis", "Steganographic Carrier Ingestion"],
    "findings": ["Confirmed Covert LSB Payload in Seized Offer Letter", "Appended EOF Payload on Payment Receipt QR"],
    "checklist_tasks": [
        "Submit formal Section 91 CrPC notice to Axis Bank for VPA lien",
        "Execute WHOIS & ASN registrar lookup for apex-clearance.net",
        "Extract and verify SHA-256 hash manifest from victim mobile device",
        "Synthesize 15-section judicial prosecution dossier for court filing",
    ],
}

# Reference -> how the seeded description starts
COMPLAINTS = {
    "CMP-2026-4491": "I was contacted via WhatsApp offering a Senior Security Consultant role at Apex Financial Tech. ",
    "CMP-2026-5120": "Received an urgent SMS claiming my electricity will be cut off tonight at 9:30 PM ",
}


def _label_titles(text: Optional[str], titles: List[str]) -> Tuple[str, int]:
    items = json.loads(text or "[]")
    found = [item for item in items if item.get("title") in titles]
    for item in found:
        item["title"] = LABEL + item["title"]
    return json.dumps(items), len(found)


async def label_seeded_items(db: AsyncSession) -> int:
    """Returns how many items were labelled. Does not commit."""
    await db.flush()
    changed = 0
    for model, field, texts in SEEDED_TEXT:
        for row in (await db.execute(select(model).where(getattr(model, field).in_(texts)))).scalars():
            setattr(row, field, LABEL + getattr(row, field))
            changed += 1

    case = (await db.execute(select(Case).where(Case.case_number == "CAS-2026-7820"))).scalar_one_or_none()
    if case:
        for field, titles in CASE_ITEMS.items():
            text, count = _label_titles(getattr(case, field), titles)
            if count:
                setattr(case, field, text)
                changed += count

    for complaint in (await db.execute(select(CitizenComplaint).where(CitizenComplaint.reference_id.in_(COMPLAINTS)))).scalars():
        if complaint.description.startswith(COMPLAINTS[complaint.reference_id]):
            complaint.description = LABEL + complaint.description
            changed += 1
        text, count = _label_titles(complaint.citizen_notifications, ["Complaint Logged"])
        if count:
            complaint.citizen_notifications = text
            changed += count
    return changed
