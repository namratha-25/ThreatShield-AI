import json
import logging
from datetime import datetime, timezone
from typing import Dict, Any, Tuple
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from backend.app.models.complaint import CitizenComplaint
from backend.app.models.case import Case
from backend.app.models.user import User, UserRole
from backend.app.models.notification import Notification

logger = logging.getLogger("threatshield.triage")


class TriageService:
    """
    AI-Assisted Citizen Complaint Triage, Classification & Automatic Routing Engine.
    Determines whether a cyber incident primarily belongs to:
    1. Cyber Defense (e.g. UPI fraud, phishing, account compromise, payment scams)
    2. Digital Forensics (e.g. device examination, mobile extraction, USB/storage inspection)
    3. Human Triage (ambiguous or low-confidence filings)
    """

    FORENSICS_KEYWORDS = [
        "pen drive", "usb", "flash drive", "thumb drive", "hard drive", "ssd", "sd card",
        "device examination", "mobile phone extraction", "cellebrite", "physical device",
        "laptop examination", "computer forensic", "memory dump", "disk image", "e01",
        "dd image", "file carving", "deleted files recovery", "steganography", "chip-off",
        "firmware analysis", "sim card extraction", "image manipulation", "metadata",
        "exif", "geotag", "altered image", "tampered photo", "deepfake", "forged document",
        "photo analysis", "digital evidence", "manipulated screenshot"
    ]

    CYBER_DEFENSE_KEYWORDS = [
        "upi", "qr code", "vpa", "gpay", "phonepe", "paytm", "bank transfer", "neft",
        "rtgs", "phishing", "sms trap", "whatsapp scam", "telegram", "fake job",
        "advance fee", "refund scam", "account takeover", "otp", "deceptive link",
        "malicious url", "impersonation", "unauthorized transaction", "fake portal",
        "investment fraud", "electricity bill", "sim swap"
    ]

    @classmethod
    def evaluate_triage(cls, incident_type: str, description: str, evidence_meta: Dict[str, Any]) -> Dict[str, Any]:
        """
        Evaluates complaint text and artifacts to determine routing recommendation and confidence.
        """
        combined_text = f"{incident_type} {description} {json.dumps(evidence_meta)}".lower()

        forensics_hits = [kw for kw in cls.FORENSICS_KEYWORDS if kw in combined_text]
        defense_hits = [kw for kw in cls.CYBER_DEFENSE_KEYWORDS if kw in combined_text]

        forensics_score = len(forensics_hits) * 2.0
        defense_score = len(defense_hits) * 1.5

        # Explicit incident type bonus
        inc_lower = incident_type.lower()
        if any(term in inc_lower for term in ["device", "forensic", "steg", "image manipulation", "tampered", "metadata", "altered", "photo", "evidence"]):
            forensics_score += 4.0
        if any(term in inc_lower for term in ["upi", "payment", "phishing", "job", "lottery", "vpa", "financial"]):
            defense_score += 4.0

        if forensics_score > defense_score and forensics_score >= 2.0:
            confidence = min(0.98, 0.70 + (forensics_score * 0.05))
            return {
                "target_portal": "digital_forensics",
                "confidence": round(confidence, 2),
                "matched_indicators": forensics_hits,
                "reasoning": (
                    f"Physical media or digital artifact examination detected ({', '.join(forensics_hits[:4])}). "
                    "Case routed to Digital Forensics & Evidence Laboratory for hardware write-blocking, "
                    "image acquisition, and bit-stream preservation."
                ),
                "recommended_unit": "Digital Forensics & Evidence Laboratory (Dr. Elena Vance)",
                "assigned_investigator_name": "Senior Forensic Analyst Dr. Elena Vance",
                "assigned_investigator_badge": "FOR-001",
                "triage_status": "AUTO_ROUTED_FORENSICS"
            }
        elif defense_score >= 1.5:
            confidence = min(0.99, 0.75 + (defense_score * 0.04))
            return {
                "target_portal": "cyber_defense",
                "confidence": round(confidence, 2),
                "matched_indicators": defense_hits,
                "reasoning": (
                    f"Active cybercrime/financial fraud modus operandi identified ({', '.join(defense_hits[:4])}). "
                    "Case routed to Cyber Defense SOC for telemetry correlation, suspect VPA flagging, "
                    "and supervisor investigator assignment."
                ),
                "recommended_unit": "Cyber Defense - Financial Fraud & Incident SOC",
                "assigned_investigator_name": "Chief Investigator Alex Mercer",
                "assigned_investigator_badge": "INV-001",
                "triage_status": "AUTO_ROUTED_CYBER_DEFENSE"
            }
        else:
            return {
                "target_portal": "human_triage",
                "confidence": 0.52,
                "matched_indicators": [],
                "reasoning": (
                    "Complaint details require human classification review. Insufficient specific indicators "
                    "to automatically distinguish between physical device acquisition and online cyber investigation."
                ),
                "recommended_unit": "SOC Supervisory Human Triage Queue",
                "assigned_investigator_name": "Supervisor Inspector Vikram Rathore",
                "assigned_investigator_badge": "SUP-001",
                "triage_status": "AWAITING_HUMAN_TRIAGE"
            }

    @classmethod
    async def process_and_route_complaint(cls, db: AsyncSession, complaint: CitizenComplaint) -> Tuple[CitizenComplaint, Any]:
        """
        Executes triage classification, creates/routes underlying Case, issues notifications,
        and synchronizes citizen-facing status and notification history.
        """
        from backend.app.services.case_service import CaseService

        ev_meta = {}
        try:
            ev_meta = json.loads(complaint.evidence_metadata) if complaint.evidence_metadata else {}
        except Exception:
            ev_meta = {}

        triage_eval = cls.evaluate_triage(complaint.incident_type, complaint.description, ev_meta)
        target = triage_eval["target_portal"]

        # Timestamp for audit
        now_iso = datetime.now(timezone.utc).isoformat()
        routing_log = {
            "timestamp": now_iso,
            "target_portal": target,
            "confidence": triage_eval["confidence"],
            "reasoning": triage_eval["reasoning"],
            "recommended_unit": triage_eval["recommended_unit"]
        }

        # Find system or supervisor user for creation attribution
        admin_user = (await db.execute(select(User).where(User.role == UserRole.ADMIN.value))).scalars().first()
        supervisor_user = (await db.execute(select(User).where(User.role == UserRole.SUPERVISOR.value))).scalars().first()
        creator_id = supervisor_user.id if supervisor_user else (admin_user.id if admin_user else "system-triage")

        created_case = None

        if target == "cyber_defense":
            # Create Case in Cyber Defense
            suspect_identifiers = {}
            if complaint.suspect_vpa:
                suspect_identifiers["vpas"] = [complaint.suspect_vpa]
            if complaint.suspect_phone:
                suspect_identifiers["phones"] = [complaint.suspect_phone]
            if complaint.suspect_url:
                suspect_identifiers["domains"] = [complaint.suspect_url]

            created_case = await CaseService.create_case(
                db=db,
                title=f"{complaint.incident_type}: {complaint.victim_name}",
                description=(
                    f"Registered from Citizen Complaint {complaint.reference_id}.\n"
                    f"Complainant: {complaint.victim_name} | Reported Loss: ₹{complaint.financial_loss_amount:,.2f}\n"
                    f"Narrative: {complaint.description}"
                ),
                created_by_id=creator_id,
                portal_type="cyber_defense",
                severity="high" if complaint.financial_loss_amount > 20000 else "medium",
                category="financial_cybercrime" if "upi" in complaint.incident_type.lower() or complaint.financial_loss_amount > 0 else "phishing",
                affected_assets=complaint.victim_name,
                primary_suspect=complaint.suspect_vpa or complaint.suspect_phone or "Unidentified Syndicate",
                suspect_identifiers=suspect_identifiers,
                complaint_reference_id=complaint.reference_id,
                assigned_investigator="Chief Investigator Alex Mercer",
                assigned_investigator_name="Chief Investigator Alex Mercer",
                assigned_by_name="Lead Supervisor Inspector Vikram Rathore",
                initial_status="Newly Assigned"
            )
            created_case.assigned_investigator_badge = "INV-001"
            created_case.citizen_status = "Case Assigned"

            complaint.assigned_case_id = created_case.id
            complaint.assigned_investigator = "Chief Investigator Alex Mercer"
            complaint.status = "PROMOTED_TO_CASE"
            complaint.citizen_status = "Case Assigned"

            # Notifications
            # 1. Notify Supervisor
            notif_sup = Notification(
                user_id=supervisor_user.id if supervisor_user else creator_id,
                case_id=created_case.id,
                case_number=created_case.case_number,
                title="New Case Intake from Citizen Portal",
                message=f"Citizen complaint {complaint.reference_id} auto-triaged to Cyber Defense. Case {created_case.case_number} registered and assigned to Chief Investigator Alex Mercer (INV-001).",
                priority="high",
                notification_type="case_assignment"
            )
            db.add(notif_sup)

            # 2. Notify Assigned Investigator
            defense_user = (await db.execute(select(User).where(User.role == UserRole.CYBER_DEFENSE.value))).scalars().first()
            if defense_user:
                notif_inv = Notification(
                    user_id=defense_user.id,
                    case_id=created_case.id,
                    case_number=created_case.case_number,
                    title="New Investigation Assigned",
                    message=f"Case {created_case.case_number} ({complaint.incident_type}) assigned to your docket. Please acknowledge assignment.",
                    priority="high",
                    notification_type="case_assignment"
                )
                db.add(notif_inv)

        elif target == "digital_forensics":
            # Route to Digital Forensics portal
            forensics_user = (await db.execute(select(User).where(User.role == UserRole.DIGITAL_FORENSICS.value))).scalars().first()
            created_case = await CaseService.create_case(
                db=db,
                title=f"[FORENSICS] {complaint.incident_type}: {complaint.victim_name}",
                description=f"Citizen Complaint {complaint.reference_id} requiring hardware/digital media examination.\nDetails: {complaint.description}",
                created_by_id=creator_id,
                portal_type="digital_forensics",
                severity="high",
                category="device_examination",
                affected_assets=complaint.victim_name,
                primary_suspect="Digital Media Subject",
                complaint_reference_id=complaint.reference_id,
                assigned_investigator="Senior Forensic Analyst Dr. Elena Vance",
                assigned_investigator_name="Senior Forensic Analyst Dr. Elena Vance",
                assigned_by_name="Lead Supervisor Inspector Vikram Rathore",
                initial_status="Newly Assigned"
            )
            created_case.assigned_investigator_badge = "FOR-001"
            created_case.citizen_status = "Referred to Relevant Investigation Unit"

            complaint.assigned_case_id = created_case.id
            complaint.assigned_investigator = "Senior Forensic Analyst Dr. Elena Vance"
            complaint.status = "PROMOTED_TO_CASE"
            complaint.citizen_status = "Referred to Relevant Investigation Unit"

            if forensics_user:
                notif_for = Notification(
                    user_id=forensics_user.id,
                    case_id=created_case.id,
                    case_number=created_case.case_number,
                    title="Forensic Case Referral Received",
                    message=f"Citizen complaint {complaint.reference_id} routed to Digital Forensics Lab as Case {created_case.case_number}.",
                    priority="high",
                    notification_type="case_assignment"
                )
                db.add(notif_for)

            # Seed ForensicInvestigation record for workbench
            from backend.app.models.forensics import ForensicInvestigation
            forensic_inv = ForensicInvestigation(
                case_id=created_case.id,
                title=created_case.title,
                case_type="Digital Media & Image Forensics",
                allegation=complaint.description,
                investigator_name="Senior Forensic Analyst Dr. Elena Vance",
                assigned_team="Digital Evidence Unit (DEU-01)",
                priority="high",
                current_stage=1,
                is_closed=False,
                stage_status_json=json.dumps({"stage_1": {"status": "in_progress", "updated_at": now_iso}}),
                stage_1_intake_json=json.dumps({
                    "case_number": created_case.case_number,
                    "title": created_case.title,
                    "case_type": "Digital Media & Image Forensics",
                    "allegation": complaint.description,
                    "reporting_source": f"Citizen Portal ({complaint.reference_id})",
                    "complainant": complaint.victim_name,
                    "contact": complaint.contact_phone or complaint.contact_email or "Not Provided",
                    "financial_loss": complaint.financial_loss_amount,
                    "incident_date": complaint.incident_date or now_iso[:10],
                    "priority": "high",
                    "assigned_investigator": "Senior Forensic Analyst Dr. Elena Vance",
                    "assigned_team": "Digital Evidence Unit (DEU-01)"
                }),
                stage_2_plan_json=json.dumps({
                    "objectives": [
                        "Acquire digital media evidence with write-blocking preservation",
                        "Extract and verify cryptographic hashes (MD5, SHA-256, SHA-512)",
                        "Analyze EXIF, GPS geotags, and metadata timestamps",
                        "Screen for steganographic payloads or structural image anomalies",
                        "Correlate timeline and produce 20-section statutory forensic report"
                    ],
                    "evidence_requirements": ["High-resolution original digital files", "Chain of custody log"],
                    "investigative_questions": [
                        "Does EXIF metadata substantiate complainant's reported timeline?",
                        "Are GPS coordinates embedded in media files?",
                        "Is there evidence of post-capture raster alteration or synthetic generation?"
                    ]
                }),
                stage_3_evidence_ids_json=json.dumps([]),
                stage_4_integrity_json=json.dumps({"events": [], "overall_status": "PENDING"}),
                stage_5_examinations_json=json.dumps([]),
                stage_6_timeline_json=json.dumps([]),
                stage_7_hypotheses_json=json.dumps([]),
                stage_8_findings_json=json.dumps({}),
                stage_9_report_json=json.dumps({})
            )
            db.add(forensic_inv)

        else:
            # Human Triage
            complaint.status = "UNDER_REVIEW"
            complaint.citizen_status = "Initial Assessment"
            if supervisor_user:
                notif_triage = Notification(
                    user_id=supervisor_user.id,
                    title="Human Triage Required",
                    message=f"Complaint {complaint.reference_id} flagged for supervisor triage review.",
                    priority="medium",
                    notification_type="supervisor_instruction"
                )
                db.add(notif_triage)

        # Citizen notifications list
        citizen_notifs = [
            {
                "timestamp": now_iso,
                "title": "Complaint Successfully Registered",
                "message": f"Your complaint has been logged under official reference {complaint.reference_id}.",
                "status_badge": "Complaint Submitted"
            },
            {
                "timestamp": now_iso,
                "title": "Automated SOC Triage Complete",
                "message": f"Case assessed by AI Incident Classifier and routed to {triage_eval['recommended_unit']}.",
                "status_badge": complaint.citizen_status
            }
        ]

        complaint.classification_result = json.dumps(triage_eval)
        complaint.routing_history = json.dumps([routing_log])
        complaint.citizen_notifications = json.dumps(citizen_notifs)

        await db.commit()
        await db.refresh(complaint)
        if created_case:
            await db.refresh(created_case)

        return complaint, created_case
