import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Text, ForeignKey
from backend.app.database import Base

# Reports saved before this version contain invented findings, sign-offs and recommendations
REPORT_CONTENT_VERSION = 2
OUTDATED_REPORT = "This report was written by an earlier version and contained sample text, so its sections are hidden. Generate a new report."
_REPORT_FACTS = ("report_id", "version", "format", "generated_at", "investigator_name", "custom_notes", "submitted_by", "submitted_at",
                 "reviewed_by", "supervisor_decision", "supervisor_notes", "reviewed_at")


def visible_reports(reports: list) -> list:
    """The saved reports, without the sections of those that contain invented text."""
    shown = []
    for report in reports:
        if report.get("content_version") != REPORT_CONTENT_VERSION:
            status = report.get("review_status")
            if status == "Approved":    # was copied from the case status, nobody reviewed it
                status = "Draft"
            report = {**{k: report[k] for k in _REPORT_FACTS if k in report}, "review_status": status, "notice": OUTDATED_REPORT, "sections": []}
        shown.append(report)
    return shown


class Case(Base):
    """
    Unified Cybercrime & Security Incident Case Model.
    Supports full 9-stage lifecycle:
    Reported -> Triage -> Evidence -> Analysis -> Leads -> Correlation -> Findings -> Review -> Closed
    """
    __tablename__ = "cases"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    case_number = Column(String, unique=True, index=True, nullable=False)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    portal_type = Column(String, nullable=False, default="cyber_defense")  # 'cyber_defense', 'digital_forensics', 'public_safety'
    status = Column(String, default="active")       # 'new', 'active', 'contained', 'closed'
    severity = Column(String, default="medium")     # 'low', 'medium', 'high', 'critical'
    lifecycle_stage = Column(String, default="reported")  # reported, triage, evidence, analysis, leads, correlation, findings, review, closed
    category = Column(String, default="financial_cybercrime")  # financial_cybercrime, upi_fraud, account_takeover, phishing, network_intrusion
    affected_assets = Column(Text, nullable=True)
    primary_suspect = Column(String, nullable=True)
    suspect_identifiers = Column(Text, default="{}")  # JSON: {ips, vpas, hashes, domains, phones}
    complaint_reference_id = Column(String, nullable=True, index=True)
    leads = Column(Text, default="[]")  # JSON list
    findings = Column(Text, default="[]")  # JSON list
    recommendations = Column(Text, default="[]")  # JSON list
    containment_status = Column(String, default="none")  # none, simulated_isolated, simulated_blocked, simulated_revoked
    containment_history = Column(Text, default="[]")  # JSON list
    investigation_status = Column(String, default="New")  # 'New', 'Under Investigation', 'Pending Evidence', 'Investigation Completed', 'Closed'
    assigned_investigator = Column(String, nullable=True)
    assigned_investigator_id = Column(String, nullable=True)
    assigned_investigator_name = Column(String, nullable=True)
    assigned_investigator_badge = Column(String, nullable=True)
    assigned_by_id = Column(String, nullable=True)
    assigned_by_name = Column(String, default="Lead Supervisor Inspector Vikram Rathore")
    assigned_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    acknowledgement_status = Column(String, default="pending")  # 'pending', 'acknowledged'
    acknowledged_at = Column(DateTime, nullable=True)
    due_date = Column(String, nullable=True)
    incident_type = Column(String, default="Financial Cybercrime & Phishing")
    status_history = Column(Text, default="[]")  # JSON list of status change audit records
    checklist_tasks = Column(Text, default="[]")  # JSON list of 12 investigation tasks
    recon_results = Column(Text, default="[]")  # JSON list of reconnaissance/enumeration records
    ai_analysis = Column(Text, default="{}")  # JSON object with categorized AI recommendations & decisions
    reports = Column(Text, default="[]")  # JSON list of generated investigation reports
    investigation_process_stages = Column(Text, default="{}")  # JSON map of 12 investigation stages
    usb_acquisitions = Column(Text, default="[]")  # JSON list of USB forensic image acquisitions & extracted artefacts
    attack_path_graph = Column(Text, default="{}")  # JSON graph nodes & edges
    port_scan_results = Column(Text, default="[]")  # JSON list of authorized port scans
    vulnerability_findings = Column(Text, default="[]")  # JSON list of verified/suspected vulnerabilities
    evidence_correlation = Column(Text, default="{}")  # JSON correlation of indicators, logs, banking records
    incident_timeline = Column(Text, default="[]")  # Chronological incident events
    citizen_status = Column(String, default="Case Assigned")
    citizen_user_id = Column(String, nullable=True, index=True)
    created_by_id = Column(String, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        def parse_json(val, default):
            if not val:
                return default
            try:
                return json.loads(val)
            except Exception:
                return default

        return {
            "id": self.id,
            "case_number": self.case_number,
            "title": self.title,
            "description": self.description,
            "portal_type": self.portal_type,
            "status": self.status,
            "severity": self.severity,
            "lifecycle_stage": self.lifecycle_stage or "reported",
            "category": self.category or "financial_cybercrime",
            "affected_assets": self.affected_assets,
            "primary_suspect": self.primary_suspect,
            "suspect_identifiers": parse_json(self.suspect_identifiers, {}),
            "complaint_reference_id": self.complaint_reference_id,
            "leads": parse_json(self.leads, []),
            "findings": parse_json(self.findings, []),
            "recommendations": parse_json(self.recommendations, []),
            "containment_status": self.containment_status or "none",
            "containment_history": parse_json(self.containment_history, []),
            "investigation_status": self.investigation_status or "New",
            "assigned_investigator": self.assigned_investigator,
            "assigned_investigator_id": self.assigned_investigator_id,
            "assigned_investigator_name": self.assigned_investigator_name or self.assigned_investigator,
            "assigned_investigator_badge": self.assigned_investigator_badge,
            "assigned_by_id": self.assigned_by_id,
            "assigned_by_name": self.assigned_by_name or "Lead Supervisor Inspector Vikram Rathore",
            "assigned_at": self.assigned_at.isoformat() if self.assigned_at else None,
            "acknowledgement_status": self.acknowledgement_status or "pending",
            "acknowledged_at": self.acknowledged_at.isoformat() if self.acknowledged_at else None,
            "due_date": self.due_date,
            "incident_type": self.incident_type or "Financial Cybercrime & Phishing",
            "status_history": parse_json(self.status_history, []),
            "checklist_tasks": parse_json(self.checklist_tasks, []),
            "recon_results": parse_json(self.recon_results, []),
            "ai_analysis": parse_json(self.ai_analysis, {}),
            "reports": visible_reports(parse_json(self.reports, [])),
            "investigation_process_stages": parse_json(self.investigation_process_stages, {}),
            "usb_acquisitions": parse_json(self.usb_acquisitions, []),
            "attack_path_graph": parse_json(self.attack_path_graph, {}),
            "port_scan_results": parse_json(self.port_scan_results, []),
            "vulnerability_findings": parse_json(self.vulnerability_findings, []),
            "evidence_correlation": parse_json(self.evidence_correlation, {}),
            "incident_timeline": parse_json(self.incident_timeline, []),
            "citizen_status": self.citizen_status or "Case Assigned",
            "citizen_user_id": self.citizen_user_id,
            "created_by_id": self.created_by_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
