from pydantic import BaseModel, ConfigDict, Field, field_validator
from typing import Annotated, List, Optional, Dict, Any

from backend.app.schemas.common import Id, JsonObject, JsonObjects, Short, Text, Title

# An MD5, SHA-1, SHA-256 or SHA-512 digest. A wrong length is reported as a mismatch, not as an error.
Digest = Annotated[str, Field(max_length=200)]

class ChainOfCustodyEntry(BaseModel):
    """A manual custody record. Hash results are not accepted here: only a check of the stored file sets them."""
    action: Title
    transferor_name: Optional[Short] = None
    transferee_name: Optional[Short] = None
    source_location: Optional[Short] = None
    dest_location: Optional[Short] = None
    reason: Optional[Text] = None
    previous_status: Optional[Short] = None
    resulting_status: Optional[Short] = None
    notes: Optional[Text] = None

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
    evidence_id: Id

class IntegrityVerificationResponse(BaseModel):
    evidence_id: str
    comparison_filename: str
    expected_hash: str
    calculated_hash: Optional[str] = None  # None when the file is missing
    result: str  # 'INTEGRITY_MATCH' | 'INTEGRITY_MISMATCH' | 'FILE_MISSING' | 'FILE_UNREADABLE'
    is_match: bool
    verified_by_name: str
    timestamp: str
    explanation: str

class ForensicInvestigationCreate(BaseModel):
    title: Title
    case_type: Optional[Short] = None
    allegation: Optional[Text] = None
    priority: Optional[Short] = "high"
    assigned_team: Optional[Short] = None

class ForensicStageData(BaseModel):
    """A stage holds any fields. These ones are also copied to columns or read by the report, so their type matters."""
    model_config = ConfigDict(extra="allow")

    title: Title = ""
    allegation: Optional[Text] = None
    priority: Optional[Short] = None
    case_type: Optional[Short] = None
    evidence_ids: List[Id] = Field([], max_length=500)
    examinations: JsonObjects = []
    timeline: JsonObjects = []
    hypotheses: JsonObjects = []

class ForensicInvestigationStageUpdate(BaseModel):
    stage_num: int = Field(ge=1, le=9)
    stage_data: JsonObject
    notes: Optional[Text] = None
    advance_stage: bool = False
    reason_if_skipped: Optional[Text] = None

    @field_validator("stage_data")
    @classmethod
    def known_fields_have_the_right_type(cls, value: dict) -> dict:
        return ForensicStageData(**value).model_dump(exclude_unset=True)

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
    integrity_verification_passed: Optional[bool] = None  # None when there is no evidence
    evidence_inventory: List[Dict[str, Any]]
    timeline: List[Dict[str, Any]]
    hypotheses: List[Dict[str, Any]] = []
    findings: Dict[str, Any] = {}
    disclaimers: List[str]

class CrimeSimulatorSubmitRequest(BaseModel):
    scenario_id: Id
    ordered_timeline: List[Id] = Field([], max_length=100)
    primary_suspect_id: Id
    identified_root_cause: Text

class StegoDemoRequest(BaseModel):
    secret_message: Title = "CONFIDENTIAL_EVIDENCE_KEY_2026"

class CipherToolRequest(BaseModel):
    cipher_type: Short  # 'base64', 'hex', 'caesar', 'sha_compare'
    action: Short  # 'encode', 'decode'
    text: Text
    shift: Optional[int] = Field(3, ge=-1000, le=1000)

class EvidenceSearchRequest(BaseModel):
    query: Short
    case_id: Optional[Id] = None
    media_category: Optional[Short] = None

class HashTextRequest(BaseModel):
    text: str = Field(max_length=1_000_000)
    expected_hash: Optional[Digest] = None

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
    calculated_hash: Digest
    expected_hash: Digest
    algorithm: Optional[Short] = "sha256"
