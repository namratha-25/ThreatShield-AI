import uuid
from datetime import datetime, timezone
from typing import Iterable
from sqlalchemy import Column, String, DateTime, Boolean, Enum
from backend.app.database_types import UTCDateTime
import enum
from backend.app.database import Base

class UserRole(str, enum.Enum):
    """The three main roles are citizen, investigator and admin. The others are investigators with a speciality."""
    CITIZEN = "citizen"
    INVESTIGATOR = "investigator"
    ADMIN = "admin"
    CYBER_DEFENSE = "cyber_defense"
    SOC_ANALYST = "soc_analyst"
    SUPERVISOR = "supervisor"
    DIGITAL_FORENSICS = "digital_forensics"
    STEGANOGRAPHY_ANALYST = "steganography_analyst"


SPECIALIST_ROLES = frozenset({
    UserRole.CYBER_DEFENSE.value,
    UserRole.SOC_ANALYST.value,
    UserRole.DIGITAL_FORENSICS.value,
    UserRole.STEGANOGRAPHY_ANALYST.value,
})
# Everyone require_role("investigator") lets in (admin is let in everywhere)
INVESTIGATOR_ROLES = SPECIALIST_ROLES | {UserRole.INVESTIGATOR.value, UserRole.SUPERVISOR.value}
STAFF_ROLES = INVESTIGATOR_ROLES | {UserRole.ADMIN.value}


def role_allowed(role: str, allowed: Iterable[str]) -> bool:
    """
    - admin may do everything;
    - "investigator" in `allowed` lets in every specialist and the supervisor;
    - a general investigator may use every specialist's tools, but a specialist only their own.
    """
    allowed = set(allowed)
    if role == UserRole.ADMIN.value or role in allowed:
        return True
    if role in INVESTIGATOR_ROLES and UserRole.INVESTIGATOR.value in allowed:
        return True
    return role == UserRole.INVESTIGATOR.value and bool(allowed & SPECIALIST_ROLES)


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    full_name = Column(String, nullable=False)
    role = Column(String, nullable=False, default=UserRole.CITIZEN.value)
    mobile_number = Column(String, unique=True, index=True, nullable=True)
    badge_number = Column(String, nullable=True)  # e.g. "INV-001", "INV-002", "INV-003", "SUP-001"
    department = Column(String, default="Cyber Defense Command")
    designation = Column(String, nullable=True)  # e.g. "Chief Cybercrime Investigator & Incident Lead"
    specialization = Column(String, nullable=True)  # e.g. "Financial Fraud, UPI Scams & Telegram Syndicates"
    language = Column(String(2), nullable=True)  # en, te, hi; empty until the user picks one
    is_active = Column(Boolean, default=True)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))
    last_login = Column(UTCDateTime, nullable=True)

    @property
    def permissions(self) -> list:
        if self.role == UserRole.SUPERVISOR.value:
            return [
                "cases:read_all", "cases:assign_specialist", "cases:approve_closure",
                "directives:issue", "dossier:review", "audit:view", "staff:manage"
            ]
        elif self.role in (UserRole.CYBER_DEFENSE.value, UserRole.INVESTIGATOR.value):
            return [
                "cases:read_assigned", "cases:update_stage", "evidence:intake",
                "evidence:chain_of_custody", "timeline:edit", "report:synthesize",
                "containment:simulate", "citizen:communicate"
            ]
        elif self.role == UserRole.SOC_ANALYST.value:
            return [
                "telemetry:read", "alerts:triage", "ioc:blacklist",
                "syslog:correlate", "firewall:simulate", "incident:escalate"
            ]
        elif self.role == UserRole.DIGITAL_FORENSICS.value:
            return [
                "evidence:intake", "hardware:write_block", "hash:verify_sha256",
                "chain_of_custody:certify", "steganography:screen", "crime_scene:reconstruct"
            ]
        elif self.role == UserRole.STEGANOGRAPHY_ANALYST.value:
            return [
                "stego:upload_carrier", "stego:detect_lsb", "stego:bitplane_analyze",
                "stego:extract_payload", "stego:ml_classify", "stego:audio_analyze",
                "stego:report_generate", "chain_of_custody:certify"
            ]
        elif self.role == UserRole.CITIZEN.value:
            return [
                "complaints:file", "complaints:track_own",
                "evidence:upload_supplementary", "officer:message_own"
            ]
        elif self.role == UserRole.ADMIN.value:
            return ["cases:read_all", "cases:assign_specialist", "audit:view", "staff:manage"]
        return ["public:read"]

    def to_dict(self):
        return {
            "id": self.id,
            "email": self.email,
            "full_name": self.full_name,
            "role": self.role,
            "mobile_number": self.mobile_number,
            "badge_number": self.badge_number,
            "department": self.department,
            "designation": self.designation,
            "specialization": self.specialization,
            "language": self.language,
            "permissions": self.permissions,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "last_login": self.last_login.isoformat() if self.last_login else None,
        }
