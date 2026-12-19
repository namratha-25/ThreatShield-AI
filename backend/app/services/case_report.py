"""The facts at the front of every case report PDF. Read from the database when it is exported."""
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.case import Case
from backend.app.models.case_file import CaseFile
from backend.app.models.forensics import EvidenceItem
from backend.app.services.entity_service import get_case_entities
from backend.app.services.link_analysis import find_linked_cases


def _when(value) -> str:
    return value.strftime("%Y-%m-%d %H:%M UTC") if value else "Unknown"


async def collect_case_records(db: AsyncSession, case: Case) -> dict:
    files = (await db.execute(select(CaseFile).where(CaseFile.case_id == case.id).order_by(CaseFile.created_at))).scalars().all()
    items = (await db.execute(select(EvidenceItem).where(EvidenceItem.case_id == case.id).order_by(EvidenceItem.uploaded_at))).scalars().all()
    return {
        "exported_at": _when(datetime.now(timezone.utc)),
        "details": {
            "Case number": case.case_number,
            "Title": case.title,
            "Category": (case.category or "").replace("_", " "),
            "Severity": case.severity,
            "Investigation status": case.investigation_status,
            "Assigned investigator": case.assigned_investigator_name or case.assigned_investigator or "Not assigned",
            "Linked complaint": case.complaint_reference_id or "None",
            "Primary suspect": case.primary_suspect or "Not identified",
            "Registered": _when(case.created_at),
            "Description": case.description or "None",
        },
        "evidence": [
            {"name": f.filename, "kind": f.category, "size": f.file_size_bytes, "sha256": f.file_hash_sha256,
             "added": _when(f.created_at), "added_by": f.uploaded_by_name} for f in files
        ] + [
            {"name": e.filename, "kind": (e.media_category or "").replace("_", " "), "size": e.file_size_bytes, "sha256": e.file_hash_sha256,
             "added": _when(e.uploaded_at), "added_by": e.collector_name} for e in items
        ],
        "entities": (await get_case_entities(db, case))["entities"],
        "links": await find_linked_cases(db, case),
    }
