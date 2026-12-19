from pydantic import BaseModel, ConfigDict, Field, field_validator
from typing import Annotated, List, Literal, Optional, Dict, Any

from backend.app.schemas.common import Code, Id, JsonObject, JsonObjects, Lines, Logs, RequiredText, Severity, Short, Text, Title

Address = Annotated[str, Field(min_length=1, max_length=255, pattern=r"^\S+$")]   # an IP, network, domain or link

class LogAnalysisRequest(BaseModel):
    raw_logs: Logs = Field(..., description="Raw security logs (Syslog, Auth.log, Web, Firewall, CloudTrail)")
    log_source_type: Optional[Short] = "generic_auth"
    save_as_incident: bool = False
    title: Optional[Short] = "Investigator Log Triage"

class IOCItem(BaseModel):
    type: str  # 'ip', 'domain', 'hash', 'user_account', 'port'
    value: str
    reputation_score: int  # 0-100
    description: str

class LogAnalysisResponse(BaseModel):
    incident_id: Optional[str] = None
    summary: str
    severity: str  # 'low', 'medium', 'high', 'critical'
    confidence_score: int
    iocs_detected: List[IOCItem]
    mitre_techniques: List[str]
    observed_facts: List[str]
    attack_hypothesis: str
    recommended_containment: List[str]
    alerts: List[Dict[str, Any]] = []
    analysis_engine: str
    timestamp: str

class IncidentCreate(BaseModel):
    title: Title
    description: Optional[Text] = None
    category: Optional[Short] = "Penetration Testing & Security Assessment"
    severity: Severity = "high"
    detection_source: Optional[Short] = "Authorized Lab Telemetry"
    affected_asset: Optional[Short] = "prod-k8s-cluster-04 / API Gateway"
    target_host: Optional[Short] = "10.0.40.15 (Apex Financial Internal Lab)"
    scope_target: Optional[Short] = "Authorized Penetration Testing Lab"
    raw_logs: Optional[Logs] = None

class IncidentStageData(BaseModel):
    """A stage holds any fields. These ones are also copied to columns of the incident, so their type matters."""
    model_config = ConfigDict(extra="allow")

    title: Title = ""
    severity: Severity = "high"
    category: Optional[Short] = None
    detection_source: Optional[Short] = None
    affected_asset: Optional[Short] = None
    investigator_name: Optional[Short] = None
    target_host: Optional[Short] = None
    scope_target: Optional[Short] = None
    attack_hypothesis: Optional[Text] = None
    observed_facts: Optional[Text] = None
    containment_status: Optional[Short] = None
    evidence_links: Lines = []
    mitre_techniques: Lines = []
    parsed_iocs: JsonObjects = []

class IncidentStageUpdate(BaseModel):
    stage_num: Optional[int] = Field(None, ge=1, le=9)
    stage_data: JsonObject
    notes: Optional[Text] = None
    advance_stage: bool = False
    reason_if_skipped: Optional[Text] = None

    @field_validator("stage_data")
    @classmethod
    def known_fields_have_the_right_type(cls, value: dict) -> dict:
        return IncidentStageData(**value).model_dump(exclude_unset=True)

class IncidentClosureRequest(BaseModel):
    investigation_summary: Text
    findings: Lines = []
    root_cause: Text
    actions_taken: Lines = []
    verification_results: Text
    remaining_risks: Text
    prevention_measures: Lines = []

class IncidentReopenRequest(BaseModel):
    reopen_reason: RequiredText

class AttachedAnalysis(BaseModel):
    model_config = ConfigDict(extra="allow")

    iocs_detected: JsonObjects = []

class AttachLogToIncidentRequest(BaseModel):
    incident_id: Id
    raw_logs: Logs
    parsed_analysis: AttachedAnalysis

class IncidentResponse(BaseModel):
    id: str
    case_id: Optional[str] = None
    title: str
    description: Optional[str] = None
    category: Optional[str] = None
    detection_source: Optional[str] = None
    affected_asset: Optional[str] = None
    target_host: Optional[str] = None
    scope_target: Optional[str] = None
    discovery_time: Optional[str] = None
    investigator_name: Optional[str] = None
    raw_logs: Optional[str] = None
    current_stage: int = 1
    is_closed: bool = False
    stage_status: Dict[str, Any] = {}
    stage_1_recon: Dict[str, Any] = {}
    stage_2_portscan: Dict[str, Any] = {}
    stage_3_enumeration: Dict[str, Any] = {}
    stage_4_vuln_analysis: Dict[str, Any] = {}
    stage_5_attack_path: Dict[str, Any] = {}
    stage_6_exploitation: Dict[str, Any] = {}
    stage_7_post_exploitation: Dict[str, Any] = {}
    stage_8_report: Dict[str, Any] = {}
    scope_assessment: Dict[str, Any] = {}
    evidence_links: List[str] = []
    parsed_iocs: List[Dict[str, Any]] = []
    severity: str
    mitre_techniques: List[str] = []
    attack_hypothesis: Optional[str] = None
    observed_facts: Optional[str] = None
    technical_analysis: Dict[str, Any] = {}
    attack_path: Dict[str, Any] = {}
    recommended_actions: List[str] = []
    containment_status: str
    containment_decision: Dict[str, Any] = {}
    verification_results: Dict[str, Any] = {}
    closure_report: Dict[str, Any] = {}
    is_demo: bool
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

class StegoScanResponse(BaseModel):
    filename: str
    file_size_bytes: int
    mime_type: str
    method: str
    checks_performed: List[str]
    entropy: float
    is_suspicious: bool
    anomaly_detected: bool
    trailing_data_detected: bool
    trailing_bytes_count: int
    lsb_anomaly_detected: bool
    extracted_payload_preview: Optional[str] = None
    extraction_status: str
    confidence_level: str
    findings: List[str]
    disclaimer: str
    classification: Optional[str] = "CLEAN"
    methodology_disclosures: Optional[List[str]] = None

class ContainmentActionRequest(BaseModel):
    incident_id: Id
    target_type: Code  # 'ip_block', 'firewall_rule', 'session_revoke', 'isolate_host'
    target_value: Title
    simulated: bool = True
    confirmed_by_investigator: bool = True
    notes: Optional[Text] = None

class ContainmentActionResponse(BaseModel):
    success: bool
    action_type: str
    target: str
    status: str
    is_simulated: bool
    audit_id: str
    timestamp: str
    message: str

class TrafficSimulationRequest(BaseModel):
    blocked_ips: List[Address] = Field([], max_length=200)
    blocked_domains: List[Address] = Field([], max_length=200)
    packet_count: int = Field(10, ge=1, le=1000)

class CryptoDemoRequest(BaseModel):
    operation: Code  # 'sha256', 'hmac', 'aes_encrypt', 'aes_decrypt', 'rsa_demo'
    data: Text
    key_or_param: Optional[Short] = None

# Dedicated Cryptography Laboratory Schemas
class CryptoEncryptRequest(BaseModel):
    algorithm: Code  # 'caesar', 'vigenere', 'aes_gcm'
    plaintext: Text
    key_or_param: Optional[Short] = None

class CryptoEncryptResponse(BaseModel):
    algorithm: str
    mode: str = "encryption"
    plaintext: str
    ciphertext: str
    parameters: Dict[str, Any]
    explanation: str

class CryptoDecryptRequest(BaseModel):
    algorithm: Code  # 'caesar', 'vigenere', 'aes_gcm'
    ciphertext: str = Field(max_length=60_000)
    key_or_param: Optional[Short] = None
    nonce_hex: Optional[Short] = None

class CryptoDecryptResponse(BaseModel):
    algorithm: str
    mode: str = "decryption"
    ciphertext: str
    decrypted_plaintext: str
    is_valid: bool
    parameters: Dict[str, Any]
    explanation: str

# Simulated Firewall Console Schemas
class FirewallRuleCreate(BaseModel):
    rule_name: Title
    target_type: Literal["ip", "domain", "cidr", "url"] = "ip"
    target_value: Title
    action: Literal["deny", "allow"] = "deny"
    priority: int = Field(100, ge=1, le=100_000)
    match_reason: Optional[Text] = None
    incident_id: Optional[Id] = None

class FirewallRuleUpdate(BaseModel):
    rule_name: Optional[Title] = None
    action: Optional[Literal["deny", "allow"]] = None
    priority: Optional[int] = Field(None, ge=1, le=100_000)
    is_active: Optional[bool] = None
    match_reason: Optional[Text] = None

class FirewallTestRequest(BaseModel):
    src_ip: Short
    domain: Optional[Short] = None
    port: Optional[int] = Field(443, ge=0, le=65535)
    payload: Optional[Text] = "GET / HTTP/1.1"

class FirewallTestResponse(BaseModel):
    action: str  # 'DROP' | 'FORWARD'
    status: str  # 'SIMULATED_BLOCKED' | 'ALLOWED'
    matched_rule: Optional[Dict[str, Any]] = None
    explanation: str
    latency_ms: float
    before_containment: str
    after_containment: str
