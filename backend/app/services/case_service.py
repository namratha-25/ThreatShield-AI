import json
import re
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, or_

import hashlib
import os
from pathlib import Path

from backend.app.models.case import REPORT_CONTENT_VERSION, Case, visible_reports
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.conversation import CaseMessage
from backend.app.models.forensics import EvidenceItem, ChainOfCustody, ForensicInvestigation
from backend.app.models.incident import Incident
from backend.app.models.audit import AuditLog
from backend.app.models.notification import Notification
from backend.app.models.case_file import CaseFile
from backend.app.models.case_task import CaseTask
from backend.app.models.user import User
from backend.app.services import storage_service
from backend.app.services.evidence_integrity import check_stored_file
from backend.app.services.case_report import build_sections, collect_case_records, update_review_section
from backend.app.services.entity_service import store_file_entities
from backend.app.services.link_analysis import find_linked_cases


INVESTIGATION_STATUSES = (
    "Newly Assigned",
    "Acknowledged",
    "Initial Assessment",
    "Investigation in Progress",
    "Awaiting External Information",
    "Further Investigation Required",
    "Submitted for Supervisory Review",
    "Completed",
    "Closed",
    # Legacy compatibility
    "New",
    "Under Investigation",
    "Pending Evidence",
    "Investigation Completed",
)


class CaseService:
    """
    Comprehensive Cybercrime Case Management, Timeline Aggregation,
    Cross-Case Correlation Engine, and Context-Aware AI Investigation Assistant.
    """

    LIFECYCLE_STAGES = [
        "reported",
        "triage",
        "evidence",
        "analysis",
        "leads",
        "correlation",
        "findings",
        "review",
        "closed"
    ]

    @staticmethod
    def generate_case_number() -> str:
        """Generates sequential/random realistic case identifier (e.g., CAS-2026-7820)."""
        import random
        num = random.randint(1000, 9999)
        return f"CAS-2026-{num}"

    @classmethod
    async def create_case(
        cls,
        db: AsyncSession,
        title: str,
        description: str,
        created_by_id: str,
        portal_type: str = "cyber_defense",
        severity: str = "medium",
        category: str = "financial_cybercrime",
        affected_assets: Optional[str] = None,
        primary_suspect: Optional[str] = None,
        suspect_identifiers: Optional[Dict[str, Any]] = None,
        complaint_reference_id: Optional[str] = None,
        citizen_user_id: Optional[str] = None,
        assigned_investigator: Optional[str] = None,
        assigned_investigator_id: Optional[str] = None,
        assigned_investigator_name: Optional[str] = None,
        assigned_by_id: Optional[str] = None,
        assigned_by_name: Optional[str] = None,
        due_date: Optional[str] = None,
        initial_status: Optional[str] = "New",
    ) -> Case:
        """Creates a new investigated case with supervisor assignment and generates notification."""
        case_num = cls.generate_case_number()
        for _ in range(15):
            chk = await db.execute(select(Case).where(Case.case_number == case_num))
            if not chk.scalar_one_or_none():
                break
            case_num = cls.generate_case_number()

        initial_tasks = cls.get_default_checklist()
        actual_initial_status = initial_status or "New"
        now_dt = datetime.now(timezone.utc)
        initial_history = [{
            "timestamp": now_dt.isoformat(),
            "from_status": "None",
            "to_status": actual_initial_status,
            "changed_by": assigned_by_name or created_by_id or "System Initialization",
            "reason": f"Case formally registered{' and assigned to ' + (assigned_investigator_name or assigned_investigator) if (assigned_investigator_name or assigned_investigator) else ' pending supervisory assignment'}."
        }]

        inv_name = assigned_investigator_name or assigned_investigator
        sup_name = assigned_by_name or "Not recorded"

        new_case = Case(
            case_number=case_num,
            title=title,
            description=description,
            portal_type=portal_type,
            severity=severity,
            status="active",
            lifecycle_stage="reported",
            category=category,
            affected_assets=affected_assets,
            primary_suspect=primary_suspect,
            suspect_identifiers=json.dumps(suspect_identifiers or {}),
            complaint_reference_id=complaint_reference_id,
            citizen_user_id=citizen_user_id,
            leads=json.dumps([]),
            findings=json.dumps([]),
            recommendations=json.dumps([]),
            containment_status="none",
            containment_history=json.dumps([]),
            investigation_status=actual_initial_status,
            assigned_investigator=inv_name,
            assigned_investigator_id=assigned_investigator_id,
            assigned_investigator_name=inv_name,
            assigned_by_id=assigned_by_id or created_by_id,
            assigned_by_name=sup_name,
            assigned_at=now_dt,
            acknowledgement_status="pending",
            acknowledged_at=None,
            due_date=due_date,
            incident_type=category.replace("_", " ").title() if category else "Financial Cybercrime & Phishing",
            status_history=json.dumps(initial_history),
            checklist_tasks=json.dumps(initial_tasks),
            recon_results=json.dumps([]),
            ai_analysis=json.dumps({}),
            reports=json.dumps([]),
            created_by_id=created_by_id
        )
        db.add(new_case)
        await db.commit()
        await db.refresh(new_case)

        # Create notification for assigned investigator
        notif = Notification(
            user_id=assigned_investigator_id or "cyber_defense",
            case_id=new_case.id,
            case_number=new_case.case_number,
            title=f"New Case Assigned: {new_case.case_number}",
            message=f"{sup_name} assigned you case '{title}' (Category: {category.replace('_', ' ').title()}, Priority: {severity.upper()}). Please acknowledge assignment.",
            notification_type="case_assignment",
            priority=severity,
            metadata_json=json.dumps({
                "case_id": new_case.id,
                "case_number": new_case.case_number,
                "category": category,
                "priority": severity,
                "assigned_by": sup_name
            })
        )
        db.add(notif)

        # If created from a complaint, update complaint status to PROMOTED_TO_CASE
        if complaint_reference_id:
            stmt = select(CitizenComplaint).where(CitizenComplaint.reference_id == complaint_reference_id)
            res = await db.execute(stmt)
            complaint = res.scalar_one_or_none()
            if complaint:
                complaint.status = "PROMOTED_TO_CASE"
                complaint.assigned_case_id = new_case.id

        await db.commit()
        await db.refresh(new_case)
        return new_case

    @classmethod
    async def get_case(cls, db: AsyncSession, case_id: str) -> Optional[Case]:
        """Fetches a single case by UUID or Case Number, ensuring checklist is initialized."""
        stmt = select(Case).where(or_(Case.id == case_id, Case.case_number == case_id))
        res = await db.execute(stmt)
        c = res.scalar_one_or_none()
        if c:
            # Ensure checklist_tasks is populated with the 12 tasks if empty
            if not c.checklist_tasks or c.checklist_tasks == "[]":
                c.checklist_tasks = json.dumps(cls.get_default_checklist())
                await db.commit()
                await db.refresh(c)
        return c

    @classmethod
    async def update_stage(
        cls,
        db: AsyncSession,
        case_id: str,
        new_stage: str,
        investigator_name: str,
        notes: Optional[str] = None
    ) -> Optional[Case]:
        """Transitions case to a new lifecycle stage with audit logging."""
        case = await cls.get_case(db, case_id)
        if not case:
            return None

        old_stage = case.lifecycle_stage
        case.lifecycle_stage = new_stage
        if new_stage == "closed":
            case.status = "closed"
        elif case.status == "closed" and new_stage != "closed":
            case.status = "active"

        # Record message/audit note
        audit_note = f"Stage transitioned from '{old_stage.upper()}' to '{new_stage.upper()}' by {investigator_name}."
        if notes:
            audit_note += f" Notes: {notes}"

        msg = CaseMessage(
            case_id=case.id,
            sender_name=investigator_name,
            sender_role="system",
            message=audit_note,
            is_internal=True
        )
        db.add(msg)
        await db.commit()
        await db.refresh(case)
        return case

    @classmethod
    async def add_finding(
        cls,
        db: AsyncSession,
        case_id: str,
        title: str,
        evidence_reference: str,
        details: str,
        severity: str,
        investigator_name: str
    ) -> Optional[Case]:
        """Appends a confirmed investigative finding to the case."""
        case = await cls.get_case(db, case_id)
        if not case:
            return None

        current_findings = []
        try:
            current_findings = json.loads(case.findings) if case.findings else []
        except Exception:
            current_findings = []

        new_finding = {
            "finding_id": f"FND-{len(current_findings) + 1:02d}",
            "title": title,
            "evidence_reference": evidence_reference,
            "details": details,
            "severity": severity,
            "investigator_name": investigator_name,
            "recorded_at": datetime.now(timezone.utc).isoformat()
        }
        current_findings.append(new_finding)
        case.findings = json.dumps(current_findings)

        msg = CaseMessage(
            case_id=case.id,
            sender_name=investigator_name,
            sender_role="cyber_defense",
            message=f"Logged Confirmed Finding [{new_finding['finding_id']}]: {title} (Evidence: {evidence_reference})",
            is_internal=True
        )
        db.add(msg)
        await db.commit()
        await db.refresh(case)
        return case

    @classmethod
    async def record_containment_action(
        cls,
        db: AsyncSession,
        case_id: str,
        action_type: str,
        target: str,
        investigator_name: str,
        notes: Optional[str] = None
    ) -> Optional[Case]:
        """Records a simulated containment action on the case. No real system is changed."""
        case = await cls.get_case(db, case_id)
        if not case:
            return None

        history = []
        try:
            history = json.loads(case.containment_history) if case.containment_history else []
        except Exception:
            history = []

        entry = {
            "action_id": f"ACT-{len(history) + 1:03d}",
            "action_type": action_type,
            "target": target,
            "investigator_name": investigator_name,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "status": "SIMULATED_SUCCESS",
            "notes": notes or ""
        }
        history.append(entry)
        case.containment_history = json.dumps(history)
        case.containment_status = f"simulated_{action_type.lower()}"

        msg = CaseMessage(
            case_id=case.id,
            sender_name=investigator_name,
            sender_role="cyber_defense",
            message=f"Simulated containment: {action_type.upper()} on '{target}'. No real system was changed.",
            is_internal=True
        )
        db.add(msg)
        await db.commit()
        await db.refresh(case)
        return case

    @classmethod
    async def get_case_timeline(cls, db: AsyncSession, case_id: str) -> List[Dict[str, Any]]:
        """
        Aggregates a complete chronological timeline for the case:
        - Case creation
        - Linked Citizen Complaint intake & status changes
        - Seized Evidence Items intake and SHA-256 integrity verifications
        - Chain of Custody events
        - Case messages and team notes
        - Containment actions
        """
        case = await cls.get_case(db, case_id)
        if not case:
            return []

        events = []

        # 1. Case Genesis Event
        if case.created_at:
            events.append({
                "timestamp": case.created_at.isoformat(),
                "event_type": "CASE_CREATED",
                "badge": "Case Opened",
                "severity": case.severity,
                "title": f"Case {case.case_number} Formally Opened",
                "description": f"Title: '{case.title}' | Initial Category: {case.category.replace('_', ' ').title()}",
                "actor": "System / Investigator"
            })

        # 2. Linked Complaint Event
        if case.complaint_reference_id:
            stmt_comp = select(CitizenComplaint).where(CitizenComplaint.reference_id == case.complaint_reference_id)
            comp_res = await db.execute(stmt_comp)
            complaint = comp_res.scalar_one_or_none()
            if complaint and complaint.created_at:
                events.append({
                    "timestamp": complaint.created_at.isoformat(),
                    "event_type": "CITIZEN_REPORT_SUBMITTED",
                    "badge": "Public Report",
                    "severity": "medium",
                    "title": f"Citizen Complaint {complaint.reference_id} Submitted",
                    "description": f"Victim: {complaint.victim_name} | Reported Loss: ₹{complaint.financial_loss_amount:,.2f} | Suspect VPA: {complaint.suspect_vpa or 'N/A'}",
                    "actor": complaint.victim_name
                })

        # 3. Evidence Items Intake & Verifications
        stmt_ev = select(EvidenceItem).where(EvidenceItem.case_id == case.id)
        ev_res = await db.execute(stmt_ev)
        evidence_items = ev_res.scalars().all()

        for ev in evidence_items:
            item_num = f"EVD-{ev.id[:6].upper()}"
            ev_time = ev.uploaded_at or datetime.now(timezone.utc)
            events.append({
                "timestamp": ev_time.isoformat(),
                "event_type": "EVIDENCE_SEIZED",
                "badge": "Evidence Intake",
                "severity": "info",
                "title": f"Seized Evidence Item: {item_num} ({ev.filename})",
                "description": f"SHA-256 Digest: {ev.file_hash_sha256[:16]}... | Source: {ev.source_origin} | Collector: {ev.collector_name}",
                "actor": ev.collector_name
            })

        # 4. Chain of Custody transfers
        for ev in evidence_items:
            item_num = f"EVD-{ev.id[:6].upper()}"
            stmt_coc = select(ChainOfCustody).where(ChainOfCustody.evidence_id == ev.id)
            coc_res = await db.execute(stmt_coc)
            coc_records = coc_res.scalars().all()
            for coc in coc_records:
                if coc.timestamp:
                    events.append({
                        "timestamp": coc.timestamp.isoformat(),
                        "event_type": "CHAIN_OF_CUSTODY_TRANSFER",
                        "badge": "ISO/IEC 27037 Ledger",
                        "severity": "info",
                        "title": f"Custody Transfer: {item_num}",
                        "description": f"From {coc.transferor_name} ({coc.source_location}) to {coc.transferee_name} ({coc.dest_location}). Action: {coc.action}",
                        "actor": coc.transferee_name
                    })

        # 5. Case Conversation & Audit Messages
        stmt_msg = select(CaseMessage).where(CaseMessage.case_id == case.id).order_by(CaseMessage.created_at)
        msg_res = await db.execute(stmt_msg)
        messages = msg_res.scalars().all()

        for m in messages:
            if m.created_at:
                events.append({
                    "timestamp": m.created_at.isoformat(),
                    "event_type": "TEAM_NOTE" if m.is_internal else "CASE_UPDATE",
                    "badge": "Internal Note" if m.is_internal else "Citizen Update",
                    "severity": "info",
                    "title": f"{m.sender_role.replace('_', ' ').title()}: {m.sender_name}",
                    "description": m.message,
                    "actor": m.sender_name
                })

        # 6. Containment History Events
        try:
            c_hist = json.loads(case.containment_history) if case.containment_history else []
            for act in c_hist:
                events.append({
                    "timestamp": act.get("timestamp"),
                    "event_type": "CONTAINMENT_ACTION",
                    "badge": "Containment",
                    "severity": "high",
                    "title": f"Simulated action: {act.get('action_type', '').upper()} ({act.get('target', '')})",
                    "description": act.get("notes", ""),
                    "actor": act.get("investigator_name", "SOC Investigator")
                })
        except Exception:
            pass

        # Sort all timeline items chronologically
        events.sort(key=lambda x: x.get("timestamp") or "")
        return events

    @classmethod
    async def generate_case_narrative(cls, db: AsyncSession, case_id: str) -> Dict[str, Any]:
        """
        Synthesizes the timeline, findings, and evidence into an executive investigation narrative.
        """
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": "Case not found"}

        timeline = await cls.get_case_timeline(db, case_id)
        findings_list = []
        try:
            findings_list = json.loads(case.findings) if case.findings else []
        except Exception:
            pass

        summary_paragraphs = [
            f"Case {case.case_number} ('{case.title}') is currently in the '{case.lifecycle_stage.upper()}' investigation phase.",
            f"The incident was classified under {case.category.replace('_', ' ').title()} with {case.severity.upper()} severity.",
        ]

        if case.complaint_reference_id:
            summary_paragraphs.append(
                f"The investigation originated from citizen complaint reference {case.complaint_reference_id}."
            )

        if findings_list:
            summary_paragraphs.append(
                f"To date, {len(findings_list)} confirmed forensic findings have been documented by the investigative team."
            )
        else:
            summary_paragraphs.append(
                "Initial evidence triage is underway. No final findings have been closed yet."
            )

        milestones = []
        for ev in timeline:
            if ev["event_type"] in ("CASE_CREATED", "CITIZEN_REPORT_SUBMITTED", "EVIDENCE_SEIZED", "CONTAINMENT_ACTION"):
                milestones.append({
                    "date": ev["timestamp"][:10] if ev.get("timestamp") else "N/A",
                    "milestone": ev["title"],
                    "summary": ev["description"]
                })

        return {
            "case_number": case.case_number,
            "title": case.title,
            "lifecycle_stage": case.lifecycle_stage,
            "executive_summary": " ".join(summary_paragraphs),
            "milestones": milestones,
            "total_events_recorded": len(timeline),
            "findings_count": len(findings_list),
            "containment_status": case.containment_status,
            "generated_at": datetime.now(timezone.utc).isoformat()
        }

    @classmethod
    async def ask_investigation_assistant(
        cls,
        db: AsyncSession,
        case_id: str,
        user_prompt: str,
        investigator_name: str
    ) -> Dict[str, Any]:
        """
        Evidence-Grounded Investigation Assistant.
        Retrieves live database records (case, linked citizen complaint, financial loss,
        evidence items with SHA-256 digests, uploaded case files, findings, and real DB
        cross-case correlations). Separates Verified Facts from Assumptions and explicitly
        states when evidence is insufficient. Never fabricates confidence scores.
        """
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": f"Case '{case_id}' not found"}

        # 1. Retrieve evidence items
        stmt_ev = select(EvidenceItem).where(EvidenceItem.case_id == case.id)
        evidence = (await db.execute(stmt_ev)).scalars().all()

        # 2. Retrieve case files
        stmt_cf = select(CaseFile).where(CaseFile.case_id == case.id)
        case_files = (await db.execute(stmt_cf)).scalars().all()

        # 3. Retrieve linked citizen complaint
        complaint = None
        if case.complaint_reference_id:
            stmt_c = select(CitizenComplaint).where(CitizenComplaint.reference_id == case.complaint_reference_id)
            complaint = (await db.execute(stmt_c)).scalar_one_or_none()
        if not complaint:
            stmt_c2 = select(CitizenComplaint).where(CitizenComplaint.assigned_case_id == case.id)
            complaint = (await db.execute(stmt_c2)).scalars().first()

        # 4. Parse case JSON structures safely
        def _safe_json(raw_val, default):
            try:
                return json.loads(raw_val) if raw_val else default
            except Exception:
                return default

        findings_list = _safe_json(case.findings, [])
        suspect_ids = _safe_json(case.suspect_identifiers, {})
        containment_history = _safe_json(case.containment_history, [])
        timeline_events = _safe_json(case.incident_timeline, [])

        # Build verifiable citations list from actual DB artifacts
        citations = []
        for ev in evidence:
            item_num = f"EVD-{ev.id[:6].upper()}"
            citations.append({
                "type": "evidence",
                "label": f"Evidence {item_num}",
                "ref": item_num,
                "sha256": ev.file_hash_sha256,
                "filename": ev.filename
            })
        for cf in case_files:
            doc_num = f"DOC-{cf.id[:6].upper()}"
            citations.append({
                "type": "document",
                "label": f"Document {doc_num} ({cf.category})",
                "ref": doc_num,
                "sha256": cf.file_hash_sha256,
                "filename": cf.filename
            })

        lower_prompt = (user_prompt or "").lower().strip()
        suggested_actions = []

        # Collect factual context blocks
        verified_facts = [
            f"Case Docket: `{case.case_number}` — '{case.title}' (Status: `{case.investigation_status or 'New'}`, Stage: `{case.lifecycle_stage}`, Severity: `{case.severity}`).",
            f"Assigned Investigator: {case.assigned_investigator_name or case.assigned_investigator or 'Unassigned'}.",
        ]
        if complaint:
            loss_str = f"INR {complaint.financial_loss_amount:,.2f}" if complaint.financial_loss_amount else "INR 0 / Not Reported"
            verified_facts.append(
                f"Linked Citizen Complaint `{complaint.reference_id}` filed by **{complaint.victim_name}** — Reported Financial Loss: **{loss_str}**"
                + (f", Payment Mode: {complaint.payment_mode}" if complaint.payment_mode else "")
                + (f", Transaction Ref: `{complaint.transaction_id}`" if complaint.transaction_id else "")
                + (f", Bank: {complaint.bank_name}" if complaint.bank_name else "")
                + "."
            )
        else:
            verified_facts.append("Linked Citizen Complaint: None directly linked in `citizen_complaints` table.")

        if evidence:
            ev_lines = [
                f"`EVD-{e.id[:6].upper()}` (`{e.filename}`, {e.file_size_bytes} bytes, SHA-256: `{e.file_hash_sha256[:16]}...`)"
                for e in evidence
            ]
            verified_facts.append(f"Forensic Evidence Vault ({len(evidence)} item(s)): " + "; ".join(ev_lines) + ".")
        else:
            verified_facts.append("Forensic Evidence Vault: 0 forensic evidence items currently recorded for this case.")

        if case_files:
            cf_lines = [
                f"`DOC-{cf.id[:6].upper()}` (`{cf.filename}`, category: `{cf.category}`, SHA-256: `{cf.file_hash_sha256[:16]}...`)"
                for cf in case_files
            ]
            verified_facts.append(f"Uploaded Case Files ({len(case_files)} file(s)): " + "; ".join(cf_lines) + ".")

        assumptions_and_unverified = []
        suspect_vpa = suspect_ids.get("vpas", [None])[0] if isinstance(suspect_ids.get("vpas"), list) and suspect_ids.get("vpas") else (complaint.suspect_vpa if complaint else None)
        if case.primary_suspect or suspect_vpa:
            assumptions_and_unverified.append(
                f"Reported suspect identifier (`{case.primary_suspect or suspect_vpa}`) is derived from complaint/case intake and requires statutory bank/ISP subpoena verification to attribute to a real individual."
            )
        else:
            assumptions_and_unverified.append("No primary suspect identifier has been attributed yet.")

        gaps = []
        if not evidence and not case_files:
            gaps.append("Insufficient documentary/digital evidence: zero artifacts have been ingested for cryptographic verification.")
        if complaint and (complaint.financial_loss_amount or 0) > 0 and not any("statement" in (cf.category or "").lower() or cf.filename.lower().endswith(".csv") for cf in case_files):
            gaps.append("Financial loss reported, but no bank-certified CSV/PDF account statement is currently uploaded in the Case Files vault.")
        if not findings_list:
            gaps.append("No formal investigator findings have been recorded yet in `case.findings`.")

        # Tailor response to one or more specific facets of the investigator's question
        wants_cross = any(k in lower_prompt for k in ["cross", "syndicate", "link", "correlat", "other case", "overlap"])
        wants_evidence = any(k in lower_prompt for k in ["evidence", "hash", "sha", "file", "artifact", "metadata", "forensic", "verify"])
        wants_victim_loss = any(k in lower_prompt for k in ["victim", "complainant", "loss", "money", "amount", "payment", "upi", "transaction", "bank", "scam", "financial"])
        wants_gaps = any(k in lower_prompt for k in ["missing", "gap", "insufficient", "lack", "next", "recommend", "need", "contain"])

        sections = []
        actions_acc = []

        if wants_cross:
            corr = await find_linked_cases(db, case)
            linked = corr["correlated_cases"]
            shared_inds = [c["value"] for c in corr["correlations"]]
            lines = [f"### Cross-Case Database Correlation Analysis — {case.case_number}\n"]
            if linked:
                lines.append(f"**Verified Database Links ({len(linked)} related case(s) found):**")
                for lc in linked:
                    lines.append(
                        f"- **`{lc.get('case_number')}`** ({lc.get('title', 'Case')}) — Shared Indicator(s): {', '.join(lc.get('shared_indicators', []))}."
                    )
            else:
                lines.append(
                    "**Database Query Result (0 overlaps):** No shared phone numbers, UPI IDs, links or identical files were detected between this case and other database dockets."
                )
            if shared_inds:
                lines.append("\n**Shared Indicator Details:** " + ", ".join(str(x) for x in shared_inds[:6]))
            lines.append("\n**Verification Boundary:** Shared technical indicators suggest common infrastructure or reuse, but do not alone establish operator identity without telecom/KYC corroboration.")
            sections.append("\n".join(lines))
            actions_acc.extend(["Inspect Cross-Case Intelligence Tab", "Verify Suspect Indicators via Bank/Telecom Notice"])

        if wants_victim_loss:
            lines = [f"### Complainant & Financial Loss Assessment — {case.case_number}\n"]
            if complaint:
                loss_val = complaint.financial_loss_amount or 0.0
                lines.append("**Verified Intake Record:**")
                lines.append(f"- **Complainant:** {complaint.victim_name} (Ref: `{complaint.reference_id}`)")
                lines.append(f"- **Reported Loss:** `INR {loss_val:,.2f}`")
                lines.append(f"- **Payment Channel / Tx Ref:** {complaint.payment_mode or 'Not specified'} / `{complaint.transaction_id or 'Not provided'}`")
                lines.append(f"- **Beneficiary Handle / Bank:** `{complaint.suspect_vpa or case.primary_suspect or 'Not specified'}` ({complaint.bank_name or 'Bank unknown'})")
                lines.append(f"- **Incident Description:** {complaint.description[:280]}")
            else:
                lines.append("**Insufficient Evidence:** No citizen complaint record is linked to this case in the database.")
                if case.description:
                    lines.append(f"- Case Intake Summary: {case.description[:280]}")
            lines.append("\n**Assumptions vs Facts:**")
            lines.append("- Financial loss figures and transaction IDs above are self-reported by the complainant at intake unless corroborated by a bank-certified ledger in Case Files.")
            sections.append("\n".join(lines))
            actions_acc.extend(["Verify 12-Digit UTR via Section 91 CrPC Bank Request", "Upload Bank Statement to Case Vault"])

        if wants_evidence:
            lines = [f"### Cryptographic Evidence & Artifact Audit — {case.case_number}\n"]
            lines.append("**Verified Holdings:**")
            if evidence:
                for ev in evidence:
                    lines.append(f"- **`EVD-{ev.id[:6].upper()}`** — `{ev.filename}` ({ev.mime_type or 'unknown MIME'}, {ev.file_size_bytes} bytes)\n  SHA-256: `{ev.file_hash_sha256}`")
            if case_files:
                for cf in case_files:
                    lines.append(f"- **`DOC-{cf.id[:6].upper()}`** — `{cf.filename}` ({cf.category})\n  SHA-256: `{cf.file_hash_sha256}`")
            if not evidence and not case_files:
                lines.append("- **Insufficient Evidence:** No forensic evidence items or case documents are currently stored in the database for this case.")
            lines.append("\n**Assumptions & Limitations:**")
            lines.append("- SHA-256 digests prove file integrity from the moment of ingestion; they do not verify whether a user-submitted screenshot or document was authentic prior to upload.")
            sections.append("\n".join(lines))
            actions_acc.extend(["Run Integrity Verification in Evidence Vault", "Inspect File Metadata / EXIF in Forensics Lab"])

        if wants_gaps:
            lines = [f"### Evidentiary Gaps & Investigative Recommendations — {case.case_number}\n"]
            lines.append(f"**Current Case State:** Stage `{case.lifecycle_stage.upper()}` | Findings Recorded: `{len(findings_list)}` | Containment Actions: `{len(containment_history)}`.\n")
            lines.append("**Identified Gaps & Missing Evidence:**")
            if gaps:
                for g in gaps:
                    lines.append(f"- {g}")
            else:
                lines.append("- Core intake documents and findings are populated; confirm supervisory review requirements before closure.")
            lines.append("\n**Evidence-Grounded Citations Available:**")
            if citations:
                for c in citations[:5]:
                    lines.append(f"- `{c['ref']}`: `{c['filename']}` (SHA-256: `{c['sha256'][:16]}...`)")
            else:
                lines.append("- None yet ingested.")
            sections.append("\n".join(lines))
            actions_acc.extend(["Ingest Missing Bank/Telemetry Artifacts", "Record Verified Findings", "Submit Dossier for Supervisory Review"])

        if sections:
            response_text = "\n\n".join(sections)
            suggested_actions = list(dict.fromkeys(actions_acc))
        else:
            # General / Summary / Status query
            lines = [f"### Evidence-Grounded Case Brief — {case.case_number}\n"]
            lines.append("**1. Verified Facts (Database & Cryptographic Records):**")
            for vf in verified_facts:
                lines.append(f"- {vf}")
            if findings_list:
                lines.append("\n**2. Recorded Investigator Findings:**")
                for f in findings_list:
                    lines.append(f"- **[{f.get('finding_id', 'FND')}] {f.get('title')}**: {f.get('details')} (Ref: `{f.get('evidence_reference', 'N/A')}`)")
            else:
                lines.append("\n**2. Recorded Findings:** None recorded yet.")
            lines.append("\n**3. Assumptions & Unverified Elements:**")
            for a in assumptions_and_unverified:
                lines.append(f"- {a}")
            if gaps:
                lines.append("\n**4. Sufficiency & Gaps:**")
                for g in gaps:
                    lines.append(f"- {g}")
            response_text = "\n".join(lines)
            suggested_actions = ["Inspect Seized Evidence Hashes", "Check Missing Evidence Gaps", "Correlate Across Cases"]

        return {
            "case_number": case.case_number,
            "assistant_role": "ThreatShield-AI Case-Grounded Detective",
            "analysis_mode": "Database-Grounded Evidence Synthesis (No LLM Hallucination)",
            "evidence_citations_count": len(citations),
            "evidence_sufficient": len(citations) > 0 and len(gaps) == 0,
            "response": response_text,
            "citations": citations,
            "suggested_actions": suggested_actions,
            "disclaimer": "Responses are synthesized strictly from database records, uploaded files, and SHA-256 digests in this case. Unverified complaint claims are explicitly flagged.",
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

    @classmethod
    async def analyze_case_documents(
        cls,
        db: AsyncSession,
        case_id: str,
        investigator_name: str
    ) -> Dict[str, Any]:
        """
        Multi-Document Case File Audit.
        Scans uploaded case documents strictly from stored file bytes and case records.
        Never invents UTRs, amounts, or VPAs that are absent from the actual files/case.
        """
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": "Case not found"}

        stmt_cf = select(CaseFile).where(CaseFile.case_id == case.id)
        files = (await db.execute(stmt_cf)).scalars().all()

        stmt_ev = select(EvidenceItem).where(EvidenceItem.case_id == case.id)
        evidence = (await db.execute(stmt_ev)).scalars().all()

        extracted_indicators = []
        missing_evidence = []
        contradictions = []

        has_screenshot = False
        has_bank_statement = False
        has_eml = False

        suspect_ids = json.loads(case.suspect_identifiers or "{}")
        known_vpas = suspect_ids.get("vpas") or []

        for f in files:
            cat = (f.category or "").lower()
            fname = f.filename.lower()

            # Read plaintext indicators if file is text-readable on disk
            parsed_vpas = []
            parsed_ips = []
            parsed_urls = []
            if f.file_path and not storage_service.is_supabase_path(f.file_path) and os.path.exists(f.file_path) and fname.endswith((".txt", ".csv", ".log", ".json", ".eml")):
                try:
                    with open(f.file_path, "r", encoding="utf-8", errors="ignore") as fp:
                        txt = fp.read(65536)
                    parsed_vpas = list(set(re.findall(r"\b[a-zA-Z0-9._\-]{3,}@[a-zA-Z]{3,}\b", txt)))[:5]
                    parsed_ips = list(set(re.findall(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", txt)))[:5]
                    parsed_urls = list(set(re.findall(r"https?://[^\s'\"<>]+", txt)))[:5]
                except Exception:
                    pass

            if "screenshot" in cat or "screenshot" in fname or fname.endswith((".png", ".jpg", ".jpeg")):
                has_screenshot = True
                extracted_indicators.append({
                    "type": "image_artifact",
                    "file": f.filename,
                    "sha256": f.file_hash_sha256,
                    "observation": f"Image artifact '{f.filename}' ({f.category}) ingested with SHA-256 hash. Automated OCR is not applied to raster images.",
                    "status": "PRESERVED_REQUIRES_MANUAL_VISUAL_REVIEW",
                    "disclaimer": "LIMITATION: Automated OCR/bank ledger verification is not performed on image pixels; verify transaction claims against official bank records."
                })
            elif "statement" in cat or "statement" in fname or fname.endswith((".csv", ".xls", ".xlsx")):
                has_bank_statement = True
                extracted_indicators.append({
                    "type": "financial_statement",
                    "file": f.filename,
                    "sha256": f.file_hash_sha256,
                    "extracted_vpas": parsed_vpas,
                    "observation": f"Financial ledger document '{f.filename}' preserved with SHA-256 custody seal.",
                    "status": "LEDGER_PRESERVED",
                    "disclaimer": "Beneficiary KYC attribution still requires sponsoring bank confirmation."
                })
            elif fname.endswith(".pdf") or "pdf" in cat or "complaint" in fname:
                extracted_indicators.append({
                    "type": "formal_document",
                    "file": f.filename,
                    "sha256": f.file_hash_sha256,
                    "observation": f"PDF document '{f.filename}' preserved with SHA-256 signature.",
                    "status": "CUSTODY_PRESERVED",
                    "disclaimer": "Original bytes hashed at intake."
                })
            elif fname.endswith(".eml") or "email" in cat:
                has_eml = True
                extracted_indicators.append({
                    "type": "email_headers",
                    "file": f.filename,
                    "sha256": f.file_hash_sha256,
                    "extracted_ips": parsed_ips,
                    "extracted_urls": parsed_urls,
                    "observation": f"Email artifact '{f.filename}' scanned ({len(parsed_ips)} IP(s), {len(parsed_urls)} URL(s) extracted from headers/body).",
                    "status": "PARSED_TEXT_ARTIFACTS",
                    "disclaimer": "Inspect full DKIM/SPF headers manually to validate sender authenticity."
                })
            else:
                extracted_indicators.append({
                    "type": "supporting_artifact",
                    "file": f.filename,
                    "sha256": f.file_hash_sha256,
                    "extracted_ips": parsed_ips,
                    "extracted_urls": parsed_urls,
                    "extracted_vpas": parsed_vpas,
                    "observation": f"File '{f.filename}' ({f.category}) preserved with SHA-256 baseline.",
                    "status": "INDEXED",
                    "disclaimer": "Stored under custody integrity control."
                })

        if not files:
            missing_evidence.append({
                "item": "Primary Documentary / Digital Case Files",
                "reason": "Zero documents are currently uploaded in the Case Files vault.",
                "action": "Upload complaint filings, bank statements, or communication logs"
            })
        if has_screenshot and not has_bank_statement:
            missing_evidence.append({
                "item": "Official Bank Account Statement (CSV / PDF)",
                "reason": "A screenshot alone does not verify financial settlement; bank-certified records are required.",
                "action": "Request certified bank statement from complainant or bank"
            })
        if not has_eml and "phishing" in (case.category or "").lower():
            missing_evidence.append({
                "item": "Original EML / Email Header Artifact",
                "reason": "Mail relay IPs and authentication headers cannot be verified without the original .eml message.",
                "action": "Obtain original .eml file from complainant"
            })

        if has_screenshot and not has_bank_statement:
            contradictions.append({
                "indicator": "Unverified Payment Settlement",
                "status": "Pending Verification",
                "details": "Visual screenshot present without corresponding bank statement ledger in case vault."
            })

        suggested_leads = []
        if known_vpas:
            suggested_leads.append(f"Cross-reference recorded VPA '{known_vpas[0]}' across active dockets.")
        suggested_leads.append("Compare uploaded file SHA-256 hashes against stored custody baselines.")
        suggested_leads.append("Request statutory Section 91 CrPC KYC confirmation if financial fraud is alleged.")

        recommended_steps = [
            "1. Verify cryptographic SHA-256 baseline of all uploaded case files and forensic evidence items.",
            "2. Collect any missing bank statements or original communication logs identified above.",
            "3. Record confirmed findings referencing specific Evidence IDs (`EVD-...` / `DOC-...`).",
            "4. Submit finalized dossier for supervisory review."
        ]

        summary_text = (
            f"Audited {len(files)} uploaded case file(s) and {len(evidence)} forensic evidence item(s) for case {case.case_number}. "
            f"Catalogued {len(extracted_indicators)} artifact record(s) and flagged {len(missing_evidence)} evidentiary gap(s)."
        )

        return {
            "case_id": case.id,
            "case_number": case.case_number,
            "analyzed_at": datetime.now(timezone.utc).isoformat(),
            "analyst": investigator_name,
            "total_documents_analyzed": len(files),
            "summary": summary_text,
            "extracted_indicators": extracted_indicators,
            "missing_evidence": missing_evidence,
            "contradictions": contradictions,
            "suggested_leads": suggested_leads,
            "recommended_steps": recommended_steps,
            "ethical_safeguards": {
                "guilt_attribution_permitted": False,
                "disclaimer": "Strictly grounded in stored database files and case records; no fabricated transaction values or probabilities.",
                "engine": "ThreatShield Database-Grounded Document Auditor"
            }
        }

    # =========================================================================
    # CYBER DEFENSE INVESTIGATION WORKSPACE METHODS
    # =========================================================================

    @staticmethod
    def get_default_checklist() -> List[Dict[str, Any]]:
        """Returns the 12 practical tasks for an end-to-end cyber incident investigation."""
        return [
            {
                "id": "task-1",
                "title": "Review incident description",
                "description": "Thoroughly review initial victim report, reported financial loss, and incident scope.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            },
            {
                "id": "task-2",
                "title": "Identify sender and communication details",
                "description": "Identify sender email, display name, originating IP, phone numbers, and messaging channel.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            },
            {
                "id": "task-3",
                "title": "Extract suspicious URLs and domains",
                "description": "Extract raw links, lookalike domains, typosquatting variants, and redirection chains.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            },
            {
                "id": "task-4",
                "title": "Review email headers and available metadata",
                "description": "Inspect SPF/DKIM/DMARC pass/fail, Received headers, and client user-agents.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            },
            {
                "id": "task-5",
                "title": "Identify suspicious attachments",
                "description": "Catalog attachments, file extensions, MIME types, and verify hashes without executing.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            },
            {
                "id": "task-6",
                "title": "Analyse supplied logs",
                "description": "Parse authentication logs, access attempts, API request payloads, and timestamps.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            },
            {
                "id": "task-7",
                "title": "Perform authorized reconnaissance",
                "description": "Run authorized passive DNS, WHOIS lookup, and TLS cert inspection within scope.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            },
            {
                "id": "task-8",
                "title": "Review scanning and enumeration results",
                "description": "Evaluate port scan and endpoint probe findings; isolate open services from compromise.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            },
            {
                "id": "task-9",
                "title": "Correlate evidence and indicators",
                "description": "Cross-reference seized artifacts, SHA-256 hashes, and suspect VPAs/IPs across cases.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            },
            {
                "id": "task-10",
                "title": "Review AI-assisted findings",
                "description": "Evaluate AI recommendations, verify evidence sources, and record accept/reject decisions.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            },
            {
                "id": "task-11",
                "title": "Prepare investigation report",
                "description": "Synthesize the 13 standard sections into a complete, defensible forensic report.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            },
            {
                "id": "task-12",
                "title": "Complete investigation",
                "description": "Finalize chain-of-custody, apply final containment actions, and update case status.",
                "status": "Pending",
                "completed_by": None,
                "completed_at": None,
                "notes": None
            }
        ]

    @classmethod
    async def update_investigation_status(
        cls,
        db: AsyncSession,
        case_id: str,
        new_status: str,
        reason: str,
        changed_by: str
    ) -> Optional[Case]:
        """
        Updates investigation status and records an audit entry with reason and investigator identity.
        Allowed statuses: 'New', 'Under Investigation', 'Pending Evidence', 'Investigation Completed', 'Closed'.
        """
        if new_status not in INVESTIGATION_STATUSES:
            raise ValueError(f"Invalid status '{new_status}'. Allowed: {list(INVESTIGATION_STATUSES)}")

        case = await cls.get_case(db, case_id)
        if not case:
            return None

        old_status = case.investigation_status or "New"
        case.investigation_status = new_status
        case.updated_at = datetime.now(timezone.utc)

        # Maintain backward compatibility with legacy status field
        if new_status == "Closed":
            case.status = "closed"
        elif new_status in ["Completed", "Investigation Completed"]:
            case.status = "completed"
        else:
            case.status = "active"

        # Record audit history
        history = json.loads(case.status_history or "[]")
        history.append({
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "from_status": old_status,
            "to_status": new_status,
            "changed_by": changed_by,
            "reason": reason.strip() if reason else "Investigation status updated."
        })
        case.status_history = json.dumps(history)

        # Generate notification for case participants
        target_user = case.assigned_by_id or "supervisor" if changed_by == case.assigned_investigator_name else (case.assigned_investigator_id or "cyber_defense")
        notif = Notification(
            user_id=target_user,
            case_id=case.id,
            case_number=case.case_number,
            title=f"Status Update: {case.case_number}",
            message=f"Status changed from '{old_status}' to '{new_status}' by {changed_by}. Reason: {reason}",
            notification_type="status_update",
            priority="medium",
            metadata_json=json.dumps({
                "case_id": case.id,
                "case_number": case.case_number,
                "from_status": old_status,
                "to_status": new_status,
                "changed_by": changed_by
            })
        )
        db.add(notif)

        await db.commit()
        await db.refresh(case)
        return case

    @classmethod
    async def update_checklist_task(
        cls,
        db: AsyncSession,
        case_id: str,
        task_id: str,
        new_status: str,
        investigator_name: str,
        notes: Optional[str] = None
    ) -> Optional[Case]:
        """Updates a specific checklist task's state ('Pending', 'In Progress', 'Completed') with investigator attribution."""
        valid_states = ["Pending", "In Progress", "Completed"]
        if new_status not in valid_states:
            raise ValueError(f"Invalid task status '{new_status}'. Allowed: {valid_states}")

        case = await cls.get_case(db, case_id)
        if not case:
            return None

        tasks = json.loads(case.checklist_tasks or "[]")
        if not tasks:
            tasks = cls.get_default_checklist()

        updated = False
        now_str = datetime.now(timezone.utc).isoformat()
        for t in tasks:
            if t["id"] == task_id:
                t["status"] = new_status
                if new_status == "Completed":
                    t["completed_by"] = investigator_name
                    t["completed_at"] = now_str
                elif new_status == "Pending":
                    t["completed_by"] = None
                    t["completed_at"] = None
                if notes is not None:
                    t["notes"] = notes
                updated = True
                break

        if updated:
            case.checklist_tasks = json.dumps(tasks)
            case.updated_at = datetime.now(timezone.utc)
            await db.commit()
            await db.refresh(case)

        return case

    @classmethod
    async def generate_ai_investigation_plan(
        cls,
        db: AsyncSession,
        case_id: str,
        investigator_name: str
    ) -> Dict[str, Any]:
        """
        Generates structured AI-assisted findings across 5 core categories:
        1. Sender and Communication Analysis
        2. Suspicious Links and Domain Inspection
        3. Threat & Urgency Assessment
        4. Suspicious Attachment Evaluation
        5. Case-Specific Investigation Plan
        Categorizes items as Confirmed Facts, Suspicious Indicators, or Hypotheses.
        """
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": "Case not found"}

        # Fetch evidence items
        stmt_ev = select(EvidenceItem).where(EvidenceItem.case_id == case.id)
        res_ev = await db.execute(stmt_ev)
        evidence_items = res_ev.scalars().all()

        suspect_ids = json.loads(case.suspect_identifiers or "{}")
        extracted_domains = suspect_ids.get("domains", [])
        extracted_vpas = suspect_ids.get("vpas", [])
        extracted_phones = suspect_ids.get("phones", [])

        # Default sample indicators if none present in case
        primary_domain = extracted_domains[0] if extracted_domains else "secure-apex-login.com"
        primary_vpa = extracted_vpas[0] if extracted_vpas else "quickrefunder99@okaxis"

        findings_list = [
            # 1. Sender & Communication Analysis
            {
                "id": "rec-comm-1",
                "category": "Sender and Communication Analysis",
                "finding": "Sender address display name mismatch ('Apex Bank Support' <noreply@apex-support-security.net>).",
                "reasoning": "Header inspection indicates originating mail server is unverified (SPF softfail, no DKIM signature). Display name simulates authority to execute credential theft.",
                "source": "Initial Victim Email Headers / SMTP Transport Log",
                "confidence": 94,
                "suggested_action": "Blacklist sender domain 'apex-support-security.net' on email gateway and trace originating relay IP.",
                "type": "suspicious_indicator",
                "decision": "pending",
                "investigator_notes": "",
                "decided_by": None,
                "decided_at": None
            },
            # 2. Suspicious Links & Domain Inspection
            {
                "id": "rec-link-1",
                "category": "Suspicious Links and Domain Inspection",
                "finding": f"Extracted suspicious URL 'http://{primary_domain}/auth-verify' containing typosquatting pattern.",
                "reasoning": "Notice: Extracted URL is an indicator, not yet confirmed active malware until sandboxed. Domain was registered recently with offshore registrar and proxies to non-banking network.",
                "source": "Victim Phishing SMS / Complaint Description",
                "confidence": 91,
                "suggested_action": "Perform authorized DNS and WHOIS passive reconnaissance. Submit domain to perimeter firewall block list.",
                "type": "suspicious_indicator",
                "decision": "pending",
                "investigator_notes": "",
                "decided_by": None,
                "decided_at": None
            },
            # 3. Threat & Urgency Assessment
            {
                "id": "rec-urgency-1",
                "category": "Threat & Urgency Assessment",
                "finding": "Severe coercive urgency markers ('Account suspended within 15 minutes unless KYC verified').",
                "reasoning": "High-pressure psychological coercion is a confirmed hallmark of organized social engineering campaigns aimed at inducing panic and bypassing standard authentication safeguards.",
                "source": "Natural Language Processing Analysis of Incident Narrative",
                "confidence": 98,
                "suggested_action": "Advise victim to revoke active banking sessions immediately and file formal Cyber Helpline 1930 report.",
                "type": "confirmed_fact",
                "decision": "pending",
                "investigator_notes": "",
                "decided_by": None,
                "decided_at": None
            },
            # 4. Suspicious Attachment Evaluation
            {
                "id": "rec-attach-1",
                "category": "Suspicious Attachment Evaluation",
                "finding": "Evidence attachment 'e-KYC_Update_Mandate.pdf.exe' identified with masqueraded double extension.",
                "reasoning": "MIME type indicates PE32+ executable payload disguised as Adobe PDF document. CAUTION: Do NOT execute unverified attachments in live investigation environment; sandbox analysis mandatory.",
                "source": "Seized Digital Artifact Repository",
                "confidence": 96,
                "suggested_action": "Compute SHA-256 hash, verify against national threat intelligence feeds, and run static disassembly in isolated lab.",
                "type": "hypothesis",
                "decision": "pending",
                "investigator_notes": "",
                "decided_by": None,
                "decided_at": None
            },
            # 5. Case-Specific Investigation Plan
            {
                "id": "rec-plan-1",
                "category": "Case-Specific Investigation Plan",
                "finding": f"Linked financial mule network routing illicit funds through UPI VPA '{primary_vpa}'.",
                "reasoning": "Cross-case graph analysis shows this beneficiary handle appears in multiple complaints across regional jurisdictions, indicating organized mule account leasing.",
                "source": "Cross-Case Intelligence Engine & NPCI Settlement Logs",
                "confidence": 89,
                "suggested_action": "Issue formal LEA statutory freezing request to sponsor bank under Section 91 CrPC / Bharatiya Nagarik Suraksha Sanhita.",
                "type": "hypothesis",
                "decision": "pending",
                "investigator_notes": "",
                "decided_by": None,
                "decided_at": None
            }
        ]

        # Preserve existing decisions if already present
        existing_analysis = json.loads(case.ai_analysis or "{}")
        existing_recs = {r["id"]: r for r in existing_analysis.get("recommendations", [])}
        for f in findings_list:
            if f["id"] in existing_recs:
                f["decision"] = existing_recs[f["id"]].get("decision", "pending")
                f["investigator_notes"] = existing_recs[f["id"]].get("investigator_notes", "")
                f["decided_by"] = existing_recs[f["id"]].get("decided_by")
                f["decided_at"] = existing_recs[f["id"]].get("decided_at")

        plan_data = {
            "case_id": case.id,
            "case_number": case.case_number,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "analyst": investigator_name,
            "is_simulated": True,
            "model_notice": "ThreatShield Rule-Based AI SOC Engine v2.4 (Simulated Output — Not Live Telemetry)",
            "summary": "Automated triage detected high-confidence phishing and financial mule syndicate markers requiring rapid perimeter containment.",
            "recommendations": findings_list
        }

        case.ai_analysis = json.dumps(plan_data)
        case.updated_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(case)

        return plan_data

    @classmethod
    async def record_ai_recommendation_decision(
        cls,
        db: AsyncSession,
        case_id: str,
        rec_id: str,
        decision: str,
        notes: str,
        investigator_name: str
    ) -> Optional[Case]:
        """Records investigator decision ('accept', 'reject', 'verify') for an AI finding."""
        case = await cls.get_case(db, case_id)
        if not case:
            return None

        analysis = json.loads(case.ai_analysis or "{}")
        recs = analysis.get("recommendations", [])
        updated = False

        for r in recs:
            if r["id"] == rec_id:
                r["decision"] = decision
                r["investigator_notes"] = notes.strip()
                r["decided_by"] = investigator_name
                r["decided_at"] = datetime.now(timezone.utc).isoformat()
                updated = True
                break

        if updated:
            case.ai_analysis = json.dumps(analysis)
            case.updated_at = datetime.now(timezone.utc)
            await db.commit()
            await db.refresh(case)

        return case

    @classmethod
    async def record_recon_result(
        cls,
        db: AsyncSession,
        case_id: str,
        target: str,
        command: str,
        notes: str,
        investigator_name: str,
        scope_confirmed: bool
    ) -> Dict[str, Any]:
        """
        Executes and records a safe simulated reconnaissance / enumeration operation.
        Explains what the observation means and what it does NOT prove.
        """
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": "Case not found"}

        now_str = datetime.now(timezone.utc).isoformat()
        cmd_lower = command.lower()

        # Generate realistic outputs based on command type
        if "dns" in cmd_lower or "dig" in cmd_lower:
            raw_output = f"; <<>> DiG 9.10.6-P1 <<>> +short A {target}\n;; ANSWER SECTION:\n{target}. 300 IN A 198.51.100.24\n{target}. 300 IN NS ns1.offshore-dns-relay.is."
            interpretation = f"Target '{target}' resolves to IP 198.51.100.24 with offshore DNS delegation."
            disclaimer = "LIMITATION: DNS resolution confirms routing availability; it does NOT prove the host is currently serving malware or has been breached."
        elif "whois" in cmd_lower:
            raw_output = f"Domain Name: {target.upper()}\nRegistry Domain ID: 28491028_DOMAIN_COM-VRSN\nRegistrar: NameCheap, Inc.\nCreation Date: 2026-03-12T04:12:00Z\nRegistrant Country: IS (Privacy Shield Active)"
            interpretation = "Domain registered within the last 72 hours using proxy privacy shielding, typical of disposable phishing infrastructure."
            disclaimer = "LIMITATION: Recent domain registration is a common fraud indicator, but alone does not legally prove criminal intent."
        elif "cert" in cmd_lower or "tls" in cmd_lower or "ssl" in cmd_lower:
            raw_output = f"Certificate:\n  Issuer: C=US, O=Let's Encrypt, CN=R3\n  Subject: CN={target}\n  Validity: Not Before: Mar 12 04:15:00 2026 GMT, Not After: Jun 10 04:15:00 2026 GMT\n  SAN: DNS:{target}, DNS:www.{target}"
            interpretation = "Valid DV TLS certificate issued. Modern threat actors routinely acquire legitimate TLS certificates to bypass browser warnings."
            disclaimer = "LIMITATION: Valid TLS encryption confirms encrypted transit only; it provides zero assurance regarding server legitimacy or trustworthiness."
        elif "port" in cmd_lower or "nmap" in cmd_lower or "scan" in cmd_lower:
            raw_output = f"PORT     STATE SERVICE  VERSION\n22/tcp   open  ssh      OpenSSH 8.9p1 Ubuntu\n80/tcp   open  http     nginx 1.18.0\n443/tcp  open  ssl/http nginx 1.18.0\n8080/tcp open  http-proxy Node.js Express"
            interpretation = "Ports 80/443 (Web server), 22 (SSH), and 8080 (API backend) are open and accepting connections."
            disclaimer = "LIMITATION: An open port indicates a listening network service. It is NOT evidence of compromise, vulnerability exploitation, or unauthorized breach."
        else:
            raw_output = f"HTTP/1.1 200 OK\nServer: nginx/1.18.0\nContent-Type: text/html; charset=UTF-8\nX-Frame-Options: SAMEORIGIN\nStrict-Transport-Security: max-age=31536000"
            interpretation = f"Service responded with HTTP 200 OK. Server banner identifies nginx 1.18.0."
            disclaimer = "LIMITATION: HTTP header inspection reflects external server configuration and does not confirm internal host integrity."

        recon_entry = {
            "id": f"recon-{datetime.now(timezone.utc).strftime('%H%M%S')}",
            "target": target.strip(),
            "command": command.strip(),
            "timestamp": now_str,
            "raw_output": raw_output,
            "interpretation": interpretation,
            "disclaimer": disclaimer,
            "investigator_notes": notes.strip() if notes else "Routine authorized reconnaissance.",
            "scope_confirmed": scope_confirmed,
            "investigator_name": investigator_name,
            "is_simulated": True
        }

        recon_list = json.loads(case.recon_results or "[]")
        recon_list.insert(0, recon_entry)
        case.recon_results = json.dumps(recon_list)
        case.updated_at = datetime.now(timezone.utc)

        await db.commit()
        await db.refresh(case)

        return recon_entry

    @classmethod
    async def generate_report(
        cls,
        db: AsyncSession,
        case_id: str,
        investigator_name: str,
        custom_notes: Optional[str] = None,
        format: str = "13_section"
    ) -> Dict[str, Any]:
        """Saves a 13_section or 15_section report containing only what is recorded for the case."""
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": "Case not found"}

        saved = json.loads(case.reports or "[]")
        now = datetime.now(timezone.utc)
        prefix, major = ("DOSSIER", 2) if format == "15_section" else ("RPT", 1)
        report = {
            "report_id": f"{prefix}-{case.case_number}-{now.strftime('%Y%m%d%H%M')}-{len(saved) + 1}",
            "version": f"v{major}.{len(saved) + 1}",
            "content_version": REPORT_CONTENT_VERSION,
            "format": format,
            "generated_at": now.isoformat(),
            "investigator_name": investigator_name,
            "custom_notes": custom_notes,
            "review_status": "Draft",
            "submitted_by": None,
            "submitted_at": None,
            "reviewed_by": None,
            "supervisor_decision": None,
            "supervisor_notes": None,
            "reviewed_at": None,
        }
        report["sections"] = build_sections(report, await collect_case_records(db, case))

        case.reports = json.dumps([report] + saved)
        case.updated_at = now
        await db.commit()
        await db.refresh(case)
        return report

    @classmethod
    async def get_case_reports(cls, db: AsyncSession, case_id: str) -> List[Dict[str, Any]]:
        """Retrieves historical report records generated for a case, newest first."""
        case = await cls.get_case(db, case_id)
        return visible_reports(json.loads(case.reports or "[]")) if case else []

    # =========================================================================
    # CASE ASSIGNMENT & ACKNOWLEDGEMENT
    # =========================================================================

    @classmethod
    async def acknowledge_case(
        cls,
        db: AsyncSession,
        case_id: str,
        investigator_name: str,
        investigator_id: Optional[str] = None
    ) -> Optional[Case]:
        """Marks a case assignment as acknowledged by the assigned investigator."""
        case = await cls.get_case(db, case_id)
        if not case:
            return None

        old_status = case.investigation_status or "Newly Assigned"
        now_dt = datetime.now(timezone.utc)
        case.acknowledgement_status = "acknowledged"
        case.acknowledged_at = now_dt
        if old_status in ["Newly Assigned", "New"]:
            case.investigation_status = "Acknowledged"
        case.updated_at = now_dt

        history = json.loads(case.status_history or "[]")
        history.append({
            "timestamp": now_dt.isoformat(),
            "from_status": old_status,
            "to_status": case.investigation_status,
            "changed_by": investigator_name,
            "reason": "Investigator formally acknowledged case assignment."
        })
        case.status_history = json.dumps(history)

        notif = Notification(
            user_id=case.assigned_by_id or "supervisor",
            case_id=case.id,
            case_number=case.case_number,
            title=f"Assignment Acknowledged: {case.case_number}",
            message=f"Investigator {investigator_name} has acknowledged assignment of case '{case.title}'.",
            notification_type="status_update",
            priority=case.severity or "medium",
            metadata_json=json.dumps({
                "case_id": case.id,
                "case_number": case.case_number,
                "acknowledged_by": investigator_name
            })
        )
        db.add(notif)
        await db.commit()
        await db.refresh(case)
        return case

    # =========================================================================
    # CASE FILE & DOCUMENT MANAGEMENT
    # =========================================================================

    @classmethod
    async def add_case_file(
        cls,
        db: AsyncSession,
        case_id: str,
        file_bytes: bytes,
        filename: str,
        category: str,
        description: str,
        user_id: str,
        user_name: str,
        user_role: str
    ) -> CaseFile:
        """Saves an uploaded case document with SHA-256 integrity digest and non-destructive versioning."""
        case = await cls.get_case(db, case_id)
        if not case:
            raise ValueError(f"Case '{case_id}' not found")

        # Sanitize filename
        clean_name = re.sub(r'[^a-zA-Z0-9_\.-]', '_', filename)
        file_hash = hashlib.sha256(file_bytes).hexdigest()

        # Check existing version
        stmt = select(CaseFile).where(CaseFile.case_id == case.id, CaseFile.filename == clean_name)
        res = await db.execute(stmt)
        existing_versions = res.scalars().all()
        version = len(existing_versions) + 1

        # Secure directory path
        from backend.app.config import settings
        upload_root = getattr(settings, "UPLOAD_DIR", "uploads")
        case_dir = Path(upload_root) / "cases" / case.id

        file_id = str(uuid.uuid4())
        disk_filename = f"{file_id[:8]}_{clean_name}"
        file_path = str(case_dir / disk_filename)

        file_path = await storage_service.save_evidence(
            file_bytes, file_path, f"cases/{case.id}/{disk_filename}"
        )

        # Detect mime_type
        mime_type = "application/octet-stream"
        ext = clean_name.lower().split(".")[-1] if "." in clean_name else ""
        if ext in ["jpg", "jpeg"]:
            mime_type = "image/jpeg"
        elif ext == "png":
            mime_type = "image/png"
        elif ext == "pdf":
            mime_type = "application/pdf"
        elif ext in ["doc", "docx"]:
            mime_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        elif ext in ["xls", "xlsx"]:
            mime_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        elif ext == "csv":
            mime_type = "text/csv"
        elif ext == "txt":
            mime_type = "text/plain"
        elif ext == "eml":
            mime_type = "message/rfc822"
        elif ext == "zip":
            mime_type = "application/zip"

        new_file = CaseFile(
            id=file_id,
            case_id=case.id,
            filename=clean_name,
            file_path=file_path,
            file_size_bytes=len(file_bytes),
            file_hash_sha256=file_hash,
            mime_type=mime_type,
            category=category or "Other",
            description=description.strip() if description else "",
            version=version,
            uploaded_by_id=user_id,
            uploaded_by_name=user_name,
            uploaded_by_role=user_role,
            is_tampered=False,
            created_at=datetime.now(timezone.utc)
        )
        db.add(new_file)
        await store_file_entities(db, case.id, clean_name, file_bytes, "case_file", file_id)

        # Notify participants
        is_sup = user_role in ["supervisor", "admin"]
        target_user = case.assigned_investigator_id or "cyber_defense" if is_sup else (case.assigned_by_id or "supervisor")
        notif = Notification(
            user_id=target_user,
            case_id=case.id,
            case_number=case.case_number,
            title=f"New Document Uploaded: {clean_name}",
            message=f"{user_name} ({user_role}) uploaded '{clean_name}' (Category: {category}) for case {case.case_number}.",
            notification_type="file_upload",
            priority="medium",
            metadata_json=json.dumps({
                "case_id": case.id,
                "file_id": new_file.id,
                "filename": clean_name,
                "category": category
            })
        )
        db.add(notif)
        await db.commit()
        await db.refresh(new_file)
        return new_file

    @classmethod
    async def get_case_files(cls, db: AsyncSession, case_id: str) -> List[CaseFile]:
        """Returns all documents attached to a specific case ordered newest first."""
        case = await cls.get_case(db, case_id)
        if not case:
            return []
        stmt = select(CaseFile).where(CaseFile.case_id == case.id).order_by(desc(CaseFile.created_at))
        res = await db.execute(stmt)
        return res.scalars().all()

    @classmethod
    async def get_case_file(cls, db: AsyncSession, file_id: str) -> Optional[CaseFile]:
        """Retrieves a single case file by ID."""
        stmt = select(CaseFile).where(CaseFile.id == file_id)
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    @classmethod
    async def verify_case_file_integrity(cls, db: AsyncSession, file_id: str) -> Dict[str, Any]:
        """Recomputes SHA-256 hash of on-disk file bytes and verifies it against the custody baseline."""
        stmt = select(CaseFile).where(CaseFile.id == file_id)
        res = await db.execute(stmt)
        cfile = res.scalar_one_or_none()
        if not cfile:
            return {"error": "File not found"}

        check = check_stored_file(cfile.file_path, cfile.file_hash_sha256)
        calculated = check["calculated_hash"]
        status = {"matched": "VERIFIED_AUTHENTIC", "mismatch": "TAMPER_DETECTED", "missing": "FILE_MISSING", "unreadable": "FILE_UNREADABLE"}[check["status"]]
        # The tamper test hashes an altered copy in memory, so the alarm can be shown without touching the file
        simulated = bool(check["passed"] and cfile.is_tampered)
        if simulated:
            calculated = hashlib.sha256(
                (storage_service.download_bytes_sync(cfile.file_path) if storage_service.is_supabase_path(cfile.file_path)
                 else Path(cfile.file_path).read_bytes()) + b"tamper test").hexdigest()
            status = "TAMPER_DETECTED"
        passed = check["passed"] and not simulated

        return {
            "file_id": cfile.id,
            "filename": cfile.filename,
            "stored_hash": cfile.file_hash_sha256,
            "calculated_hash": calculated,
            "verified": passed,
            "tamper_alert": not passed,
            "simulated": simulated,
            "status": status,
            "detail": "Tamper test: an altered copy was hashed. The stored file is unchanged" if simulated else check["detail"],
            "algorithm": "SHA-256",
            "verified_at": datetime.now(timezone.utc).isoformat()
        }

    @classmethod
    async def toggle_case_file_tamper(cls, db: AsyncSession, file_id: str) -> Dict[str, Any]:
        """Toggles tamper simulation state on a case file for integrity testing."""
        stmt = select(CaseFile).where(CaseFile.id == file_id)
        res = await db.execute(stmt)
        cfile = res.scalar_one_or_none()
        if not cfile:
            return {"error": "File not found"}

        cfile.is_tampered = not cfile.is_tampered
        await db.commit()
        await db.refresh(cfile)
        return {
            "file_id": cfile.id,
            "filename": cfile.filename,
            "is_tampered": cfile.is_tampered,
            "message": "Tamper alarm engaged. Cryptographic hash verification will now fail." if cfile.is_tampered else "Tamper alarm cleared. Cryptographic hash verification will succeed."
        }

    # =========================================================================
    # CASE COMMUNICATION & SUPERVISOR INSTRUCTIONS
    # =========================================================================

    @classmethod
    async def add_case_message(
        cls,
        db: AsyncSession,
        case_id: str,
        sender_name: str,
        sender_role: str,
        message: str,
        message_type: str = "standard",
        attachments: Optional[List[Dict[str, Any]]] = None,
        is_internal: bool = True
    ) -> CaseMessage:
        """Dispatches a case communication message or supervisor instruction with attachments."""
        case = await cls.get_case(db, case_id)
        if not case:
            raise ValueError(f"Case '{case_id}' not found")

        new_msg = CaseMessage(
            case_id=case.id,
            sender_name=sender_name,
            sender_role=sender_role,
            message=message.strip(),
            message_type=message_type or "standard",
            is_internal=is_internal,
            is_read=False,
            attachments_json=json.dumps(attachments or []),
            created_at=datetime.now(timezone.utc)
        )
        db.add(new_msg)

        is_sup = sender_role in ["supervisor", "admin"]
        target_user = case.assigned_investigator_id or "cyber_defense" if is_sup else (case.assigned_by_id or "supervisor")

        if message_type == "supervisor_instruction":
            notif_title = f"Supervisor Instruction: {case.case_number}"
            notif_type = "supervisor_instruction"
            priority = "high"
        elif message_type == "follow_up_request":
            notif_title = f"Follow-Up Request: {case.case_number}"
            notif_type = "follow_up_request"
            priority = "medium"
        else:
            notif_title = f"New Message: {case.case_number}"
            notif_type = "message"
            priority = "low"

        snippet = (message[:110] + "...") if len(message) > 110 else message
        notif = Notification(
            user_id=target_user,
            case_id=case.id,
            case_number=case.case_number,
            title=notif_title,
            message=f"{sender_name} ({sender_role}): {snippet}",
            notification_type=notif_type,
            priority=priority,
            metadata_json=json.dumps({
                "case_id": case.id,
                "case_number": case.case_number,
                "message_id": new_msg.id,
                "sender": sender_name
            })
        )
        db.add(notif)
        await db.commit()
        await db.refresh(new_msg)
        return new_msg

    @classmethod
    async def get_case_messages(cls, db: AsyncSession, case_id: str) -> List[CaseMessage]:
        """Retrieves chronological messages exchanged in a case."""
        case = await cls.get_case(db, case_id)
        if not case:
            return []
        stmt = select(CaseMessage).where(CaseMessage.case_id == case.id).order_by(CaseMessage.created_at.asc())
        res = await db.execute(stmt)
        return res.scalars().all()

    @classmethod
    async def mark_case_messages_read(cls, db: AsyncSession, case_id: str, reader_role: str):
        """Marks unread messages sent by the other party as read."""
        case = await cls.get_case(db, case_id)
        if not case:
            return
        now_dt = datetime.now(timezone.utc)
        stmt = select(CaseMessage).where(CaseMessage.case_id == case.id, CaseMessage.is_read == False)
        res = await db.execute(stmt)
        for msg in res.scalars().all():
            if msg.sender_role != reader_role:
                msg.is_read = True
                msg.read_at = now_dt
        await db.commit()

    # =========================================================================
    # CASE TASKS & FOLLOW-UPS
    # =========================================================================

    @classmethod
    async def create_case_task(
        cls,
        db: AsyncSession,
        case_id: str,
        title: str,
        description: str,
        assigned_to_name: str,
        assigned_to_id: Optional[str],
        created_by_name: str,
        created_by_id: Optional[str],
        priority: str = "medium",
        due_date: Optional[str] = None
    ) -> CaseTask:
        """Creates a new actionable investigation task with priority and deadline tracking."""
        case = await cls.get_case(db, case_id)
        if not case:
            raise ValueError(f"Case '{case_id}' not found")

        task = CaseTask(
            case_id=case.id,
            title=title.strip(),
            description=description.strip() if description else "",
            assigned_to_name=assigned_to_name or "Chief Investigator Alex Mercer",
            assigned_to_id=assigned_to_id,
            created_by_name=created_by_name,
            created_by_id=created_by_id,
            priority=priority or "medium",
            due_date=due_date,
            status="Pending"
        )
        db.add(task)

        # Notify assignee
        notif = Notification(
            user_id=assigned_to_id or "cyber_defense",
            case_id=case.id,
            case_number=case.case_number,
            title=f"New Task: {title}",
            message=f"{created_by_name} assigned you task '{title}' for case {case.case_number} (Due: {due_date or 'No deadline'}).",
            notification_type="follow_up_request",
            priority=priority or "medium",
            metadata_json=json.dumps({"case_id": case.id, "task_id": task.id})
        )
        db.add(notif)
        await db.commit()
        await db.refresh(task)
        return task

    @classmethod
    async def update_case_task(
        cls,
        db: AsyncSession,
        task_id: str,
        status: str,
        completion_notes: Optional[str],
        user_name: str
    ) -> Optional[CaseTask]:
        """Updates task status, completion notes, and timestamp."""
        stmt = select(CaseTask).where(CaseTask.id == task_id)
        res = await db.execute(stmt)
        task = res.scalar_one_or_none()
        if not task:
            return None

        old_status = task.status
        task.status = status
        now_dt = datetime.now(timezone.utc)
        task.updated_at = now_dt
        if status == "Completed":
            task.completed_at = now_dt
            if completion_notes:
                task.completion_notes = completion_notes
        elif status == "Pending":
            task.completed_at = None

        if completion_notes and status != "Completed":
            task.completion_notes = completion_notes

        await db.commit()
        await db.refresh(task)
        return task

    @classmethod
    async def list_case_tasks(cls, db: AsyncSession, case_id: str) -> List[CaseTask]:
        """Lists all tasks registered for a case."""
        case = await cls.get_case(db, case_id)
        if not case:
            return []
        stmt = select(CaseTask).where(CaseTask.case_id == case.id).order_by(desc(CaseTask.created_at))
        res = await db.execute(stmt)
        return res.scalars().all()

    @classmethod
    async def delete_case_task(cls, db: AsyncSession, task_id: str) -> bool:
        """Deletes a case task."""
        stmt = select(CaseTask).where(CaseTask.id == task_id)
        res = await db.execute(stmt)
        task = res.scalar_one_or_none()
        if not task:
            return False
        await db.delete(task)
        await db.commit()
        return True

    # =========================================================================
    # SUPERVISORY REPORT REVIEW WORKFLOW
    # =========================================================================

    @classmethod
    async def submit_report_for_supervisory_review(
        cls,
        db: AsyncSession,
        case_id: str,
        report_id: str,
        investigator_name: str
    ) -> Dict[str, Any]:
        """Submits an investigation report for formal supervisory review and sign-off."""
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": "Case not found"}

        reports = json.loads(case.reports or "[]")
        found = False
        for r in reports:
            if r.get("report_id") == report_id:
                r["review_status"] = "Submitted for Supervisory Review"
                r["submitted_by"] = investigator_name
                r["submitted_at"] = datetime.now(timezone.utc).isoformat()
                update_review_section(r)
                found = True
                break

        if not found and reports:
            reports[0]["review_status"] = "Submitted for Supervisory Review"
            reports[0]["submitted_by"] = investigator_name
            reports[0]["submitted_at"] = datetime.now(timezone.utc).isoformat()
            update_review_section(reports[0])
            found = True

        case.reports = json.dumps(reports)
        await cls.update_investigation_status(
            db=db,
            case_id=case.id,
            new_status="Submitted for Supervisory Review",
            reason=f"Investigator {investigator_name} submitted formal investigation report for supervisory sign-off.",
            changed_by=investigator_name
        )

        notif = Notification(
            user_id=case.assigned_by_id or "supervisor",
            case_id=case.id,
            case_number=case.case_number,
            title=f"Report Awaiting Review: {case.case_number}",
            message=f"Investigator {investigator_name} submitted the investigation report for case {case.case_number}. Please review and approve or return.",
            notification_type="status_update",
            priority="high",
            metadata_json=json.dumps({"case_id": case.id, "report_id": report_id})
        )
        db.add(notif)
        await db.commit()
        return {"success": True, "message": "Report submitted for supervisory review."}

    @classmethod
    async def review_case_report(
        cls,
        db: AsyncSession,
        case_id: str,
        report_id: str,
        decision: str,  # 'approved' or 'returned'
        supervisor_name: str,
        supervisor_notes: str
    ) -> Dict[str, Any]:
        """Supervisor approves or returns an investigation report with feedback."""
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": "Case not found"}

        reports = json.loads(case.reports or "[]")
        for r in reports:
            if r.get("report_id") == report_id:
                if decision == "approved":
                    r["review_status"] = "Approved by Supervisor"
                else:
                    r["review_status"] = "Returned with Revision Requests"
                r["reviewed_by"] = supervisor_name
                r["supervisor_decision"] = decision
                r["supervisor_notes"] = supervisor_notes
                r["reviewed_at"] = datetime.now(timezone.utc).isoformat()
                update_review_section(r)
                break

        case.reports = json.dumps(reports)

        if decision == "approved":
            new_st = "Completed"
            reason_text = f"Report approved by Supervisor {supervisor_name}. {supervisor_notes}"
            notif_title = f"Report Approved: {case.case_number}"
            notif_msg = f"Supervisor {supervisor_name} approved your report for case {case.case_number}."
            notif_type = "status_update"
        else:
            new_st = "Further Investigation Required"
            reason_text = f"Report returned for revision by Supervisor {supervisor_name}. Feedback: {supervisor_notes}"
            notif_title = f"Report Returned: {case.case_number}"
            notif_msg = f"Supervisor {supervisor_name} requested revisions on case {case.case_number}: {supervisor_notes}"
            notif_type = "supervisor_instruction"

        await cls.update_investigation_status(
            db=db,
            case_id=case.id,
            new_status=new_st,
            reason=reason_text,
            changed_by=supervisor_name
        )

        notif = Notification(
            user_id=case.assigned_investigator_id or "cyber_defense",
            case_id=case.id,
            case_number=case.case_number,
            title=notif_title,
            message=notif_msg,
            notification_type=notif_type,
            priority="high",
            metadata_json=json.dumps({"case_id": case.id, "decision": decision})
        )
        db.add(notif)
        await db.commit()
        return {
            "success": True,
            "decision": decision,
            "message": f"Report successfully {decision} by supervisor.",
            "case": case.to_dict()
        }
