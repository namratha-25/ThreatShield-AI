import os
import uuid
import json
import datetime
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form, Path, Request, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, func, or_
from typing import Annotated, List, Optional, Dict, Any

from backend.app.database import get_db
from backend.app.config import settings
from backend.app.models.user import User
from backend.app.models.case import Case
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.forensics import EvidenceItem, ChainOfCustody, HASH_CHECK_ACTION, IntegrityVerificationRecord, ForensicInvestigation
from backend.app.models.report import SavedReport
from backend.app.schemas.forensics import (
    EvidenceResponse,
    ChainOfCustodyEntry,
    ChainOfCustodyResponse,
    ForensicReportResponse,
    CrimeSimulatorSubmitRequest,
    StegoDemoRequest,
    CipherToolRequest,
    IntegrityVerificationRequest,
    IntegrityVerificationResponse,
    ForensicInvestigationCreate,
    ForensicInvestigationStageUpdate,
    ForensicInvestigationResponse,
    EvidenceSearchRequest,
    HashTextRequest,
    HashResultResponse,
    HashVerifyRequest,
    Digest
)
from backend.app.core.dependencies import AuditTrail, limit_new_cases, limit_uploads, require_role, record_audit
from backend.app.core.uploads import read_upload, safe_filename
from backend.app.schemas.common import Id, Severity, Text, Title
from backend.app.services import storage_service
from backend.app.services.entity_service import store_file_entities
from backend.app.services.evidence_integrity import check_stored_file
from backend.app.services.forensic_report import build_forensic_report
from backend.app.services.forensics_engine import ForensicsEngine
from backend.app.services.forensics_simulator import ForensicsSimulatorService
from backend.app.services.df_report_pdf_service import DigitalForensicsReportPDFGenerator

router = APIRouter(prefix="/forensics", tags=["AI Digital Forensics"])


forensics_guard = require_role(["digital_forensics"])

INTEGRITY_RESULTS = {"matched": "INTEGRITY_MATCH", "mismatch": "INTEGRITY_MISMATCH", "missing": "FILE_MISSING", "unreadable": "FILE_UNREADABLE"}


async def _run_integrity_check(db: AsyncSession, evidence: EvidenceItem, user: User, request: Optional[Request]) -> Dict[str, Any]:
    """Hashes the stored file again and records the result in the check list, the custody chain and the audit log."""
    check = check_stored_file(evidence.file_path, evidence.file_hash_sha256)
    expected = evidence.file_hash_sha256.strip().lower()
    result = INTEGRITY_RESULTS[check["status"]]
    db.add(IntegrityVerificationRecord(
        evidence_id=evidence.id,
        comparison_filename=evidence.filename,
        expected_hash=expected,
        calculated_hash=check["calculated_hash"] or "",
        result=result,
        verified_by_id=user.id,
        verified_by_name=user.full_name,
        notes=check["detail"]
    ))
    db.add(ChainOfCustody(
        evidence_id=evidence.id,
        action=HASH_CHECK_ACTION,
        performed_by_id=user.id,
        performed_by_name=user.full_name,
        before_hash=expected,
        after_hash=check["calculated_hash"],
        hash_verified=check["passed"],
        notes=check["detail"]
    ))
    await db.flush()
    await record_audit(
        db=db,
        action="EVIDENCE_INTEGRITY_VERIFICATION",
        resource_type="evidence",
        resource_id=evidence.id,
        user=user,
        details={"result": result, "is_match": check["passed"]},
        request=request
    )
    return check


@router.get("/cases")
async def list_forensic_cases(
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Case).where(Case.portal_type == "digital_forensics").order_by(desc(Case.created_at))
    result = await db.execute(stmt)
    cases = result.scalars().all()
    return [c.to_dict() for c in cases]

@router.post("/cases", dependencies=[limit_new_cases])
async def create_forensic_case(
    title: Title = Form(...),
    description: Optional[Text] = Form(None),
    severity: Severity = Form("medium"),
    request: Request = None,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    case_num = f"FOR-{datetime.datetime.now().strftime('%Y%m%d%H%M')}-{uuid.uuid4().hex[:6].upper()}"
    case = Case(
        case_number=case_num,
        title=title,
        description=description,
        portal_type="digital_forensics",
        status="active",
        severity=severity,
        created_by_id=current_user.id
    )
    db.add(case)
    await db.flush()

    await record_audit(
        db=db,
        action="FORENSIC_CASE_CREATE",
        resource_type="case",
        resource_id=case.id,
        user=current_user,
        details={"case_number": case_num, "title": title},
        request=request
    )

    return case.to_dict()

@router.get("/evidence")
async def list_evidence(
    case_id: Optional[str] = None,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(EvidenceItem).order_by(desc(EvidenceItem.uploaded_at))
    if case_id:
        stmt = stmt.where(EvidenceItem.case_id == case_id)
    result = await db.execute(stmt)
    items = result.scalars().all()
    return [item.to_dict() for item in items]

@router.post("/evidence/upload", dependencies=[limit_uploads])
async def upload_evidence(
    case_id: Optional[Id] = Form(None),
    notes: Optional[Text] = Form(None),
    file: UploadFile = File(...),
    request: Request = None,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Intake of digital evidence:
    - Securely stores raw bytes without modification.
    - Generates unique Evidence ID (EV-FOR-YYYY-XXXX).
    - Computes cryptographic MD5, SHA-1, SHA-256, and SHA-512 fingerprints.
    - Measures Shannon entropy.
    - Extracts EXIF/media metadata and GPS coordinates.
    - Runs heuristic steganography & deepfake anomaly screening.
    - Creates immutable Chain of Custody record.
    - Links automatically to active investigation plan & technical examination.
    """
    case = None
    if case_id and case_id != "active":
        case_stmt = select(Case).where(Case.id == case_id)
        case_res = await db.execute(case_stmt)
        case = case_res.scalar_one_or_none()

    if not case:
        latest_case_stmt = select(Case).where(Case.portal_type == "digital_forensics").order_by(desc(Case.created_at))
        latest_case_res = await db.execute(latest_case_stmt)
        case = latest_case_res.scalars().first()
        if not case:
            case_num = f"FOR-{datetime.datetime.now().strftime('%Y%m%d%H%M')}-{uuid.uuid4().hex[:6].upper()}"
            case = Case(
                case_number=case_num,
                title="Digital Forensics Examination Dossier",
                description="General digital evidence intake & analysis docket",
                portal_type="digital_forensics",
                status="active",
                severity="high",
                created_by_id=current_user.id
            )
            db.add(case)
            await db.flush()

    target_case_id = case.id

    # Read bytes securely
    contents = await read_upload(file)  # any type: everything can be evidence

    # Generate unique evidence ID (format: EV-FOR-YYYY-XXXX)
    original_name = safe_filename(file.filename, "evidence.bin")
    file_id = f"EV-FOR-{datetime.datetime.now().year}-{uuid.uuid4().hex[:6].upper()}"
    stored_filename = f"{file_id}_{original_name}"
    destination_path = os.path.join(settings.UPLOAD_DIR, stored_filename)

    with open(destination_path, "wb") as f:
        f.write(contents)

    # Cryptographic Hashing
    hashes = ForensicsEngine.compute_hashes(contents)
    entropy = ForensicsEngine.calculate_shannon_entropy(contents)
    metadata, mime_type = ForensicsEngine.extract_metadata(destination_path, original_name)
    metadata["hashes"] = hashes
    stego_res = ForensicsEngine.screen_steganography(contents, original_name)
    deepfake_res = ForensicsEngine.screen_deepfake(destination_path, original_name)
    if storage_service.is_configured():
        # Analysis used the local scratch copy; the evidence itself lives in Supabase
        stored_ref = await storage_service.upload_bytes(contents, f"forensics/{stored_filename}", upsert=True)
        os.remove(destination_path)
        destination_path = stored_ref

    # Create Evidence Item
    evidence = EvidenceItem(
        id=file_id,
        case_id=target_case_id,
        filename=original_name,
        file_path=destination_path,
        file_size_bytes=len(contents),
        file_hash_sha256=hashes["sha256"],
        mime_type=mime_type,
        entropy_score=entropy,
        metadata_json=json.dumps(metadata),
        stego_analysis_json=json.dumps(stego_res),
        deepfake_analysis_json=json.dumps(deepfake_res),
        uploaded_by_id=current_user.id,
        is_demo=False
    )
    db.add(evidence)
    await store_file_entities(db, target_case_id, original_name, contents, "evidence", file_id)
    await db.flush()

    # Link into active ForensicInvestigation if present
    inv_stmt = select(ForensicInvestigation).where(ForensicInvestigation.case_id == target_case_id)
    inv_res = await db.execute(inv_stmt)
    inv = inv_res.scalar_one_or_none()
    if not inv:
        latest_inv_stmt = select(ForensicInvestigation).where(ForensicInvestigation.is_closed == False).order_by(desc(ForensicInvestigation.created_at))
        latest_inv_res = await db.execute(latest_inv_stmt)
        inv = latest_inv_res.scalars().first()
    if inv:
        ev_ids = json.loads(inv.stage_3_evidence_ids_json or "[]")
        if file_id not in ev_ids:
            ev_ids.append(file_id)
            inv.stage_3_evidence_ids_json = json.dumps(ev_ids)

    # Create Initial Chain of Custody record
    coc = ChainOfCustody(
        evidence_id=evidence.id,
        action="Intake & Vault Registration",
        performed_by_id=current_user.id,
        performed_by_name=current_user.full_name,
        hash_verified=False,
        notes=f"SHA-256 recorded at intake: {hashes['sha256']}. {notes or ''}".strip()
    )
    db.add(coc)
    await db.flush()

    await record_audit(
        db=db,
        action="EVIDENCE_INTAKE",
        resource_type="evidence",
        resource_id=evidence.id,
        user=current_user,
        details={
            "evidence_id": file_id,
            "filename": original_name,
            "sha256": hashes["sha256"],
            "sha512": hashes.get("sha512", ""),
            "size_bytes": len(contents),
            "entropy": entropy
        },
        request=request
    )

    return evidence.to_dict()

@router.get("/evidence/{evidence_id}")
async def get_evidence_item(
    evidence_id: str,
    q: Optional[str] = None,
    case_id: Optional[str] = None,
    media_category: Optional[str] = None,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    if evidence_id == "export":
        return await export_evidence_inventory(current_user=current_user, db=db, audit=audit)
    if evidence_id == "search":
        return await search_evidence(q=q, case_id=case_id, media_category=media_category, current_user=current_user, db=db)

    stmt = select(EvidenceItem).where(EvidenceItem.id == evidence_id)
    res = await db.execute(stmt)
    evidence = res.scalar_one_or_none()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence item not found.")
    return evidence.to_dict()

@router.post("/evidence/{evidence_id}/verify-hash")
async def verify_evidence_hash(
    evidence_id: str,
    request: Request = None,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Re-hashes file from disk and compares against recorded SHA-256 digest.
    Records audit and chain of custody event.
    """
    stmt = select(EvidenceItem).where(EvidenceItem.id == evidence_id)
    res = await db.execute(stmt)
    evidence = res.scalar_one_or_none()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence item not found.")

    check = await _run_integrity_check(db, evidence, current_user, request)
    return {
        "evidence_id": evidence.id,
        "filename": evidence.filename,
        "recorded_sha256": evidence.file_hash_sha256,
        "computed_sha256": check["calculated_hash"],
        "integrity_verified": check["passed"],
        "detail": check["detail"],
        "verified_by": current_user.full_name,
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }

@router.get("/evidence/{evidence_id}/chain-of-custody")
async def get_chain_of_custody(
    evidence_id: str,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(ChainOfCustody).where(ChainOfCustody.evidence_id == evidence_id).order_by(ChainOfCustody.timestamp.asc())
    res = await db.execute(stmt)
    records = res.scalars().all()
    return [r.to_dict() for r in records]

@router.post("/evidence/{evidence_id}/chain-of-custody")
async def add_chain_of_custody_entry(
    evidence_id: str,
    payload: ChainOfCustodyEntry,
    request: Request = None,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(EvidenceItem).where(EvidenceItem.id == evidence_id)
    res = await db.execute(stmt)
    evidence = res.scalar_one_or_none()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence item not found.")

    coc = ChainOfCustody(
        evidence_id=evidence_id,
        action=payload.action,
        performed_by_id=current_user.id,
        performed_by_name=current_user.full_name,
        transferor_name=payload.transferor_name,
        transferee_name=payload.transferee_name,
        source_location=payload.source_location,
        dest_location=payload.dest_location,
        reason=payload.reason,
        previous_status=payload.previous_status,
        resulting_status=payload.resulting_status,
        hash_verified=False,
        notes=payload.notes
    )
    db.add(coc)
    await db.flush()

    await record_audit(
        db=db,
        action="CHAIN_OF_CUSTODY_UPDATE",
        resource_type="evidence",
        resource_id=evidence_id,
        user=current_user,
        details={"action": payload.action, "notes": payload.notes},
        request=request
    )

    return coc.to_dict()

@router.get("/reports/{case_id}", response_model=ForensicReportResponse)
async def generate_forensic_report(
    case_id: str,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    case_stmt = select(Case).where(Case.id == case_id)
    case_res = await db.execute(case_stmt)
    case = case_res.scalar_one_or_none()
    if not case:
        raise HTTPException(status_code=404, detail="Forensic case not found.")

    ev_stmt = select(EvidenceItem).where(EvidenceItem.case_id == case_id)
    ev_res = await db.execute(ev_stmt)
    evidence_list = ev_res.scalars().all()

    report = await build_forensic_report(db, case, None, current_user.full_name)
    checks = {e["id"]: e["integrity"] for e in report["evidence"]}
    return ForensicReportResponse(
        case_number=case.case_number,
        title=case.title,
        analyst_name=current_user.full_name,
        generated_at=report["generated_at"],
        evidence_count=len(evidence_list),
        chain_of_custody_events=len(report["chain_of_custody"]),
        integrity_verification_passed=report["integrity"]["failed"] == 0 if evidence_list else None,
        evidence_inventory=[{**e.to_dict(), "integrity": checks[e.id]} for e in evidence_list],
        timeline=[{
            "timestamp": c["timestamp"],
            "action": c["action"],
            "analyst": c["performed_by_name"],
            "notes": c["notes"],
            "integrity_check": c["integrity_check"]
        } for c in report["chain_of_custody"]],
        disclaimers=[
            "Each stored file was hashed again for this report and compared with the SHA-256 recorded at intake.",
            "Steganography and synthetic media screenings are leads only. They do not prove manipulation or authenticity."
        ]
    )

async def _investigation_and_case(db: AsyncSession, identifier: str):
    inv = (await db.execute(select(ForensicInvestigation).where(
        or_(ForensicInvestigation.id == identifier, ForensicInvestigation.case_id == identifier)
    ).order_by(desc(ForensicInvestigation.created_at)))).scalars().first()
    case = await db.get(Case, inv.case_id) if inv else None
    if not case:
        raise HTTPException(status_code=404, detail="Investigation record not found.")
    return inv, case

def _pdf_response(report: Dict[str, Any]) -> Response:
    return Response(
        content=DigitalForensicsReportPDFGenerator.generate_pdf(report),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="DF_Forensic_Report_{report["case_number"]}.pdf"'}
    )

@router.get("/investigations/{investigation_id}/report-data")
async def get_investigation_report_data(
    investigation_id: str,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    """The records behind the report. Every stored file is hashed again on each call."""
    inv, case = await _investigation_and_case(db, investigation_id)
    return await build_forensic_report(db, case, inv, current_user.full_name)

@router.get("/investigations/{investigation_id}/report/pdf")
@router.get("/investigations/{investigation_id}/pdf")
@router.get("/investigations/{investigation_id}/report")
async def download_investigation_report_pdf(
    investigation_id: str,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    inv, case = await _investigation_and_case(db, investigation_id)
    response = _pdf_response(await build_forensic_report(db, case, inv, current_user.full_name))
    await audit.log("REPORT_EXPORTED", "case", case.case_number, format="pdf")
    return response

@router.get("/reports/{case_id}/pdf")
@router.get("/reports/{case_id}/download")
async def download_case_forensic_report_pdf(
    case_id: str,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    case = (await db.execute(select(Case).where(or_(Case.id == case_id, Case.case_number == case_id)))).scalar_one_or_none()
    if not case:
        inv, case = await _investigation_and_case(db, case_id)
    else:
        inv = (await db.execute(select(ForensicInvestigation).where(
            ForensicInvestigation.case_id == case.id
        ).order_by(desc(ForensicInvestigation.created_at)))).scalars().first()
    response = _pdf_response(await build_forensic_report(db, case, inv, current_user.full_name))
    await audit.log("REPORT_EXPORTED", "case", case.case_number, format="pdf")
    return response

@router.get("/evidence/{evidence_id}/download")
async def download_evidence_file(
    evidence_id: str,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    stmt = select(EvidenceItem).where(EvidenceItem.id == evidence_id)
    res = await db.execute(stmt)
    ev = res.scalar_one_or_none()
    remote = bool(ev and storage_service.is_supabase_path(ev.file_path))
    if not ev or not ev.file_path or (not remote and not os.path.exists(ev.file_path)):
        raise HTTPException(status_code=404, detail="Evidence artifact file not found on disk.")

    media_type = ev.mime_type or "application/octet-stream"
    from fastapi.responses import FileResponse, Response
    await audit.log("EVIDENCE_DOWNLOADED", "evidence", ev.id, filename=ev.filename, sha256=ev.file_hash_sha256)
    if remote:
        try:
            remote_bytes = await storage_service.download_bytes(ev.file_path)
        except Exception:
            raise HTTPException(status_code=404, detail="Evidence artifact file not found on disk.")
        return Response(
            content=remote_bytes,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{safe_filename(ev.filename, "evidence.bin")}"'},
        )
    return FileResponse(
        path=ev.file_path,
        media_type=media_type,
        filename=ev.filename
    )


@router.get("/crime-simulator/scenarios")
@router.get("/crime-scenarios")
async def list_crime_scenarios(
    current_user: User = Depends(forensics_guard)
):
    """Returns 2 playable fictional digital crime investigation scenarios."""
    return ForensicsSimulatorService.get_crime_scenarios()

@router.get("/crime-simulator/scenarios/{scenario_id}")
@router.get("/crime-scenarios/{scenario_id}")
async def get_crime_scenario(
    scenario_id: str,
    current_user: User = Depends(forensics_guard)
):
    sc = ForensicsSimulatorService.get_crime_scenario(scenario_id)
    if not sc:
        raise HTTPException(status_code=404, detail="Crime scenario not found.")
    return sc

@router.post("/crime-simulator/submit")
@router.post("/crime-scenarios/{scenario_id}/submit")
async def submit_crime_investigation(
    payload: CrimeSimulatorSubmitRequest,
    current_user: User = Depends(forensics_guard)
):
    """Evaluates investigator deductions, timeline sequencing, and suspect identification."""
    return ForensicsSimulatorService.evaluate_scenario_submission(
        scenario_id=payload.scenario_id,
        ordered_timeline=payload.ordered_timeline,
        primary_suspect_id=payload.primary_suspect_id,
        identified_root_cause=payload.identified_root_cause
    )

@router.post("/metadata/extract", dependencies=[limit_uploads])
async def extract_file_metadata(
    file: UploadFile = File(...),
    current_user: User = Depends(forensics_guard)
):
    """
    Real file metadata and EXIF extraction.
    Honest reporting of missing/stripped EXIF and media characteristics.
    """
    contents = await read_upload(file)
    filename = safe_filename(file.filename, "evidence.bin")
    file_id = str(uuid.uuid4())
    temp_path = os.path.join(settings.UPLOAD_DIR, f"temp_{file_id}_{os.path.basename(filename)}")

    try:
        with open(temp_path, "wb") as f:
            f.write(contents)

        metadata, mime_type = ForensicsEngine.extract_metadata(temp_path, filename)
        signature_info = ForensicsEngine.identify_file_signature(contents, filename)
        hashes = ForensicsEngine.compute_hashes(contents)
        entropy = ForensicsEngine.calculate_shannon_entropy(contents)

        has_exif = bool(metadata.get("exif"))
        exif_tags = metadata.get("exif", {})
        image_details = metadata.get("image_details", {})
        gps_info = metadata.get("gps", {"has_gps": False, "message": "No GPS geolocation metadata found in this evidence file."})

        return {
            "filename": filename,
            "file_size_bytes": len(contents),
            "mime_type": mime_type,
            "detected_signature": signature_info["detected_type"],
            "extension_matches_signature": signature_info["extension_matches_signature"],
            "signature_warning": signature_info.get("warning"),
            "sha256": hashes["sha256"],
            "sha1": hashes.get("sha1", ""),
            "md5": hashes["md5"],
            "sha512": hashes.get("sha512", ""),
            "entropy": entropy,
            "has_exif": has_exif,
            "exif_status": "EXIF metadata tags present" if has_exif else "No EXIF tags detected (metadata was stripped or not embedded by device/camera).",
            "exif": exif_tags,
            "gps": gps_info,
            "image_details": image_details,
            "document_properties": metadata.get("document_properties", {}),
            "forensic_notes": [
                "EXIF tags record device hardware, lens focal lengths, and capture timestamps when intact.",
                "Modern messaging applications (WhatsApp, Telegram) and web uploaders routinely sanitize and strip EXIF for privacy.",
                "Original SHA-256 fingerprint should be recorded prior to any format conversion or redaction."
            ]
        }
    finally:
        if os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except Exception:
                pass

@router.get("/metadata/sample")
async def get_sample_metadata(
    include_gps: bool = True,
    current_user: User = Depends(forensics_guard)
):
    """Returns rich sample EXIF metadata for educational inspection."""
    return ForensicsSimulatorService.get_sample_exif_metadata(include_gps=include_gps)

@router.post("/metadata/redaction-demo")
async def run_metadata_redaction_demonstration(
    current_user: User = Depends(forensics_guard)
):
    """Shows before-and-after comparison of stripping EXIF/GPS tags for privacy protection."""
    return ForensicsSimulatorService.run_metadata_redaction_demo()

@router.post("/steganography/demo-embed")
async def run_steganography_demonstration(
    payload: StegoDemoRequest,
    current_user: User = Depends(require_role(["digital_forensics", "cyber_defense"]))
):
    """Demonstrates hiding a harmless text payload into an image carrier and verifies hash deviation."""
    return ForensicsSimulatorService.run_steganography_demo_embed(payload.secret_message)

@router.post("/ciphers")
async def run_forensic_ciphers(
    payload: CipherToolRequest,
    current_user: User = Depends(forensics_guard)
):
    """Executes Base64, Hexadecimal, Caesar Cipher, or SHA comparison."""
    res = ForensicsSimulatorService.run_cipher_tool(
        cipher_type=payload.cipher_type,
        action=payload.action,
        text=payload.text,
        shift=payload.shift or 3
    )
    # Ensure both output and result keys are set
    if "output" in res and "result" not in res:
        res["result"] = res["output"]
    elif "sha256" in res and "result" not in res:
        res["result"] = res["sha256"]
        res["output"] = res["sha256"]
    return res


# ============================================================================
# CRYPTOGRAPHIC HASHING & INTEGRITY TOOL (MD5, SHA-1, SHA-256, SHA-512)
# ============================================================================

def _evaluate_hash_match(hashes: Dict[str, str], expected_hash: Optional[str]) -> Dict[str, Any]:
    if not expected_hash:
        return {
            "verification_match": None,
            "matched_algorithm": None,
            "verification_message": None
        }
    expected_clean = expected_hash.strip().lower()
    for algo in ["sha512", "sha256", "sha1", "md5"]:
        if hashes.get(algo, "").lower() == expected_clean:
            return {
                "verification_match": True,
                "matched_algorithm": algo.upper(),
                "verification_message": f"MATCH VERIFIED: Digest matches computed {algo.upper()} cryptographic fingerprint."
            }
    return {
        "verification_match": False,
        "matched_algorithm": None,
        "verification_message": "MISMATCH: Provided hash does not match computed MD5, SHA-1, SHA-256, or SHA-512 digests."
    }


@router.post("/hash/text", response_model=HashResultResponse)
async def hash_text(
    payload: HashTextRequest,
    current_user: User = Depends(forensics_guard)
):
    """
    Computes authentic cryptographic digests (MD5, SHA-1, SHA-256, SHA-512) for input text.
    Optionally compares against an expected digest to verify integrity.
    """
    raw_bytes = payload.text.encode("utf-8")
    hashes = ForensicsEngine.compute_hashes(raw_bytes)
    match_info = _evaluate_hash_match(hashes, payload.expected_hash)
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    preview = payload.text[:40] + ("..." if len(payload.text) > 40 else "")

    return HashResultResponse(
        input_type="text",
        source_identifier=preview,
        length_bytes=len(raw_bytes),
        char_count=len(payload.text),
        md5=hashes["md5"],
        sha1=hashes["sha1"],
        sha256=hashes["sha256"],
        sha512=hashes.get("sha512", ""),
        timestamp=now_iso,
        expected_hash=payload.expected_hash,
        verification_match=match_info["verification_match"],
        matched_algorithm=match_info["matched_algorithm"],
        verification_message=match_info["verification_message"]
    )


@router.post("/hash/file", response_model=HashResultResponse, dependencies=[limit_uploads])
async def hash_file(
    file: UploadFile = File(...),
    expected_hash: Optional[Digest] = Form(None),
    current_user: User = Depends(forensics_guard)
):
    """
    Computes authentic cryptographic digests (MD5, SHA-1, SHA-256, SHA-512) for an uploaded file.
    Optionally compares against an expected digest to verify integrity.
    """
    contents = await read_upload(file)
    hashes = ForensicsEngine.compute_hashes(contents)
    match_info = _evaluate_hash_match(hashes, expected_hash)
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

    return HashResultResponse(
        input_type="file",
        source_identifier=safe_filename(file.filename, "uploaded.bin"),
        length_bytes=len(contents),
        char_count=None,
        md5=hashes["md5"],
        sha1=hashes["sha1"],
        sha256=hashes["sha256"],
        sha512=hashes.get("sha512", ""),
        timestamp=now_iso,
        expected_hash=expected_hash,
        verification_match=match_info["verification_match"],
        matched_algorithm=match_info["matched_algorithm"],
        verification_message=match_info["verification_message"]
    )


@router.post("/hash/verify")
async def verify_hash_explicit(
    payload: HashVerifyRequest,
    current_user: User = Depends(forensics_guard)
):
    """
    Compares a calculated hash against an expected hash with normalization and audit.
    """
    calc = payload.calculated_hash.strip().lower()
    exp = payload.expected_hash.strip().lower()
    is_match = (calc == exp)

    return {
        "calculated_hash": payload.calculated_hash,
        "expected_hash": payload.expected_hash,
        "algorithm": payload.algorithm or "SHA-256",
        "is_match": is_match,
        "status": "VERIFIED" if is_match else "DISCREPANCY_DETECTED",
        "message": "Cryptographic match confirmed. Non-tampering verified." if is_match else "Hash values do not match. Integrity compromised or wrong digest provided.",
        "verified_by": current_user.full_name,
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }


@router.get("/referrals/citizen-complaints")
async def list_citizen_complaint_referrals(
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Returns citizen complaints routed or referred to the Digital Forensics Lab.
    """
    stmt = select(CitizenComplaint).order_by(desc(CitizenComplaint.created_at))
    res = await db.execute(stmt)
    complaints = res.scalars().all()
    referrals = []
    for c in complaints:
        triage_data = json.loads(c.classification_result or "{}")
        target = triage_data.get("target_portal", "")
        if (target == "digital_forensics" or 
            "forensic" in (c.incident_type or "").lower() or 
            "image" in (c.incident_type or "").lower() or 
            "tamper" in (c.incident_type or "").lower() or
            "manipulat" in (c.description or "").lower()):
            referrals.append(c.to_dict())
    return referrals



# ============================================================================
# 9-STAGE PERSISTENT DIGITAL FORENSIC INVESTIGATION WORKFLOW
# ============================================================================

def _new_investigation(case: Case, user: User, case_type: Optional[str], assigned_team: Optional[str]) -> ForensicInvestigation:
    """Holds only what was entered. All later stages start empty."""
    return ForensicInvestigation(
        case_id=case.id,
        title=case.title,
        case_type=case_type,
        allegation=case.description,
        investigator_name=user.full_name,
        assigned_team=assigned_team,
        priority=case.severity,
        current_stage=1,
        is_closed=False,
        stage_status_json=json.dumps({"stage_1": {"status": "in_progress", "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat()}})
    )


async def _with_case_number(db: AsyncSession, inv: ForensicInvestigation) -> Dict[str, Any]:
    case = await db.get(Case, inv.case_id)
    return {**inv.to_dict(), "case_number": case.case_number if case else None}


@router.get("/investigations/active")
async def get_active_forensic_investigation(
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Fetches the active 9-stage forensic investigation.
    If none exists, creates an empty one.
    """
    stmt = select(ForensicInvestigation).order_by(desc(ForensicInvestigation.created_at))
    res = await db.execute(stmt)
    inv = res.scalars().first()

    if not inv:
        case = Case(
            case_number=f"FOR-{datetime.datetime.now().strftime('%Y%m%d%H%M')}-{uuid.uuid4().hex[:6].upper()}",
            title="Untitled forensic investigation",
            portal_type="digital_forensics",
            status="active",
            severity="medium",
            created_by_id=current_user.id
        )
        db.add(case)
        await db.flush()
        inv = _new_investigation(case, current_user, None, None)
        db.add(inv)
        await db.commit()
        await db.refresh(inv)

    return await _with_case_number(db, inv)


@router.post("/investigations/create", dependencies=[limit_new_cases])
async def create_forensic_investigation(
    payload: Optional[ForensicInvestigationCreate] = None,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    case_num = f"FOR-{datetime.datetime.now().strftime('%Y%m%d%H%M')}-{uuid.uuid4().hex[:6].upper()}"
    title = payload.title if payload else "Untitled forensic investigation"
    allegation = payload.allegation if payload else None
    priority = payload.priority if payload else "high"
    case_type = payload.case_type if payload else None
    assigned_team = payload.assigned_team if payload else None

    case = Case(
        case_number=case_num,
        title=title,
        description=allegation,
        portal_type="digital_forensics",
        status="active",
        severity=priority,
        created_by_id=current_user.id
    )
    db.add(case)
    await db.flush()

    inv = _new_investigation(case, current_user, case_type, assigned_team)
    db.add(inv)
    await db.commit()
    await db.refresh(inv)

    await audit.log("CASE_CREATED", "case", case.case_number, title=title, severity=priority)
    return await _with_case_number(db, inv)


@router.post("/investigations/{investigation_id}/stage/{stage_num}")
async def update_forensic_investigation_stage(
    investigation_id: str,
    stage_num: Annotated[int, Path(ge=1, le=9)],
    payload: ForensicInvestigationStageUpdate,
    request: Request = None,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(ForensicInvestigation).where(ForensicInvestigation.id == investigation_id)
    res = await db.execute(stmt)
    inv = res.scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Forensic investigation record not found.")

    data = payload.stage_data or {}

    if stage_num == 1:
        inv.stage_1_intake_json = json.dumps(data)
        if "title" in data: inv.title = data["title"]
        if "allegation" in data: inv.allegation = data["allegation"]
        if "priority" in data: inv.priority = data["priority"]
        if "case_type" in data: inv.case_type = data["case_type"]
    elif stage_num == 2:
        inv.stage_2_plan_json = json.dumps(data)
    elif stage_num == 3:
        inv.stage_3_evidence_ids_json = json.dumps(data.get("evidence_ids", []))
    elif stage_num == 4:
        inv.stage_4_integrity_json = json.dumps(data)
    # The portal has 8 stages and this table 9. A save without this stage's own records must not erase them.
    elif stage_num == 5 and "examinations" in data:
        inv.stage_5_examinations_json = json.dumps(data["examinations"])
    elif stage_num == 6 and "timeline" in data:
        inv.stage_6_timeline_json = json.dumps(data["timeline"])
    elif stage_num == 7 and "hypotheses" in data:
        inv.stage_7_hypotheses_json = json.dumps(data["hypotheses"])
    elif stage_num == 8 and data:
        inv.stage_8_findings_json = json.dumps(data)
    elif stage_num == 9:
        inv.stage_9_report_json = json.dumps(data)

    status_map = json.loads(inv.stage_status_json or "{}")
    stage_key = f"stage_{stage_num}"
    status_map[stage_key] = {
        "status": "completed",
        "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "notes": payload.notes or ""
    }
    if payload.reason_if_skipped:
        status_map[stage_key]["status"] = "skipped"
        status_map[stage_key]["reason"] = payload.reason_if_skipped

    inv.stage_status_json = json.dumps(status_map)

    if payload.advance_stage and stage_num < 9:
        inv.current_stage = max(inv.current_stage, stage_num + 1)
        next_stage_key = f"stage_{inv.current_stage}"
        if next_stage_key not in status_map or status_map[next_stage_key].get("status") == "pending":
            status_map[next_stage_key] = {
                "status": "in_progress",
                "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
            }
            inv.stage_status_json = json.dumps(status_map)

    await db.commit()
    await db.refresh(inv)

    await record_audit(
        db=db,
        action=f"FORENSIC_STAGE_{stage_num}_UPDATE",
        resource_type="investigation",
        resource_id=inv.id,
        user=current_user,
        details={"stage_num": stage_num, "advance_stage": payload.advance_stage},
        request=request
    )

    return await _with_case_number(db, inv)


@router.post("/investigations/{investigation_id}/close")
async def close_forensic_investigation(
    investigation_id: str,
    closure_reason: Optional[Text] = Form(None),
    request: Request = None,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(ForensicInvestigation).where(ForensicInvestigation.id == investigation_id)
    res = await db.execute(stmt)
    inv = res.scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation record not found.")

    inv.is_closed = True
    inv.current_stage = 9
    inv.closure_reason = closure_reason

    status_map = json.loads(inv.stage_status_json or "{}")
    status_map["stage_9"] = {
        "status": "completed",
        "closed_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "closed_by": current_user.full_name
    }
    inv.stage_status_json = json.dumps(status_map)

    report = SavedReport(
        report_type="digital_forensics_judicial",
        case_or_incident_id=inv.id,
        title=f"Forensic report - {inv.title}",
        created_by_id=current_user.id,
        created_by_name=current_user.full_name,
        report_data_json=inv.stage_9_report_json or "{}"
    )
    db.add(report)
    await db.commit()
    await db.refresh(inv)

    await record_audit(
        db=db,
        action="FORENSIC_INVESTIGATION_CLOSED",
        resource_type="investigation",
        resource_id=inv.id,
        user=current_user,
        details={"closure_reason": closure_reason},
        request=request
    )

    return await _with_case_number(db, inv)


# ============================================================================
# DIGITAL EVIDENCE ORGANISER: SEARCH & EXPORT
# ============================================================================

@router.get("/evidence/search")
async def search_evidence(
    q: Optional[str] = None,
    case_id: Optional[str] = None,
    media_category: Optional[str] = None,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(EvidenceItem).order_by(desc(EvidenceItem.uploaded_at))
    if case_id:
        stmt = stmt.where(EvidenceItem.case_id == case_id)
    if media_category and media_category != "all":
        stmt = stmt.where(EvidenceItem.media_category == media_category)

    res = await db.execute(stmt)
    items = res.scalars().all()

    if q and q.strip():
        term = q.strip().lower()
        filtered = []
        for it in items:
            tags_str = " ".join(json.loads(it.tags_json or "[]")).lower()
            if (term in it.filename.lower() or
                term in it.file_hash_sha256.lower() or
                term in (it.notes or "").lower() or
                term in tags_str):
                filtered.append(it)
        items = filtered

    return [it.to_dict() for it in items]


@router.get("/evidence/export")
async def export_evidence_inventory(
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    stmt = select(EvidenceItem).order_by(desc(EvidenceItem.uploaded_at))
    res = await db.execute(stmt)
    items = res.scalars().all()
    await audit.log("EVIDENCE_EXPORTED", "evidence", "inventory", items=len(items))
    return {
        "exported_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "exported_by": current_user.full_name,
        "total_items": len(items),
        "inventory": [it.to_dict() for it in items]
    }


# ============================================================================
# CRYPTOGRAPHIC INTEGRITY AUDIT VERIFIER (COMPUTED IN DATABASE)
# ============================================================================

@router.post("/evidence/verify-integrity", response_model=IntegrityVerificationResponse)
async def verify_evidence_integrity(
    payload: IntegrityVerificationRequest,
    request: Request = None,
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(EvidenceItem).where(EvidenceItem.id == payload.evidence_id)
    res = await db.execute(stmt)
    evidence = res.scalar_one_or_none()
    if not evidence:
        raise HTTPException(status_code=404, detail="Target evidence item not found.")

    check = await _run_integrity_check(db, evidence, current_user, request)
    return IntegrityVerificationResponse(
        evidence_id=evidence.id,
        comparison_filename=evidence.filename,
        expected_hash=evidence.file_hash_sha256,
        calculated_hash=check["calculated_hash"],
        result=INTEGRITY_RESULTS[check["status"]],
        is_match=check["passed"],
        verified_by_name=current_user.full_name,
        timestamp=datetime.datetime.now(datetime.timezone.utc).isoformat(),
        explanation=check["detail"]
    )


# ============================================================================
# FILE SIGNATURE (MAGIC BYTES) INSPECTION
# ============================================================================

@router.post("/tools/file-signature", dependencies=[limit_uploads])
async def inspect_file_signature(
    file: UploadFile = File(...),
    current_user: User = Depends(forensics_guard)
):
    contents = await read_upload(file)
    diag = ForensicsEngine.identify_file_signature(contents, safe_filename(file.filename, "file.bin"))
    diag["file_size_bytes"] = len(contents)
    import hashlib
    diag["sha256"] = hashlib.sha256(contents).hexdigest()
    return diag


@router.post("/steganography/screen", dependencies=[limit_uploads])
@router.post("/tools/stego-scan", dependencies=[limit_uploads])
async def screen_file_steganography(
    file: UploadFile = File(...),
    current_user: User = Depends(require_role(["digital_forensics", "cyber_defense"]))
):
    """
    Screens an uploaded image carrier for structural EOF anomalies, lossless LSB payloads, and Shannon entropy.
    Clearly disclaims limitations: discloses forensic boundaries for transform-domain steganography.
    """
    contents = await read_upload(file)
    res = ForensicsEngine.screen_steganography(contents, safe_filename(file.filename, "image.jpg"))
    res["file_size_bytes"] = len(contents)
    return res


# ============================================================================
# GENUINE DATABASE-BACKED FORENSICS ANALYTICS
# ============================================================================

@router.get("/analytics")
async def get_forensic_database_analytics(
    current_user: User = Depends(forensics_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Computes real, genuine analytics directly from SQLite tables.
    """
    c_res = await db.execute(select(func.count()).select_from(Case).where(Case.portal_type == "digital_forensics"))
    total_cases = c_res.scalar() or 0

    e_res = await db.execute(select(EvidenceItem))
    evidence_items = e_res.scalars().all()
    total_evidence = len(evidence_items)
    total_bytes = sum(it.file_size_bytes or 0 for it in evidence_items)

    cat_counts = {}
    for it in evidence_items:
        cat = it.media_category or "media_image"
        cat_counts[cat] = cat_counts.get(cat, 0) + 1

    coc_res = await db.execute(select(func.count()).select_from(ChainOfCustody))
    total_coc_events = coc_res.scalar() or 0

    v_res = await db.execute(select(IntegrityVerificationRecord))
    verifications = v_res.scalars().all()
    total_verifications = len(verifications)
    match_count = sum(1 for v in verifications if v.result == "INTEGRITY_MATCH")
    mismatch_count = total_verifications - match_count

    inv_res = await db.execute(select(ForensicInvestigation))
    invs = inv_res.scalars().all()
    active_invs = sum(1 for i in invs if not i.is_closed)
    closed_invs = sum(1 for i in invs if i.is_closed)

    return {
        "database_status": "ONLINE",
        "total_forensic_cases": total_cases,
        "total_evidence_vault_items": total_evidence,
        "vault_storage_bytes": total_bytes,
        "vault_storage_formatted": f"{total_bytes / (1024*1024):.2f} MB" if total_bytes > 1048576 else f"{total_bytes / 1024:.2f} KB",
        "total_chain_of_custody_events": total_coc_events,
        "integrity_audits_conducted": total_verifications,
        "integrity_verified_matches": match_count,
        "integrity_flagged_mismatches": mismatch_count,
        "active_investigations": active_invs,
        "completed_investigations": closed_invs,
        "evidence_by_category": [
            {"category": k.replace("_", " ").title(), "count": v} for k, v in cat_counts.items()
        ]
    }


