import hashlib
import json
import logging
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete

from backend.app.config import settings
from backend.app.core.security import get_password_hash
from backend.app.models.user import User, UserRole
from backend.app.models.case import Case
from backend.app.models.incident import Incident
from backend.app.models.forensics import EvidenceItem, ChainOfCustody, ForensicInvestigation, IntegrityVerificationRecord
from backend.app.models.firewall import FirewallRule, FirewallAuditLog
from backend.app.models.safety import ScamAnalysis
from backend.app.models.audit import AuditLog
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.conversation import CaseMessage
from backend.app.models.case_file import CaseFile
from backend.app.models.internal_message import InternalConversation, InternalMessage
from backend.app.services.demo_complaint import LABEL, MESSAGES, demo_evidence, demo_updates, upgrade_demo_complaint
from backend.app.services.demo_labels import label_seeded_items
from backend.app.services.demo_linked_cases import seed_linked_cases
from backend.app.services.forensics_simulator import ForensicsSimulatorService
from backend.app.services.defense_simulator import DefenseSimulatorService
from backend.app.services.steganography_service import SteganographyService
from backend.app.services.investigation_process_service import clear_invented_stages

logger = logging.getLogger("threatshield.seeder")

DEMO_ACCOUNTS = [
    {
        "email": "investigator@threatshield.demo",
        "password": "TS-Investigator-Demo-2026!",
        "full_name": "Investigator Meera Iyer",
        "role": UserRole.INVESTIGATOR.value,
        "badge_number": "INV-004",
        "department": "Cybercrime Investigation Division",
        "designation": "General Investigator",
        "specialization": "General Cybercrime Investigation"
    },
    {
        "email": "defense@threatshield.demo",
        "password": "TS-Defense-Demo-2026!",
        "full_name": "Chief Investigator Alex Mercer",
        "role": UserRole.CYBER_DEFENSE.value,
        "badge_number": "INV-001",
        "department": "Cybercrime Investigation Division",
        "designation": "Chief Cybercrime Investigator & Incident Lead",
        "specialization": "Financial Fraud, UPI Scams & Telegram Syndicates"
    },
    {
        "email": "inv001@threatshield.demo",
        "password": "TS-Inv001-2026!",
        "full_name": "Chief Investigator Alex Mercer",
        "role": UserRole.CYBER_DEFENSE.value,
        "badge_number": "INV-001",
        "department": "Cybercrime Investigation Division",
        "designation": "Chief Cybercrime Investigator & Incident Lead",
        "specialization": "Financial Fraud, UPI Scams & Telegram Syndicates"
    },
    {
        "email": "inv002@threatshield.demo",
        "password": "TS-Inv002-2026!",
        "full_name": "Cyber Detective Priya Sharma",
        "role": UserRole.CYBER_DEFENSE.value,
        "badge_number": "INV-002",
        "department": "Cybercrime Investigation Division",
        "designation": "Senior Cyber Detective",
        "specialization": "Network Intrusion & Phishing Analysis"
    },
    {
        "email": "inv003@threatshield.demo",
        "password": "TS-Inv003-2026!",
        "full_name": "Digital Crime Investigator Marcus Vance",
        "role": UserRole.CYBER_DEFENSE.value,
        "badge_number": "INV-003",
        "department": "Cybercrime Investigation Division",
        "designation": "Senior Cyber Intelligence Officer",
        "specialization": "Threat Intelligence & Counter-Extortion"
    },
    {
        "email": "soc@threatshield.demo",
        "password": "TS-Soc001-2026!",
        "full_name": "SOC Analyst Rohan Verma",
        "role": UserRole.SOC_ANALYST.value,
        "badge_number": "SOC-001",
        "department": "Security Operations Centre (SOC)",
        "designation": "Senior SOC Incident Responder",
        "specialization": "Threat Intelligence & Network Ingress Triage"
    },
    {
        "email": "soc001@threatshield.demo",
        "password": "TS-Soc001-2026!",
        "full_name": "SOC Analyst Rohan Verma",
        "role": UserRole.SOC_ANALYST.value,
        "badge_number": "SOC-001",
        "department": "Security Operations Centre (SOC)",
        "designation": "Senior SOC Incident Responder",
        "specialization": "Threat Intelligence & Network Ingress Triage"
    },
    {
        "email": "supervisor@threatshield.demo",
        "password": "TS-Supervisor-Demo-2026!",
        "full_name": "Lead Supervisor Inspector Vikram Rathore",
        "role": UserRole.SUPERVISOR.value,
        "badge_number": "SUP-001",
        "department": "Investigation Command & Supervisory Operations",
        "designation": "Inspector General & Investigation Commander",
        "specialization": "Investigation Command & Caseload Balancing"
    },
    {
        "email": "forensics@threatshield.demo",
        "password": "TS-Forensics-Demo-2026!",
        "full_name": "Senior Forensic Analyst Dr. Elena Vance",
        "role": UserRole.DIGITAL_FORENSICS.value,
        "badge_number": "FOR-001",
        "department": "Digital Forensics Laboratory",
        "designation": "Chief Forensic Scientist & Laboratory Director",
        "specialization": "Digital Media Examination & Malware Steganography"
    },
    {
        "email": "stego@threatshield.demo",
        "password": "TS-Stego-Demo-2026!",
        "full_name": "Dr. Maya Lin",
        "role": UserRole.STEGANOGRAPHY_ANALYST.value,
        "badge_number": "STEG-001",
        "department": "Steganography Studio",
        "designation": "Chief Steganography & Spectral Intelligence Analyst",
        "specialization": "Deep Carrier Steganalysis, ML Feature Scoring & Hidden Payload Extraction"
    },
    {
        "email": "safety@threatshield.demo",
        "password": "TS-Safety-Demo-2026!",
        "full_name": "Citizen User Rahul Sharma",
        "role": UserRole.CITIZEN.value,
        "badge_number": "CITIZEN",
        "department": "Public Cyber Safety Portal",
        "designation": "Verified Citizen Complainant",
        "specialization": "Public Grievance Reporting"
    },
    {
        "email": "admin@threatshield.demo",
        "password": "TS-Admin-Demo-2026!",
        "full_name": "System Security Administrator",
        "role": UserRole.ADMIN.value,
        "badge_number": "ADMIN-01",
        "department": "Security Infrastructure Operations",
        "designation": "Lead System Architect",
        "specialization": "Zero-Trust Infrastructure & Access Control"
    },
    {
        "email": "9876543210@citizen.threatshield.demo",
        "password": "TS-Citizen-2026!",
        "full_name": "Aarav Mehta",
        "role": UserRole.CITIZEN.value,
        "mobile_number": "9876543210",
        "badge_number": None,
        "department": "Citizen Complainant Portal"
    },
    {
        "email": "9876543211@citizen.threatshield.demo",
        "password": "TS-Citizen-2026!",
        "full_name": "Rahul Sharma",
        "role": UserRole.CITIZEN.value,
        "mobile_number": "9876543211",
        "badge_number": None,
        "department": "Citizen Complainant Portal"
    }
]


# A citizen role, but a staff-style demo login: it uses the specialist (investigator) password.
SAFETY_DEMO_EMAIL = "safety@threatshield.demo"


def demo_password(account: dict):
    """The password a demo account gets, or None when it must not be created.

    Development and tests keep the documented passwords. In production they never work: the
    password comes from DEMO_CITIZEN_PASSWORD, DEMO_INVESTIGATOR_PASSWORD or DEMO_ADMIN_PASSWORD.
    """
    if not settings.is_production:
        return account["password"]
    if account["role"] == UserRole.ADMIN.value:
        secret = settings.DEMO_ADMIN_PASSWORD
    elif account["role"] == UserRole.CITIZEN.value and account["email"] != SAFETY_DEMO_EMAIL:
        secret = settings.DEMO_CITIZEN_PASSWORD
    else:
        secret = settings.DEMO_INVESTIGATOR_PASSWORD
    return secret.get_secret_value() or None


async def seed_database(db: AsyncSession, force_clean: bool = False):
    """
    Seeds demo accounts and a small, realistic synthetic dataset.
    Ensures zero fabricated pending case counts and establishes clear role separation.
    """
    logger.info("Verifying ThreatShield-AI demo credentials & clean realistic datasets...")

    # 1. Provision Demo Users
    user_by_email = {}
    for acc in DEMO_ACCOUNTS:
        stmt = select(User).where(User.email == acc["email"])
        result = await db.execute(stmt)
        existing_user = result.scalar_one_or_none()

        if not existing_user:
            password = demo_password(acc)
            if password is None:
                logger.info("No demo password set for %s accounts: %s not created.", acc["role"], acc["email"])
                continue
            hashed = get_password_hash(password)
            new_user = User(
                email=acc["email"],
                hashed_password=hashed,
                full_name=acc["full_name"],
                role=acc["role"],
                badge_number=acc.get("badge_number"),
                mobile_number=acc.get("mobile_number"),
                department=acc.get("department", "Cyber Defense Command"),
                designation=acc.get("designation"),
                specialization=acc.get("specialization"),
                is_active=True
            )
            db.add(new_user)
            await db.flush()
            user_by_email[acc["email"]] = new_user
        else:
            if acc.get("badge_number") and not existing_user.badge_number:
                existing_user.badge_number = acc.get("badge_number")
            if acc.get("mobile_number") and not existing_user.mobile_number:
                existing_user.mobile_number = acc.get("mobile_number")
            if acc.get("role") and existing_user.role != acc.get("role"):
                existing_user.role = acc.get("role")
            if acc.get("department"):
                existing_user.department = acc.get("department")
            if acc.get("designation"):
                existing_user.designation = acc.get("designation")
            if acc.get("specialization"):
                existing_user.specialization = acc.get("specialization")
            user_by_email[acc["email"]] = existing_user

    alex_user = user_by_email.get("inv001@threatshield.demo") or user_by_email.get("defense@threatshield.demo")
    priya_user = user_by_email.get("inv002@threatshield.demo")
    soc_user = user_by_email.get("soc@threatshield.demo")
    supervisor_user = user_by_email.get("supervisor@threatshield.demo")
    forensics_user = user_by_email.get("forensics@threatshield.demo")
    aarav_user = user_by_email.get("9876543210@citizen.threatshield.demo")
    rahul_user = user_by_email.get("9876543211@citizen.threatshield.demo")

    # 2. Seed Default Firewall Rules
    default_firewall_definitions = [
        ("Block Ingress Brute-Force Botnet", "ip", "194.26.29.112", "deny", 10, "Repeated automated dictionary attack on SSH port 22"),
        ("Block Known Tor Exit Node", "ip", "185.220.101.45", "deny", 20, "Malicious API probe and token replay telemetry"),
        ("Block Cobalt Strike C2 Domain", "domain", "c2-exfil.darknet-relay.com", "deny", 30, "High-volume exfiltration drop endpoint"),
        ("Block Ransomware Staging Host", "domain", "malicious-update-host.ru", "deny", 40, "Malicious dropper payload binary host"),
    ]
    for r_name, r_type, r_val, r_act, r_pri, r_reason in default_firewall_definitions:
        existing_rule = await db.execute(select(FirewallRule).where(FirewallRule.target_value == r_val))
        if not existing_rule.scalars().first():
            db.add(FirewallRule(
                rule_name=r_name,
                target_type=r_type,
                target_value=r_val,
                action=r_act,
                priority=r_pri,
                match_reason=r_reason,
                is_active=True,
                created_by_id=alex_user.id if alex_user else None
            ))

    # 3. Check if Master Case CAS-2026-7820 already exists
    stmt_master = select(Case).where(Case.case_number == "CAS-2026-7820")
    existing_master_case = (await db.execute(stmt_master)).scalar_one_or_none()

    await upgrade_demo_complaint(db)
    await clear_invented_stages(db)

    if not existing_master_case and alex_user:
        logger.info("Seeding realistic core cases dataset...")
        now_dt = datetime.now(timezone.utc)

        # -------------------------------------------------------------
        # CASE 1: CAS-2026-7820 (Assigned to Chief Investigator Alex Mercer)
        # -------------------------------------------------------------
        master_case = Case(
            case_number="CAS-2026-7820",
            title="[DEMO DATA] Operation Apex Phish: Executive Impersonation & Advance UPI Fraud",
            description=(
                "Coordinated cybercrime syndicate operating fraudulent recruitment channels impersonating "
                "Apex Financial Tech. Victims are coerced into paying 'security clearance fees' to rogue VPAs. "
                "Digital artifacts contain steganographic exfiltration markers linked to Operation ShadowVault."
            ),
            portal_type="cyber_defense",
            status="active",
            severity="critical",
            lifecycle_stage="analysis",
            investigation_status="Under Investigation",
            category="financial_cybercrime",
            affected_assets="Apex HR Talent Portal, Corporate UPI Gateway, Aarav Mehta (Victim Device)",
            primary_suspect="quickrefunder99@okaxis (Syndicate Relay)",
            suspect_identifiers=json.dumps({
                "vpas": ["quickrefunder99@okaxis", "apex-refunds@ibl"],
                "ips": ["198.51.100.24", "194.26.29.112"],
                "domains": ["secure-apex-login.com", "apex-clearance.net"],
                "phones": ["+91-9876543210"]
            }),
            complaint_reference_id="CMP-2026-4491",
            assigned_investigator="Chief Investigator Alex Mercer",
            assigned_investigator_id=alex_user.id,
            assigned_investigator_name=alex_user.full_name,
            assigned_investigator_badge="INV-001",
            assigned_by_id=supervisor_user.id if supervisor_user else None,
            assigned_by_name="Lead Supervisor Inspector Vikram Rathore",
            acknowledgement_status="acknowledged",
            acknowledged_at=now_dt,
            due_date="2026-11-20",
            citizen_status="Investigation in Progress",
            leads=json.dumps([
                {
                    "lead_id": "LEAD-01",
                    "title": "UPI Ingress Node Analysis",
                    "details": "VPA quickrefunder99@okaxis registered via virtual SIM with IP geolocation in Eastern Europe.",
                    "status": "OPEN",
                    "assigned_to": "Chief Investigator Alex Mercer"
                },
                {
                    "lead_id": "LEAD-02",
                    "title": "Steganographic Carrier Ingestion",
                    "details": "Fake offer letter graphic seized from victim contains covert LSB string mentioning SHADOWVAULT.",
                    "status": "VERIFIED",
                    "assigned_to": "Senior Forensic Analyst Dr. Elena Vance"
                }
            ]),
            findings=json.dumps([
                {
                    "finding_id": "FND-01",
                    "title": "Confirmed Covert LSB Payload in Seized Offer Letter",
                    "evidence_reference": "EVD-2026-001",
                    "details": "Lossless LSB bit-plane decode recovered plaintext campaign payload: 'OPERATION SHADOWVAULT: SUSPECT UPI quickrefunder99@okaxis'.",
                    "severity": "CRITICAL",
                    "investigator_name": "Senior Forensic Analyst Dr. Elena Vance",
                    "recorded_at": "2026-10-27T10:15:00Z"
                },
                {
                    "finding_id": "FND-02",
                    "title": "Appended EOF Payload on Payment Receipt QR",
                    "evidence_reference": "EVD-2026-002",
                    "details": "Structural EOF parser flagged 86 trailing bytes past PNG IEND terminator containing C2 drop address 198.51.100.24.",
                    "severity": "HIGH",
                    "investigator_name": "Chief Investigator Alex Mercer",
                    "recorded_at": "2026-10-27T11:45:00Z"
                }
            ]),
            checklist_tasks=json.dumps([
                {"id": "TSK-01", "title": "Submit formal Section 91 CrPC notice to Axis Bank for VPA lien", "completed": True, "is_overdue": False},
                {"id": "TSK-02", "title": "Execute WHOIS & ASN registrar lookup for apex-clearance.net", "completed": True, "is_overdue": False},
                {"id": "TSK-03", "title": "Extract and verify SHA-256 hash manifest from victim mobile device", "completed": True, "is_overdue": False},
                {"id": "TSK-04", "title": "Synthesize 15-section judicial prosecution dossier for court filing", "completed": False, "is_overdue": False}
            ]),
            created_by_id=alex_user.id
        )
        db.add(master_case)
        await db.flush()

        # Seed Evidence Items
        ev1 = EvidenceItem(
            case_id=master_case.id,
            **demo_evidence("fake_offer_letter.png"),
            source_origin="Victim WhatsApp Attachment",
            collector_name="Chief Investigator Alex Mercer",
            media_category="media_image",
            uploaded_by_id=alex_user.id,
            is_demo=True
        )
        ev2 = EvidenceItem(
            case_id=master_case.id,
            **demo_evidence("payment_qr_receipt.png"),
            source_origin="Complainant Device Extraction",
            collector_name="Chief Investigator Alex Mercer",
            media_category="media_image",
            uploaded_by_id=alex_user.id,
            is_demo=True
        )
        db.add_all([ev1, ev2])

        # COMPLAINT 1: CMP-2026-4491 (Aarav Mehta)
        cmp_aarav = CitizenComplaint(
            reference_id="CMP-2026-4491",
            incident_type="Job Scam & UPI Advance Fee Fraud",
            victim_name="Aarav Mehta",
            contact_email="aarav.mehta@example.com",
            contact_phone="9876543210",
            suspect_phone="+91-9876543210",
            suspect_vpa="quickrefunder99@okaxis",
            suspect_url="https://secure-apex-login.com/clearance",
            financial_loss_amount=42500.0,
            incident_date="2026-10-25",
            discovery_date="2026-10-26",
            crime_category="upi_fraud",
            payment_mode="UPI QR Scan",
            transaction_id="UPI/2026/99812341",
            bank_name="HDFC Bank",
            description=(
                "I was contacted via WhatsApp offering a Senior Security Consultant role at Apex Financial Tech. "
                "They sent an official-looking offer letter and instructed me to pay a refundable security verification fee "
                "of ₹42,500 via QR code to VPA 'quickrefunder99@okaxis'. After payment, the contact blocked me and "
                "the verification portal was taken down."
            ),
            citizen_user_id=aarav_user.id if aarav_user else None,
            citizen_status="Investigation in Progress",
            status="PROMOTED_TO_CASE",
            assigned_case_id=master_case.id,
            assigned_investigator="Chief Investigator Alex Mercer",
            citizen_notifications=demo_updates()
        )
        db.add(cmp_aarav)
        await db.flush()

        # Messages on CAS-2026-7820 / CMP-2026-4491
        messages_c1 = [
            CaseMessage(
                complaint_id=cmp_aarav.id,
                case_id=master_case.id,
                sender_name=sender,
                sender_role=role,
                message=LABEL + text,
                is_internal=internal
            )
            for sender, role, internal, text in MESSAGES
        ]
        db.add_all(messages_c1)

        # -------------------------------------------------------------
        # CASE 2: CAS-2026-0814 (Assigned to Cyber Detective Priya Sharma)
        # -------------------------------------------------------------
        case_priya = Case(
            case_number="CAS-2026-0814",
            title="[DEMO DATA] Operation DarkTide: Phishing Infrastructure & Credential Harvester",
            description="Spear-phishing domain cluster harvesting corporate SSO credentials via reverse proxy MITM kit.",
            portal_type="cyber_defense",
            status="active",
            severity="high",
            lifecycle_stage="investigation",
            investigation_status="Under Investigation",
            category="network_intrusion",
            affected_assets="Corporate Okta Portal, Cloudflare Tunnel",
            primary_suspect="login-sso-verify.org (Hosted on AS49505)",
            suspect_identifiers=json.dumps({
                "ips": ["185.220.101.45"],
                "domains": ["login-sso-verify.org", "auth-portal-secure.net"]
            }),
            assigned_investigator="Cyber Detective Priya Sharma",
            assigned_investigator_id=priya_user.id if priya_user else None,
            assigned_investigator_name="Cyber Detective Priya Sharma",
            assigned_investigator_badge="INV-002",
            assigned_by_id=supervisor_user.id if supervisor_user else None,
            assigned_by_name="Lead Supervisor Inspector Vikram Rathore",
            acknowledgement_status="acknowledged",
            due_date="2026-11-25",
            created_by_id=priya_user.id if priya_user else alex_user.id
        )
        db.add(case_priya)
        await db.flush()

        # Messages on CAS-2026-0814 (Priya & Supervisor only)
        msg_priya = [
            CaseMessage(
                case_id=case_priya.id,
                sender_name="Cyber Detective Priya Sharma",
                sender_role="cyber_defense",
                message="Perimeter DNS telemetry shows 14 employees reached login-sso-verify.org before WAF block was applied.",
                is_internal=True
            ),
            CaseMessage(
                case_id=case_priya.id,
                sender_name="Lead Supervisor Inspector Vikram Rathore",
                sender_role="supervisor",
                message="[SUPERVISOR DIRECTIVE] Mandate credential rotation for all 14 targeted employee identities immediately.",
                message_type="supervisor_instruction",
                is_internal=True
            )
        ]
        db.add_all(msg_priya)

        # -------------------------------------------------------------
        # CASE 3: CAS-2026-1044 (Unassigned Case — for Supervisor assignment)
        # -------------------------------------------------------------
        unassigned_case = Case(
            case_number="CAS-2026-1044",
            title="[DEMO DATA] Operation RogueGateway: Corporate Payment Interception Probe",
            description="Telemetry flagged automated script altering merchant callback endpoints on staging payment bridge.",
            portal_type="cyber_defense",
            status="active",
            severity="critical",
            lifecycle_stage="reported",
            investigation_status="New",
            category="financial_cybercrime",
            affected_assets="Staging Payment Gateway (10.0.80.22)",
            primary_suspect="Unidentified Remote Script",
            assigned_investigator=None,
            assigned_investigator_id=None,
            assigned_investigator_name=None,
            assigned_investigator_badge=None,
            assigned_by_id=None,
            assigned_by_name=None,
            acknowledgement_status="pending",
            due_date="2026-11-28",
            created_by_id=supervisor_user.id if supervisor_user else alex_user.id
        )
        db.add(unassigned_case)

        # -------------------------------------------------------------
        # CASE 4: CAS-2026-0512 (Completed Case)
        # -------------------------------------------------------------
        completed_case = Case(
            case_number="CAS-2026-0512",
            title="[DEMO DATA] Operation FastFreeze: Instant Loan Harassment & Extortion",
            description="Illegal predatory lending app syndicate extorting borrowers through manipulated contact lists. Freezing orders executed.",
            portal_type="cyber_defense",
            status="closed",
            severity="high",
            lifecycle_stage="report",
            investigation_status="Completed",
            category="extortion",
            affected_assets="Rogue APK Package com.instantcash.fast",
            assigned_investigator="Chief Investigator Alex Mercer",
            assigned_investigator_id=alex_user.id,
            assigned_investigator_name=alex_user.full_name,
            assigned_investigator_badge="INV-001",
            assigned_by_id=supervisor_user.id if supervisor_user else None,
            assigned_by_name="Lead Supervisor Inspector Vikram Rathore",
            acknowledgement_status="acknowledged",
            created_by_id=alex_user.id
        )
        db.add(completed_case)

        # -------------------------------------------------------------
        # CASE 5: FOR-2026-019 (Digital Forensics Portal Case)
        # -------------------------------------------------------------
        for_case = Case(
            case_number="FOR-2026-019",
            title="[DEMO DATA] Compromised Vendor Invoice & Wire Tampering",
            description="Forensic examination of intercepted PDF invoice containing altered beneficiary account information and suspicious font encoding.",
            portal_type="digital_forensics",
            status="active",
            severity="critical",
            lifecycle_stage="examination",
            investigation_status="Under Investigation",
            assigned_investigator="Senior Forensic Analyst Dr. Elena Vance",
            assigned_investigator_id=forensics_user.id if forensics_user else None,
            assigned_investigator_name="Senior Forensic Analyst Dr. Elena Vance",
            assigned_investigator_badge="FOR-001",
            created_by_id=forensics_user.id if forensics_user else alex_user.id
        )
        db.add(for_case)

        # -------------------------------------------------------------
        # COMPLAINT 2: CMP-2026-5120 (Rahul Sharma — Unassigned / Fresh)
        # -------------------------------------------------------------
        cmp_rahul = CitizenComplaint(
            reference_id="CMP-2026-5120",
            incident_type="Electricity Bill Fraud & Phishing SMS",
            victim_name="Rahul Sharma",
            contact_email="rahul.sharma@example.com",
            contact_phone="9876543211",
            suspect_phone="+91-9876543299",
            suspect_vpa="fastpower@paytm",
            financial_loss_amount=15000.0,
            incident_date="2026-11-01",
            discovery_date="2026-11-01",
            crime_category="upi_fraud",
            payment_mode="UPI",
            transaction_id="TXN992817231",
            bank_name="State Bank of India",
            description="Received an urgent SMS claiming my electricity will be cut off tonight at 9:30 PM unless I paid immediately via suspect link.",
            citizen_user_id=rahul_user.id if rahul_user else None,
            citizen_status="Complaint Submitted",
            status="SUBMITTED",
            citizen_notifications=json.dumps([
                {
                    "timestamp": "2026-11-01T14:30:00Z",
                    "title": "Complaint Logged",
                    "message": "Complaint CMP-2026-5120 received. In queue for initial SOC screening.",
                    "status_badge": "Complaint Submitted"
                }
            ])
        )
        db.add(cmp_rahul)

        # -------------------------------------------------------------
        # INTERNAL STAFF CONVERSATIONS
        # -------------------------------------------------------------
        conv1 = InternalConversation(
            title="Tactical Consultation: Operation Apex Phish (CAS-2026-7820)",
            case_id=master_case.id,
            case_number="CAS-2026-7820",
            is_direct=False,
            created_by_id=alex_user.id,
            created_by_name=alex_user.full_name,
            participant_ids_json=json.dumps([alex_user.id, forensics_user.id, supervisor_user.id]),
            participant_names_json=json.dumps([alex_user.full_name, forensics_user.full_name, supervisor_user.full_name]),
            last_message_preview="Forensic confirmation of LSB steganography completed. C2 drop IP 198.51.100.24 isolated.",
            last_message_at=now_dt
        )
        db.add(conv1)
        await db.flush()

        int_msg1 = InternalMessage(
            conversation_id=conv1.id,
            sender_id=forensics_user.id,
            sender_name=forensics_user.full_name,
            sender_role=forensics_user.role,
            sender_badge="FOR-001",
            message="Forensic confirmation of LSB steganography completed. C2 drop IP 198.51.100.24 isolated."
        )
        db.add(int_msg1)

        conv2 = InternalConversation(
            title="Direct: Lead Investigator Alex Mercer & Supervisor Vikram Rathore",
            is_direct=True,
            created_by_id=alex_user.id,
            created_by_name=alex_user.full_name,
            participant_ids_json=json.dumps([alex_user.id, supervisor_user.id]),
            participant_names_json=json.dumps([alex_user.full_name, supervisor_user.full_name]),
            last_message_preview="Section 91 CrPC notice signed and dispatched to Axis Bank compliance.",
            last_message_at=now_dt
        )
        db.add(conv2)
        await db.flush()

        int_msg2 = InternalMessage(
            conversation_id=conv2.id,
            sender_id=alex_user.id,
            sender_name=alex_user.full_name,
            sender_role=alex_user.role,
            sender_badge="INV-001",
            message="Section 91 CrPC notice signed and dispatched to Axis Bank compliance."
        )
        db.add(int_msg2)

    if alex_user:
        await seed_linked_cases(db, alex_user)
    await label_seeded_items(db)

    await db.commit()
    logger.info("ThreatShield-AI demo datasets seeded successfully.")
