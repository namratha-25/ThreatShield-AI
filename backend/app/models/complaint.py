import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Text, Float
from backend.app.database_types import UTCDateTime
from backend.app.database import Base


class CitizenComplaint(Base):
    """
    Public Citizen Cybercrime & Fraud Complaint.
    Submitted via Public Cyber Safety portal with reference ID (CMP-2026-XXXX).
    Can be investigated, commented on, and promoted to an active Case by SOC analysts.
    """
    __tablename__ = "citizen_complaints"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    reference_id = Column(String, unique=True, index=True, nullable=False)
    incident_type = Column(String, nullable=False, default="UPI Payment Fraud")
    victim_name = Column(String, nullable=False)
    contact_email = Column(String, nullable=True)
    contact_phone = Column(String, nullable=True)
    suspect_phone = Column(String, nullable=True)
    suspect_vpa = Column(String, nullable=True)
    suspect_url = Column(String, nullable=True)
    financial_loss_amount = Column(Float, default=0.0)
    incident_date = Column(String, nullable=True)
    discovery_date = Column(String, nullable=True)
    crime_category = Column(String, default="upi_fraud")
    payment_mode = Column(String, nullable=True)
    transaction_id = Column(String, nullable=True)
    bank_name = Column(String, nullable=True)
    consent_declaration = Column(String, default="true")
    classification_result = Column(Text, default="{}")  # JSON: target_portal, confidence, reasoning, triage_status
    citizen_status = Column(String, default="Complaint Submitted")
    citizen_notifications = Column(Text, default="[]")  # JSON list
    routing_history = Column(Text, default="[]")  # JSON list
    description = Column(Text, nullable=False)
    evidence_metadata = Column(Text, default="{}")
    status = Column(String, default="SUBMITTED", index=True)  # SUBMITTED, UNDER_REVIEW, PROMOTED_TO_CASE, RESOLVED, REJECTED
    assigned_case_id = Column(String, nullable=True, index=True)
    assigned_investigator = Column(String, nullable=True)
    citizen_user_id = Column(String, nullable=True, index=True)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        ev_meta = {}
        try:
            ev_meta = json.loads(self.evidence_metadata) if self.evidence_metadata else {}
        except Exception:
            ev_meta = {"raw": self.evidence_metadata}

        def parse_json(val, default):
            if not val:
                return default
            try:
                return json.loads(val)
            except Exception:
                return default

        return {
            "id": self.id,
            "reference_id": self.reference_id,
            "incident_type": self.incident_type,
            "victim_name": self.victim_name,
            "contact_email": self.contact_email,
            "contact_phone": self.contact_phone,
            "suspect_phone": self.suspect_phone,
            "suspect_vpa": self.suspect_vpa,
            "suspect_url": self.suspect_url,
            "financial_loss_amount": self.financial_loss_amount,
            "incident_date": self.incident_date,
            "discovery_date": self.discovery_date,
            "crime_category": self.crime_category or "upi_fraud",
            "payment_mode": self.payment_mode,
            "transaction_id": self.transaction_id,
            "bank_name": self.bank_name,
            "consent_declaration": self.consent_declaration == "true" or self.consent_declaration is True,
            "classification_result": parse_json(self.classification_result, {}),
            "citizen_status": self.citizen_status or "Complaint Submitted",
            "citizen_notifications": parse_json(self.citizen_notifications, []),
            "routing_history": parse_json(self.routing_history, []),
            "description": self.description,
            "evidence_metadata": ev_meta,
            "status": self.status,
            "assigned_case_id": self.assigned_case_id,
            "assigned_investigator": self.assigned_investigator,
            "citizen_user_id": self.citizen_user_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
