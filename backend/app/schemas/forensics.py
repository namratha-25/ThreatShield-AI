from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any

class ChainOfCustodyEntry(BaseModel):
    action: str
    performed_by_name: str
    transferor_name: Optional[str] = None
    transferee_name: Optional[str] = None
    source_location: Optional[str] = "Forensic Vault A-1"
    dest_location: Optional[str] = "Forensic Analysis Lab 04"
    reason: Optional[str] = "Forensic Examination"
    before_hash: Optional[str] = None
    after_hash: Optional[str] = None
    previous_status: Optional[str] = "In Storage"
    resulting_status: Optional[str] = "Under Examination"
    notes: Optional[str] = None
    hash_verified: bool = True

class EvidenceResponse(BaseModel):
    id: str
    case_id: str
    filename: str
    file_size_bytes: int
    file_hash_sha256: str
    mime_type: Optional[str] = None
    entropy_score: float
    source_origin: Optional[str] = None
    collector_name: Optional[str] = None
    acquisition_time: Optional[str] = None
    acquisition_notes: Optional[str] = None
    media_category: Optional[str] = "media_image"
    is_original_upload: bool = True
    parent_evidence_id: Optional[str] = None
    tags: List[str] = []
    metadata: Dict[str, Any] = {}
    stego_analysis: Dict[str, Any] = {}
    deepfake_analysis: Dict[str, Any] = {}
    uploaded_by_id: str
    uploaded_at: Optional[str] = None
    is_demo: bool = False

class ChainOfCustodyResponse(BaseModel):
    id: str
    evidence_id: str
    action: str
    performed_by_id: Optional[str] = None
    performed_by_name: str
    transferor_name: Optional[str] = None
    transferee_name: Optional[str] = None
    source_location: Optional[str] = None
    dest_location: Optional[str] = None
    reason: Optional[str] = None
    before_hash: Optional[str] = None
    after_hash: Optional[str] = None
    previous_status: Optional[str] = None
    resulting_status: Optional[str] = None
    hash_verified: bool
    notes: Optional[str] = None
    timestamp: str

class IntegrityVerificationRequest(BaseModel):
    evidence_id: str
    comparison_filename: Optional[str] = "uploaded_copy.bin"
    comparison_hash: Optional[str] = None

class IntegrityVerificationResponse(BaseModel):
    evidence_id: str
    comparison_filename: str
    expected_hash: str
    calculated_hash: str
    result: str  # 'INTEGRITY_MATCH' | 'INTEGRITY_MISMATCH'
    is_match: bool
    verified_by_name: str
    timestamp: str
    explanation: str

class ForensicInvestigationCreate(BaseModel):
    title: str
    case_type: Optional[str] = "Financial Cybercrime & UPI Fraud"
    allegation: Optional[str] = None
    priority: Optional[str] = "high"
    assigned_team: Optional[str] = "Digital Evidence Unit (DEU-01)"

class ForensicInvestigationStageUpdate(BaseModel):
    stage_num: int
    stage_data: Dict[str, Any]
    notes: Optional[str] = None
    advance_stage: bool = False
    reason_if_skipped: Optional[str] = None

class ForensicInvestigationResponse(BaseModel):
    id: str
    case_id: str
    title: str
    case_type: str
    allegation: Optional[str] = None
    investigator_name: str
    assigned_team: str
    priority: str
    current_stage: int
    is_closed: bool
    closure_reason: Optional[str] = None
    stage_status: Dict[str, Any] = {}
    stage_1_intake: Dict[str, Any] = {}
    stage_2_plan: Dict[str, Any] = {}
    stage_3_evidence_ids: List[str] = []
    stage_4_integrity: Dict[str, Any] = {}
    stage_5_examinations: List[Dict[str, Any]] = []
    stage_6_timeline: List[Dict[str, Any]] = []
    stage_7_hypotheses: List[Dict[str, Any]] = []
    stage_8_findings: Dict[str, Any] = {}
    stage_9_report: Dict[str, Any] = {}
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

class ForensicReportResponse(BaseModel):
    case_number: str
    title: str
    analyst_name: str
    generated_at: str
    evidence_count: int
    chain_of_custody_events: int
    integrity_verification_passed: bool
    evidence_inventory: List[Dict[str, Any]]
    timeline: List[Dict[str, Any]]
    hypotheses: List[Dict[str, Any]] = []
    findings: Dict[str, Any] = {}
    disclaimers: List[str]

class CrimeSimulatorSubmitRequest(BaseModel):
    scenario_id: str
    ordered_timeline: List[str] = []
    primary_suspect_id: str
    identified_root_cause: str

class StegoDemoRequest(BaseModel):
    secret_message: str = "CONFIDENTIAL_EVIDENCE_KEY_2026"

class CipherToolRequest(BaseModel):
    cipher_type: str  # 'base64', 'hex', 'caesar', 'sha_compare'
    action: str  # 'encode', 'decode'
    text: str
    shift: Optional[int] = 3

class EvidenceSearchRequest(BaseModel):
    query: str
    case_id: Optional[str] = None
    media_category: Optional[str] = None

class HashTextRequest(BaseModel):
    text: str
    expected_hash: Optional[str] = None

class HashResultResponse(BaseModel):
    input_type: str  # 'text' or 'file'
    source_identifier: str
    length_bytes: int
    char_count: Optional[int] = None
    md5: str
    sha1: str
    sha256: str
    sha512: str
    timestamp: str
    expected_hash: Optional[str] = None
    verification_match: Optional[bool] = None
    matched_algorithm: Optional[str] = None
    verification_message: Optional[str] = None

class HashVerifyRequest(BaseModel):
    calculated_hash: str
    expected_hash: str
    algorithm: Optional[str] = "sha256"

