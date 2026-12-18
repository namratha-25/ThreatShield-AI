from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any

class LogAnalysisRequest(BaseModel):
    raw_logs: str = Field(..., description="Raw security logs (Syslog, Auth.log, Web, Firewall, CloudTrail)")
    log_source_type: Optional[str] = "generic_auth"
    save_as_incident: bool = False
    title: Optional[str] = "Investigator Log Triage"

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
    title: str
    description: Optional[str] = None
    category: Optional[str] = "Penetration Testing & Security Assessment"
    severity: str = "high"
    detection_source: Optional[str] = "Authorized Lab Telemetry"
    affected_asset: Optional[str] = "prod-k8s-cluster-04 / API Gateway"
    target_host: Optional[str] = "10.0.40.15 (Apex Financial Internal Lab)"
    scope_target: Optional[str] = "Authorized Penetration Testing Lab"
    raw_logs: Optional[str] = None

class IncidentStageUpdate(BaseModel):
    stage_num: Optional[int] = None
    stage_data: Dict[str, Any]
    notes: Optional[str] = None
    advance_stage: bool = False
    reason_if_skipped: Optional[str] = None

class IncidentClosureRequest(BaseModel):
    investigation_summary: str
    findings: List[str] = []
    root_cause: str
    actions_taken: List[str] = []
    verification_results: str
    remaining_risks: str
    prevention_measures: List[str] = []

class IncidentReopenRequest(BaseModel):
    reopen_reason: str

class AttachLogToIncidentRequest(BaseModel):
    incident_id: str
    raw_logs: str
    parsed_analysis: Dict[str, Any]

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
    incident_id: str
    target_type: str  # 'ip_block', 'firewall_rule', 'session_revoke', 'isolate_host'
    target_value: str
    simulated: bool = True
    confirmed_by_investigator: bool = True
    notes: Optional[str] = None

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
    blocked_ips: List[str] = []
    blocked_domains: List[str] = []
    packet_count: int = 10

class CryptoDemoRequest(BaseModel):
    operation: str  # 'sha256', 'hmac', 'aes_encrypt', 'aes_decrypt', 'rsa_demo'
    data: str
    key_or_param: Optional[str] = None

# Dedicated Cryptography Laboratory Schemas
class CryptoEncryptRequest(BaseModel):
    algorithm: str  # 'caesar', 'vigenere', 'aes_gcm'
    plaintext: str
    key_or_param: Optional[str] = None

class CryptoEncryptResponse(BaseModel):
    algorithm: str
    mode: str = "encryption"
    plaintext: str
    ciphertext: str
    parameters: Dict[str, Any]
    explanation: str

class CryptoDecryptRequest(BaseModel):
    algorithm: str  # 'caesar', 'vigenere', 'aes_gcm'
    ciphertext: str
    key_or_param: Optional[str] = None
    nonce_hex: Optional[str] = None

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
    rule_name: str
    target_type: str = "ip"  # 'ip', 'domain', 'cidr', 'url'
    target_value: str
    action: str = "deny"     # 'deny', 'allow'
    priority: int = 100
    match_reason: Optional[str] = None
    incident_id: Optional[str] = None

class FirewallRuleUpdate(BaseModel):
    rule_name: Optional[str] = None
    action: Optional[str] = None
    priority: Optional[int] = None
    is_active: Optional[bool] = None
    match_reason: Optional[str] = None

class FirewallTestRequest(BaseModel):
    src_ip: str
    domain: Optional[str] = None
    port: Optional[int] = 443
    payload: Optional[str] = "GET / HTTP/1.1"

class FirewallTestResponse(BaseModel):
    action: str  # 'DROP' | 'FORWARD'
    status: str  # 'SIMULATED_BLOCKED' | 'ALLOWED'
    matched_rule: Optional[Dict[str, Any]] = None
    explanation: str
    latency_ms: float
    before_containment: str
    after_containment: str
