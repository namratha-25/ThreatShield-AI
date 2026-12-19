import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, DateTime, Text, Boolean, ForeignKey
from backend.app.database_types import UTCDateTime
from backend.app.database import Base

class EvidenceItem(Base):
    __tablename__ = "evidence_items"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    case_id = Column(String, ForeignKey("cases.id"), nullable=False)
    filename = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    file_size_bytes = Column(Integer, default=0)
    file_hash_sha256 = Column(String(64), nullable=False, index=True)
    mime_type = Column(String, nullable=True)
    entropy_score = Column(Float, default=0.0)
    
    # Forensic Acquisition & Cataloging
    source_origin = Column(String, default="Seized Target Device")
    collector_name = Column(String, default="Senior Forensic Analyst Dr. Elena Vance")
    acquisition_time = Column(String, nullable=True)
    acquisition_notes = Column(Text, nullable=True)
    media_category = Column(String, default="media_image")  # disk_image, network_pcap, system_log, media_image, chat_export, email_record, document
    is_original_upload = Column(Boolean, default=True)      # original vs forensic copy vs demo
    parent_evidence_id = Column(String, nullable=True)      # for derived items
    tags_json = Column(Text, default="[]")
    
    metadata_json = Column(Text, default="{}")
    stego_analysis_json = Column(Text, default="{}")
    deepfake_analysis_json = Column(Text, default="{}")
    uploaded_by_id = Column(String, ForeignKey("users.id"), nullable=False)
    uploaded_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))
    is_demo = Column(Boolean, default=False)

    def to_dict(self):
        meta = json.loads(self.metadata_json or "{}")
        hashes = meta.get("hashes", {})
        return {
            "id": self.id,
            "case_id": self.case_id,
            "filename": self.filename,
            "file_size_bytes": self.file_size_bytes,
            "file_hash_sha256": self.file_hash_sha256,
            "file_hash_sha512": hashes.get("sha512", ""),
            "file_hash_md5": hashes.get("md5", ""),
            "mime_type": self.mime_type,
            "entropy_score": self.entropy_score,
            "source_origin": self.source_origin,
            "collector_name": self.collector_name,
            "acquisition_time": self.acquisition_time,
            "acquisition_notes": self.acquisition_notes,
            "media_category": self.media_category,
            "is_original_upload": self.is_original_upload,
            "parent_evidence_id": self.parent_evidence_id,
            "tags": json.loads(self.tags_json or "[]"),
            "metadata": meta,
            "stego_analysis": json.loads(self.stego_analysis_json or "{}"),
            "deepfake_analysis": json.loads(self.deepfake_analysis_json or "{}"),
            "uploaded_by_id": self.uploaded_by_id,
            "uploaded_at": self.uploaded_at.isoformat() if self.uploaded_at else None,
            "is_demo": self.is_demo,
        }

# Only a real check of the stored file writes this action together with before_hash
HASH_CHECK_ACTION = "Stored file hash check"


class ChainOfCustody(Base):
    __tablename__ = "chain_of_custody"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    evidence_id = Column(String, ForeignKey("evidence_items.id"), nullable=False, index=True)
    action = Column(String, nullable=False)          # 'intake', 'verification', 'analysis', 'transfer', 'export', 'returned'
    performed_by_id = Column(String, ForeignKey("users.id"), nullable=False)
    performed_by_name = Column(String, nullable=False)
    
    # ISO/IEC 27037 Compliance Fields
    transferor_name = Column(String, nullable=True)
    transferee_name = Column(String, nullable=True)
    source_location = Column(String, nullable=True)
    dest_location = Column(String, nullable=True)
    reason = Column(String, nullable=True)
    before_hash = Column(String(64), nullable=True)
    after_hash = Column(String(64), nullable=True)
    previous_status = Column(String, nullable=True)
    resulting_status = Column(String, nullable=True)
    
    hash_verified = Column(Boolean, default=False)  # True only after a real check that matched
    notes = Column(Text, nullable=True)
    timestamp = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))

    @property
    def integrity_check(self) -> str:
        if self.action != HASH_CHECK_ACTION or not self.before_hash:
            return "not_checked"
        return "matched" if self.before_hash == self.after_hash else "failed"

    def to_dict(self):
        return {
            "id": self.id,
            "evidence_id": self.evidence_id,
            "action": self.action,
            "performed_by_id": self.performed_by_id,
            "performed_by_name": self.performed_by_name,
            "transferor_name": self.transferor_name,
            "transferee_name": self.transferee_name,
            "source_location": self.source_location,
            "dest_location": self.dest_location,
            "reason": self.reason,
            "before_hash": self.before_hash,
            "after_hash": self.after_hash,
            "previous_status": self.previous_status,
            "resulting_status": self.resulting_status,
            "hash_verified": self.hash_verified,
            "integrity_check": self.integrity_check,
            "notes": self.notes,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
        }

class IntegrityVerificationRecord(Base):
    __tablename__ = "integrity_verifications"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    evidence_id = Column(String, ForeignKey("evidence_items.id"), nullable=False, index=True)
    comparison_filename = Column(String, nullable=False)
    expected_hash = Column(String(64), nullable=False)
    calculated_hash = Column(String(64), nullable=False)
    result = Column(String, nullable=False)  # 'INTEGRITY_MATCH' | 'INTEGRITY_MISMATCH' | 'FILE_MISSING' | 'FILE_UNREADABLE'
    verified_by_id = Column(String, ForeignKey("users.id"), nullable=False)
    verified_by_name = Column(String, nullable=False)
    notes = Column(Text, nullable=True)
    timestamp = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "evidence_id": self.evidence_id,
            "comparison_filename": self.comparison_filename,
            "expected_hash": self.expected_hash,
            "calculated_hash": self.calculated_hash,
            "result": self.result,
            "is_match": self.result == "INTEGRITY_MATCH",
            "verified_by_id": self.verified_by_id,
            "verified_by_name": self.verified_by_name,
            "notes": self.notes,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
        }

class ForensicInvestigation(Base):
    __tablename__ = "forensic_investigations"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    case_id = Column(String, ForeignKey("cases.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    case_type = Column(String, nullable=True)
    allegation = Column(Text, nullable=True)
    investigator_name = Column(String, nullable=True)
    assigned_team = Column(String, nullable=True)
    priority = Column(String, default="high")
    current_stage = Column(Integer, default=1)  # 1 to 9
    is_closed = Column(Boolean, default=False)
    closure_reason = Column(Text, nullable=True)
    stage_status_json = Column(Text, default="{}")

    # 9 Persistent Stages Data Stores
    stage_1_intake_json = Column(Text, default="{}")        # Allegation, known facts, unknowns, objectives
    stage_2_plan_json = Column(Text, default="{}")          # Questions, evidence sources, checklist items with pending/done/na
    stage_3_evidence_ids_json = Column(Text, default="[]")  # Linked evidence IDs
    stage_4_integrity_json = Column(Text, default="{}")     # Verification events & hash results
    stage_5_examinations_json = Column(Text, default="[]")  # List of tool examination records
    stage_6_timeline_json = Column(Text, default="[]")      # Chronological events, timestamp types, correlations
    stage_7_hypotheses_json = Column(Text, default="[]")    # Competing hypotheses & evidence matrix
    stage_8_findings_json = Column(Text, default="{}")      # Established facts, unresolved issues, case conclusion
    stage_9_report_json = Column(Text, default="{}")        # Judicial forensic report

    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "case_id": self.case_id,
            "title": self.title,
            "case_type": self.case_type,
            "allegation": self.allegation,
            "investigator_name": self.investigator_name,
            "assigned_team": self.assigned_team,
            "priority": self.priority,
            "current_stage": self.current_stage,
            "is_closed": self.is_closed,
            "closure_reason": self.closure_reason,
            "stage_status": json.loads(self.stage_status_json or "{}"),
            "stage_1_intake": json.loads(self.stage_1_intake_json or "{}"),
            "stage_2_plan": json.loads(self.stage_2_plan_json or "{}"),
            "stage_3_evidence_ids": json.loads(self.stage_3_evidence_ids_json or "[]"),
            "stage_4_integrity": json.loads(self.stage_4_integrity_json or "{}"),
            "stage_5_examinations": json.loads(self.stage_5_examinations_json or "[]"),
            "stage_6_timeline": json.loads(self.stage_6_timeline_json or "[]"),
            "stage_7_hypotheses": json.loads(self.stage_7_hypotheses_json or "[]"),
            "stage_8_findings": json.loads(self.stage_8_findings_json or "{}"),
            "stage_9_report": json.loads(self.stage_9_report_json or "{}"),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
