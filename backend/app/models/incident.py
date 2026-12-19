import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, DateTime, Text, Boolean, ForeignKey
from backend.app.database_types import UTCDateTime
from backend.app.database import Base

class Incident(Base):
    __tablename__ = "incidents"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    case_id = Column(String, ForeignKey("cases.id"), nullable=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String, default="API Abuse & Lateral Movement")
    detection_source = Column(String, default="Cloudflare WAF & Linux Syslog")
    affected_asset = Column(String, default="prod-k8s-cluster-04 / API Gateway")
    discovery_time = Column(String, nullable=True)
    investigator_name = Column(String, default="Chief Investigator Alex Mercer")
    raw_logs = Column(Text, nullable=True)
    
    # 8-Stage Workflow Tracking
    current_stage = Column(Integer, default=1)           # 1 to 8
    is_closed = Column(Boolean, default=False)
    stage_status_json = Column(Text, default="{}")       # Stage status map & timestamps
    
    # Stage 2: Scope Assessment
    scope_assessment_json = Column(Text, default="{}")
    
    # Stage 3: Evidence Links
    evidence_links_json = Column(Text, default="[]")
    
    # Stage 4: Technical Analysis
    parsed_iocs_json = Column(Text, default="[]")        # List of {type, value, threat_score}
    severity = Column(String, default="high")            # 'low', 'medium', 'high', 'critical'
    mitre_techniques_json = Column(Text, default="[]")   # e.g., ["T1110 - Brute Force", "T1078 - Valid Accounts"]
    attack_hypothesis = Column(Text, nullable=True)      # Hypothesized attack path
    observed_facts = Column(Text, nullable=True)         # Hard facts extracted from logs
    technical_analysis_json = Column(Text, default="{}")
    
    # 8-Stage Security Assessment Process Fields
    target_host = Column(String, default="10.0.40.15 (Apex Financial Internal Lab)")
    scope_target = Column(String, default="Authorized Penetration Testing Lab")
    stage_1_recon_json = Column(Text, default="{}")
    stage_2_portscan_json = Column(Text, default="{}")
    stage_3_enumeration_json = Column(Text, default="{}")
    stage_4_vuln_analysis_json = Column(Text, default="{}")
    stage_5_attack_path_json = Column(Text, default="{}")
    stage_6_exploitation_json = Column(Text, default="{}")
    stage_7_post_exploitation_json = Column(Text, default="{}")
    stage_8_report_json = Column(Text, default="{}")

    # Legacy Incident Response compatibility fields
    # Stage 5: Attack Path Progression
    attack_path_json = Column(Text, default="{}")
    
    # Stage 6: Containment & Simulated Firewall
    recommended_actions_json = Column(Text, default="[]")
    containment_status = Column(String, default="uncontained") # 'uncontained', 'simulated_blocked', 'mitigated'
    containment_decision_json = Column(Text, default="{}")
    
    # Stage 7: Verification & Recovery
    verification_results_json = Column(Text, default="{}")
    
    # Stage 8: Closure & Incident Report
    closure_report_json = Column(Text, default="{}")
    
    is_demo = Column(Boolean, default=False)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "case_id": self.case_id,
            "title": self.title,
            "description": self.description,
            "category": self.category,
            "detection_source": self.detection_source,
            "affected_asset": self.affected_asset,
            "target_host": self.target_host,
            "scope_target": self.scope_target,
            "discovery_time": self.discovery_time,
            "investigator_name": self.investigator_name,
            "raw_logs": self.raw_logs,
            "current_stage": self.current_stage,
            "is_closed": self.is_closed,
            "stage_status": json.loads(self.stage_status_json or "{}"),
            "stage_1_recon": json.loads(self.stage_1_recon_json or "{}"),
            "stage_2_portscan": json.loads(self.stage_2_portscan_json or "{}"),
            "stage_3_enumeration": json.loads(self.stage_3_enumeration_json or "{}"),
            "stage_4_vuln_analysis": json.loads(self.stage_4_vuln_analysis_json or "{}"),
            "stage_5_attack_path": json.loads(self.stage_5_attack_path_json or "{}"),
            "stage_6_exploitation": json.loads(self.stage_6_exploitation_json or "{}"),
            "stage_7_post_exploitation": json.loads(self.stage_7_post_exploitation_json or "{}"),
            "stage_8_report": json.loads(self.stage_8_report_json or "{}"),
            # Backward compatibility
            "scope_assessment": json.loads(self.scope_assessment_json or "{}"),
            "evidence_links": json.loads(self.evidence_links_json or "[]"),
            "parsed_iocs": json.loads(self.parsed_iocs_json or "[]"),
            "severity": self.severity,
            "mitre_techniques": json.loads(self.mitre_techniques_json or "[]"),
            "attack_hypothesis": self.attack_hypothesis,
            "observed_facts": self.observed_facts,
            "technical_analysis": json.loads(self.technical_analysis_json or "{}"),
            "attack_path": json.loads(self.attack_path_json or "{}") or json.loads(self.stage_5_attack_path_json or "{}"),
            "recommended_actions": json.loads(self.recommended_actions_json or "[]"),
            "containment_status": self.containment_status,
            "containment_decision": json.loads(self.containment_decision_json or "{}"),
            "verification_results": json.loads(self.verification_results_json or "{}"),
            "closure_report": json.loads(self.closure_report_json or "{}") or json.loads(self.stage_8_report_json or "{}"),
            "is_demo": self.is_demo,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
