import json
import random
import re
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, or_

from backend.app.database import get_db
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.case import Case
from backend.app.models.conversation import CaseMessage
from backend.app.models.user import User
from backend.app.core.dependencies import get_current_user_optional, require_role
from backend.app.services.case_service import CaseService
from backend.app.services.entity_service import store_file_entities


router = APIRouter(prefix="/complaints", tags=["Citizen Complaints & Safety"])

staff_guard = require_role(["cyber_defense", "soc_analyst", "supervisor", "digital_forensics", "admin"])
any_auth_guard = require_role(["cyber_defense", "soc_analyst", "supervisor", "digital_forensics", "citizen", "public_safety", "admin"])


class ComplaintCreate(BaseModel):
    incident_type: str = "UPI Payment Fraud"
    victim_name: str
    contact_email: Optional[str] = None
    contact_phone: Optional[str] = None
    suspect_phone: Optional[str] = None
    suspect_vpa: Optional[str] = None
    suspect_url: Optional[str] = None
    financial_loss_amount: float = 0.0
    incident_date: Optional[str] = None
    discovery_date: Optional[str] = None
    crime_category: Optional[str] = "upi_fraud"
    payment_mode: Optional[str] = None
    transaction_id: Optional[str] = None
    bank_name: Optional[str] = None
    consent_declaration: bool = True
    description: str
    evidence_metadata: Optional[Dict[str, Any]] = None


class PromoteComplaintRequest(BaseModel):
    title: Optional[str] = None
    portal_type: str = "cyber_defense"
    severity: str = "high"
    category: str = "financial_cybercrime"
    assigned_investigator_badge: Optional[str] = "INV-001"
    assigned_investigator_name: Optional[str] = "Chief Investigator Alex Mercer"


class PostMessageRequest(BaseModel):
    sender_name: Optional[str] = None
    message: str
    is_internal: bool = False


@router.post("", status_code=status.HTTP_201_CREATED)
async def submit_citizen_complaint(
    payload: ComplaintCreate,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
):
    """
    Submits a new citizen cybercrime complaint and generates an official reference ID (e.g. CMP-2026-XXXX).
    Executes automated AI triage classification and prepares multi-portal routing.
    Available both to authenticated citizens and public filers.
    """
    import json
    from datetime import datetime, timezone
    from backend.app.services.triage_service import TriageService

    # Generate unique reference ID
    ref_id = f"CMP-2026-{random.randint(1000, 9999)}"
    for _ in range(15):
        chk = await db.execute(select(CitizenComplaint).where(CitizenComplaint.reference_id == ref_id))
        if not chk.scalar_one_or_none():
            break
        ref_id = f"CMP-2026-{random.randint(1000, 9999)}"

    now_iso = datetime.now(timezone.utc).isoformat()

    # Determine citizen user ownership dynamically
    citizen_user_id = None
    contact_phone = payload.contact_phone
    contact_email = payload.contact_email

    if current_user and current_user.role == "citizen":
        citizen_user_id = current_user.id
        if not contact_phone and current_user.mobile_number:
            contact_phone = current_user.mobile_number
        if not contact_email and current_user.email:
            contact_email = current_user.email
        # If user has a default placeholder name and provided their real victim name, update profile
        if payload.victim_name and (not current_user.full_name or current_user.full_name.startswith("Citizen Complainant")):
            current_user.full_name = payload.victim_name.strip()
    elif contact_phone:
        # Check if an existing citizen account exists with this mobile number
        digits = "".join(filter(str.isdigit, contact_phone))[-10:]
        if len(digits) == 10:
            user_stmt = select(User).where(User.mobile_number == digits)
            user_res = await db.execute(user_stmt)
            matched_user = user_res.scalar_one_or_none()
            if matched_user:
                citizen_user_id = matched_user.id
    
    # 1. Run AI Triage Evaluation
    triage_eval = TriageService.evaluate_triage(
        incident_type=payload.incident_type,
        description=payload.description,
        evidence_meta=payload.evidence_metadata or {}
    )

    initial_notifs = [
        {
            "timestamp": now_iso,
            "title": "Complaint Successfully Registered",
            "message": f"Your complaint has been logged under official reference {ref_id}.",
            "status_badge": "Complaint Submitted"
        },
        {
            "timestamp": now_iso,
            "title": "Automated Triage Screening Complete",
            "message": f"Assessed as {triage_eval['target_portal'].replace('_', ' ').title()}. Assigned to {triage_eval['recommended_unit']}.",
            "status_badge": "Initial Assessment"
        }
    ]

    complaint = CitizenComplaint(
        reference_id=ref_id,
        citizen_user_id=citizen_user_id,
        incident_type=payload.incident_type,
        victim_name=payload.victim_name,
        contact_email=contact_email,
        contact_phone=contact_phone,
        suspect_phone=payload.suspect_phone,
        suspect_vpa=payload.suspect_vpa,
        suspect_url=payload.suspect_url,
        financial_loss_amount=payload.financial_loss_amount,
        incident_date=payload.incident_date,
        discovery_date=payload.discovery_date,
        crime_category=payload.crime_category or "upi_fraud",
        payment_mode=payload.payment_mode,
        transaction_id=payload.transaction_id,
        bank_name=payload.bank_name,
        consent_declaration="true" if payload.consent_declaration else "false",
        classification_result=json.dumps(triage_eval),
        citizen_status="Complaint Received",
        citizen_notifications=json.dumps(initial_notifs),
        routing_history=json.dumps([{
            "timestamp": now_iso,
            "event": "Citizen Complaint Registered",
            "target": triage_eval["target_portal"],
            "unit": triage_eval["recommended_unit"]
        }]),
        description=payload.description,
        evidence_metadata=json.dumps(payload.evidence_metadata or {}),
        status="SUBMITTED"
    )
    db.add(complaint)
    await db.commit()
    await db.refresh(complaint)

    # Automatically process triage & route to destination portal (Cyber Defense or Digital Forensics)
    complaint, created_case = await TriageService.process_and_route_complaint(db, complaint)

    # Initial acknowledgement message
    initial_msg = CaseMessage(
        complaint_id=complaint.id,
        sender_name="ThreatShield Triage Bot",
        sender_role="system",
        message=f"Complaint received and registered with Reference ID {ref_id}. Assigned for automated IOC screening and SOC triage ({triage_eval['recommended_unit']}).",
        is_internal=False
    )
    db.add(initial_msg)
    await db.commit()

    return {
        "success": True,
        "reference_id": ref_id,
        "message": f"Complaint successfully filed under reference {ref_id}. Keep this ID to track live investigation progress.",
        "complaint": complaint.to_dict(),
        "triage": triage_eval
    }


@router.get("")
async def list_complaints(
    current_user: User = Depends(any_auth_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Lists complaints based on caller identity:
    - Citizens: ONLY see their own registered complaints (strict data isolation).
    - Staff (SOC / Investigator / Supervisor): See complaints for triage & investigation.
    """
    if current_user.role == "citizen":
        # Strict isolation: citizen sees only their own complaints
        conditions = [CitizenComplaint.citizen_user_id == current_user.id]
        if current_user.mobile_number:
            conditions.extend([
                CitizenComplaint.contact_phone == current_user.mobile_number,
                CitizenComplaint.contact_phone == f"+91-{current_user.mobile_number}",
                CitizenComplaint.contact_phone == f"+91{current_user.mobile_number}"
            ])
        stmt = select(CitizenComplaint).where(or_(*conditions)).order_by(desc(CitizenComplaint.created_at))
    else:
        stmt = select(CitizenComplaint).order_by(desc(CitizenComplaint.created_at))

    res = await db.execute(stmt)
    items = res.scalars().all()
    return {"complaints": [c.to_dict() for c in items], "total": len(items)}


@router.get("/{identifier}")
async def get_complaint_status(
    identifier: str,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """
    Fetches complaint status by reference_id (e.g. CMP-2026-XXXX) or UUID.
    Publicly accessible so victims can track their filings.
    If called by an authenticated citizen, verifies that the citizen is the owner.
    """
    stmt = select(CitizenComplaint).where(
        or_(CitizenComplaint.reference_id == identifier, CitizenComplaint.id == identifier)
    )
    res = await db.execute(stmt)
    complaint = res.scalar_one_or_none()
    if not complaint:
        raise HTTPException(status_code=404, detail=f"Complaint '{identifier}' not found.")

    if current_user and current_user.role == "citizen":
        is_owner = (
            complaint.citizen_user_id == current_user.id
            or (current_user.mobile_number and complaint.contact_phone and current_user.mobile_number in complaint.contact_phone)
        )
        if not is_owner:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You do not have permission to view another citizen's complaint."
            )

    return complaint.to_dict()


@router.post("/{complaint_id}/promote")
async def promote_complaint_to_case(
    complaint_id: str,
    payload: PromoteComplaintRequest,
    current_user: User = Depends(staff_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Promotes a citizen complaint into a formal investigated Case (CAS-2026-XXXX).
    Accessible to authorized SOC analysts. Links the case directly to the complainant.
    """
    stmt = select(CitizenComplaint).where(
        or_(CitizenComplaint.id == complaint_id, CitizenComplaint.reference_id == complaint_id)
    )
    res = await db.execute(stmt)
    complaint = res.scalar_one_or_none()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found.")

    title = payload.title or f"{complaint.incident_type}: {complaint.victim_name}"
    description = (
        f"Promoted from Citizen Complaint {complaint.reference_id}.\n"
        f"Victim: {complaint.victim_name} | Reported Loss: ₹{complaint.financial_loss_amount:,.2f}\n"
        f"Details: {complaint.description}"
    )

    suspect_identifiers = {}
    if complaint.suspect_vpa:
        suspect_identifiers["vpas"] = [complaint.suspect_vpa]
    if complaint.suspect_phone:
        suspect_identifiers["phones"] = [complaint.suspect_phone]
    if complaint.suspect_url:
        suspect_identifiers["domains"] = [complaint.suspect_url]

    new_case = await CaseService.create_case(
        db=db,
        title=title,
        description=description,
        created_by_id=current_user.id,
        portal_type=payload.portal_type,
        severity=payload.severity,
        category=payload.category,
        affected_assets=complaint.victim_name,
        primary_suspect=complaint.suspect_vpa or complaint.suspect_phone or "Unidentified Suspect",
        suspect_identifiers=suspect_identifiers,
        complaint_reference_id=complaint.reference_id,
        citizen_user_id=complaint.citizen_user_id,
        assigned_investigator=payload.assigned_investigator_name or current_user.full_name,
        assigned_investigator_name=payload.assigned_investigator_name or current_user.full_name,
        assigned_by_name="Lead Supervisor Inspector Vikram Rathore",
        initial_status="Newly Assigned"
    )
    new_case.assigned_investigator_badge = payload.assigned_investigator_badge or "INV-001"
    new_case.citizen_status = "Case Assigned"
    new_case.citizen_user_id = complaint.citizen_user_id

    complaint.assigned_case_id = new_case.id
    complaint.assigned_investigator = payload.assigned_investigator_name or current_user.full_name
    complaint.status = "PROMOTED_TO_CASE"
    complaint.citizen_status = "Case Assigned"

    # Add citizen notification
    import json
    from datetime import datetime, timezone
    citizen_notifs = []
    try:
        citizen_notifs = json.loads(complaint.citizen_notifications or "[]")
    except Exception:
        citizen_notifs = []
    citizen_notifs.append({
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "title": "Case Assigned to Investigating Officer",
        "message": f"Formally escalated to Law Enforcement Case {new_case.case_number}. Assigned to specialized Cyber Crime Investigation Unit.",
        "status_badge": "Case Assigned"
    })
    complaint.citizen_notifications = json.dumps(citizen_notifs)

    # Add confirmation message to thread
    audit_msg = CaseMessage(
        complaint_id=complaint.id,
        case_id=new_case.id,
        sender_name=current_user.full_name,
        sender_role=current_user.role,
        message=f"Complaint formally escalated to active SOC Case {new_case.case_number} by {current_user.full_name}.",
        is_internal=False
    )
    db.add(audit_msg)
    await db.commit()

    return {
        "success": True,
        "message": f"Complaint {complaint.reference_id} promoted to Case {new_case.case_number}.",
        "case": new_case.to_dict()
    }


@router.get("/{identifier}/tracking")
async def get_citizen_tracking_dossier(
    identifier: str,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """
    Publicly accessible, citizen-safe investigation tracking endpoint.
    Strictly sanitizes and masks sensitive internal telemetry, suspect intelligence,
    and confidential investigator notes.
    """
    import json
    stmt = select(CitizenComplaint).where(
        or_(CitizenComplaint.id == identifier, CitizenComplaint.reference_id == identifier)
    )
    res = await db.execute(stmt)
    complaint = res.scalar_one_or_none()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint reference not found.")

    if current_user and current_user.role == "citizen":
        is_owner = (
            complaint.citizen_user_id == current_user.id
            or (current_user.mobile_number and complaint.contact_phone and current_user.mobile_number in complaint.contact_phone)
        )
        if not is_owner:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You do not have permission to view tracking for another citizen's complaint."
            )

    is_investigator = bool(current_user and current_user.role in ("cyber_defense", "digital_forensics", "supervisor", "admin"))

    # Mask name for public tracking
    victim_display = complaint.victim_name
    if not is_investigator and victim_display:
        parts = victim_display.split()
        masked_parts = [f"{p[0]}****" if len(p) > 1 else p for p in parts]
        victim_display = " ".join(masked_parts)

    # Resolve linked case if any
    linked_case_info = None
    if complaint.assigned_case_id:
        c_res = await db.execute(select(Case).where(Case.id == complaint.assigned_case_id))
        c_obj = c_res.scalar_one_or_none()
        if c_obj:
            officer_display = "Assigned Investigation Officer"
            if is_investigator:
                officer_display = f"{c_obj.assigned_investigator_name or c_obj.assigned_investigator} ({c_obj.assigned_investigator_badge or 'INV-001'})"

            linked_case_info = {
                "case_number": c_obj.case_number,
                "portal_type": c_obj.portal_type,
                "investigation_status": c_obj.investigation_status,
                "assigned_officer": officer_display,
                "unit": "Cyber Defense - Financial Fraud & Incident SOC" if c_obj.portal_type == "cyber_defense" else "Digital Forensics & Evidence Laboratory"
            }

    # Fetch public messages only
    msg_stmt = select(CaseMessage).where(
        or_(CaseMessage.complaint_id == complaint.id, CaseMessage.case_id == complaint.assigned_case_id),
        CaseMessage.is_internal == False
    ).order_by(CaseMessage.created_at)
    msg_res = await db.execute(msg_stmt)
    public_msgs = [m.to_dict() for m in msg_res.scalars().all()]

    triage_info = {}
    try:
        triage_info = json.loads(complaint.classification_result or "{}")
    except Exception:
        triage_info = {}

    citizen_notifs = []
    try:
        citizen_notifs = json.loads(complaint.citizen_notifications or "[]")
    except Exception:
        citizen_notifs = []

    # Map current citizen-facing status
    c_status = complaint.citizen_status or "Complaint Received"
    if linked_case_info:
        inv_stat = linked_case_info.get("investigation_status", "")
        if inv_stat in ["Under Investigation", "Investigation in Progress"]:
            c_status = "Investigation in Progress"
        elif inv_stat in ["Awaiting External Information", "Pending Evidence"]:
            c_status = "Additional Information Required"
        elif inv_stat in ["Submitted for Supervisory Review"]:
            c_status = "Investigation Review"
        elif inv_stat in ["Completed", "Closed"]:
            c_status = "Action or Outcome Recorded"

    # Next expected step
    next_steps = {
        "Complaint Submitted": "Automated IOC screening against national fraud repository.",
        "Complaint Received": "Supervisor assignment to specialized cybercrime investigating officer.",
        "Initial Assessment": "Reviewing initial transaction timestamps and suspect communications.",
        "Case Assigned": "Assigned investigator conducting evidentiary intake and VPA lien requests.",
        "Investigation in Progress": "Technical analysis of server ingress and bank statement verification.",
        "Additional Information Required": "Awaiting citizen submission of complete bank statement or email headers.",
        "Evidence Under Review": "Forensic verification of cryptographic SHA-256 integrity seals.",
        "Referred to Relevant Investigation Unit": "Physical/digital storage device under laboratory examination.",
        "Investigation Review": "Supervisor review of completed 15-section judicial dossier.",
        "Action or Outcome Recorded": "Investigation completed. Freezing notices/remediation recorded.",
        "Case Closed": "Statutory investigation concluded and archived."
    }

    return {
        "reference_id": complaint.reference_id,
        "victim_name": victim_display,
        "incident_type": complaint.incident_type,
        "incident_date": complaint.incident_date or complaint.created_at.strftime("%Y-%m-%d"),
        "financial_loss_amount": complaint.financial_loss_amount,
        "citizen_status": c_status,
        "status_code": complaint.status,
        "next_expected_step": next_steps.get(c_status, "Investigative actions underway."),
        "assigned_unit": triage_info.get("recommended_unit", "Cyber Defense Financial & Incident Response SOC"),
        "assigned_case": linked_case_info,
        "citizen_notifications": citizen_notifs,
        "public_messages": public_msgs,
        "contact_phone_masked": f"+91-****{complaint.contact_phone[-4:]}" if complaint.contact_phone and len(complaint.contact_phone) >= 4 else "Registered",
        "created_at": complaint.created_at.isoformat() if complaint.created_at else None
    }


@router.post("/{identifier}/evidence")
async def upload_citizen_complaint_evidence(
    identifier: str,
    file: UploadFile = File(...),
    description: str = Form("Additional evidentiary artifact submitted by complainant"),
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
):
    """
    Allows citizens to upload additional transaction screenshots, bank statements, or EML files
    to their existing complaint reference. Files are sealed with SHA-256 and added to the case vault.
    
    PRIVACY & ACCESS CONTROL:
    - If user is authenticated as citizen, they MUST be the owner of this complaint.
    - An unauthorized citizen (e.g. Rahul Sharma) cannot upload to Aarav Mehta's complaint.
    """
    import hashlib
    import os
    from backend.app.config import settings
    from backend.app.models.case_file import CaseFile

    stmt = select(CitizenComplaint).where(
        or_(CitizenComplaint.id == identifier, CitizenComplaint.reference_id == identifier)
    )
    res = await db.execute(stmt)
    complaint = res.scalar_one_or_none()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found.")

    if current_user and current_user.role == "citizen":
        is_owner = (
            complaint.citizen_user_id == current_user.id
            or (current_user.mobile_number and complaint.contact_phone and current_user.mobile_number in complaint.contact_phone)
        )
        if not is_owner:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You do not have permission to upload evidence to another citizen's complaint."
            )

    contents = await file.read()
    file_hash = hashlib.sha256(contents).hexdigest()
    file_size = len(contents)

    save_dir = os.path.join(settings.UPLOAD_DIR, "complaints", str(complaint.reference_id))
    os.makedirs(save_dir, exist_ok=True)
    # Without the folders: "../" in a name must not write outside save_dir
    original_name = re.split(r"[\\/]", file.filename or "")[-1]
    safe_name = "CITIZEN_" + (re.sub(r'[\x00-\x1f<>:"|?*]', "_", original_name)[-150:] or "evidence")
    disk_path = os.path.join(save_dir, safe_name)
    with open(disk_path, "wb") as f:
        f.write(contents)

    # Update complaint metadata
    ev_meta = {}
    try:
        ev_meta = json.loads(complaint.evidence_metadata or "{}")
    except Exception:
        ev_meta = {}
    uploaded_list = ev_meta.get("citizen_uploads", [])
    uploaded_list.append({
        "filename": safe_name,
        "sha256": file_hash,
        "size_bytes": file_size,
        "description": description,
        "uploaded_at": datetime.now(timezone.utc).isoformat()
    })
    ev_meta["citizen_uploads"] = uploaded_list
    complaint.evidence_metadata = json.dumps(ev_meta)

    # If linked to active Case, also register directly into CaseFile vault!
    if complaint.assigned_case_id:
        case_file = CaseFile(
            id=str(uuid.uuid4()),
            case_id=complaint.assigned_case_id,
            filename=safe_name,
            file_path=disk_path,
            file_size_bytes=file_size,
            file_hash_sha256=file_hash,
            mime_type=file.content_type or "application/octet-stream",
            category="Citizen Supplementary Evidence",
            description=description,
            uploaded_by_id=f"citizen-{complaint.reference_id}",
            uploaded_by_name=complaint.victim_name,
            uploaded_by_role="citizen"
        )
        db.add(case_file)
        await store_file_entities(db, case_file.case_id, safe_name, contents, "case_file", case_file.id)

    await db.commit()
    await db.refresh(complaint)

    return {
        "success": True,
        "message": f"File '{file.filename}' securely uploaded and registered with SHA-256 fingerprint: {file_hash[:16]}...",
        "sha256": file_hash,
        "filename": safe_name
    }


@router.get("/{identifier}/messages")
async def get_complaint_messages(
    identifier: str,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """
    Retrieves the conversation thread for a complaint.
    
    CRITICAL PRIVACY & RBAC ENFORCEMENT:
    - Complainants (citizens) can ONLY access messages for complaints THEY OWN.
    - An unauthorized citizen (e.g. Rahul Sharma) querying another citizen's complaint (e.g. Aarav Mehta) receives 403 Forbidden.
    - Internal staff notes (is_internal == True) are STRICTLY filtered out for citizen callers.
    - Cyber Defense investigators are restricted to their assigned cases/complaints unless supervisor.
    """
    stmt = select(CitizenComplaint).where(
        or_(CitizenComplaint.id == identifier, CitizenComplaint.reference_id == identifier)
    )
    res = await db.execute(stmt)
    complaint = res.scalar_one_or_none()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found.")

    # 1. Authenticated Citizen Ownership Check
    if current_user and current_user.role == "citizen":
        is_owner = (
            complaint.citizen_user_id == current_user.id
            or (current_user.mobile_number and complaint.contact_phone and current_user.mobile_number in complaint.contact_phone)
        )
        if not is_owner:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You do not have permission to view messages for this complaint."
            )

    # 2. Investigator Assignment Check
    elif current_user and current_user.role == "cyber_defense":
        if complaint.assigned_case_id:
            c_res = await db.execute(select(Case).where(Case.id == complaint.assigned_case_id))
            c_obj = c_res.scalar_one_or_none()
            if c_obj and c_obj.assigned_investigator_badge and c_obj.assigned_investigator_badge != current_user.badge_number and c_obj.assigned_investigator_id != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Access denied: Case conversation is restricted to the assigned investigator and supervisory command."
                )

    is_staff = bool(current_user and current_user.role in ("cyber_defense", "soc_analyst", "supervisor", "digital_forensics", "admin"))

    stmt_msgs = select(CaseMessage).where(
        or_(CaseMessage.complaint_id == complaint.id, CaseMessage.case_id == complaint.assigned_case_id)
    ).order_by(CaseMessage.created_at)

    msg_res = await db.execute(stmt_msgs)
    all_msgs = msg_res.scalars().all()

    # Apply strict privacy filter: internal notes invisible to citizens
    filtered_msgs = []
    for m in all_msgs:
        if m.is_internal and not is_staff:
            continue
        filtered_msgs.append(m.to_dict())

    return {
        "complaint_reference": complaint.reference_id,
        "messages": filtered_msgs,
        "is_investigator_view": is_staff
    }


@router.post("/{identifier}/messages")
async def post_complaint_message(
    identifier: str,
    payload: PostMessageRequest,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """
    Adds a message or internal note to the complaint/case thread.
    
    STRICT PRIVACY ENFORCEMENT:
    - Complainants can only message their assigned investigator in their own complaint.
    - Other citizens get 403 Forbidden.
    - Investigators can only message in their assigned complaints unless supervisor.
    """
    if not current_user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to post messages."
        )

    stmt = select(CitizenComplaint).where(
        or_(CitizenComplaint.id == identifier, CitizenComplaint.reference_id == identifier)
    )
    res = await db.execute(stmt)
    complaint = res.scalar_one_or_none()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found.")

    is_staff = current_user.role in ("cyber_defense", "soc_analyst", "supervisor", "digital_forensics", "admin")

    # 1. Citizen Ownership Check
    if current_user.role == "citizen":
        is_owner = (
            complaint.citizen_user_id == current_user.id
            or (current_user.mobile_number and complaint.contact_phone and current_user.mobile_number in complaint.contact_phone)
        )
        if not is_owner:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You do not have permission to send messages for this complaint."
            )
        is_internal_flag = False
        sender_role = "citizen"
        sender_name = current_user.full_name

    # 2. Investigator Assignment Check
    elif current_user.role == "cyber_defense":
        if complaint.assigned_case_id:
            c_res = await db.execute(select(Case).where(Case.id == complaint.assigned_case_id))
            c_obj = c_res.scalar_one_or_none()
            if c_obj and c_obj.assigned_investigator_badge and c_obj.assigned_investigator_badge != current_user.badge_number and c_obj.assigned_investigator_id != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Access denied: Case conversation is restricted to the assigned investigator and supervisory command."
                )
        is_internal_flag = payload.is_internal
        sender_role = current_user.role
        sender_name = current_user.full_name
    else:
        is_internal_flag = payload.is_internal
        sender_role = current_user.role
        sender_name = current_user.full_name

    new_msg = CaseMessage(
        complaint_id=complaint.id,
        case_id=complaint.assigned_case_id,
        sender_name=sender_name,
        sender_role=sender_role,
        message=payload.message,
        is_internal=is_internal_flag
    )
    db.add(new_msg)
    await db.commit()
    await db.refresh(new_msg)

    return {
        "success": True,
        "message": new_msg.to_dict()
    }
