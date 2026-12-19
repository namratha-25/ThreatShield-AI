export type Role = 'citizen' | 'investigator' | 'admin' | 'cyber_defense' | 'soc_analyst' | 'supervisor' | 'digital_forensics' | 'steganography_analyst';

// Who may open each portal. The API enforces the same rules (backend/app/models/user.py).
export const PORTAL_ROLES: Record<string, Role[]> = {
  '/defense': ['investigator', 'cyber_defense', 'soc_analyst', 'supervisor', 'admin'],
  '/forensics': ['investigator', 'digital_forensics', 'admin'],
  '/steganography': ['investigator', 'steganography_analyst', 'digital_forensics', 'cyber_defense', 'supervisor', 'admin'],
  '/audit': ['supervisor', 'admin'],
};

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  mobile_number?: string;
  badge_number?: string;
  department?: string;
  designation?: string;
  specialization?: string;
  permissions?: string[];
  assigned_cases_count?: number;
  assigned_cases?: Array<{
    id: string;
    case_number: string;
    title: string;
    severity: string;
    lifecycle_stage: string;
    investigation_status?: string;
  }>;
  language?: 'en' | 'te' | 'hi' | null;
  is_active: boolean;
  created_at?: string;
  last_login?: string;
}

export interface DemoAccount {
  id: string;
  title: string;
  role: Role;
  email: string;
  description: string;
  portal_path: string;
}

export interface IOCItem {
  type: string;
  value: string;
  reputation_score: number;
  description: string;
}

export interface Incident {
  id: string;
  case_id?: string;
  title: string;
  raw_logs?: string;
  parsed_iocs: IOCItem[];
  severity: 'low' | 'medium' | 'high' | 'critical';
  mitre_techniques: string[];
  attack_hypothesis?: string;
  observed_facts?: string;
  recommended_actions: string[];
  containment_status: 'uncontained' | 'simulated_blocked' | 'mitigated';
  is_demo: boolean;
  created_at: string;
}

export interface EvidenceItem {
  id: string;
  case_id: string;
  filename: string;
  file_size_bytes: number;
  file_hash_sha256: string;
  file_hash_md5?: string;
  file_hash_sha512?: string;
  mime_type?: string;
  entropy_score: number;
  metadata: Record<string, any>;
  stego_analysis: {
    is_suspicious: boolean;
    trailing_data_detected: boolean;
    trailing_bytes_count: number;
    entropy: number;
    findings: string[];
    disclaimer: string;
  };
  deepfake_analysis: {
    anomaly_detected: boolean;
    confidence_level: string;
    observed_indicators: string[];
    disclaimer: string;
  };
  media_category?: string;
  notes?: string;
  uploaded_by_id: string;
  uploaded_at: string;
  is_demo: boolean;
}

export interface ChainOfCustodyRecord {
  id: string;
  evidence_id: string;
  action: string;
  performed_by_name: string;
  transferor_name?: string;
  transferee_name?: string;
  transferee?: string;
  source_location?: string;
  dest_location?: string;
  location?: string;
  reason?: string;
  before_hash?: string;
  after_hash?: string;
  custody_hash?: string;
  hash_verified: boolean;
  integrity_check: 'matched' | 'failed' | 'not_checked';
  notes?: string;
  timestamp: string;
}

export interface SuspectIndicator {
  category: string;
  text_snippet: string;
  risk_weight: 'low' | 'medium' | 'high' | 'critical';
  description: string;
}

export interface ScamResult {
  analysis_id?: string;
  verdict: 'scam' | 'suspicious' | 'safe';
  scam_probability: number | null;
  reasons: { source: 'classifier' | 'rule'; detail: string; terms: string[] }[];
  risk_score: number;
  risk_tier: 'safe' | 'low' | 'medium' | 'high' | 'critical';
  confidence: string;
  explanation: string;
  suspect_indicators: SuspectIndicator[];
  uncertainty_limitations: string;
  recommended_actions: string[];
  model_engine: string;
  timestamp: string;
}

export interface UPISafetyResult {
  risk_verdict: string;
  primary_warning: string;
  critical_rules: string[];
  recommended_checklist: string[];
  official_helplines: Record<string, string>;
  matched_terms?: string[];
}

export interface Notification {
  id: string;
  user_id: string;
  case_id?: string;
  case_number?: string;
  title: string;
  message: string;
  notification_type: string;
  priority: string;
  is_read: boolean;
  read_at?: string;
  created_at: string;
  metadata?: Record<string, any>;
}

export interface CaseFile {
  id: string;
  case_id: string;
  filename: string;
  file_path: string;
  file_size_bytes: number;
  file_hash_sha256: string;
  mime_type?: string;
  category: string;
  description?: string;
  version: number;
  uploaded_by_id?: string;
  uploaded_by_name?: string;
  uploaded_by_role?: string;
  is_tampered: boolean;
  created_at: string;
}

export interface CaseTask {
  id: string;
  case_id: string;
  title: string;
  description?: string;
  assigned_to_name?: string;
  assigned_to_id?: string;
  created_by_name?: string;
  created_by_id?: string;
  priority: string;
  due_date?: string;
  status: 'Pending' | 'In Progress' | 'Completed';
  completion_notes?: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface CaseMessage {
  id: string;
  case_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  message: string;
  message_type: 'general' | 'supervisor_instruction' | 'investigator_reply' | 'status_change';
  is_read: boolean;
  read_at?: string;
  attachments?: any[];
  created_at: string;
}

export interface USBAcquisition {
  id: string;
  device_id: string;
  serial_number: string;
  vendor?: string;
  model?: string;
  capacity_bytes?: number;
  filesystem_type: string;
  volume_label?: string;
  sha256_seal: string;
  read_only_verified: boolean;
  acquired_by_badge: string;
  acquired_at: string;
  file_count: number;
  archive_filename: string;
  extracted_indicators: {
    ip_addresses: string[];
    domains_urls: string[];
    vpa_accounts: string[];
    hashes: string[];
    suspicious_strings: string[];
  };
}

export interface InvestigationStageData {
  stage_id: number;
  title: string;
  status: 'pending' | 'in_progress' | 'completed' | 'blocked';
  notes?: string;
  completed_at?: string;
  completed_by_badge?: string;
  evidence_attached?: string[];
  data?: Record<string, any>;
}

export interface InvestigatorUser {
  id: string;
  email: string;
  full_name: string;
  badge_number: string;
  role: Role;
  department?: string;
  is_active: boolean;
}

export interface Case {
  id: string;
  case_number: string;
  title: string;
  description?: string;
  portal_type: string;
  status: string;
  severity: string;
  category?: string;
  lifecycle_stage?: string;
  investigation_status?: string;
  assigned_investigator?: string;
  assigned_investigator_id?: string;
  assigned_investigator_name?: string;
  assigned_investigator_badge?: string;
  assigned_by_id?: string;
  assigned_by_name?: string;
  assigned_at?: string;
  acknowledgement_status?: string;
  acknowledged_at?: string;
  due_date?: string;
  affected_assets?: string;
  primary_suspect?: string;
  suspect_identifiers?: Record<string, any>;
  complaint_reference_id?: string;
  investigation_process_stages?: Record<string, any>;
  usb_acquisitions?: USBAcquisition[];
  attack_path_graph?: Record<string, any>;
  port_scan_results?: any[];
  vulnerability_findings?: any[];
  evidence_correlation?: Record<string, any>;
  incident_timeline?: any[];
  citizen_status?: string;
  classification_result?: Record<string, any>;
  complaint_metadata?: Record<string, any>;
  status_history?: Array<{
    timestamp: string;
    from_status: string;
    to_status: string;
    changed_by: string;
    reason: string;
  }>;
  checklist_tasks?: Array<{
    id: string;
    title: string;
    description: string;
    status: string;
    completed_by?: string;
    completed_at?: string;
    notes?: string;
  }>;
  leads?: any[];
  findings?: any[];
  recommendations?: any[];
  containment_status?: string;
  containment_history?: any[];
  recon_results?: any[];
  ai_analysis?: Record<string, any>;
  reports?: any[];
  created_by_id: string;
  created_at: string;
  updated_at?: string;
}

export interface InvestigationStep {
  step_num: number;
  title: string;
  instruction: string;
  log_snippet: string;
  question: string;
  options: string[];
  correct_idx: number;
  feedback: string;
}

export interface InvestigationScenario {
  id: string;
  title: string;
  category: string;
  severity: string;
  target_system: string;
  summary: string;
  steps: InvestigationStep[];
}

export interface SimulatedPacket {
  packet_id: string;
  timestamp: string;
  src_ip: string;
  domain: string;
  port: number;
  protocol: string;
  payload_preview: string;
  threat_nature: string;
  status: string;
  action: string;
  reason: string;
  latency_ms: number;
}

export interface TrafficSimulationResult {
  tested_at: string;
  total_packets: number;
  blocked_packets: number;
  allowed_packets: number;
  active_rules_applied: {
    blocked_ips: string[];
    blocked_domains: string[];
  };
  packets: SimulatedPacket[];
}

export interface CrimeArtifact {
  id: string;
  title: string;
  type: string;
  description: string;
  raw_content: string;
  forensic_notes: string;
  hash_sha256: string;
}

export interface TimelineEvent {
  id: string;
  correct_order: number;
  time: string;
  event: string;
}

export interface SuspectProfile {
  id: string;
  name: string;
  role: string;
  profile: string;
  guilt_probability: string;
  findings: string;
}

export interface CrimeScenario {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  victim: string;
  financial_loss: string;
  date_reported: string;
  briefing: string;
  artifacts: CrimeArtifact[];
  timeline_events: TimelineEvent[];
  suspects: SuspectProfile[];
  correct_solution: {
    root_cause: string;
    remedial_actions: string[];
  };
}

export interface URLCheckResult {
  tested_url: string;
  parsed_structure: {
    scheme: string;
    hostname: string;
    root_domain: string;
    path: string;
    is_ip_address: boolean;
  };
  risk_score: number;
  verdict: 'SAFE' | 'SUSPICIOUS' | 'DANGEROUS';
  phishing_probability: number | null;
  status_color: string;
  flags_detected: {
    factor: string;
    severity: string;
    detail: string;
  }[];
  recommendation: string;
  https_caveat: string;
  preset_samples: {
    id: string;
    name: string;
    url: string;
    expected_verdict: string;
  }[];
}

export interface PersistentIncident {
  id: string;
  case_id?: string;
  title: string;
  category?: string;
  detection_source?: string;
  affected_asset?: string;
  discovery_time?: string;
  investigator_name?: string;
  raw_logs?: string;
  current_stage: number;
  is_closed: boolean;
  stage_status: Record<string, { status: string; updated_at?: string; notes?: string; reason?: string }>;
  target_host?: string;
  scope_target?: string;
  stage_1_recon?: Record<string, any>;
  stage_2_portscan?: Record<string, any>;
  stage_3_enumeration?: Record<string, any>;
  stage_4_vuln_analysis?: Record<string, any>;
  stage_5_attack_path?: Record<string, any>;
  stage_6_exploitation?: Record<string, any>;
  stage_7_post_exploitation?: Record<string, any>;
  stage_8_report?: Record<string, any>;
  scope_assessment: {
    impacted_systems?: string[];
    affected_accounts?: string[];
    data_exposure_risk?: string;
    business_impact?: string;
  };
  evidence_links: string[];
  parsed_iocs: IOCItem[];
  severity: 'low' | 'medium' | 'high' | 'critical';
  mitre_techniques: string[];
  attack_hypothesis?: string;
  observed_facts?: string;
  technical_analysis: Record<string, any>;
  attack_path: Record<string, string>;
  recommended_actions: string[];
  containment_status: string;
  containment_decision: Record<string, any>;
  verification_results: Record<string, any>;
  closure_report: Record<string, any>;
  is_demo: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ForensicReportData {
  report_id: string;
  generated_at: string;
  generated_by: string;
  case_number: string;
  details: Record<string, string | number | null>;
  evidence: Array<{ id: string; filename: string; integrity: { status: string; passed: boolean; detail: string } }>;
  integrity: { checked_at: string; total: number; matched: number; failed: number };
  timeline: Array<Record<string, any>>;
  hypotheses: Array<Record<string, any>>;
  findings: Record<string, any>;
  chain_of_custody: Array<ChainOfCustodyRecord & { filename: string }>;
}

export interface ForensicInvestigation {
  id: string;
  case_id: string;
  case_number?: string | null;
  title: string;
  case_type: string;
  allegation?: string;
  investigator_name: string;
  assigned_team: string;
  priority: string;
  current_stage: number;
  is_closed: boolean;
  closure_reason?: string;
  stage_status: Record<string, any>;
  stage_1_intake: {
    case_number?: string;
    title?: string;
    complainant?: string;
    reported_loss?: string;
    date_incident?: string;
    reporting_source?: string;
    priority?: string;
    allegation?: string;
    description?: string;
    known_facts?: string[];
    unknowns?: string[];
    objectives?: string[];
    [key: string]: any;
  };
  stage_2_plan: {
    key_questions?: string[];
    evidence_requirements?: string[];
    checklist?: { id: string; task: string; status: 'completed' | 'in_progress' | 'pending' | 'na'; reason?: string }[];
  };
  stage_3_evidence_ids: string[];
  stage_4_integrity: Record<string, any>;
  stage_5_examinations: Array<Record<string, any>>;
  stage_6_timeline: Array<{ timestamp?: string; source?: string; event?: string; correlation_note?: string }>;
  stage_7_hypotheses: Array<{ id: string; hypothesis: string; supporting_evidence?: string[]; conflicting_evidence?: string[]; verdict: string }>;
  stage_8_findings: {
    established_facts?: string[];
    inconclusive_items?: string[];
    case_conclusion?: string;
    statutory_violations?: string[];
  };
  stage_9_report: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

export interface FirewallRule {
  id: string;
  rule_name: string;
  target_type: 'ip' | 'domain' | 'cidr' | 'url';
  target_value: string;
  action: 'deny' | 'allow';
  priority: number;
  is_active: boolean;
  match_reason?: string;
  incident_id?: string;
  created_by_id?: string;
  created_at?: string;
  updated_at?: string;
}

export interface FirewallAuditLog {
  id: string;
  rule_id?: string;
  action: string;
  performed_by_name: string;
  details: Record<string, any>;
  timestamp: string;
}

export interface FirewallTestResult {
  action: 'DROP' | 'FORWARD';
  status: 'SIMULATED_BLOCKED' | 'ALLOWED';
  matched_rule?: FirewallRule;
  explanation: string;
  latency_ms: number;
  before_containment: string;
  after_containment: string;
}

export interface CryptoResult {
  algorithm: string;
  mode: 'encryption' | 'decryption';
  plaintext?: string;
  ciphertext: string;
  decrypted_plaintext?: string;
  is_valid?: boolean;
  parameters: Record<string, any>;
  explanation: string;
}

export interface IntegrityVerificationResult {
  evidence_id: string;
  comparison_filename: string;
  expected_hash: string;
  calculated_hash: string | null;
  result: 'INTEGRITY_MATCH' | 'INTEGRITY_MISMATCH' | 'FILE_MISSING' | 'FILE_UNREADABLE';
  is_match: boolean;
  verified_by_name: string;
  timestamp: string;
  explanation: string;
}

export interface ForensicDatabaseAnalytics {
  database_status: string;
  total_forensic_cases: number;
  total_evidence_vault_items: number;
  vault_storage_bytes: number;
  vault_storage_formatted: string;
  total_chain_of_custody_events: number;
  integrity_audits_conducted: number;
  integrity_verified_matches: number;
  integrity_flagged_mismatches: number;
  active_investigations: number;
  completed_investigations: number;
  evidence_by_category: { category: string; count: number }[];
}

export interface BitPlaneInfo {
  plane: number;
  label: string;
  entropy: number;
  ones_percentage: number;
  is_anomalous: boolean;
  preview_b64: string;
}

export interface BitPlaneChannelSet {
  image_width: number;
  image_height: number;
  preview_width: number;
  preview_height: number;
  original_preview: string;
  planes: {
    grayscale?: BitPlaneInfo[];
    red?: BitPlaneInfo[];
    green?: BitPlaneInfo[];
    blue?: BitPlaneInfo[];
  };
}

export interface SteganographyInvestigation {
  id: string;
  investigation_id: string;
  evidence_id: string;
  case_id?: string;
  title: string;
  carrier_filename: string;
  file_type: string;
  file_size: number;
  sha256_hash: string;
  md5_hash: string;
  entropy_score: number;
  file_signature_valid: boolean;
  detected_format: string;
  investigator_id: string;
  investigator_name: string;
  investigator_badge?: string;
  status: string;
  verdict: string;
  lsb_findings: {
    chi_square_statistic?: number;
    degrees_of_freedom?: number;
    pov_equality_p_value?: number;
    lsb_one_ratio?: number;
    estimated_embedding_rate_percent?: number;
    is_suspicious?: boolean;
  };
  bitplane_findings: BitPlaneChannelSet;
  ml_detection: {
    model_name?: string;
    model_version?: string;
    detection_score_percent?: number;
    classification_verdict?: string;
    confidence_level?: string;
    features_extracted?: Record<string, any>;
    benchmark_evaluation_metrics?: {
      accuracy: number;
      roc_auc: number;
      precision: number;
      recall: number;
      f1_score: number;
      validation_dataset: string;
    };
  };
  metadata_findings: {
    has_exif?: boolean;
    camera_info?: Record<string, string>;
    gps_info?: Record<string, any>;
    software_modified?: boolean;
    anomalies_detected?: string[];
    tags_count?: number;
    tags_preview?: Record<string, string>;
  };
  audio_findings: {
    channels?: string;
    sample_rate_hz?: number;
    bit_depth?: number;
    duration_seconds?: number;
    total_frames?: number;
    max_amplitude?: number;
    rms_amplitude?: number;
    lsb_one_ratio?: number;
    spectrum_bins?: number[];
    stego_anomaly_detected?: boolean;
    anomaly_explanation?: string;
  };
  payload_extraction: {
    detected?: boolean;
    extracted?: boolean;
    classification_status?: string;
    scanner_limitations?: string;
    technique?: string;
    method_name?: string;
    marker_boundary?: string;
    payload_size_bytes?: number;
    payload_sha256?: string;
    payload_type?: string;
    is_printable_text?: boolean;
    payload_preview?: string;
    recovered_message?: string;
    checksum_hex?: string;
    expected_checksum_hex?: string;
    checksum_verified?: boolean;
    integrity_status?: string;
    extraction_status?: string;
    raw_payload_base64?: string;
    can_download?: boolean;
    message?: string;
    strategies_evaluated?: Array<{
      strategy: string;
      status: string;
      details: string;
    }>;
  };
  ai_analysis: {
    verdict?: string;
    summary_narrative?: string;
    key_findings?: string[];
    tactical_recommendations?: string[];
    generated_at?: string;
  };
  chain_of_custody: Array<{
    timestamp: string;
    officer: string;
    action: string;
    integrity: string;
    hash_recorded: string;
  }>;
  has_payload_file?: boolean;
  created_at?: string;
  updated_at?: string;
}



