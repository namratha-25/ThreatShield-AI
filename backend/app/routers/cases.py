import asyncio
import os
import base64
from typing import Dict, Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, or_

from backend.app.database import get_db
from backend.app.models.case import Case
from backend.app.models.user import User
from backend.app.core.dependencies import require_role
from backend.app.services.case_report import collect_case_records
from backend.app.services.case_service import CaseService
from backend.app.services.entity_service import get_case_entities


router = APIRouter(prefix="/cases", tags=["Cybercrime Cases & Investigation Workbench"])

investigator_guard = require_role(["cyber_defense", "soc_analyst", "supervisor", "digital_forensics", "admin"])
supervisor_guard = require_role(["supervisor", "admin"])


class CaseCreateRequest(BaseModel):
    title: str = Field(max_length=300)
    description: str = Field(max_length=20000)
    portal_type: str = "cyber_defense"
    severity: str = "medium"
    category: str = "financial_cybercrime"
    affected_assets: Optional[str] = None
    primary_suspect: Optional[str] = None
    suspect_identifiers: Optional[Dict[str, Any]] = None
    complaint_reference_id: Optional[str] = None
    assigned_investigator: Optional[str] = "Chief Investigator Alex Mercer"
    assigned_investigator_id: Optional[str] = None
    assigned_investigator_name: Optional[str] = "Chief Investigator Alex Mercer"
    assigned_by_id: Optional[str] = None
    assigned_by_name: Optional[str] = None
    due_date: Optional[str] = None
    initial_status: Optional[str] = "New"

    @field_validator("title", "description")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("must not be blank")
        return value


class CaseStageUpdateRequest(BaseModel):
    lifecycle_stage: str
    notes: Optional[str] = None


class CaseFindingRequest(BaseModel):
    title: str
    evidence_reference: str
    details: str
    severity: str = "high"


class AIAssistantRequest(BaseModel):
    prompt: str


class CaseContainmentRequest(BaseModel):
    action_type: str  # isolate_endpoint, block_ip, disable_account, revoke_session
    target: str
    notes: Optional[str] = None


@router.get("/metrics/summary")
async def get_case_metrics_summary(
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Computes true database case metrics, counts, and triage stats.
    Strictly calculates numbers from live database rows — zero when zero, never fabricated.
    Distinguishes assigned vs unassigned, and breaks down by actual investigation stage.
    """
    import json
    stmt = select(Case)
    res = await db.execute(stmt)
    all_cases = res.scalars().all()

    total_cases = len(all_cases)
    new_count = 0
    acknowledged_count = 0
    under_investigation_count = 0
    awaiting_info_count = 0
    under_review_count = 0
    completed_count = 0
    closed_count = 0
    unassigned_count = 0
    my_assigned_count = 0
    overdue_tasks_count = 0

    for c in all_cases:
        inv_stat = (c.investigation_status or "New").strip()
        stat = (c.status or "active").strip().lower()

        if inv_stat in ["Completed"]:
            completed_count += 1
        elif stat == "closed" or inv_stat in ["Closed", "Archived"]:
            closed_count += 1
        elif inv_stat in ["Submitted for Supervisory Review", "Under Review"]:
            under_review_count += 1
        elif inv_stat in ["Awaiting External Information", "Pending Evidence", "Awaiting Info"]:
            awaiting_info_count += 1
        elif inv_stat in ["Under Investigation", "Investigation in Progress", "In Progress"]:
            under_investigation_count += 1
        elif inv_stat in ["Acknowledged"] or (c.acknowledgement_status and c.acknowledgement_status.lower() == "acknowledged"):
            acknowledged_count += 1
        else:
            new_count += 1

        # Check unassigned
        if not c.assigned_investigator_id and not c.assigned_investigator_badge and (not c.assigned_investigator or c.assigned_investigator.lower() in ["unassigned", "none", ""]):
            unassigned_count += 1

        # Check current user's assignment
        is_my_case = False
        if current_user.badge_number and c.assigned_investigator_badge == current_user.badge_number:
            is_my_case = True
        elif c.assigned_investigator_id == current_user.id:
            is_my_case = True
        elif c.assigned_investigator_name == current_user.full_name or c.assigned_investigator == current_user.full_name:
            is_my_case = True

        if is_my_case and stat != "closed":
            my_assigned_count += 1

        # Check overdue tasks
        tasks = []
        if c.checklist_tasks:
            try:
                tasks = json.loads(c.checklist_tasks)
            except Exception:
                tasks = []
        for t in tasks:
            if not t.get("completed", False) and t.get("is_overdue", False):
                overdue_tasks_count += 1

    return {
        "total_cases": total_cases,
        "new": new_count,
        "acknowledged": acknowledged_count,
        "under_investigation": under_investigation_count,
        "awaiting_info": awaiting_info_count,
        "under_review": under_review_count,
        "completed": completed_count,
        "closed": closed_count,
        "unassigned": unassigned_count,
        "my_assigned": my_assigned_count,
        "overdue_tasks": overdue_tasks_count
    }


@router.get("")
async def list_cases(
    portal_type: Optional[str] = None,
    lifecycle_stage: Optional[str] = None,
    category: Optional[str] = None,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Lists all active and historical cases with optional filtering."""
    stmt = select(Case).order_by(desc(Case.created_at))
    if portal_type:
        stmt = stmt.where(Case.portal_type == portal_type)
    if lifecycle_stage:
        stmt = stmt.where(Case.lifecycle_stage == lifecycle_stage)
    if category:
        stmt = stmt.where(Case.category == category)

    res = await db.execute(stmt)
    cases = res.scalars().all()
    return {
        "cases": [c.to_dict() for c in cases],
        "total": len(cases)
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_new_case(
    payload: CaseCreateRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Creates a new investigated cybercrime case initialized at 'reported' stage with supervisor assignment."""
    assigned_by_name = payload.assigned_by_name or current_user.full_name
    assigned_by_id = payload.assigned_by_id or current_user.id
    new_case = await CaseService.create_case(
        db=db,
        title=payload.title,
        description=payload.description,
        created_by_id=current_user.id,
        portal_type=payload.portal_type,
        severity=payload.severity,
        category=payload.category,
        affected_assets=payload.affected_assets,
        primary_suspect=payload.primary_suspect,
        suspect_identifiers=payload.suspect_identifiers,
        complaint_reference_id=payload.complaint_reference_id,
        assigned_investigator=payload.assigned_investigator or payload.assigned_investigator_name or "Chief Investigator Alex Mercer",
        assigned_investigator_id=payload.assigned_investigator_id,
        assigned_investigator_name=payload.assigned_investigator_name or payload.assigned_investigator or "Chief Investigator Alex Mercer",
        assigned_by_id=assigned_by_id,
        assigned_by_name=assigned_by_name,
        due_date=payload.due_date,
        initial_status=payload.initial_status or "New"
    )
    return {
        "success": True,
        "message": f"Case {new_case.case_number} registered successfully.",
        "case": new_case.to_dict()
    }


@router.get("/{case_id}")
async def get_case_details(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Retrieves full case details by UUID or Case Number."""
    case = await CaseService.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail=f"Case '{case_id}' not found.")
    return case.to_dict()


@router.get("/{case_id}/entities")
async def list_case_entities(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Phone numbers, UPI IDs and links found in the case text and its evidence files, with their sources."""
    case = await CaseService.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return await get_case_entities(db, case)


@router.patch("/{case_id}/stage")
async def update_case_stage(
    case_id: str,
    payload: CaseStageUpdateRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Transitions case to a new lifecycle stage (e.g. analysis -> leads -> correlation)."""
    valid_stages = CaseService.LIFECYCLE_STAGES
    if payload.lifecycle_stage.lower() not in valid_stages:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid stage '{payload.lifecycle_stage}'. Allowed stages: {valid_stages}"
        )

    updated_case = await CaseService.update_stage(
        db=db,
        case_id=case_id,
        new_stage=payload.lifecycle_stage.lower(),
        investigator_name=current_user.full_name,
        notes=payload.notes
    )
    if not updated_case:
        raise HTTPException(status_code=404, detail="Case not found.")

    return {
        "success": True,
        "message": f"Case stage updated to '{updated_case.lifecycle_stage.upper()}'.",
        "case": updated_case.to_dict()
    }


@router.post("/{case_id}/findings")
async def add_case_finding(
    case_id: str,
    payload: CaseFindingRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Records a confirmed finding linked to specific seized evidence."""
    updated_case = await CaseService.add_finding(
        db=db,
        case_id=case_id,
        title=payload.title,
        evidence_reference=payload.evidence_reference,
        details=payload.details,
        severity=payload.severity,
        investigator_name=current_user.full_name
    )
    if not updated_case:
        raise HTTPException(status_code=404, detail="Case not found.")

    return {
        "success": True,
        "message": "Finding successfully recorded.",
        "case": updated_case.to_dict()
    }


@router.post("/{case_id}/ai-assistant")
async def query_investigation_assistant(
    case_id: str,
    payload: AIAssistantRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Context-Aware AI Detective Assistant grounded in real evidence items,
    SHA-256 hashes, suspect VPAs, and findings.
    """
    result = await CaseService.ask_investigation_assistant(
        db=db,
        case_id=case_id,
        user_prompt=payload.prompt,
        investigator_name=current_user.full_name
    )
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


@router.get("/{case_id}/timeline")
async def get_case_timeline(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Aggregates a complete chronological timeline of events, evidence intake, and audit notes."""
    events = await CaseService.get_case_timeline(db, case_id)
    return {
        "case_id": case_id,
        "events": events,
        "total_events": len(events)
    }


@router.get("/{case_id}/narrative")
async def get_case_narrative(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Synthesizes the timeline, findings, and evidence into an executive investigation narrative."""
    narrative = await CaseService.generate_case_narrative(db, case_id)
    if "error" in narrative:
        raise HTTPException(status_code=404, detail=narrative["error"])
    return narrative


@router.post("/{case_id}/containment/simulate")
async def execute_case_containment_simulation(
    case_id: str,
    payload: CaseContainmentRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Simulates an active containment action against a target IOC with audit logging."""
    updated_case = await CaseService.record_containment_action(
        db=db,
        case_id=case_id,
        action_type=payload.action_type,
        target=payload.target,
        investigator_name=current_user.full_name,
        notes=payload.notes
    )
    if not updated_case:
        raise HTTPException(status_code=404, detail="Case not found.")

    return {
        "success": True,
        "simulated": True,
        "action_type": payload.action_type,
        "target": payload.target,
        "status": "SIMULATED_SUCCESS",
        "message": f"Containment action '{payload.action_type.upper()}' simulated against target '{payload.target}'. Audit record created.",
        "case": updated_case.to_dict()
    }


# =========================================================================
# CYBER DEFENSE INVESTIGATION WORKSPACE ENDPOINTS
# =========================================================================

class CaseStatusUpdateRequest(BaseModel):
    status: str  # 'New', 'Under Investigation', 'Pending Evidence', 'Investigation Completed', 'Closed'
    reason: str


class CaseChecklistTaskUpdateRequest(BaseModel):
    status: str  # 'Pending', 'In Progress', 'Completed'
    notes: Optional[str] = None


class AIRecommendationDecisionRequest(BaseModel):
    decision: str  # 'accept', 'reject', 'verify'
    notes: Optional[str] = ""


class ReconExecutionRequest(BaseModel):
    target: str
    command: str
    notes: Optional[str] = ""
    scope_confirmed: bool = True


class GenerateReportRequest(BaseModel):
    custom_notes: Optional[str] = None
    format: Optional[str] = "13_section"


@router.patch("/{case_id}/status")
async def update_case_investigation_status(
    case_id: str,
    payload: CaseStatusUpdateRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Updates the investigation status, logging mandatory reason and preserving audit history."""
    try:
        updated_case = await CaseService.update_investigation_status(
            db=db,
            case_id=case_id,
            new_status=payload.status,
            reason=payload.reason,
            changed_by=current_user.full_name
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    if not updated_case:
        raise HTTPException(status_code=404, detail="Case not found.")

    return {
        "success": True,
        "message": f"Case investigation status updated to '{payload.status}'.",
        "case": updated_case.to_dict()
    }


@router.patch("/{case_id}/checklist/{task_id}")
async def update_case_checklist_task(
    case_id: str,
    task_id: str,
    payload: CaseChecklistTaskUpdateRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Updates a checklist task status ('Pending', 'In Progress', 'Completed') with investigator attribution."""
    try:
        updated_case = await CaseService.update_checklist_task(
            db=db,
            case_id=case_id,
            task_id=task_id,
            new_status=payload.status,
            investigator_name=current_user.full_name,
            notes=payload.notes
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    if not updated_case:
        raise HTTPException(status_code=404, detail="Case not found.")

    return {
        "success": True,
        "message": f"Task '{task_id}' updated to '{payload.status}'.",
        "case": updated_case.to_dict()
    }


@router.post("/{case_id}/ai-plan")
async def generate_ai_investigation_plan(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Generates structured AI-assisted findings and recommendations across 5 core categories."""
    plan = await CaseService.generate_ai_investigation_plan(
        db=db,
        case_id=case_id,
        investigator_name=current_user.full_name
    )
    if "error" in plan:
        raise HTTPException(status_code=404, detail=plan["error"])
    return plan


@router.patch("/{case_id}/ai-recommendations/{rec_id}/decision")
async def record_ai_recommendation_decision(
    case_id: str,
    rec_id: str,
    payload: AIRecommendationDecisionRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Records investigator decision ('accept', 'reject', 'verify') for an AI recommendation."""
    updated_case = await CaseService.record_ai_recommendation_decision(
        db=db,
        case_id=case_id,
        rec_id=rec_id,
        decision=payload.decision,
        notes=payload.notes or "",
        investigator_name=current_user.full_name
    )
    if not updated_case:
        raise HTTPException(status_code=404, detail="Case or recommendation not found.")

    return {
        "success": True,
        "message": f"Decision '{payload.decision}' recorded for recommendation '{rec_id}'.",
        "case": updated_case.to_dict()
    }


@router.post("/{case_id}/recon")
async def execute_reconnaissance_operation(
    case_id: str,
    payload: ReconExecutionRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Executes an authorized passive reconnaissance or enumeration operation and logs structured result."""
    result = await CaseService.record_recon_result(
        db=db,
        case_id=case_id,
        target=payload.target,
        command=payload.command,
        notes=payload.notes or "",
        investigator_name=current_user.full_name,
        scope_confirmed=payload.scope_confirmed
    )
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


@router.post("/{case_id}/report")
async def generate_case_investigation_report(
    case_id: str,
    payload: GenerateReportRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Synthesizes cyber incident investigation report populated from database records."""
    if payload.format == "15_section":
        report = await CaseService.generate_15_section_report(
            db=db,
            case_id=case_id,
            investigator_name=current_user.full_name,
            investigator_badge=getattr(current_user, "badge_number", "INV-001"),
            custom_notes=payload.custom_notes
        )
    else:
        report = await CaseService.generate_13_section_report(
            db=db,
            case_id=case_id,
            investigator_name=current_user.full_name,
            custom_notes=payload.custom_notes
        )
    if "error" in report:
        raise HTTPException(status_code=404, detail=report["error"])
    return report


@router.post("/{case_id}/report/formal-15")
async def generate_formal_15_section_report(
    case_id: str,
    payload: GenerateReportRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Synthesizes the official 15-section statutory cybercrime report for judicial filing."""
    report = await CaseService.generate_15_section_report(
        db=db,
        case_id=case_id,
        investigator_name=current_user.full_name,
        investigator_badge=getattr(current_user, "badge_number", "INV-001"),
        custom_notes=payload.custom_notes
    )
    if "error" in report:
        raise HTTPException(status_code=404, detail=report["error"])
    return report


@router.get("/{case_id}/reports/{report_id}/pdf")
async def download_case_report_pdf(
    case_id: str,
    report_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Generates and downloads an official standards-compliant PDF dossier."""
    from backend.app.services.pdf_service import PDFReportGenerator
    case = await CaseService.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    reports = await CaseService.get_case_reports(db, case_id)
    target_report = next((r for r in reports if r.get("report_id") == report_id), None)
    if not target_report and reports:
        target_report = reports[0]
    if not target_report:
        target_report = await CaseService.generate_15_section_report(
            db=db,
            case_id=case_id,
            investigator_name=current_user.full_name,
            investigator_badge=getattr(current_user, "badge_number", "INV-001")
        )

    records = await collect_case_records(db, case)
    pdf_bytes = await asyncio.to_thread(PDFReportGenerator.generate_pdf, target_report, records)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="ThreatShield_{case.case_number}_Dossier.pdf"'
        }
    )


class StageUpdateRequest(BaseModel):
    status: Optional[str] = None
    data: Optional[Dict[str, Any]] = None
    notes: Optional[str] = None


@router.get("/{case_id}/investigation-process")
async def get_investigation_process_stages(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Retrieves all 12 guided investigation stages for a case."""
    from backend.app.services.investigation_process_service import InvestigationProcessService
    result = await InvestigationProcessService.get_case_process(db, case_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


@router.patch("/{case_id}/investigation-process/{stage_key}")
async def update_investigation_process_stage(
    case_id: str,
    stage_key: str,
    payload: StageUpdateRequest,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Updates status or findings for a specific investigation stage."""
    from backend.app.services.investigation_process_service import InvestigationProcessService
    update_data = {}
    if payload.status:
        update_data["status"] = payload.status
    if payload.notes:
        update_data["investigator_notes"] = payload.notes
    if payload.data:
        update_data.update(payload.data)

    result = await InvestigationProcessService.update_stage(
        db=db,
        case_id=case_id,
        stage_key=stage_key,
        payload=update_data,
        actor_name=current_user.full_name
    )
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


@router.post("/{case_id}/usb/ingest", status_code=status.HTTP_201_CREATED)
async def ingest_usb_case_evidence(
    case_id: str,
    file: UploadFile = File(...),
    device_vendor: str = Form("SanDisk Ultra USB 3.0"),
    device_serial: str = Form("SD-USB-889102-SN"),
    filesystem: str = Form("FAT32"),
    volume_label: str = Form("SEC_EVIDENCE"),
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Forensically ingests a USB disk image or archive into the case vault and 12-stage process.
    Computes SHA-256 hash, parses files, and searches for IP/VPA/URL indicators.
    """
    from backend.app.services.investigation_process_service import InvestigationProcessService
    contents = await file.read()
    result = await InvestigationProcessService.ingest_usb_evidence(
        db=db,
        case_id=case_id,
        filename=file.filename or "usb_evidence.dd",
        file_bytes=contents,
        device_vendor=device_vendor,
        device_serial=device_serial,
        filesystem=filesystem,
        volume_label=volume_label,
        uploader_id=current_user.id,
        uploader_name=current_user.full_name
    )
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


class CaseReassignRequest(BaseModel):
    investigator_badge: str  # "INV-001", "INV-002", "INV-003"
    investigator_name: str
    reason: Optional[str] = "Workload distribution and subject-matter specialization"


@router.patch("/{case_id}/assign")
async def reassign_case_investigator(
    case_id: str,
    payload: CaseReassignRequest,
    current_user: User = Depends(supervisor_guard),
    db: AsyncSession = Depends(get_db)
):
    """Allows authorized supervisor to reassign a case to INV-001, INV-002, or INV-003."""
    import json
    from datetime import datetime, timezone
    case = await CaseService.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    old_inv = case.assigned_investigator_name or case.assigned_investigator
    case.assigned_investigator = payload.investigator_name
    case.assigned_investigator_name = payload.investigator_name
    case.assigned_investigator_badge = payload.investigator_badge
    case.assigned_by_id = current_user.id
    case.assigned_by_name = current_user.full_name
    case.acknowledgement_status = "pending"  # Needs re-acknowledgement
    case.investigation_status = "Newly Assigned"

    # Status History
    status_hist = json.loads(case.status_history or "[]")
    status_hist.append({
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "actor": current_user.full_name,
        "action": f"Reassigned case from {old_inv} to {payload.investigator_name} ({payload.investigator_badge})",
        "reason": payload.reason
    })
    case.status_history = json.dumps(status_hist)

    # Issue notification
    from backend.app.models.notification import Notification
    stmt_user = select(User).where(User.badge_number == payload.investigator_badge)
    res_user = await db.execute(stmt_user)
    target_user = res_user.scalars().first()

    if target_user:
        notif = Notification(
            user_id=target_user.id,
            case_id=case.id,
            case_number=case.case_number,
            title="Case Assigned to Your Docket",
            message=f"Supervisor {current_user.full_name} assigned Case {case.case_number} to you. Reason: {payload.reason}.",
            priority="high",
            notification_type="case_assignment"
        )
        db.add(notif)

    await db.commit()
    await db.refresh(case)
    return {
        "success": True,
        "message": f"Case reassigned to {payload.investigator_name} ({payload.investigator_badge}).",
        "case": case.to_dict()
    }


def determine_specialist_assignment(case: Case) -> Dict[str, str]:
    """
    Evaluates case signals to recommend the optimal investigator by specialization.
    Uses whole-word token matching and category prioritization.
    """
    import re
    text_corpus = f"{case.title or ''} {case.description or ''} {case.category or ''} {case.affected_assets or ''}".lower()
    tokens = set(re.findall(r'\b[a-z0-9_\-]+\b', text_corpus))

    # Priority 1: Financial fraud, UPI scams, banking syndicates & Telegram mules -> Alex Mercer
    financial_keywords = {"financial_fraud", "upi", "banking", "mule", "telegram", "vpa", "scam", "crypto", "refund", "investment"}
    if case.category in ("financial_fraud", "investment_scam", "upi_fraud") or any(k in tokens for k in financial_keywords):
        return {
            "name": "Chief Investigator Alex Mercer",
            "badge": "INV-001",
            "role": "cyber_defense",
            "specialization": "Financial Fraud, UPI Scams & Telegram Syndicates",
            "match_reason": "Financial fraud, fraudulent VPA & syndicate scam indicators matched"
        }

    # Priority 2: Physical hardware, memory dumps, steganography -> Dr. Elena Vance
    forensic_keywords = {"usb", "drive", "hardware", "disk", "memory", "dump", "steg", "steganography", "exif", "firmware", "pcap"}
    if case.category == "digital_forensics" or any(k in tokens for k in forensic_keywords):
        return {
            "name": "Senior Forensic Analyst Dr. Elena Vance",
            "badge": "FOR-001",
            "role": "digital_forensics",
            "specialization": "Digital Media Examination & Malware Steganography",
            "match_reason": "Physical media/forensic extraction keywords detected in docket"
        }

    # Priority 3: Network intrusions, DNS, DDoS, phishing domains -> Priya Sharma
    network_keywords = {"network", "dns", "ddos", "phishing", "domain", "ingress", "firewall", "spoofing"}
    if case.category in ("network_intrusion", "phishing", "ddos") or any(k in tokens for k in network_keywords):
        return {
            "name": "Cyber Detective Priya Sharma",
            "badge": "INV-002",
            "role": "cyber_defense",
            "specialization": "Network Intrusion & Phishing Analysis",
            "match_reason": "Network infrastructure, spoofing & phishing attack vectors matched"
        }

    # Priority 4: Extortion, ransomware, SIM swap, threat intelligence -> Marcus Vance
    extortion_keywords = {"extortion", "ransomware", "blackmail", "takeover", "sim_swap", "simswap", "credential"}
    if case.category in ("extortion", "ransomware", "account_takeover") or any(k in tokens for k in extortion_keywords):
        return {
            "name": "Digital Crime Investigator Marcus Vance",
            "badge": "INV-003",
            "role": "cyber_defense",
            "specialization": "Threat Intelligence & Counter-Extortion",
            "match_reason": "Extortion, threat actor intelligence & account takeover patterns matched"
        }

    # Fallback to Chief Investigator
    return {
        "name": "Chief Investigator Alex Mercer",
        "badge": "INV-001",
        "role": "cyber_defense",
        "specialization": "Financial Fraud, UPI Scams & Telegram Syndicates",
        "match_reason": "General cybercrime docket assigned to lead investigator"
    }


@router.post("/{case_id}/auto-assign")
async def auto_assign_case_by_specialization(
    case_id: str,
    current_user: User = Depends(supervisor_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Automatically assigns an unassigned or active case to an investigator based on subject-matter specialization.
    """
    import json
    from datetime import datetime, timezone
    case = await CaseService.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    specialist = determine_specialist_assignment(case)
    old_inv = case.assigned_investigator_name or case.assigned_investigator or "Unassigned"

    case.assigned_investigator = specialist["name"]
    case.assigned_investigator_name = specialist["name"]
    case.assigned_investigator_badge = specialist["badge"]
    case.assigned_by_id = current_user.id
    case.assigned_by_name = current_user.full_name
    case.acknowledgement_status = "pending"
    case.investigation_status = "Newly Assigned"

    # Status History
    status_hist = json.loads(case.status_history or "[]")
    status_hist.append({
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "actor": f"Supervisor {current_user.full_name} (AI Automated Assignment)",
        "action": f"Auto-assigned case to {specialist['name']} ({specialist['badge']})",
        "reason": f"Specialization match: {specialist['specialization']} ({specialist['match_reason']})"
    })
    case.status_history = json.dumps(status_hist)

    # Issue notification to assigned officer
    from backend.app.models.notification import Notification
    stmt_user = select(User).where(User.badge_number == specialist["badge"])
    res_user = await db.execute(stmt_user)
    target_user = res_user.scalars().first()

    if target_user:
        notif = Notification(
            user_id=target_user.id,
            case_id=case.id,
            case_number=case.case_number,
            title="New Case Auto-Assigned by Specialization",
            message=f"Supervisor {current_user.full_name} assigned Case {case.case_number} to you based on your specialization in {specialist['specialization']}.",
            priority="high",
            notification_type="case_assignment"
        )
        db.add(notif)

    await db.commit()
    await db.refresh(case)
    return {
        "success": True,
        "message": f"Case {case.case_number} auto-assigned to {specialist['name']} ({specialist['badge']}).",
        "assigned_investigator": specialist["name"],
        "assigned_badge": specialist["badge"],
        "specialization": specialist["specialization"],
        "match_reason": specialist["match_reason"],
        "case": case.to_dict()
    }


@router.post("/auto-assign-all")
async def auto_assign_all_unassigned_cases(
    current_user: User = Depends(supervisor_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Automatically reviews the unassigned queue and routes each case to the optimal specialist.
    """
    import json
    from datetime import datetime, timezone
    stmt = select(Case).where(
        or_(
            Case.assigned_investigator_badge.is_(None),
            Case.assigned_investigator_badge == "",
            Case.assigned_investigator.is_(None),
            Case.assigned_investigator == "Unassigned",
            Case.assigned_investigator == "none"
        ),
        Case.status != "closed"
    )
    res = await db.execute(stmt)
    unassigned_cases = res.scalars().all()

    assigned_count = 0
    results = []

    for case in unassigned_cases:
        specialist = determine_specialist_assignment(case)
        case.assigned_investigator = specialist["name"]
        case.assigned_investigator_name = specialist["name"]
        case.assigned_investigator_badge = specialist["badge"]
        case.assigned_by_id = current_user.id
        case.assigned_by_name = current_user.full_name
        case.acknowledgement_status = "pending"
        case.investigation_status = "Newly Assigned"

        status_hist = json.loads(case.status_history or "[]")
        status_hist.append({
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "actor": f"Supervisor {current_user.full_name} (Batch Auto-Assignment)",
            "action": f"Auto-assigned case to {specialist['name']} ({specialist['badge']})",
            "reason": f"Specialization match: {specialist['specialization']}"
        })
        case.status_history = json.dumps(status_hist)

        results.append({
            "case_number": case.case_number,
            "assigned_to": specialist["name"],
            "badge": specialist["badge"],
            "specialization": specialist["specialization"]
        })
        assigned_count += 1

    if assigned_count > 0:
        await db.commit()

    return {
        "success": True,
        "assigned_count": assigned_count,
        "cases": results,
        "message": f"Successfully auto-assigned {assigned_count} cases by investigator specialization."
    }


@router.get("/{case_id}/reports")
async def list_case_reports(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Lists historical reports generated for a case."""
    reports = await CaseService.get_case_reports(db=db, case_id=case_id)
    return {"case_id": case_id, "reports": reports, "total": len(reports)}


# =========================================================================
# CASE ASSIGNMENT ACKNOWLEDGEMENT
# =========================================================================

@router.post("/{case_id}/acknowledge")
async def acknowledge_case_assignment(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Allows an assigned investigator to acknowledge case receipt and initiate assessment."""
    updated = await CaseService.acknowledge_case(
        db=db,
        case_id=case_id,
        investigator_name=current_user.full_name,
        investigator_id=current_user.id
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Case not found.")

    return {
        "success": True,
        "message": f"Case {updated.case_number} acknowledged successfully.",
        "case": updated.to_dict()
    }


# =========================================================================
# CASE DOCUMENT & FILE MANAGEMENT
# =========================================================================

@router.get("/{case_id}/files")
async def list_case_files(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Lists all documents and evidentiary files attached to a case."""
    files = await CaseService.get_case_files(db=db, case_id=case_id)
    return {
        "case_id": case_id,
        "files": [f.to_dict() for f in files],
        "total": len(files)
    }


@router.post("/{case_id}/files", status_code=status.HTTP_201_CREATED)
async def upload_case_files(
    case_id: str,
    files: List[UploadFile] = File(...),
    category: str = Form("Other"),
    description: Optional[str] = Form(""),
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Uploads one or multiple investigation documents (PDF, DOCX, CSV, JPG, PNG, EML, ZIP),
    computes SHA-256 digest, validates size, and preserves custody integrity.
    """
    ALLOWED_EXTENSIONS = {
        "pdf", "doc", "docx", "xls", "xlsx", "csv", "txt", "log", "json", "pcap", "jpg", "jpeg", "png", "eml", "zip"
    }
    MAX_FILE_SIZE = 25 * 1024 * 1024  # 25 MB limit

    if not await CaseService.get_case(db, case_id):
        raise HTTPException(status_code=404, detail="Case not found")

    uploaded_records = []
    for file in files:
        ext = file.filename.split(".")[-1].lower() if "." in file.filename else ""
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"File extension '.{ext}' is not permitted. Allowed: {sorted(list(ALLOWED_EXTENSIONS))}"
            )

        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail=f"File '{file.filename}' is empty.")
        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=400,
                detail=f"File '{file.filename}' exceeds maximum allowed size of 25MB."
            )

        saved_file = await CaseService.add_case_file(
            db=db,
            case_id=case_id,
            file_bytes=content,
            filename=file.filename or "uploaded_document",
            category=category,
            description=description or "",
            user_id=current_user.id,
            user_name=current_user.full_name,
            user_role=current_user.role
        )
        uploaded_records.append(saved_file.to_dict())

    return {
        "success": True,
        "message": f"Successfully uploaded {len(uploaded_records)} file(s).",
        "files": uploaded_records
    }


@router.get("/{case_id}/files/{file_id}/download")
async def download_case_file(
    case_id: str,
    file_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Securely downloads original case document without modification."""
    cfile = await CaseService.get_case_file(db=db, file_id=file_id)
    if not cfile or cfile.case_id != case_id:
        raise HTTPException(status_code=404, detail="File not found in case.")

    if not os.path.exists(cfile.file_path):
        raise HTTPException(status_code=404, detail="Physical file missing from storage.")

    return FileResponse(
        path=cfile.file_path,
        filename=cfile.filename,
        media_type=cfile.mime_type or "application/octet-stream"
    )


@router.get("/{case_id}/files/{file_id}/preview")
async def preview_case_file(
    case_id: str,
    file_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Provides safe inline preview content for images, text, and documents."""
    cfile = await CaseService.get_case_file(db=db, file_id=file_id)
    if not cfile or cfile.case_id != case_id:
        raise HTTPException(status_code=404, detail="File not found in case.")

    if not os.path.exists(cfile.file_path):
        raise HTTPException(status_code=404, detail="Physical file missing from storage.")

    with open(cfile.file_path, "rb") as f:
        file_bytes = f.read()

    ext = cfile.filename.split(".")[-1].lower() if "." in cfile.filename else ""
    is_image = ext in ["jpg", "jpeg", "png"]
    is_text = ext in ["txt", "csv", "eml", "log", "json"]

    preview_data = None
    if is_image:
        b64 = base64.b64encode(file_bytes).decode("utf-8")
        preview_data = f"data:{cfile.mime_type};base64,{b64}"
    elif is_text:
        try:
            preview_data = file_bytes.decode("utf-8", errors="replace")[:10000]
        except Exception:
            preview_data = "Unable to decode text stream."

    return {
        "file_id": cfile.id,
        "filename": cfile.filename,
        "mime_type": cfile.mime_type,
        "category": cfile.category,
        "is_image": is_image,
        "is_text": is_text,
        "is_pdf": ext == "pdf",
        "preview_data": preview_data,
        "file_size_bytes": cfile.file_size_bytes,
        "sha256": cfile.file_hash_sha256
    }


@router.post("/{case_id}/files/{file_id}/verify")
async def verify_file_integrity(
    case_id: str,
    file_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Recomputes SHA-256 hash and verifies against custody baseline."""
    result = await CaseService.verify_case_file_integrity(db=db, file_id=file_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


@router.post("/{case_id}/files/{file_id}/test-tamper")
async def toggle_file_tamper_simulation(
    case_id: str,
    file_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Toggles simulated tamper condition for testing the integrity alarm."""
    result = await CaseService.toggle_case_file_tamper(db=db, file_id=file_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


# =========================================================================
# CASE COMMUNICATION & SUPERVISOR INSTRUCTIONS
# =========================================================================

class CaseMessageCreatePayload(BaseModel):
    message: str
    message_type: str = "standard"  # standard, supervisor_instruction, follow_up_request
    attachments: Optional[List[Dict[str, Any]]] = None
    is_internal: bool = True


@router.get("/{case_id}/messages")
async def list_case_messages(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieves case message history between investigators and supervisors.
    Restricted to assigned investigator, supervisory command, or authorized admin.
    """
    c_stmt = select(Case).where(or_(Case.id == case_id, Case.case_number == case_id))
    c_res = await db.execute(c_stmt)
    case_obj = c_res.scalar_one_or_none()
    if not case_obj:
        raise HTTPException(status_code=404, detail="Case not found.")

    if current_user.role == "cyber_defense":
        is_assigned = (
            case_obj.assigned_investigator_id == current_user.id
            or case_obj.assigned_investigator_badge == current_user.badge_number
            or case_obj.assigned_investigator_name == current_user.full_name
            or not case_obj.assigned_investigator_badge
        )
        if not is_assigned:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: Case conversation is restricted to the assigned investigator and supervisory command."
            )

    messages = await CaseService.get_case_messages(db=db, case_id=case_obj.id)
    return {
        "case_id": case_obj.id,
        "case_number": case_obj.case_number,
        "messages": [m.to_dict() for m in messages],
        "total": len(messages)
    }


@router.post("/{case_id}/messages", status_code=status.HTTP_201_CREATED)
async def post_case_message(
    case_id: str,
    payload: CaseMessageCreatePayload,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Sends a case communication message or official supervisor instruction.
    Restricted to assigned investigator or supervisory command.
    """
    c_stmt = select(Case).where(or_(Case.id == case_id, Case.case_number == case_id))
    c_res = await db.execute(c_stmt)
    case_obj = c_res.scalar_one_or_none()
    if not case_obj:
        raise HTTPException(status_code=404, detail="Case not found.")

    if current_user.role == "cyber_defense":
        is_assigned = (
            case_obj.assigned_investigator_id == current_user.id
            or case_obj.assigned_investigator_badge == current_user.badge_number
            or case_obj.assigned_investigator_name == current_user.full_name
            or not case_obj.assigned_investigator_badge
        )
        if not is_assigned:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: Case conversation is restricted to the assigned investigator and supervisory command."
            )

    new_msg = await CaseService.add_case_message(
        db=db,
        case_id=case_obj.id,
        sender_name=current_user.full_name,
        sender_role=current_user.role,
        message=payload.message,
        message_type=payload.message_type,
        attachments=payload.attachments,
        is_internal=payload.is_internal
    )
    return {
        "success": True,
        "message": new_msg.to_dict()
    }


@router.patch("/{case_id}/messages/read")
async def mark_case_messages_as_read(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Marks incoming messages as read for the current participant."""
    await CaseService.mark_case_messages_read(
        db=db,
        case_id=case_id,
        reader_role=current_user.role
    )
    return {"success": True, "message": "Messages marked as read."}


# =========================================================================
# TASKS & FOLLOW-UPS
# =========================================================================

class CaseTaskCreatePayload(BaseModel):
    title: str
    description: Optional[str] = ""
    assigned_to_name: Optional[str] = "Chief Investigator Alex Mercer"
    assigned_to_id: Optional[str] = None
    priority: str = "medium"
    due_date: Optional[str] = None


class CaseTaskUpdatePayload(BaseModel):
    status: str  # Pending, In Progress, Completed, Cancelled
    completion_notes: Optional[str] = None


@router.get("/{case_id}/tasks")
async def list_case_tasks(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Lists all active and completed tasks for a case."""
    tasks = await CaseService.list_case_tasks(db=db, case_id=case_id)
    return {
        "case_id": case_id,
        "tasks": [t.to_dict() for t in tasks],
        "total": len(tasks)
    }


@router.post("/{case_id}/tasks", status_code=status.HTTP_201_CREATED)
async def create_case_task(
    case_id: str,
    payload: CaseTaskCreatePayload,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Creates a new actionable investigation task with priority and deadline."""
    task = await CaseService.create_case_task(
        db=db,
        case_id=case_id,
        title=payload.title,
        description=payload.description or "",
        assigned_to_name=payload.assigned_to_name or "Chief Investigator Alex Mercer",
        assigned_to_id=payload.assigned_to_id,
        created_by_name=current_user.full_name,
        created_by_id=current_user.id,
        priority=payload.priority,
        due_date=payload.due_date
    )
    return {
        "success": True,
        "task": task.to_dict()
    }


@router.patch("/{case_id}/tasks/{task_id}")
async def update_case_task(
    case_id: str,
    task_id: str,
    payload: CaseTaskUpdatePayload,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Updates task status, completion notes, and timestamp."""
    task = await CaseService.update_case_task(
        db=db,
        task_id=task_id,
        status=payload.status,
        completion_notes=payload.completion_notes,
        user_name=current_user.full_name
    )
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")

    return {
        "success": True,
        "task": task.to_dict()
    }


@router.delete("/{case_id}/tasks/{task_id}")
async def delete_case_task(
    case_id: str,
    task_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Deletes an unnecessary or cancelled task."""
    success = await CaseService.delete_case_task(db=db, task_id=task_id)
    if not success:
        raise HTTPException(status_code=404, detail="Task not found.")
    return {"success": True, "message": "Task removed."}


# =========================================================================
# AI DOCUMENT ANALYSIS
# =========================================================================

@router.post("/{case_id}/ai-assistant/analyze-documents")
async def analyze_case_documents_endpoint(
    case_id: str,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Deep multi-document forensic analysis extracting indicators, gaps, and leads."""
    result = await CaseService.analyze_case_documents(
        db=db,
        case_id=case_id,
        investigator_name=current_user.full_name
    )
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


# =========================================================================
# SUPERVISORY REPORT REVIEW WORKFLOW
# =========================================================================

class SubmitReportReviewPayload(BaseModel):
    report_id: Optional[str] = None


class SupervisorReviewDecisionPayload(BaseModel):
    decision: str  # approved, returned
    supervisor_notes: str = ""


@router.post("/{case_id}/report/submit-review")
async def submit_case_report_for_review(
    case_id: str,
    payload: SubmitReportReviewPayload,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Investigator submits investigation report for supervisory review."""
    result = await CaseService.submit_report_for_supervisory_review(
        db=db,
        case_id=case_id,
        report_id=payload.report_id or "",
        investigator_name=current_user.full_name
    )
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


@router.post("/{case_id}/report/{report_id}/supervisor-review")
async def review_case_report_endpoint(
    case_id: str,
    report_id: str,
    payload: SupervisorReviewDecisionPayload,
    current_user: User = Depends(supervisor_guard),
    db: AsyncSession = Depends(get_db)
):
    """Supervisor approves or returns an investigation report with feedback."""
    result = await CaseService.review_case_report(
        db=db,
        case_id=case_id,
        report_id=report_id,
        decision=payload.decision.lower(),
        supervisor_name=current_user.full_name,
        supervisor_notes=payload.supervisor_notes
    )
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result

