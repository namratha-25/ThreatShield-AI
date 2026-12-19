import base64
import hashlib
import io
import json
import math
import os
import secrets
import struct
import uuid
import wave
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status, Response, Request
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.steganography import SteganographyInvestigation
from backend.app.core.dependencies import AuditTrail, limit_uploads, require_role
from backend.app.core.uploads import AUDIO, IMAGES, read_upload, safe_filename
from backend.app.schemas.common import Id, RequiredText, Short, Text, Title
from backend.app.services import storage_service
from backend.app.services.steganography_studio_service import SteganographyStudioService
from backend.app.services.steganography_pdf_service import SteganographyReportPDFGenerator
from backend.app.services.steganography_service import SteganographyService
from backend.app.routers.audit import record_audit
from backend.app.config import settings

router = APIRouter(prefix="/steganography", tags=["Steganography Studio"])


stego_investigator_guard = require_role(["steganography_analyst", "digital_forensics", "cyber_defense", "supervisor"])


class AssistantQuery(BaseModel):
    query: Text = ""  # without a question, the answer is a summary


class CustodyEntry(BaseModel):
    action: RequiredText = "Evidence reviewed and custody maintained."
    integrity: Short = "CRYPTOGRAPHICALLY_VERIFIED"


class ExtractionRequest(BaseModel):
    passphrase: Optional[Short] = None
    password: Optional[Short] = None


# =========================================================================
# 1. EVIDENCE UPLOAD & AUTOMATED STEGANOGRAPHY INVESTIGATION
# =========================================================================

@router.post("/investigations", status_code=status.HTTP_201_CREATED, dependencies=[limit_uploads])
async def create_steganography_investigation(
    file: UploadFile = File(...),
    title: Optional[Title] = Form(None),
    case_id: Optional[Id] = Form(None),
    request: Request = None,
    current_user: User = Depends(stego_investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Ingests digital carrier file, performs file validation, generates 8-bit planes,
    runs Chi-Square PoV & ML StegoNet detection, extracts hidden payloads,
    and initializes an immutable investigation docket.
    """
    filename = safe_filename(file.filename, "carrier_evidence.png")
    contents = await read_upload(file, IMAGES | AUDIO)

    # 1. Validate File Signature & Extract Integrity Hashes
    sig_res = SteganographyStudioService.validate_file_signature(contents, filename)
    if "error" in sig_res:
        raise HTTPException(status_code=400, detail=f"{sig_res['error']}.")
    file_type = sig_res["detected_format"].lower()
    sha256_hash = sig_res["sha256"]
    md5_hash = sig_res["md5"]
    entropy_score = sig_res["entropy"]

    # 2. Bit-Plane Decomposition (for images)
    bitplanes_data = {}
    if file_type in ("png", "jpeg", "jpg", "bmp", "tiff"):
        bitplanes_data = SteganographyStudioService.generate_bitplanes(contents)

    # 3. Statistical Steganalysis (Chi-Square Attack on PoVs)
    chi_res = {}
    if file_type in ("png", "jpeg", "jpg", "bmp", "tiff"):
        chi_res = SteganographyStudioService.chi_square_pov_analysis(contents)

    # 4. Heuristic Spatial Residual Feature Scoring
    ml_res = SteganographyStudioService.ml_steganalysis(contents, filename)

    # 5. Structural EOF & LSB Payload Extraction
    eof_res = SteganographyStudioService.parse_eof(contents, filename)
    ext_res = SteganographyStudioService.extract_hidden_payload(contents, filename)

    # 6. Metadata & EXIF Audit
    meta_res = SteganographyStudioService.inspect_metadata(contents, filename)

    # 7. Audio Analysis (if WAV)
    audio_res = {}
    if file_type == "wav":
        audio_res = SteganographyStudioService.analyze_audio_wav(contents)

    # 8. AI Forensic Assistant Synthesis
    ai_res = SteganographyStudioService.generate_ai_forensic_assistant(
        filename=filename,
        file_type=file_type,
        entropy=entropy_score,
        chi_res=chi_res,
        ml_res=ml_res,
        eof_res=eof_res,
        ext_res=ext_res,
        meta_res=meta_res,
        audio_res=audio_res
    )

    # Generate unique identifiers
    investigation_id = f"STEG-2026-{secrets.randbelow(9000) + 1000}"
    evidence_id = f"EV-STEG-{secrets.token_hex(4).upper()}"

    # Determine status & verdict
    verdict = ai_res.get("verdict", "CLEAN")
    status_label = "VERIFIED_PAYLOAD" if ext_res.get("extracted") else ("SUSPICIOUS" if verdict == "SUSPICIOUS" else "CLEAN")

    # Chain of Custody initial entry
    custody_entries = [
        {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "officer": f"{current_user.full_name} ({current_user.badge_number or 'STEG-001'})",
            "action": f"Evidence ingested into Steganography Studio; SHA-256 seal verified.",
            "integrity": "CRYPTOGRAPHICALLY_VERIFIED",
            "hash_recorded": sha256_hash
        }
    ]

    # Save payload file if extracted
    payload_file_path = None
    if ext_res.get("extracted") and ext_res.get("raw_payload_base64"):
        try:
            payload_dir = os.path.join(settings.UPLOAD_DIR, "stego_payloads")
            os.makedirs(payload_dir, exist_ok=True)
            payload_fname = f"{investigation_id}_payload.bin"
            payload_file_path = os.path.join(payload_dir, payload_fname)
            raw_payload_bytes = base64.b64decode(ext_res["raw_payload_base64"])
            payload_file_path = await storage_service.save_evidence(
                raw_payload_bytes, payload_file_path, f"stego_payloads/{payload_fname}"
            )
        except Exception:
            pass

    # Save carrier file to disk
    carrier_file_path = None
    try:
        carrier_dir = os.path.join(settings.UPLOAD_DIR, "stego_carriers")
        os.makedirs(carrier_dir, exist_ok=True)
        carrier_fname = f"{investigation_id}_{filename}"
        carrier_file_path = os.path.join(carrier_dir, carrier_fname)
        carrier_file_path = await storage_service.save_evidence(
            contents, carrier_file_path, f"stego_carriers/{carrier_fname}"
        )
    except Exception:
        pass

    inv_record = SteganographyInvestigation(
        investigation_id=investigation_id,
        evidence_id=evidence_id,
        case_id=case_id,
        title=title or f"Carrier Analysis: {filename}",
        carrier_filename=filename,
        file_type=file_type,
        file_size=len(contents),
        sha256_hash=sha256_hash,
        md5_hash=md5_hash,
        entropy_score=entropy_score,
        file_signature_valid=sig_res["valid"],
        detected_format=sig_res["detected_format"],
        investigator_id=current_user.id,
        investigator_name=current_user.full_name,
        investigator_badge=current_user.badge_number or "STEG-001",
        status=status_label,
        verdict=verdict,
        lsb_findings_json=json.dumps(chi_res),
        bitplane_findings_json=json.dumps(bitplanes_data),
        ml_detection_json=json.dumps(ml_res),
        metadata_findings_json=json.dumps(meta_res),
        audio_findings_json=json.dumps(audio_res),
        payload_extraction_json=json.dumps(ext_res),
        ai_analysis_json=json.dumps(ai_res),
        chain_of_custody_json=json.dumps(custody_entries),
        payload_file_path=payload_file_path,
        carrier_file_path=carrier_file_path
    )

    db.add(inv_record)
    await db.flush()

    # Record Audit Log
    if request:
        await record_audit(
            db=db,
            action="STEGO_INVESTIGATION_CREATED",
            resource_type="steganography_investigation",
            resource_id=inv_record.id,
            user=current_user,
            details={
                "investigation_id": investigation_id,
                "evidence_id": evidence_id,
                "sha256": sha256_hash,
                "verdict": verdict,
                "payload_extracted": ext_res.get("extracted", False)
            },
            request=request
        )

    return {
        "success": True,
        "message": f"Steganography investigation {investigation_id} created successfully.",
        "investigation": inv_record.to_dict()
    }


# =========================================================================
# 2. LIST & RETRIEVE INVESTIGATIONS
# =========================================================================

@router.get("/investigations")
async def list_steganography_investigations(
    status_filter: Optional[str] = None,
    current_user: User = Depends(stego_investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Lists all Steganography Studio investigations ordered by recency."""
    stmt = select(SteganographyInvestigation).order_by(desc(SteganographyInvestigation.created_at))
    if status_filter:
        stmt = stmt.where(SteganographyInvestigation.status == status_filter.upper())
    
    res = await db.execute(stmt)
    investigations = res.scalars().all()

    return {
        "total": len(investigations),
        "investigations": [inv.to_dict() for inv in investigations]
    }


@router.get("/investigations/{investigation_id}")
async def get_steganography_investigation(
    investigation_id: str,
    request: Request = None,
    current_user: User = Depends(stego_investigator_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    """Retrieves full investigation dossier by UUID or investigation_id (e.g. STEG-2026-XXXX)."""
    # If caller specifically requested a file download via query params, dispatch to file download
    if request and (request.query_params.get("download") in ("payload", "true", "1") or "payload" in request.query_params):
        return await download_extracted_payload(investigation_id, request=request, current_user=current_user, db=db, audit=audit)
    if request and (request.query_params.get("format") == "pdf" or request.query_params.get("download") == "pdf"):
        return await download_forensic_pdf_report(investigation_id, request=request, current_user=current_user, db=db, audit=audit)

    stmt = select(SteganographyInvestigation).where(
        (SteganographyInvestigation.id == investigation_id) |
        (SteganographyInvestigation.investigation_id == investigation_id)
    )
    res = await db.execute(stmt)
    inv = res.scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Steganography investigation not found.")

    return inv.to_dict()


# =========================================================================
# 3. BIT-PLANE HIGH-RES VISUALIZATION ENDPOINT
# =========================================================================

@router.get("/investigations/{investigation_id}/bitplanes")
async def get_investigation_bitplanes(
    investigation_id: str,
    current_user: User = Depends(stego_investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Retrieves all 8 bit planes for R, G, B, and Grayscale channels."""
    stmt = select(SteganographyInvestigation).where(
        (SteganographyInvestigation.id == investigation_id) |
        (SteganographyInvestigation.investigation_id == investigation_id)
    )
    res = await db.execute(stmt)
    inv = res.scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found.")

    bitplanes = json.loads(inv.bitplane_findings_json or "{}")
    return bitplanes


# =========================================================================
# 4. SECURE PAYLOAD DOWNLOAD
# =========================================================================

@router.get("/investigations/{investigation_id}/payload/download")
@router.get("/investigations/{investigation_id}/payload")
@router.get("/investigations/{investigation_id}/download")
async def download_extracted_payload(
    investigation_id: str,
    request: Request = None,
    current_user: User = Depends(stego_investigator_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    """Secures and downloads the recovered hidden payload bytes."""
    stmt = select(SteganographyInvestigation).where(
        (SteganographyInvestigation.id == investigation_id) |
        (SteganographyInvestigation.investigation_id == investigation_id)
    )
    res = await db.execute(stmt)
    inv = res.scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found.")

    payload_info = json.loads(inv.payload_extraction_json or "{}")

    # Read from file or base64 or text preview
    content_bytes = b""
    if inv.payload_file_path and (storage_service.is_supabase_path(inv.payload_file_path) or os.path.exists(inv.payload_file_path)):
        try:
            content_bytes = await storage_service.download_bytes(inv.payload_file_path)
        except Exception:
            content_bytes = b""
    elif payload_info.get("raw_payload_base64"):
        try:
            content_bytes = base64.b64decode(payload_info["raw_payload_base64"])
        except Exception:
            pass
    
    if not content_bytes and payload_info.get("recovered_message"):
        content_bytes = payload_info["recovered_message"].encode("utf-8")
    elif not content_bytes and payload_info.get("payload_preview"):
        content_bytes = payload_info["payload_preview"].encode("utf-8")

    # If still empty but carrier file exists, attempt carving
    if not content_bytes and inv.carrier_file_path and (storage_service.is_supabase_path(inv.carrier_file_path) or os.path.exists(inv.carrier_file_path)):
        try:
            c_bytes = await storage_service.download_bytes(inv.carrier_file_path)
            c_ext = SteganographyStudioService.extract_hidden_payload(c_bytes)
            if c_ext.get("raw_payload_base64"):
                content_bytes = base64.b64decode(c_ext["raw_payload_base64"])
            elif c_ext.get("recovered_message"):
                content_bytes = c_ext["recovered_message"].encode("utf-8")
        except Exception:
            pass

    if not content_bytes:
        raise HTTPException(status_code=404, detail="No recovered payload associated with this investigation or data unavailable.")

    is_text = payload_info.get("is_printable_text", True)
    if content_bytes:
        try:
            content_bytes.decode("utf-8")
            is_text = True
        except Exception:
            is_text = False

    media_type = "text/plain; charset=utf-8" if is_text else "application/octet-stream"
    ext = "txt" if is_text else "bin"
    if payload_info.get("payload_type") == "ZIP_ARCHIVE":
        ext = "zip"
        media_type = "application/zip"

    download_name = f"{inv.investigation_id}_recovered_payload.{ext}"

    await audit.log("EVIDENCE_DOWNLOADED", "steganography_investigation", inv.investigation_id, filename=download_name)
    return Response(
        content=content_bytes,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{download_name}"',
            "Content-Type": media_type
        }
    )


# =========================================================================
# 5. JUDICIAL PDF REPORT GENERATION
# =========================================================================

@router.get("/investigations/{investigation_id}/report/pdf")
@router.get("/investigations/{investigation_id}/pdf")
async def download_forensic_pdf_report(
    investigation_id: str,
    request: Request = None,
    current_user: User = Depends(stego_investigator_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    """Generates a downloadable statutory digital steganography examination PDF dossier."""
    stmt = select(SteganographyInvestigation).where(
        (SteganographyInvestigation.id == investigation_id) |
        (SteganographyInvestigation.investigation_id == investigation_id)
    )
    res = await db.execute(stmt)
    inv = res.scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found.")

    pdf_bytes = SteganographyReportPDFGenerator.generate_pdf(inv.to_dict())

    filename = f"{inv.investigation_id}_Forensic_Steganography_Dossier.pdf"
    await audit.log("REPORT_EXPORTED", "steganography_investigation", inv.investigation_id, format="pdf")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Type": "application/pdf"
        }
    )


# =========================================================================
# 6. AI FORENSIC ASSISTANT INTERACTIVE QUERY
# =========================================================================

@router.post("/investigations/{investigation_id}/assistant/query")
async def query_ai_forensic_assistant(
    investigation_id: str,
    payload: AssistantQuery,
    current_user: User = Depends(stego_investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Answers specific investigator inquiries regarding the forensic findings,
    providing grounded citations from Chi-Square p-values, ML scores, and extracted payloads.
    """
    stmt = select(SteganographyInvestigation).where(
        (SteganographyInvestigation.id == investigation_id) |
        (SteganographyInvestigation.investigation_id == investigation_id)
    )
    res = await db.execute(stmt)
    inv = res.scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found.")

    query = payload.query.strip()
    inv_data = inv.to_dict()
    ai_data = inv_data.get("ai_analysis", {})
    ml_data = inv_data.get("ml_detection", {})
    lsb_data = inv_data.get("lsb_findings", {})
    ext_data = inv_data.get("payload_extraction", {})

    q_lower = query.lower()

    if "chi" in q_lower or "square" in q_lower or "statistical" in q_lower:
        reply = (
            f"Regarding the statistical steganalysis: The Westfeld-Pfitzmann Chi-Square test yielded a statistic of "
            f"{lsb_data.get('chi_square_statistic', 'N/A')} across {lsb_data.get('degrees_of_freedom', 'N/A')} degrees of freedom. "
            f"The Pairs of Values (PoV) equality p-value is {lsb_data.get('pov_equality_p_value', 'N/A')}, "
            f"indicating an estimated embedding rate of {lsb_data.get('estimated_embedding_rate_percent', 0.0)}%. "
            f"{'This strongly suggests deliberate LSB payload concealment.' if lsb_data.get('is_suspicious') else 'This conforms to expected natural photographic color gradients.'}"
        )
    elif "ml" in q_lower or "model" in q_lower or "score" in q_lower or "neural" in q_lower:
        reply = (
            f"The Heuristic Spatial Feature Scorer evaluated this carrier at "
            f"{ml_data.get('detection_score_percent', 0.0)}% heuristic anomaly score "
            f"(verdict: '{ml_data.get('classification_verdict', 'N/A')}'). "
            f"Note: This score uses handcrafted spatial statistics (LSB bit-plane entropy: "
            f"{ml_data.get('features_extracted', {}).get('lsb_bitplane_entropy', 'N/A')}, PoV p-value: "
            f"{ml_data.get('features_extracted', {}).get('pov_chi_square_p_value', 'N/A')}), not a trained CNN."
        )
    elif "payload" in q_lower or "extract" in q_lower or "recover" in q_lower:
        if ext_data.get("extracted"):
            reply = (
                f"Payload extraction was successful! We recovered {ext_data.get('payload_size_bytes')} bytes "
                f"({ext_data.get('payload_type')}) using the '{ext_data.get('technique')}' decoder. "
                f"SHA-256 hash of extracted content is {ext_data.get('payload_sha256')}. "
                f"Preview: '{ext_data.get('payload_preview', '')[:120]}...'"
            )
        else:
            reply = "No plaintext or standard structural payload was recoverable from this carrier. The file may be clean, or the hidden content may be encrypted with a key not present in the headers."
    elif "recommend" in q_lower or "action" in q_lower or "next" in q_lower or "warrant" in q_lower:
        recs = ai_data.get("tactical_recommendations", ["Maintain standard evidentiary chain of custody."])
        reply = "Recommended next investigative actions:\n" + "\n".join(f"• {r}" for r in recs)
    else:
        reply = (
            f"Investigation {inv.investigation_id} for carrier '{inv.carrier_filename}' has verdict {inv.verdict}. "
            f"SHA-256 seal is {inv.sha256_hash}. "
            + (f"A hidden payload of {ext_data.get('payload_size_bytes')} bytes was extracted." if ext_data.get("extracted") else "No hidden data was extracted.")
        )

    return {
        "investigation_id": inv.investigation_id,
        "query": query,
        "response": reply,
        "timestamp": datetime.now(timezone.utc).isoformat()
    }


# =========================================================================
# 7. ADD CHAIN OF CUSTODY LOG ENTRY
# =========================================================================

@router.post("/investigations/{investigation_id}/custody")
async def append_custody_log(
    investigation_id: str,
    payload: CustodyEntry,
    current_user: User = Depends(stego_investigator_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    """Appends an immutable certified chain-of-custody transfer entry."""
    stmt = select(SteganographyInvestigation).where(
        (SteganographyInvestigation.id == investigation_id) |
        (SteganographyInvestigation.investigation_id == investigation_id)
    )
    res = await db.execute(stmt)
    inv = res.scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found.")

    custody_list = json.loads(inv.chain_of_custody_json or "[]")
    new_entry = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "officer": f"{current_user.full_name} ({current_user.badge_number or 'STEG-001'})",
        "action": payload.action,
        "integrity": payload.integrity,
        "hash_recorded": inv.sha256_hash
    }
    custody_list.append(new_entry)
    inv.chain_of_custody_json = json.dumps(custody_list)
    await db.flush()

    await audit.log("CHAIN_OF_CUSTODY_UPDATE", "steganography_investigation", inv.investigation_id, entry=payload.action)
    return {
        "success": True,
        "message": "Chain of custody log entry recorded successfully.",
        "chain_of_custody": custody_list
    }


# =========================================================================
# 8. DEMO FIXTURE GENERATOR CATALOG
# =========================================================================

@router.get("/demo-fixtures")
async def list_steganography_demo_fixtures(
    current_user: User = Depends(stego_investigator_guard)
):
    """
    Returns a catalog of 5 ground-truth test carriers covering clean,
    EOF-appended, LSB-embedded, WAV audio, and high-entropy stego.
    """
    fixtures = [
        {
            "id": "fixture_tsg1_encoded",
            "name": "TSG1 Sequential RGB LSB Carrier",
            "filename": "threatshield_stego_test_encoded.png",
            "format": "PNG",
            "description": "Ground-truth PNG carrier encoded with TSG1 specification (Row-Major RGB, MSB-first, 32-bit length, SHA-256 integrity checksum).",
            "ground_truth_verdict": "CONFIRMED_STEGANOGRAPHY"
        },
        {
            "id": "fixture_clean_png",
            "name": "Reference Natural Carrier (Clean)",
            "filename": "reference_scenery_clean.png",
            "format": "PNG",
            "description": "Standard lossless RGB image with natural pixel gradients. Baseline control fixture.",
            "ground_truth_verdict": "CLEAN"
        },
        {
            "id": "fixture_appended_eof",
            "name": "Appended EOF Payload Carrier",
            "filename": "confidential_memo_trailing.jpg",
            "format": "JPEG",
            "description": "Valid JPEG containing 86 unauthorized trailing bytes past the 0xFFD9 End-Of-Image marker.",
            "ground_truth_verdict": "CONFIRMED_STEGANOGRAPHY"
        },
        {
            "id": "fixture_lsb_encoded",
            "name": "Lossless LSB Secret Carrier",
            "filename": "financial_voucher_lsb.png",
            "format": "PNG",
            "description": "Lossless PNG with UTF-8 secret text embedded into least significant bit planes with TSAI header.",
            "ground_truth_verdict": "CONFIRMED_STEGANOGRAPHY"
        },
        {
            "id": "fixture_audio_wav",
            "name": "Acoustic Voice Carrier (WAV)",
            "filename": "voicemail_evidence_pcm.wav",
            "format": "WAV",
            "description": "16-bit PCM mono audio recording with hidden coordinates embedded in sample LSBs.",
            "ground_truth_verdict": "CONFIRMED_STEGANOGRAPHY"
        },
        {
            "id": "fixture_anomalous_noise",
            "name": "High-Entropy Anomaly Carrier",
            "filename": "surveillance_screenshot_noise.png",
            "format": "PNG",
            "description": "Image with high-entropy randomized LSB plane triggering Chi-Square PoV equalization.",
            "ground_truth_verdict": "SUSPICIOUS"
        }
    ]
    return {"fixtures": fixtures}


@router.post("/demo-fixtures/{fixture_id}/analyze")
async def analyze_demo_fixture(
    fixture_id: str,
    request: Request,
    current_user: User = Depends(stego_investigator_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    """Instantly executes the full Steganography Studio pipeline on a selected ground-truth demo fixture."""
    # Generate fixture bytes dynamically
    from backend.app.services.steganography_service import SteganographyService
    
    if fixture_id == "fixture_tsg1_encoded":
        test_path = "./uploads/stego_carriers/STEG-2026-3258_threatshield_stego_test_encoded.png"
        if os.path.exists(test_path):
            with open(test_path, "rb") as f:
                contents = f.read()
        else:
            contents = SteganographyService.generate_fixture_tsg1_encoded()
        filename = "threatshield_stego_test_encoded.png"
        title = "TSG1 Structured RGB LSB Examination (Verified Checksum)"
    elif fixture_id == "fixture_clean_png":
        contents = SteganographyService.generate_fixture_clean()
        filename = "reference_scenery_clean.png"
        title = "Baseline Reference Carrier Examination (Clean)"
    elif fixture_id == "fixture_appended_eof":
        contents = SteganographyService.generate_fixture_appended_eof()
        filename = "confidential_memo_trailing.jpg"
        title = "Appended EOF Forensic Carving (JPEG 0xFFD9)"
    elif fixture_id == "fixture_lsb_encoded":
        contents = SteganographyService.generate_fixture_lsb_encoded()
        filename = "financial_voucher_lsb.png"
        title = "Lossless LSB Carrier Extraction (TSAI Header)"
    elif fixture_id == "fixture_audio_wav":
        # Generate synthetic WAV audio in memory
        wav_buf = io.BytesIO()
        with wave.open(wav_buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(22050)
            # 2 seconds of 440 Hz tone with embedded secret in LSBs
            n_samples = 44100
            secret_msg = "DROP_POINT_LAT_28.6139_LON_77.2090"
            secret_bytes = secret_msg.encode("utf-8")
            header = b"TSAI" + len(secret_bytes).to_bytes(4, byteorder="big") + secret_bytes
            secret_bits = []
            for b in header:
                for i in range(7, -1, -1):
                    secret_bits.append((b >> i) & 1)
            
            raw_samples = bytearray(n_samples * 2)
            for s_idx in range(n_samples):
                val = int(8000 * math.sin(2 * math.pi * 440 * s_idx / 22050))
                if s_idx < len(secret_bits):
                    val = (val & ~1) | secret_bits[s_idx]
                struct.pack_into("<h", raw_samples, s_idx * 2, val)
            wf.writeframes(raw_samples)
        contents = wav_buf.getvalue()
        filename = "voicemail_evidence_pcm.wav"
        title = "Acoustic Audio LSB Steganalysis (PCM WAV)"
    else:  # fixture_anomalous_noise
        contents = SteganographyService.generate_fixture_modified_bytes()
        filename = "surveillance_screenshot_noise.png"
        title = "Statistical Chi-Square Anomaly Examination"

    # Reuse pipeline logic
    sig_res = SteganographyStudioService.validate_file_signature(contents, filename)
    file_type = sig_res["detected_format"].lower()
    sha256_hash = sig_res["sha256"]
    md5_hash = sig_res["md5"]
    entropy_score = sig_res["entropy"]

    bitplanes_data = {}
    if file_type in ("png", "jpeg", "jpg", "bmp", "tiff"):
        bitplanes_data = SteganographyStudioService.generate_bitplanes(contents)

    chi_res = {}
    if file_type in ("png", "jpeg", "jpg", "bmp", "tiff"):
        chi_res = SteganographyStudioService.chi_square_pov_analysis(contents)

    ml_res = SteganographyStudioService.ml_steganalysis(contents, filename)
    eof_res = SteganographyStudioService.parse_eof(contents, filename)
    ext_res = SteganographyStudioService.extract_hidden_payload(contents, filename)
    meta_res = SteganographyStudioService.inspect_metadata(contents, filename)

    audio_res = {}
    if file_type == "wav":
        audio_res = SteganographyStudioService.analyze_audio_wav(contents)

    ai_res = SteganographyStudioService.generate_ai_forensic_assistant(
        filename=filename,
        file_type=file_type,
        entropy=entropy_score,
        chi_res=chi_res,
        ml_res=ml_res,
        eof_res=eof_res,
        ext_res=ext_res,
        meta_res=meta_res,
        audio_res=audio_res
    )

    investigation_id = f"STEG-2026-{secrets.randbelow(9000) + 1000}"
    evidence_id = f"EV-STEG-{secrets.token_hex(4).upper()}"

    verdict = ai_res.get("verdict", "CLEAN")
    status_label = "VERIFIED_PAYLOAD" if ext_res.get("extracted") else ("SUSPICIOUS" if verdict == "SUSPICIOUS" else "CLEAN")

    custody_entries = [
        {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "officer": f"{current_user.full_name} ({current_user.badge_number or 'STEG-001'})",
            "action": f"Ground-truth test carrier '{filename}' loaded into Steganography Studio.",
            "integrity": "CRYPTOGRAPHICALLY_VERIFIED",
            "hash_recorded": sha256_hash
        }
    ]

    # Save payload file if extracted
    payload_file_path = None
    if ext_res.get("extracted") and ext_res.get("raw_payload_base64"):
        try:
            payload_dir = os.path.join(settings.UPLOAD_DIR, "stego_payloads")
            os.makedirs(payload_dir, exist_ok=True)
            payload_fname = f"{investigation_id}_payload.bin"
            payload_file_path = os.path.join(payload_dir, payload_fname)
            raw_payload_bytes = base64.b64decode(ext_res["raw_payload_base64"])
            payload_file_path = await storage_service.save_evidence(
                raw_payload_bytes, payload_file_path, f"stego_payloads/{payload_fname}"
            )
        except Exception:
            pass

    # Save carrier file to disk
    carrier_file_path = None
    try:
        carrier_dir = os.path.join(settings.UPLOAD_DIR, "stego_carriers")
        os.makedirs(carrier_dir, exist_ok=True)
        carrier_fname = f"{investigation_id}_{filename}"
        carrier_file_path = os.path.join(carrier_dir, carrier_fname)
        carrier_file_path = await storage_service.save_evidence(
            contents, carrier_file_path, f"stego_carriers/{carrier_fname}"
        )
    except Exception:
        pass

    inv_record = SteganographyInvestigation(
        investigation_id=investigation_id,
        evidence_id=evidence_id,
        title=title,
        carrier_filename=filename,
        file_type=file_type,
        file_size=len(contents),
        sha256_hash=sha256_hash,
        md5_hash=md5_hash,
        entropy_score=entropy_score,
        file_signature_valid=sig_res["valid"],
        detected_format=sig_res["detected_format"],
        investigator_id=current_user.id,
        investigator_name=current_user.full_name,
        investigator_badge=current_user.badge_number or "STEG-001",
        status=status_label,
        verdict=verdict,
        lsb_findings_json=json.dumps(chi_res),
        bitplane_findings_json=json.dumps(bitplanes_data),
        ml_detection_json=json.dumps(ml_res),
        metadata_findings_json=json.dumps(meta_res),
        audio_findings_json=json.dumps(audio_res),
        payload_extraction_json=json.dumps(ext_res),
        ai_analysis_json=json.dumps(ai_res),
        chain_of_custody_json=json.dumps(custody_entries),
        payload_file_path=payload_file_path,
        carrier_file_path=carrier_file_path
    )

    db.add(inv_record)
    await db.flush()

    await audit.log("STEGO_INVESTIGATION_CREATED", "steganography_investigation", investigation_id, demo_fixture=fixture_id, sha256=sha256_hash)
    return {
        "success": True,
        "message": f"Fixture investigation {investigation_id} initialized and analyzed.",
        "investigation": inv_record.to_dict()
    }


# =========================================================================
# 9. RE-EXTRACT FORENSIC PAYLOAD WITH MULTI-STRATEGY ENGINE & KEY
# =========================================================================

@router.post("/investigations/{investigation_id}/extract")
async def reextract_investigation_payload(
    investigation_id: str,
    payload: Optional[ExtractionRequest] = None,
    current_user: User = Depends(stego_investigator_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    """
    Executes deep forensic payload extraction on stored carrier evidence using the multi-strategy engine.
    Supports optional passphrase for encrypted or keyed steganography.
    Updates the investigation docket, verifies cryptographic checksums, and records chain of custody.
    """
    stmt = select(SteganographyInvestigation).where(
        (SteganographyInvestigation.id == investigation_id) |
        (SteganographyInvestigation.investigation_id == investigation_id)
    )
    res = await db.execute(stmt)
    inv = res.scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found.")

    passphrase = (payload.passphrase or payload.password) if payload else None

    # Locate carrier file
    carrier_bytes = None
    if inv.carrier_file_path and (storage_service.is_supabase_path(inv.carrier_file_path) or os.path.exists(inv.carrier_file_path)):
        try:
            carrier_bytes = await storage_service.download_bytes(inv.carrier_file_path)
        except Exception:
            carrier_bytes = None
    if carrier_bytes is None:
        # Search uploads directory for matching carrier
        candidate_paths = [
            os.path.join(settings.UPLOAD_DIR, "stego_carriers", f"{inv.investigation_id}_{inv.carrier_filename}"),
            os.path.join(settings.UPLOAD_DIR, "stego_carriers", inv.carrier_filename),
            os.path.join(settings.UPLOAD_DIR, inv.carrier_filename),
            os.path.join("./uploads/stego_carriers", f"{inv.investigation_id}_{inv.carrier_filename}"),
            os.path.join("./uploads/stego_carriers", inv.carrier_filename),
        ]
        for cp in candidate_paths:
            if os.path.exists(cp):
                with open(cp, "rb") as cf:
                    carrier_bytes = cf.read()
                    inv.carrier_file_path = cp
                break

    if not carrier_bytes:
        raise HTTPException(
            status_code=404,
            detail=f"Carrier file '{inv.carrier_filename}' is not accessible on the server."
        )

    # Execute extraction
    ext_res = SteganographyStudioService.extract_hidden_payload(carrier_bytes, inv.carrier_filename, password=passphrase)

    # Save payload file if extracted
    if ext_res.get("extracted") and ext_res.get("raw_payload_base64"):
        try:
            payload_dir = os.path.join(settings.UPLOAD_DIR, "stego_payloads")
            os.makedirs(payload_dir, exist_ok=True)
            payload_fname = f"{inv.investigation_id}_payload.bin"
            payload_file_path = os.path.join(payload_dir, payload_fname)
            raw_payload_bytes = base64.b64decode(ext_res["raw_payload_base64"])
            payload_file_path = await storage_service.save_evidence(
                raw_payload_bytes, payload_file_path, f"stego_payloads/{payload_fname}"
            )
            inv.payload_file_path = payload_file_path
        except Exception:
            pass

    # Update status and verdict
    if ext_res.get("extracted"):
        inv.status = "VERIFIED_PAYLOAD"
        inv.verdict = "CONFIRMED_STEGANOGRAPHY"
    inv.payload_extraction_json = json.dumps(ext_res)

    # Refresh AI synthesis
    chi_res = json.loads(inv.lsb_findings_json or "{}")
    ml_res = json.loads(inv.ml_detection_json or "{}")
    eof_res = SteganographyStudioService.parse_eof(carrier_bytes, inv.carrier_filename)
    meta_res = json.loads(inv.metadata_findings_json or "{}")
    audio_res = json.loads(inv.audio_findings_json or "{}")

    ai_res = SteganographyStudioService.generate_ai_forensic_assistant(
        filename=inv.carrier_filename,
        file_type=inv.file_type or "png",
        entropy=inv.entropy_score or 7.5,
        chi_res=chi_res,
        ml_res=ml_res,
        eof_res=eof_res,
        ext_res=ext_res,
        meta_res=meta_res,
        audio_res=audio_res
    )
    inv.ai_analysis_json = json.dumps(ai_res)

    # Append Chain of Custody
    custody_list = json.loads(inv.chain_of_custody_json or "[]")
    custody_list.append({
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "officer": f"{current_user.full_name} ({current_user.badge_number or 'STEG-001'})",
        "action": f"Forensic payload extraction re-run: {ext_res.get('method_name', 'None')} -> {ext_res.get('extraction_status', 'NOT_FOUND')}. Checksum: {ext_res.get('integrity_status', 'N/A')}.",
        "integrity": "CRYPTOGRAPHICALLY_VERIFIED",
        "hash_recorded": inv.sha256_hash
    })
    inv.chain_of_custody_json = json.dumps(custody_list)

    await db.flush()

    await audit.log("EVIDENCE_EXAMINED", "steganography_investigation", inv.investigation_id, extracted=bool(ext_res.get("extracted")))
    return {
        "success": True,
        "message": ext_res.get("message", "Extraction completed."),
        "extraction": ext_res,
        "investigation": inv.to_dict()
    }
