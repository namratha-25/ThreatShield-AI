"""What is recorded for a forensic investigation, for both the PDF and the portal. Nothing is filled in."""
import json
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.case import Case
from backend.app.models.forensics import ChainOfCustody, EvidenceItem, ForensicInvestigation
from backend.app.services.evidence_integrity import check_stored_file

EXIF_TAGS = ("Make", "Model", "DateTimeOriginal", "DateTime", "Software")


def _load(value: Optional[str], default: Any) -> Any:
    try:
        loaded = json.loads(value or "")
    except ValueError:
        return default
    return loaded if isinstance(loaded, type(default)) else default


def _evidence(item: EvidenceItem) -> Dict[str, Any]:
    meta = _load(item.metadata_json, {})
    gps = meta.get("gps") or {}
    exif = meta.get("exif") or {}
    metadata = {tag: exif[tag] for tag in EXIF_TAGS if exif.get(tag)}
    if gps.get("latitude") is not None and gps.get("longitude") is not None:
        metadata["GPS"] = f"{gps['latitude']:.6f}, {gps['longitude']:.6f}"
    return {
        "id": item.id,
        "filename": item.filename,
        "file_size_bytes": item.file_size_bytes,
        "mime_type": item.mime_type,
        "entropy_score": item.entropy_score,
        "file_hash_sha256": item.file_hash_sha256,
        "uploaded_at": item.uploaded_at.isoformat() if item.uploaded_at else None,
        "is_demo": bool(item.is_demo),
        "metadata": metadata,
        "integrity": check_stored_file(item.file_path, item.file_hash_sha256),
    }


async def build_forensic_report(
    db: AsyncSession, case: Case, inv: Optional[ForensicInvestigation], generated_by: str
) -> Dict[str, Any]:
    items = (await db.execute(
        select(EvidenceItem).where(EvidenceItem.case_id == case.id).order_by(EvidenceItem.uploaded_at)
    )).scalars().all()
    custody = (await db.execute(
        select(ChainOfCustody).where(ChainOfCustody.evidence_id.in_([i.id for i in items])).order_by(ChainOfCustody.timestamp)
    )).scalars().all()

    now = datetime.now(timezone.utc)
    evidence = [_evidence(i) for i in items]
    names = {i.id: i.filename for i in items}
    chain = [{**c.to_dict(), "filename": names[c.evidence_id]} for c in custody]
    matched = sum(e["integrity"]["passed"] for e in evidence)
    intake = _load(inv.stage_1_intake_json, {}) if inv else {}
    plan = _load(inv.stage_2_plan_json, {}) if inv else {}
    source_id = inv.id if inv else case.id

    return {
        "report_id": f"DF-REP-{now:%Y%m%d}-{source_id[:8].upper()}",
        "generated_at": now.isoformat(),
        "generated_by": generated_by,
        "case_number": case.case_number,
        "details": {
            "Case number": case.case_number,
            "Title": inv.title if inv else case.title,
            "Case type": inv.case_type if inv else None,
            "Priority": inv.priority if inv else case.severity,
            "Status": ("Closed" if inv.is_closed else "Open") if inv else case.status,
            "Closure reason": inv.closure_reason if inv else None,
            "Assigned investigator": inv.investigator_name if inv else case.assigned_investigator_name,
            "Complaint reference": case.complaint_reference_id,
            "Complainant": intake.get("complainant"),
            "Reporting source": intake.get("reporting_source"),
            "Incident date": intake.get("incident_date") or intake.get("date_incident"),
            "Reported loss": intake.get("reported_loss") or intake.get("financial_loss"),
        },
        "allegation": inv.allegation if inv else case.description,
        "objectives": plan.get("objectives") or intake.get("objectives") or [],
        "checklist": plan.get("checklist") or [],
        "evidence": evidence,
        "integrity": {"checked_at": now.isoformat(), "total": len(evidence), "matched": matched, "failed": len(evidence) - matched},
        "examinations": _load(inv.stage_5_examinations_json, []) if inv else [],
        # What the examiner saved, then the events the application recorded itself
        "timeline": (_load(inv.stage_6_timeline_json, []) if inv else []) + [
            {"time": f"{c['timestamp'][:19].replace('T', ' ')} UTC", "source": "Custody record", "event": f"{c['action']}: {c['filename']} ({c['performed_by_name']})"}
            for c in chain
        ],
        "hypotheses": _load(inv.stage_7_hypotheses_json, []) if inv else [],
        "findings": _load(inv.stage_8_findings_json, {}) if inv else {},
        "chain_of_custody": chain,
    }
