import json
import re
import secrets
import uuid
from datetime import datetime, timezone
from typing import Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, or_

from backend.app.database import get_db
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.case import Case
from backend.app.models.conversation import CaseMessage
from backend.app.models.user import STAFF_ROLES, User
from backend.app.core.dependencies import AuditTrail, get_current_user_optional, limit_uploads, rate_limit, require_role
from backend.app.core.uploads import CITIZEN_EVIDENCE, read_upload, safe_filename
from backend.app.i18n import get_language, localize, translate
from backend.app.services import storage_service
from backend.app.services.assignment import officer_by_badge, set_officer
from backend.app.services.case_service import CaseService
from backend.app.services.entity_service import store_file_entities
from backend.app.schemas.common import (
    Code, Id, JsonObject, OptionalDate, OptionalEmail, OptionalPhone, RequiredText, Severity, Short, Text, Title
)


router = APIRouter(prefix="/complaints", tags=["Citizen Complaints & Safety"])

staff_guard = require_role("investigator")
citizen_or_staff = require_role(["citizen", "investigator"])

# No 0/O or 1/I/L: people read these numbers out over the phone
REFERENCE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"


def new_reference_id() -> str:
    """About 10^15 possible numbers, so one cannot be guessed. Older complaints keep their 4 digits."""
    code = "".join(secrets.choice(REFERENCE_ALPHABET) for _ in range(10))
    return f"CMP-{datetime.now(timezone.utc).year}-{code[:5]}-{code[5:]}"


async def find_complaint(db: AsyncSession, identifier: str) -> CitizenComplaint:
    identifier = identifier.strip()
    stmt = select(CitizenComplaint).where(
        or_(CitizenComplaint.id == identifier, CitizenComplaint.reference_id == identifier.upper())
    )
    complaint = (await db.execute(stmt)).scalar_one_or_none()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found.")
    return complaint


def is_owner(complaint: CitizenComplaint, user: User) -> bool:
    """The citizen who filed it, or who gave the mobile number that this account proved by OTP."""
    if complaint.citizen_user_id == user.id:
        return True
    digits = re.sub(r"\D", "", complaint.contact_phone or "")
    return bool(user.mobile_number) and digits[-10:] == user.mobile_number


async def open_complaint(db: AsyncSession, identifier: str, user: User) -> CitizenComplaint:
    """The complaint, if this user is staff or its owner."""
    complaint = await find_complaint(db, identifier)
    if user.role not in STAFF_ROLES and not is_owner(complaint, user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: This complaint belongs to another citizen."
        )
    return complaint


def in_conversation(complaint: CitizenComplaint):
    """Messages of this complaint and its case. Without a case, case_id must not be compared: NULL matches every complaint."""
    if not complaint.assigned_case_id:
        return CaseMessage.complaint_id == complaint.id
    return or_(CaseMessage.complaint_id == complaint.id, CaseMessage.case_id == complaint.assigned_case_id)


async def check_conversation_access(db: AsyncSession, complaint: CitizenComplaint, user: User) -> None:
    """Investigators read and write only in the conversations of cases assigned to them."""
    if user.role not in ("cyber_defense", "investigator") or not complaint.assigned_case_id:
        return
    case = await db.get(Case, complaint.assigned_case_id)
    if (case and case.assigned_investigator_badge and case.assigned_investigator_badge != user.badge_number
            and case.assigned_investigator_id != user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Case conversation is restricted to the assigned investigator and supervisory command."
        )


# Case status -> what the citizen sees. Other case statuses do not change the citizen's status.
CITIZEN_STATUS = {
    "Under Investigation": "Investigation in Progress",
    "Investigation in Progress": "Investigation in Progress",
    "Awaiting External Information": "Additional Information Required",
    "Pending Evidence": "Additional Information Required",
    "Submitted for Supervisory Review": "Investigation Review",
    "Completed": "Action or Outcome Recorded",
    "Investigation Completed": "Action or Outcome Recorded",
    "Closed": "Action or Outcome Recorded",
}


class ComplaintCreate(BaseModel):
    incident_type: Title = "UPI Payment Fraud"
    victim_name: Title
    contact_email: OptionalEmail = None
    contact_phone: OptionalPhone = None
    suspect_phone: Optional[Short] = None      # as the citizen saw it: scammers also use short codes and names
    suspect_vpa: Optional[Short] = None
    suspect_url: Optional[str] = Field(None, max_length=2048)
    financial_loss_amount: float = Field(0.0, ge=0, le=1e12, allow_inf_nan=False)
    incident_date: OptionalDate = None
    discovery_date: OptionalDate = None
    crime_category: Optional[Code] = "upi_fraud"
    payment_mode: Optional[Short] = None
    transaction_id: Optional[Short] = None
    bank_name: Optional[Short] = None
    consent_declaration: bool = True
    description: RequiredText
    evidence_metadata: Optional[JsonObject] = None


class PromoteComplaintRequest(BaseModel):
    """The assigned investigator is a badge number. The name comes from that account."""
    title: Optional[Title] = None
    portal_type: Literal["cyber_defense", "digital_forensics"] = "cyber_defense"
    severity: Severity = "high"
    category: Code = "financial_cybercrime"
    assigned_investigator_badge: Optional[Id] = "INV-001"


class PostMessageRequest(BaseModel):
    message: RequiredText
    is_internal: bool = False


@router.post("", status_code=status.HTTP_201_CREATED,
             dependencies=[rate_limit("complaint", 5, "complaints", public=True)])
async def submit_citizen_complaint(
    payload: ComplaintCreate,
    current_user: Optional[User] = Depends(get_current_user_optional),
    lang: str = Depends(get_language),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    """
    Submits a new citizen cybercrime complaint and generates an official reference ID (e.g. CMP-2026-XXXXX-XXXXX).
    Executes automated AI triage classification and prepares multi-portal routing.
    Available both to authenticated citizens and public filers.
    """
    import json
    from datetime import datetime, timezone
    from backend.app.services.triage_service import TriageService

    # Generate unique reference ID
    ref_id = new_reference_id()
    for _ in range(15):
        chk = await db.execute(select(CitizenComplaint).where(CitizenComplaint.reference_id == ref_id))
        if not chk.scalar_one_or_none():
            break
        ref_id = new_reference_id()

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
        message=f"Complaint received and registered with Reference ID {ref_id}. Routed to: {triage_eval['recommended_unit']}.",
        is_internal=False
    )
    db.add(initial_msg)
    await db.commit()

    await audit.log("COMPLAINT_SUBMITTED", "complaint", ref_id, case=created_case.case_number if created_case else None)
    if created_case:
        await audit.log("CASE_CREATED", "case", created_case.case_number, complaint=ref_id, automatic=True,
                        assigned_to=created_case.assigned_investigator_name)
    return {
        "success": True,
        "reference_id": ref_id,
        "message": translate(f"Complaint successfully filed under reference {ref_id}. Keep this ID to track live investigation progress.", lang),
        "complaint": complaint.to_dict(),
        "triage": triage_eval
    }


@router.get("")
async def list_complaints(
    current_user: User = Depends(citizen_or_staff),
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
    current_user: User = Depends(citizen_or_staff)
):
    """
    The full complaint by reference number or id, for its owner and staff.
    /tracking is the public view: masked, and without the conversation.
    """
    complaint = await open_complaint(db, identifier, current_user)

    return complaint.to_dict()


@router.post("/{complaint_id}/promote")
async def promote_complaint_to_case(
    complaint_id: str,
    payload: PromoteComplaintRequest,
    current_user: User = Depends(staff_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    """
    Promotes a citizen complaint into a formal investigated Case (CAS-2026-XXXX).
    Accessible to authorized SOC analysts. Links the case directly to the complainant.
    """
    complaint = await find_complaint(db, complaint_id)

    officer = await officer_by_badge(db, payload.assigned_investigator_badge or "INV-001")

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
        assigned_investigator=officer.full_name,
        assigned_investigator_id=officer.id,
        assigned_investigator_name=officer.full_name,
        assigned_by_id=current_user.id,
        assigned_by_name=current_user.full_name,
        initial_status="Newly Assigned"
    )
    set_officer(new_case, officer, current_user)
    new_case.citizen_status = "Case Assigned"
    new_case.citizen_user_id = complaint.citizen_user_id

    complaint.assigned_case_id = new_case.id
    complaint.assigned_investigator = officer.full_name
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
        "message": f"Your complaint was opened as case {new_case.case_number} and assigned to an investigator.",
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

    await audit.log("COMPLAINT_PROMOTED", "complaint", complaint.reference_id, case=new_case.case_number)
    await audit.log("CASE_CREATED", "case", new_case.case_number, complaint=complaint.reference_id, title=new_case.title)
    await audit.log("CASE_ASSIGNED", "case", new_case.case_number, assigned_to=officer.full_name, badge=officer.badge_number)
    return {
        "success": True,
        "message": f"Complaint {complaint.reference_id} promoted to Case {new_case.case_number}.",
        "case": new_case.to_dict()
    }


@router.get("/{identifier}/tracking")
async def get_citizen_tracking_dossier(
    identifier: str,
    lang: str = Depends(get_language),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """
    Publicly accessible, citizen-safe investigation tracking endpoint.
    Strictly sanitizes and masks sensitive internal telemetry, suspect intelligence,
    and confidential investigator notes.
    """
    import json
    complaint = await find_complaint(db, identifier)

    if current_user and current_user.role == "citizen" and not is_owner(complaint, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not have permission to view tracking for another citizen's complaint."
        )

    is_investigator = bool(current_user and current_user.role in STAFF_ROLES)
    may_read_messages = bool(current_user and (is_investigator or is_owner(complaint, current_user)))

    # Mask name for public tracking
    victim_display = complaint.victim_name
    if not is_investigator and victim_display:
        parts = victim_display.split()
        masked_parts = [f"{p[0]}****" if len(p) > 1 else p for p in parts]
        victim_display = " ".join(masked_parts)

    # Resolve linked case if any
    linked_case_info = None
    case_updates = []
    if complaint.assigned_case_id:
        c_res = await db.execute(select(Case).where(Case.id == complaint.assigned_case_id))
        c_obj = c_res.scalar_one_or_none()
        if c_obj:
            for change in json.loads(c_obj.status_history or "[]"):
                if change.get("to_status") in CITIZEN_STATUS:
                    case_updates.append({
                        "timestamp": change.get("timestamp"),
                        "title": CITIZEN_STATUS[change["to_status"]],
                        "message": "The investigation team updated the status of your case."
                    })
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

    # The conversation is only for the owner and staff, and never includes internal notes
    msg_stmt = select(CaseMessage).where(
        in_conversation(complaint),
        CaseMessage.is_internal == False
    ).order_by(CaseMessage.created_at)
    msg_res = await db.execute(msg_stmt)
    public_msgs = [m.to_dict() for m in msg_res.scalars().all()] if may_read_messages else []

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

    # The current status, and only the updates that were recorded. Reasons and officer names stay internal.
    c_status = complaint.citizen_status or "Complaint Received"
    if linked_case_info:
        c_status = CITIZEN_STATUS.get(linked_case_info["investigation_status"], c_status)

    updates = [
        {"timestamp": n.get("timestamp"), "title": n.get("title"), "message": n.get("message")} for n in citizen_notifs
    ] + case_updates
    updates.sort(key=lambda u: u["timestamp"] or "")

    # Statuses and units stay English here: they are fixed values that the web page translates
    return localize({
        "reference_id": complaint.reference_id,
        "victim_name": victim_display,
        "incident_type": complaint.incident_type,
        "incident_date": complaint.incident_date or complaint.created_at.strftime("%Y-%m-%d"),
        "financial_loss_amount": complaint.financial_loss_amount,
        "citizen_status": c_status,
        "status_code": complaint.status,
        "status_updates": updates,
        "assigned_unit": triage_info.get("recommended_unit"),
        "assigned_case": linked_case_info,
        "citizen_notifications": citizen_notifs,
        "public_messages": public_msgs,
        "contact_phone_masked": f"+91-****{complaint.contact_phone[-4:]}" if complaint.contact_phone and len(complaint.contact_phone) >= 4 else "Registered",
        "created_at": complaint.created_at.isoformat() if complaint.created_at else None
    }, lang, ("title", "message"))


@router.post("/{identifier}/evidence", dependencies=[limit_uploads])
async def upload_citizen_complaint_evidence(
    identifier: str,
    file: UploadFile = File(...),
    description: Text = Form("Additional evidentiary artifact submitted by complainant"),
    current_user: User = Depends(citizen_or_staff),
    lang: str = Depends(get_language),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    """
    Allows citizens to upload additional transaction screenshots, bank statements, or EML files
    to their existing complaint reference. Files are sealed with SHA-256 and added to the case vault.
    
    PRIVACY & ACCESS CONTROL:
    - Login is required: the complaint's owner or staff.
    - An unauthorized citizen (e.g. Rahul Sharma) cannot upload to Aarav Mehta's complaint.
    """
    import hashlib
    import os
    from backend.app.config import settings
    from backend.app.models.case_file import CaseFile

    complaint = await open_complaint(db, identifier, current_user)

    by_staff = current_user.role in STAFF_ROLES
    contents = await read_upload(file, CITIZEN_EVIDENCE)
    file_hash = hashlib.sha256(contents).hexdigest()
    file_size = len(contents)

    save_dir = os.path.join(settings.UPLOAD_DIR, "complaints", str(complaint.reference_id))
    safe_name = "CITIZEN_" + safe_filename(file.filename, "evidence")
    disk_path = await storage_service.save_evidence(
        contents,
        os.path.join(save_dir, safe_name),
        f"complaints/{complaint.reference_id}/{safe_name}",
    )

    # Update complaint metadata
    ev_meta = {}
    try:
        ev_meta = json.loads(complaint.evidence_metadata or "{}")
    except Exception:
        ev_meta = {}
    uploaded_list = ev_meta.get("citizen_uploads")
    if not isinstance(uploaded_list, list):  # the filer can send any metadata
        uploaded_list = []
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
            uploaded_by_id=current_user.id if by_staff else f"citizen-{complaint.reference_id}",
            uploaded_by_name=current_user.full_name if by_staff else complaint.victim_name,
            uploaded_by_role=current_user.role
        )
        db.add(case_file)
        await store_file_entities(db, case_file.case_id, safe_name, contents, "case_file", case_file.id)

    await db.commit()
    await db.refresh(complaint)

    await audit.log("EVIDENCE_UPLOADED", "complaint", complaint.reference_id, filename=safe_name, sha256=file_hash)
    return {
        "success": True,
        "message": translate(f"File '{file.filename}' securely uploaded and registered with SHA-256 fingerprint: {file_hash[:16]}...", lang),
        "sha256": file_hash,
        "filename": safe_name
    }


@router.get("/{identifier}/messages")
async def get_complaint_messages(
    identifier: str,
    lang: str = Depends(get_language),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(citizen_or_staff)
):
    """
    Retrieves the conversation thread for a complaint.
    
    CRITICAL PRIVACY & RBAC ENFORCEMENT:
    - Complainants (citizens) can ONLY access messages for complaints THEY OWN.
    - An unauthorized citizen (e.g. Rahul Sharma) querying another citizen's complaint (e.g. Aarav Mehta) receives 403 Forbidden.
    - Internal staff notes (is_internal == True) are STRICTLY filtered out for citizen callers.
    - Cyber Defense investigators are restricted to their assigned cases/complaints unless supervisor.
    """
    complaint = await open_complaint(db, identifier, current_user)
    await check_conversation_access(db, complaint, current_user)
    is_staff = current_user.role in STAFF_ROLES

    stmt_msgs = select(CaseMessage).where(in_conversation(complaint)).order_by(CaseMessage.created_at)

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
        "messages": localize(filtered_msgs, lang, ("message",)),
        "is_investigator_view": is_staff
    }


@router.post("/{identifier}/messages")
async def post_complaint_message(
    identifier: str,
    payload: PostMessageRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(citizen_or_staff)
):
    """
    Adds a message or internal note to the complaint/case thread.
    
    STRICT PRIVACY ENFORCEMENT:
    - Complainants can only message their assigned investigator in their own complaint.
    - Other citizens get 403 Forbidden.
    - Investigators can only message in their assigned complaints unless supervisor.
    """
    complaint = await open_complaint(db, identifier, current_user)
    await check_conversation_access(db, complaint, current_user)
    is_staff = current_user.role in STAFF_ROLES

    new_msg = CaseMessage(
        complaint_id=complaint.id,
        case_id=complaint.assigned_case_id,
        sender_name=current_user.full_name,
        sender_role=current_user.role,
        message=payload.message,
        is_internal=payload.is_internal and is_staff
    )
    db.add(new_msg)
    await db.commit()
    await db.refresh(new_msg)

    return {
        "success": True,
        "message": new_msg.to_dict()
    }
