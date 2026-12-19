"""
Case reports, built only from what is stored for the case.

collect_case_records reads the records, build_sections arranges them under the 13 or 15 report
headings. Nothing here may state something that is not in the records: what was not recorded is
shown as "No data recorded".

Some stored data is made up by the app itself, so the reports leave it out: the default content of
the 12 investigation stages, the AI plan and the reconnaissance results (both always simulated),
and the names that are only column defaults (the evidence collector and the assigning supervisor).
"""
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.case import REPORT_CONTENT_VERSION, Case
from backend.app.models.case_file import CaseFile
from backend.app.models.case_task import CaseTask
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.forensics import EvidenceItem
from backend.app.models.user import User
from backend.app.services.entity_service import get_case_entities
from backend.app.services.investigation_process_service import recorded_contradictions
from backend.app.services.link_analysis import NAMES, find_linked_cases

NO_DATA = "No data recorded"
# Put in the suspect field by complaint routing when the complaint names nobody
_PLACEHOLDER_SUSPECTS = {"Unidentified Syndicate", "Unidentified Suspect", "Digital Media Subject"}
_AUTOMATIC_NOTE = "Automated quarantine protocol applied to"


def _when(value) -> Optional[str]:
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return value
    return value.strftime("%Y-%m-%d %H:%M UTC") if value else None


def _load(value: Optional[str], default):
    try:
        loaded = json.loads(value or "null")
    except ValueError:
        return default
    return loaded if isinstance(loaded, type(default)) else default


def _without_empty(record: dict) -> dict:
    return {k: v for k, v in record.items() if v not in (None, "", [], {})}


def _status_change(entry: dict) -> dict:
    """Status changes and reassignments are stored in two different forms."""
    if entry.get("action"):
        return _without_empty({"time": _when(entry.get("timestamp")), "change": entry["action"], "by": entry.get("actor"),
                               "reason": entry.get("reason") or entry.get("details")})
    registered = entry.get("from_status") == "None"     # the stored name can be a default, not who did it
    return _without_empty({
        "time": _when(entry.get("timestamp")),
        "change": f"Case registered as {entry.get('to_status')}" if registered else f"{entry.get('from_status')} to {entry.get('to_status')}",
        "by": None if registered else entry.get("changed_by"),
        "reason": None if registered else entry.get("reason"),
    })


async def collect_case_records(db: AsyncSession, case: Case) -> dict:
    files = (await db.execute(select(CaseFile).where(CaseFile.case_id == case.id).order_by(CaseFile.created_at))).scalars().all()
    items = (await db.execute(
        select(EvidenceItem, User.full_name).outerjoin(User, User.id == EvidenceItem.uploaded_by_id)
        .where(EvidenceItem.case_id == case.id).order_by(EvidenceItem.uploaded_at)
    )).all()
    tasks = (await db.execute(select(CaseTask).where(CaseTask.case_id == case.id).order_by(CaseTask.created_at))).scalars().all()
    complaint = (await db.execute(
        select(CitizenComplaint).where(CitizenComplaint.reference_id == case.complaint_reference_id)
    )).scalar_one_or_none() if case.complaint_reference_id else None
    supervisor = (await db.execute(
        select(User.full_name).where(User.id == case.assigned_by_id, User.role.in_(["supervisor", "admin"]))
    )).scalar_one_or_none() if case.assigned_by_id else None

    checklist = _load(case.checklist_tasks, [])
    done = [t for t in checklist if t.get("status") == "Completed" or t.get("completed") is True]
    return {
        "exported_at": _when(datetime.now(timezone.utc)),
        "details": {
            "Case number": case.case_number,
            "Title": case.title,
            "Category": (case.category or "").replace("_", " "),
            "Severity": case.severity,
            "Investigation status": case.investigation_status,
            "Assigned investigator": case.assigned_investigator_name or case.assigned_investigator,
            "Linked complaint": case.complaint_reference_id,
            "Primary suspect": case.primary_suspect if case.primary_suspect not in _PLACEHOLDER_SUSPECTS else None,
            "Registered": _when(case.created_at),
            "Description": case.description,
        },
        "evidence": [
            {"name": f.filename, "kind": f.category, "size": f.file_size_bytes, "sha256": f.file_hash_sha256,
             "added": _when(f.created_at), "added_by": f.uploaded_by_name, "demo": False} for f in files
        ] + [
            {"name": e.filename, "kind": (e.media_category or "").replace("_", " "), "size": e.file_size_bytes, "sha256": e.file_hash_sha256,
             "added": _when(e.uploaded_at), "added_by": uploader, "demo": bool(e.is_demo)} for e, uploader in items
        ],
        "entities": (await get_case_entities(db, case))["entities"],
        "links": await find_linked_cases(db, case),
        "supervisor": supervisor,
        "affected_assets": case.affected_assets,
        "suspect_identifiers": _without_empty(_load(case.suspect_identifiers, {})),
        "complaint": _without_empty({
            "reported": _when(complaint.created_at),
            "incident_type": complaint.incident_type,
            "incident_date": complaint.incident_date,
            "discovery_date": complaint.discovery_date,
            "reported_loss": f"Rs {complaint.financial_loss_amount:,.2f}" if complaint.financial_loss_amount else None,
            "payment_mode": complaint.payment_mode,
            "transaction_id": complaint.transaction_id,
            "bank": complaint.bank_name,
        }) if complaint else {},
        "findings": [_without_empty({
            "title": f.get("title"), "details": f.get("details"), "evidence": f.get("evidence_reference"), "severity": f.get("severity"),
            "by": f.get("investigator_name"), "time": _when(f.get("recorded_at")),
        }) for f in _load(case.findings, [])],
        "leads": [_without_empty({k: lead.get(k) for k in ("title", "details", "status", "assigned_to")}) for lead in _load(case.leads, [])],
        "recommendations": _load(case.recommendations, []),
        "contradictions": recorded_contradictions(_load(case.investigation_process_stages, {}).get("stage_7") or {}),
        "status_history": [_status_change(h) for h in _load(case.status_history, [])],
        "actions": [_without_empty({
            "action": (a.get("action_type") or "").replace("_", " "), "target": a.get("target"), "by": a.get("investigator_name"),
            "time": _when(a.get("timestamp")), "result": "Simulated in ThreatShield-AI, not applied to a real system",
            "notes": None if (a.get("notes") or "").startswith(_AUTOMATIC_NOTE) else a.get("notes"),
        }) for a in _load(case.containment_history, [])],
        "checklist": f"{len(done)} of {len(checklist)} tasks completed" if checklist else None,
        "completed_tasks": [_without_empty({
            "task": t.get("title"), "by": t.get("completed_by"), "time": _when(t.get("completed_at")), "notes": t.get("notes"),
        }) for t in done] + [_without_empty({
            "task": t.title, "assigned_to": t.assigned_to_name, "time": _when(t.completed_at), "notes": t.completion_notes,
        }) for t in tasks if t.status == "Completed"],
        "open_tasks": [t.get("title") for t in checklist if t not in done] + [t.title for t in tasks if t.status not in ("Completed", "Cancelled")],
    }


def _timeline(records: dict) -> List[str]:
    events = [(h.get("time"), h["change"]) for h in records["status_history"]]
    if not any(text.startswith("Case registered") for _, text in events):
        events.append((records["details"]["Registered"], "Case registered"))
    events.append((records["complaint"].get("reported"), f"Citizen complaint {records['details']['Linked complaint']} submitted"))
    events += [(e["added"], f"Evidence added: {e['name']}") for e in records["evidence"]]
    events += [(f.get("time"), f"Finding recorded: {f.get('title')}") for f in records["findings"]]
    events += [(a.get("time"), f"Simulated action: {a.get('action')} on {a.get('target')}") for a in records["actions"]]
    return [f"{time}: {text}" for time, text in sorted((e for e in events if e[0]), key=lambda e: e[0])]


def _review_details(report: dict) -> dict:
    return {
        "review_status": report.get("review_status") or NO_DATA,
        "submitted_by": report.get("submitted_by") or NO_DATA,
        "submitted_at": _when(report.get("submitted_at")) or NO_DATA,
        "reviewed_by": report.get("reviewed_by") or NO_DATA,
        "reviewed_at": _when(report.get("reviewed_at")) or NO_DATA,
        "supervisor_notes": report.get("supervisor_notes") or NO_DATA,
    }


def update_review_section(report: dict) -> None:
    """Copies a later review into the last section, which both report formats use for it."""
    if report.get("content_version") == REPORT_CONTENT_VERSION:
        report["sections"][-1]["content"].update(_review_details(report))


def _section(number: int, title: str, content: Optional[Dict[str, Any]]) -> dict:
    filled = {k: NO_DATA if v in (None, "", [], {}) else v for k, v in (content or {}).items()}
    if all(v == NO_DATA for v in filled.values()):
        filled = NO_DATA
    return {"section_number": number, "title": f"{number}. {title}", "content": filled}


def build_sections(report: dict, records: dict) -> List[dict]:
    """The sections of a 13_section or 15_section report. None: the app records nothing for that heading."""
    details = records["details"]
    complaint = records["complaint"]
    evidence = [{"name": e["name"], "type": e["kind"], "sha256": e["sha256"], "added": e["added"], "added_by": e["added_by"],
                 **({"note": "Demo data"} if e["demo"] else {})} for e in records["evidence"]]
    linked = [{"case_number": c["case_number"], "title": c["title"], "shared": ", ".join(c["shared_indicators"])}
              for c in records["links"]["correlated_cases"]]
    summary = {
        "evidence_items": len(evidence),
        "recorded_findings": len(records["findings"]),
        "linked_cases": len(linked),
        "checklist": records["checklist"],
    }
    background = {
        "description": details["Description"],
        "affected_assets": records["affected_assets"],
        "registered": details["Registered"],
        "linked_complaint": details["Linked complaint"],
        "complaint_details": complaint,
    }
    indicators = {
        "primary_suspect": details["Primary suspect"],
        "suspect_identifiers": records["suspect_identifiers"],
        "extracted_entities": [f"{NAMES[e['type']]}: {e['value']}" for e in records["entities"]],
    }
    closed = details["Investigation status"] in ("Completed", "Investigation Completed", "Closed")
    conclusion = {"final_status": details["Investigation status"], "last_change": records["status_history"][-1:]} if closed else None
    review = {
        "prepared_by": report["investigator_name"],
        "prepared_at": _when(report["generated_at"]),
        "supervisor": records["supervisor"],
        **_review_details(report),
    }

    if report["format"] == "13_section":
        parts = [
            ("Cover Page and Case Details", {
                "report_id": report["report_id"],
                "case_number": details["Case number"],
                "case_title": details["Title"],
                "linked_complaint_id": details["Linked complaint"] or "Not Linked",
                "category": details["Category"],
                "priority": details["Severity"],
                "investigation_status": details["Investigation status"],
                "assigned_investigator": details["Assigned investigator"],
                "date_reported": details["Registered"],
                "date_generated": _when(report["generated_at"]),
            }),
            ("Executive Summary", summary),
            ("Incident Background", background),
            ("Scope and Authorization", None),
            ("Investigation Methodology", {"completed_tasks": records["completed_tasks"]}),
            ("Tools and Techniques Used", None),
            ("Technical Findings", {"recorded_findings": records["findings"], "leads": records["leads"], **indicators}),
            ("Evidence and Timeline Correlation", {"evidence": evidence, "timeline": _timeline(records), "status_history": records["status_history"]}),
            ("AI-Assisted Analysis", None),
            ("Risk and Impact Assessment", {"recorded_severity": details["Severity"], "reported_loss": complaint.get("reported_loss")}),
            ("Response and Recommendations", {"actions": records["actions"], "recommendations": records["recommendations"]}),
            ("Conclusion", conclusion),
            ("Appendices", {"linked_cases": linked, **review}),
        ]
    else:
        parts = [
            ("Executive Summary", {
                "case_number": details["Case number"],
                "case_title": details["Title"],
                "category": details["Category"],
                "priority": details["Severity"],
                "investigation_status": details["Investigation status"],
                "assigned_investigator": details["Assigned investigator"],
                **summary,
            }),
            ("Case Background", background),
            ("Objectives and Scope", None),
            ("Evidence Received", {"evidence": evidence}),
            ("Investigation Methodology", {"completed_tasks": records["completed_tasks"]}),
            ("Investigation Findings", {"recorded_findings": records["findings"], "leads": records["leads"]}),
            ("Evidence and Indicator Analysis", {**indicators, "linked_cases": linked}),
            ("Incident Timeline", {"timeline": _timeline(records)}),
            ("Attack Path and Technical Analysis", None),
            ("Contradictions and Limitations", {"contradictions": records["contradictions"]}),
            ("Actions Taken", {"actions": records["actions"], "status_history": records["status_history"]}),
            ("Outstanding Investigation", {"open_tasks": records["open_tasks"]}),
            ("Conclusion", conclusion),
            ("Recommendations", {"recommendations": records["recommendations"]}),
            ("Investigator Declaration and Review", review),
        ]
    return [_section(number, title, content) for number, (title, content) in enumerate(parts, 1)]
