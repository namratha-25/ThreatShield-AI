import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, Text, LargeBinary
from backend.app.database_types import UTCDateTime
from backend.app.database import Base


class SteganographyInvestigation(Base):
    """
    Dedicated forensic entity for Steganography Studio investigations.
    Maintains independent cryptographic hashes, bit-plane decomposition results,
    machine learning detection scores, metadata, audio metrics, and chain of custody.
    """
    __tablename__ = "steganography_investigations"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    investigation_id = Column(String, unique=True, index=True, nullable=False)  # e.g. STEG-2026-4011
    evidence_id = Column(String, unique=True, index=True, nullable=False)       # e.g. EV-STEG-8812
    case_id = Column(String, nullable=True, index=True)                         # Optional cross-reference to CAS-XXXX

    title = Column(String, nullable=False)
    carrier_filename = Column(String, nullable=False)
    file_type = Column(String, nullable=False)                                  # png, jpeg, bmp, tiff, wav
    file_size = Column(Integer, nullable=False)
    sha256_hash = Column(String, nullable=False, index=True)
    md5_hash = Column(String, nullable=False)
    entropy_score = Column(Float, nullable=False)
    file_signature_valid = Column(Boolean, default=True)
    detected_format = Column(String, nullable=False)

    investigator_id = Column(String, nullable=False)
    investigator_name = Column(String, nullable=False)
    investigator_badge = Column(String, nullable=True)                          # e.g. STEG-001

    status = Column(String, default="ANALYZING")                                # ANALYZING, VERIFIED_PAYLOAD, SUSPICIOUS, CLEAN, ARCHIVED
    verdict = Column(String, default="UNDER_INVESTIGATION")                     # CLEAN, SUSPICIOUS, CONFIRMED_PAYLOAD

    # Detailed Forensic JSON Payloads
    lsb_findings_json = Column(Text, default="{}")
    bitplane_findings_json = Column(Text, default="{}")
    ml_detection_json = Column(Text, default="{}")
    metadata_findings_json = Column(Text, default="{}")
    audio_findings_json = Column(Text, default="{}")
    payload_extraction_json = Column(Text, default="{}")
    ai_analysis_json = Column(Text, default="{}")
    chain_of_custody_json = Column(Text, default="[]")

    # Stored payload file path or relative reference
    payload_file_path = Column(String, nullable=True)
    carrier_file_path = Column(String, nullable=True)

    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "investigation_id": self.investigation_id,
            "evidence_id": self.evidence_id,
            "case_id": self.case_id,
            "title": self.title,
            "carrier_filename": self.carrier_filename,
            "file_type": self.file_type,
            "file_size": self.file_size,
            "sha256_hash": self.sha256_hash,
            "md5_hash": self.md5_hash,
            "entropy_score": self.entropy_score,
            "file_signature_valid": self.file_signature_valid,
            "detected_format": self.detected_format,
            "investigator_id": self.investigator_id,
            "investigator_name": self.investigator_name,
            "investigator_badge": self.investigator_badge,
            "status": self.status,
            "verdict": self.verdict,
            "lsb_findings": json.loads(self.lsb_findings_json or "{}"),
            "bitplane_findings": json.loads(self.bitplane_findings_json or "{}"),
            "ml_detection": json.loads(self.ml_detection_json or "{}"),
            "metadata_findings": json.loads(self.metadata_findings_json or "{}"),
            "audio_findings": json.loads(self.audio_findings_json or "{}"),
            "payload_extraction": json.loads(self.payload_extraction_json or "{}"),
            "ai_analysis": json.loads(self.ai_analysis_json or "{}"),
            "chain_of_custody": json.loads(self.chain_of_custody_json or "[]"),
            "has_payload_file": bool(self.payload_file_path),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
