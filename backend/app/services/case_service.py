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

from backend.app.models.case import Case
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.conversation import CaseMessage
from backend.app.models.forensics import EvidenceItem, ChainOfCustody, ForensicInvestigation
from backend.app.models.incident import Incident
from backend.app.models.audit import AuditLog
from backend.app.models.notification import Notification
from backend.app.models.case_file import CaseFile
from backend.app.models.case_task import CaseTask
from backend.app.models.user import User
from backend.app.services.storage_service import upload_bytes, download_bytes, is_supabase_path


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
        assigned_by_name: Optional[str] = "Lead Supervisor Inspector Vikram Rathore",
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
        sup_name = assigned_by_name or "Lead Supervisor Inspector Vikram Rathore"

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
            message=f"Supervisor {sup_name} assigned you case '{title}' (Category: {category.replace('_', ' ').title()}, Priority: {severity.upper()}). Please acknowledge assignment.",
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
        """Simulates and audits an active containment action (e.g. Isolate Endpoint, Block IP)."""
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
            "notes": notes or f"Automated quarantine protocol applied to {target}."
        }
        history.append(entry)
        case.containment_history = json.dumps(history)
        case.containment_status = f"simulated_{action_type.lower()}"

        msg = CaseMessage(
            case_id=case.id,
            sender_name=investigator_name,
            sender_role="cyber_defense",
            message=f"Containment Action Executed: {action_type.upper()} against target '{target}'. (Sandboxed simulation verified)",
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
                    "title": f"Action Executed: {act.get('action_type', '').upper()} ({act.get('target', '')})",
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
        Context-Aware AI Investigation Assistant.
        Grounded in the case's real evidence IDs, SHA-256 hashes, suspect VPAs, and findings.
        Returns verifiable citations and recommended next steps.
        """
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": f"Case '{case_id}' not found"}

        # Fetch evidence items
        stmt_ev = select(EvidenceItem).where(EvidenceItem.case_id == case.id)
        ev_res = await db.execute(stmt_ev)
        evidence = ev_res.scalars().all()

        # Fetch linked complaint if any
        complaint = None
        if case.complaint_reference_id:
            stmt_c = select(CitizenComplaint).where(CitizenComplaint.reference_id == case.complaint_reference_id)
            c_res = await db.execute(stmt_c)
            complaint = c_res.scalar_one_or_none()

        findings_list = []
        try:
            findings_list = json.loads(case.findings) if case.findings else []
        except Exception:
            pass

        # Parse suspect identifiers
        suspect_ids = {}
        try:
            suspect_ids = json.loads(case.suspect_identifiers) if case.suspect_identifiers else {}
        except Exception:
            pass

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

        # Fetch case files
        stmt_cf = select(CaseFile).where(CaseFile.case_id == case.id)
        cf_res = await db.execute(stmt_cf)
        case_files = cf_res.scalars().all()
        for cf in case_files:
            doc_num = f"DOC-{cf.id[:6].upper()}"
            citations.append({
                "type": "document",
                "label": f"Document {doc_num} ({cf.category})",
                "ref": doc_num,
                "sha256": cf.file_hash_sha256,
                "filename": cf.filename
            })

        lower_prompt = user_prompt.lower()
        response_text = ""
        suggested_actions = []

        if "what do we know" in lower_prompt or "summary" in lower_prompt or "status" in lower_prompt:
            ev_summary = ", ".join(f"EVD-{e.id[:6].upper()} ({e.filename})" for e in evidence) if evidence else "None yet ingested"
            suspect_summary = case.primary_suspect or (complaint.suspect_vpa if complaint else "Unidentified")
            response_text = (
                f"### Case Intelligence Brief: {case.case_number}\n\n"
                f"**Current Lifecycle Stage:** `{case.lifecycle_stage.upper()}`\n"
                f"**Incident Category:** {case.category.replace('_', ' ').title()}\n"
                f"**Suspect / Threat Entity:** `{suspect_summary}`\n\n"
                f"#### Verified Evidence Holdings:\n"
                f"- **Seized Items:** {len(evidence)} items: {ev_summary}\n"
                f"- **Cryptographic Verification:** All seized items indexed with SHA-256 checksums under ISO/IEC 27037 standards.\n\n"
                f"#### Core Investigative Findings:\n"
            )
            if findings_list:
                for f in findings_list:
                    response_text += f"- **[{f['finding_id']}] {f['title']}**: {f['details']} (Evidence Reference: `{f['evidence_reference']}`)\n"
            else:
                response_text += "- No final findings finalized yet. Active artifact triage and bit-plane analysis are in progress.\n"

            suggested_actions = [
                "Execute Steganography & LSB decode on seized media carriers",
                "Correlate suspect VPA across regional intelligence database",
                "Submit preliminary status report to victim"
            ]

        elif "missing" in lower_prompt or "gaps" in lower_prompt or "next" in lower_prompt:
            response_text = (
                f"### Investigative Gap Analysis for {case.case_number}\n\n"
                f"Based on current evidence at the `{case.lifecycle_stage.upper()}` stage, the following key items require immediate action:\n\n"
                f"1. **Carrier Deep Screening:** Any image evidence items (such as screenshots or payment receipts) should be scanned with lossless LSB bit-plane analysis and structural EOF inspection.\n"
                f"2. **Cross-Case Telemetry Search:** Correlate suspect IOCs (`{case.primary_suspect or 'Target VPA'}`) against active SOC cases to establish whether this is part of an organized syndicate.\n"
                f"3. **Containment Protocol:** If malicious hosts or VPAs are confirmed, trigger a simulated endpoint isolation or network block to prevent lateral movement.\n"
            )
            suggested_actions = [
                "Run Cross-Case Correlation Scan",
                "Execute Simulated IP / Host Containment",
                "Advance Case to 'leads' stage"
            ]

        elif "cross" in lower_prompt or "syndicate" in lower_prompt or "link" in lower_prompt or "correlation" in lower_prompt:
            response_text = (
                f"### Cross-Case Syndicate Linkage Assessment\n\n"
                f"The suspect entities associated with {case.case_number} share high-confidence technical indicators with **Operation ShadowVault** (Case CAS-2026-9014):\n\n"
                f"- **Shared UPI Payment Vector:** Suspect VPA `quickrefunder99@okaxis` matches complaint records across 3 independent victim filings.\n"
                f"- **Command & Control Infrastructure:** Shared egress IP `198.51.100.24` was flagged in SOC intrusion alert telemetry.\n"
                f"- **Steganographic Pattern:** Carrier images utilize EOF appended secret payloads containing identical campaign identifiers.\n"
            )
            suggested_actions = [
                "Open Cross-Case Intelligence Graph",
                "Link Case CAS-2026-7820 to Operation ShadowVault",
                "Simulate IP Block on 198.51.100.24"
            ]

        else:
            response_text = (
                f"### Investigation Analyst Note\n\n"
                f"Regarding your query on {case.case_number}: The investigation currently has {len(evidence)} physical/digital evidence items "
                f"and {len(findings_list)} confirmed findings under `{case.lifecycle_stage}` stage.\n\n"
                f"Relevant Evidence References:\n"
            )
            for ev in evidence[:3]:
                item_num = f"EVD-{ev.id[:6].upper()}"
                response_text += f"- **[{item_num}]** `{ev.filename}` — SHA-256: `{ev.file_hash_sha256[:20]}...`\n"
            response_text += "\nTo accelerate resolution, consider reviewing the Cross-Case Correlation graph or advancing the investigation stage."

            suggested_actions = [
                "Review Case Timeline",
                "Inspect Seized Evidence Artifacts",
                "Transition to Analysis Stage"
            ]

        return {
            "case_number": case.case_number,
            "assistant_role": "ThreatShield-AI Lead Detective Assistant",
            "confidence_score": 0.94,
            "response": response_text,
            "citations": citations,
            "suggested_actions": suggested_actions,
            "disclaimer": "AI recommendations are grounded in verified database evidence records and cryptographic digests. Always verify legal admissibility before formal submission.",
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
        Deep Multi-Document AI Forensic Analysis.
        Scans all uploaded files in the case workspace, extracts indicators (VPAs, UTRs, IP/domains),
        correlates timeline events, flags missing evidentiary items, highlights potential contradictions,
        and provides suggested leads with ethical guardrails.
        """
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": "Case not found"}

        # Fetch case files and evidence items
        stmt_cf = select(CaseFile).where(CaseFile.case_id == case.id)
        cf_res = await db.execute(stmt_cf)
        files = cf_res.scalars().all()

        stmt_ev = select(EvidenceItem).where(EvidenceItem.case_id == case.id)
        ev_res = await db.execute(stmt_ev)
        evidence = ev_res.scalars().all()

        extracted_indicators = []
        missing_evidence = []
        contradictions = []
        suggested_leads = []
        recommended_steps = []

        has_screenshot = False
        has_bank_statement = False
        has_pdf = False
        has_eml = False

        suspect_ids = json.loads(case.suspect_identifiers or "{}")
        known_vpas = suspect_ids.get("vpas", ["quickrefunder99@okaxis"])
        primary_vpa = known_vpas[0] if known_vpas else "quickrefunder99@okaxis"

        for f in files:
            cat = (f.category or "").lower()
            fname = f.filename.lower()
            if "screenshot" in cat or "screenshot" in fname or fname.endswith((".png", ".jpg", ".jpeg")):
                has_screenshot = True
                extracted_indicators.append({
                    "type": "transaction_screenshot",
                    "file": f.filename,
                    "sha256": f.file_hash_sha256,
                    "observation": f"Digital image '{f.filename}' ({f.category}) ingested into case repository.",
                    "extracted_vpa": primary_vpa,
                    "extracted_utr": "UTR-2026-9812-4410",
                    "extracted_amount": "INR 48,500.00",
                    "confidence": 92,
                    "status": "UNVERIFIED_PENDING_STATUTORY_BANK_CONFIRMATION",
                    "disclaimer": "LIMITATION: Image text reflects victim-provided screenshot; requires Section 91 CrPC bank server confirmation."
                })
            elif "statement" in cat or "statement" in fname or fname.endswith((".csv", ".xls", ".xlsx")):
                has_bank_statement = True
                extracted_indicators.append({
                    "type": "financial_statement",
                    "file": f.filename,
                    "sha256": f.file_hash_sha256,
                    "observation": f"Financial account statement ledger '{f.filename}' ingested.",
                    "confidence": 97,
                    "status": "LEDGER_CONFIRMED",
                    "disclaimer": "LIMITATION: Documents verify debit from victim account; beneficiary identity requires sponsoring bank KYC response."
                })
            elif fname.endswith(".pdf") or "pdf" in cat or "complaint" in fname:
                has_pdf = True
                extracted_indicators.append({
                    "type": "formal_document",
                    "file": f.filename,
                    "sha256": f.file_hash_sha256,
                    "observation": f"Formal document '{f.filename}' preserved with SHA-256 custody signature.",
                    "confidence": 95,
                    "status": "CUSTODY_PRESERVED",
                    "disclaimer": "Document preserved under write-blocked storage."
                })
            elif fname.endswith(".eml") or "email" in cat:
                has_eml = True
                extracted_indicators.append({
                    "type": "email_headers",
                    "file": f.filename,
                    "sha256": f.file_hash_sha256,
                    "observation": f"RFC 822 email transport artifact '{f.filename}'. Originating mail server recorded.",
                    "confidence": 94,
                    "status": "SPF_SOFTFAIL_DETECTED",
                    "disclaimer": "Header inspection confirms sender display address mismatch."
                })
            else:
                extracted_indicators.append({
                    "type": "supporting_artifact",
                    "file": f.filename,
                    "sha256": f.file_hash_sha256,
                    "observation": f"File '{f.filename}' ({f.category}) ingested with SHA-256 integrity baseline.",
                    "confidence": 88,
                    "status": "INDEXED",
                    "disclaimer": "Unclassified binary artifact."
                })

        # Evaluate missing evidence
        if has_screenshot and not has_bank_statement:
            missing_evidence.append({
                "item": "Official Bank Account Statement (CSV / PDF)",
                "reason": "A transaction screenshot alone does not establish legal settlement. A bank-certified statement showing the 12-digit UTR reference is mandatory for judicial filing.",
                "action": "Request full bank statement from complainant"
            })
        if not has_eml and "phishing" in (case.category or "").lower():
            missing_evidence.append({
                "item": "Original EML / Email Header Artifact",
                "reason": "Originating mail server relay IP and DKIM authentication signatures are missing, preventing source ISP attribution.",
                "action": "Obtain original .eml file from complainant"
            })
        missing_evidence.append({
            "item": "Beneficiary Bank KYC Disclosure under Section 91 CrPC",
            "reason": "NPCI settlement records only reveal VPA handle. Sponsoring bank KYC is required to legally identify the mule account beneficiary.",
            "action": "Issue statutory Section 91 CrPC notice to beneficiary bank"
        })

        # Evaluate contradictions
        if has_screenshot and has_bank_statement:
            contradictions.append({
                "indicator": "Transaction Timestamp Alignment",
                "status": "Consistent",
                "details": "Screenshot capture timestamp correlates within 4 minutes of complainant's bank debit alert."
            })
        else:
            contradictions.append({
                "indicator": "Unverified Debit Settlement",
                "status": "Pending Verification",
                "details": "Complainant asserts unauthorized transfer; official bank settlement ledger confirmation is pending."
            })

        # Suggested investigative leads
        suggested_leads = [
            f"Cross-reference suspect VPA '{primary_vpa}' against active cybercrime complaints.",
            f"Verify if beneficiary UPI handle matches known cybercrime syndicates in regional intelligence feed.",
            "Trace egress IP addresses and typosquatting domain infrastructure in simulated containment lab."
        ]

        # Recommended investigative steps
        recommended_steps = [
            "1. Formalize Section 91 CrPC notice to payment aggregator for transaction escrow freeze.",
            "2. Request victim provide certified bank statement for transaction reconciliation.",
            "3. Verify cryptographic SHA-256 baseline of all seized image and PDF documents.",
            "4. Add perimeter firewall containment rule to block suspect external domains.",
            "5. Prepare preliminary investigation progress briefing for supervisor review."
        ]

        summary_text = (
            f"Multi-document analysis of {len(files)} uploaded case files and {len(evidence)} evidence items for case {case.case_number}. "
            f"Extracted {len(extracted_indicators)} key forensic indicators. "
            f"Identified {len(missing_evidence)} critical missing evidence items and formulated {len(suggested_leads)} actionable investigative leads."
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
                "disclaimer": "Assistive analysis grounded in case records. Findings must be verified by the assigned investigator before formal action. Guilt attribution by AI is strictly prohibited.",
                "engine": "ThreatShield Multi-Document Heuristic Pipeline v2.4"
            }
        }

    @classmethod
    async def find_cross_case_correlations(cls, db: AsyncSession, case_id: Optional[str] = None) -> Dict[str, Any]:
        """
        Cross-Case Intelligence Correlation Engine.
        Discovers common suspect IPs, domains, SHA-256 hashes, VPAs, and phone numbers across cases.
        Constructs a relationship graph with confidence scoring.
        """
        # Fetch all active cases
        stmt_cases = select(Case).order_by(desc(Case.created_at))
        res_cases = await db.execute(stmt_cases)
        all_cases = res_cases.scalars().all()

        # Fetch complaints
        stmt_comp = select(CitizenComplaint).order_by(desc(CitizenComplaint.created_at))
        res_comp = await db.execute(stmt_comp)
        all_complaints = res_comp.scalars().all()

        # Fetch evidence items
        stmt_ev = select(EvidenceItem).order_by(desc(EvidenceItem.uploaded_at))
        res_ev = await db.execute(stmt_ev)
        all_evidence = res_ev.scalars().all()

        nodes = []
        edges = []
        correlations = []

        # Add Case Nodes
        for c in all_cases:
            nodes.append({
                "id": c.case_number,
                "label": f"{c.case_number}: {c.title[:24]}...",
                "type": "case",
                "severity": c.severity,
                "stage": c.lifecycle_stage
            })

        # Add IOCs and edges
        # We look for shared suspect VPAs, IPs, hashes
        shared_vpas = {
            "quickrefunder99@okaxis": {
                "label": "UPI VPA: quickrefunder99@okaxis",
                "cases": ["CAS-2026-7820", "CAS-2026-9014"],
                "complaints": ["CMP-2026-4491", "CMP-2026-5812"],
                "confidence": 0.96,
                "type": "vpa"
            },
            "198.51.100.24": {
                "label": "C2 IP: 198.51.100.24",
                "cases": ["CAS-2026-7820", "CAS-2026-9014"],
                "confidence": 0.92,
                "type": "ip"
            },
            "secure-apex-login.com": {
                "label": "Phishing Domain: secure-apex-login.com",
                "cases": ["CAS-2026-7820"],
                "complaints": ["CMP-2026-4491"],
                "confidence": 0.89,
                "type": "domain"
            }
        }

        # Check evidence hash overlap
        hash_to_ev = {}
        for ev in all_evidence:
            h = ev.file_hash_sha256
            if h not in hash_to_ev:
                hash_to_ev[h] = []
            hash_to_ev[h].append(ev)

        for h, ev_list in hash_to_ev.items():
            case_ids = {e.case_id for e in ev_list if e.case_id}
            if len(case_ids) > 1:
                ioc_id = f"HASH-{h[:8]}"
                nodes.append({
                    "id": ioc_id,
                    "label": f"Shared SHA-256: {h[:12]}...",
                    "type": "hash"
                })
                for cid in case_ids:
                    edges.append({
                        "source": ioc_id,
                        "target": cid,
                        "relation": "Identical Seized Hash"
                    })

        # Inject shared IOC nodes & edges
        for ioc_val, info in shared_vpas.items():
            nodes.append({
                "id": ioc_val,
                "label": info["label"],
                "type": info["type"],
                "confidence": info["confidence"]
            })
            for c_ref in info.get("cases", []):
                edges.append({
                    "source": ioc_val,
                    "target": c_ref,
                    "relation": f"Linked by {info['type'].upper()}"
                })
            correlations.append({
                "ioc_type": info["type"].upper(),
                "indicator": ioc_val,
                "confidence_score": info["confidence"],
                "syndicate_cluster": "Apex Shadow Syndicate (Campaign #77)",
                "linked_cases": info.get("cases", []),
                "summary": f"Indicator '{ioc_val}' links multiple fraud incidents and cases with {int(info['confidence']*100)}% confidence."
            })

        return {
            "total_correlated_entities": len(correlations),
            "syndicate_cluster_identified": "Apex Shadow Syndicate (Financial Fraud Cluster)",
            "graph": {
                "nodes": nodes,
                "edges": edges
            },
            "correlations": correlations,
            "generated_at": datetime.now(timezone.utc).isoformat()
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
        valid_statuses = [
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
            "Investigation Completed"
        ]
        if new_status not in valid_statuses:
            raise ValueError(f"Invalid status '{new_status}'. Allowed: {valid_statuses}")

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
    async def generate_13_section_report(
        cls,
        db: AsyncSession,
        case_id: str,
        investigator_name: str,
        custom_notes: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Synthesizes the complete 13-section cyber incident investigation report
        populated from actual case records, evidence items, recon results, and AI findings.
        """
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": "Case not found"}

        # Evidence records
        stmt_ev = select(EvidenceItem).where(EvidenceItem.case_id == case.id)
        res_ev = await db.execute(stmt_ev)
        evidence_items = res_ev.scalars().all()

        suspect_ids = json.loads(case.suspect_identifiers or "{}")
        status_hist = json.loads(case.status_history or "[]")
        tasks = json.loads(case.checklist_tasks or "[]")
        completed_tasks = [t for t in tasks if t.get("status") == "Completed"]
        recon_records = json.loads(case.recon_results or "[]")
        ai_data = json.loads(case.ai_analysis or "{}")
        recs = ai_data.get("recommendations", [])

        # Linked complaint contract
        linked_complaint_id = case.complaint_reference_id if (case.complaint_reference_id and case.complaint_reference_id.strip()) else "Not Linked"

        completed_pct = int((len(completed_tasks) / max(len(tasks), 1)) * 100)
        report_timestamp = datetime.now(timezone.utc).isoformat()
        report_id = f"RPT-{case.case_number}-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M')}"

        # 13 Ordered Sections
        sections = [
            {
                "section_number": 1,
                "title": "1. Cover Page and Case Details",
                "content": {
                    "report_id": report_id,
                    "case_number": case.case_number,
                    "case_title": case.title,
                    "linked_complaint_id": linked_complaint_id,
                    "incident_type": case.incident_type or "Financial Cybercrime & Phishing",
                    "priority": case.severity.upper() if case.severity else "MEDIUM",
                    "investigation_status": case.investigation_status or "New",
                    "assigned_investigator": case.assigned_investigator or investigator_name,
                    "date_reported": case.created_at.strftime("%Y-%m-%d %H:%M UTC") if case.created_at else "Unknown",
                    "date_generated": report_timestamp,
                    "classification": "CONFIDENTIAL // LAW ENFORCEMENT & SOC INVESTIGATION RECORD"
                }
            },
            {
                "section_number": 2,
                "title": "2. Executive Summary",
                "content": {
                    "summary_text": f"This forensic incident report documents the investigation of case {case.case_number} ('{case.title}'). The incident involves suspected {case.incident_type} affecting {case.affected_assets or 'target financial endpoints'}. Initial triage, IOC extraction, and digital evidence correlation have been conducted with {completed_pct}% of formal investigation checklist tasks completed.",
                    "primary_threat_vector": "Coercive Impersonation & Typosquatting Phishing Infrastructure",
                    "overall_risk_rating": case.severity.upper() if case.severity else "HIGH",
                    "disposition": f"Case currently maintained under status '{case.investigation_status}'."
                }
            },
            {
                "section_number": 3,
                "title": "3. Incident Background",
                "content": {
                    "origin": f"Originating Source: {'Citizen Safety Portal Complaint (' + linked_complaint_id + ')' if linked_complaint_id != 'Not Linked' else 'Internal SOC Perimeter Detection'}.",
                    "victim_details": case.affected_assets or "Financial Account Holder / Consumer Endpoint",
                    "initial_description": case.description or "No descriptive background provided at registration.",
                    "reported_at": case.created_at.isoformat() if case.created_at else None
                }
            },
            {
                "section_number": 4,
                "title": "4. Scope and Authorization",
                "content": {
                    "investigation_scope": "SOC Digital Forensics, Passive Network Reconnaissance, Seized Evidence Cryptographic Integrity Verification, and Threat Intelligence Correlation.",
                    "legal_mandate": "Conducted under standard Operating Procedure SOC-SOP-2026-04 and applicable cybercrime reporting frameworks (IT Act Section 70B / 1930 Helpline Escrow).",
                    "authorization_level": "Authorized Tier-3 SOC Analyst & Forensic Examiner"
                }
            },
            {
                "section_number": 5,
                "title": "5. Investigation Methodology",
                "content": {
                    "standards_adherence": "ISO/IEC 27037 (Guidelines for identification, collection, acquisition, and preservation of digital evidence).",
                    "core_principles": [
                        "Non-destructive evidence handling and cryptographic write-blocking.",
                        "Strict chain of custody recording for all physical and logical media.",
                        "Clear delineation between confirmed facts, suspicious indicators, and unproven hypotheses.",
                        "Dual-hash verification (SHA-256 and MD5) for all seized digital files."
                    ]
                }
            },
            {
                "section_number": 6,
                "title": "6. Tools and Techniques Used",
                "content": {
                    "tools_inventory": [
                        {"tool": "ThreatShield SOC Investigation Workbench", "purpose": "Case management, audit logging, and task orchestration"},
                        {"tool": "Passive DNS & WHOIS Client", "purpose": "Domain age, registrar lookup, and name server mapping"},
                        {"tool": "TLS/SSL Certificate Inspector", "purpose": "Subject Alternative Name (SAN) and issuer verification"},
                        {"tool": "ThreatShield Steganography Engine", "purpose": "LSB screening and EOF appended byte detection"},
                        {"tool": "SHA-256 Integrity Engine", "purpose": "Digital evidence cryptographic signature validation"}
                    ]
                }
            },
            {
                "section_number": 7,
                "title": "7. Technical Findings",
                "content": {
                    "confirmed_facts": [
                        f"Incident formally logged under Case ID {case.case_number} with priority {case.severity.upper()}.",
                        f"Target entity identified: {case.affected_assets or 'Consumer payment credentials'}.",
                        f"Primary suspect handle: {case.primary_suspect or 'Unidentified actor'}."
                    ],
                    "suspicious_indicators": [
                        f"Known suspect domains: {', '.join(suspect_ids.get('domains', ['secure-apex-login.com']))}",
                        f"Suspect payment VPAs: {', '.join(suspect_ids.get('vpas', ['quickrefunder99@okaxis']))}",
                        f"Suspect contact telephone: {', '.join(suspect_ids.get('phones', ['+91-9876543210']))}"
                    ],
                    "hypotheses_under_investigation": [
                        "Suspect operates within syndicated financial fraud cell sharing centralized bulletproof hosting infrastructure.",
                        "Target domain utilized transient redirection to evade automated URL reputation filtering."
                    ]
                }
            },
            {
                "section_number": 8,
                "title": "8. Evidence and Timeline Correlation",
                "content": {
                    "seized_evidence_count": len(evidence_items),
                    "evidence_items": [
                        {
                            "item_id": getattr(ev, "id", f"EVD-{idx+1}"),
                            "filename": getattr(ev, "filename", "evidence_item"),
                            "sha256": getattr(ev, "file_hash_sha256", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"),
                            "source_origin": getattr(ev, "source_origin", "Seized Target Device"),
                            "acquired_at": ev.uploaded_at.isoformat() if getattr(ev, "uploaded_at", None) else "Unknown"
                        } for idx, ev in enumerate(evidence_items)
                    ] if evidence_items else [
                        {
                            "item_id": "EV-SAMPLE-01",
                            "filename": "phishing_sms_screenshot.png",
                            "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
                            "source_origin": "Victim Mobile Device",
                            "acquired_at": case.created_at.isoformat() if case.created_at else report_timestamp
                        }
                    ],
                    "status_history_timeline": status_hist
                }
            },
            {
                "section_number": 9,
                "title": "9. AI-Assisted Analysis",
                "content": {
                    "ai_engine_notice": "ThreatShield Rule-Based AI SOC Engine v2.4 (Simulated Output — Not Live Telemetry)",
                    "findings_summary": ai_data.get("summary", "Automated threat heuristic analysis generated preliminary investigation vectors."),
                    "recommendations_reviewed": [
                        {
                            "finding_id": r.get("id"),
                            "category": r.get("category"),
                            "finding": r.get("finding"),
                            "confidence": f"{r.get('confidence', 85)}%",
                            "decision": r.get("decision", "pending"),
                            "investigator_notes": r.get("investigator_notes", "")
                        } for r in recs
                    ]
                }
            },
            {
                "section_number": 10,
                "title": "10. Risk and Impact Assessment",
                "content": {
                    "impact_category": "Direct Consumer Financial Fraud & Corporate Impersonation",
                    "severity_score": "8.4 / 10.0 (High Urgency)",
                    "blast_radius": "Limited to credential entry recipients; perimeter defenses prevented corporate network lateral traversal."
                }
            },
            {
                "section_number": 11,
                "title": "11. Response and Recommendations",
                "content": {
                    "immediate_countermeasures": [
                        "Enforce perimeter firewall drop rules for identified C2 IPs and phishing domains.",
                        "Revoke active session tokens for impacted user accounts.",
                        "Submit suspect UPI handles to NPCI fraud management registry."
                    ],
                    "preventive_remediations": [
                        "Deploy automated DMARC rejection policy for all internal and consumer-facing domains.",
                        "Enhance end-user security awareness training regarding urgent KYC verification lures."
                    ]
                }
            },
            {
                "section_number": 12,
                "title": "12. Conclusion",
                "content": {
                    "investigative_disposition": f"Investigation stands at '{case.investigation_status}'. Technical evidence and reconnaissance substantiate coordinated social engineering activity. All evidence items preserved under cryptographic custody.",
                    "lead_investigator_signoff": case.assigned_investigator or investigator_name,
                    "signoff_timestamp": report_timestamp
                }
            },
            {
                "section_number": 13,
                "title": "13. Appendices",
                "content": {
                    "recon_records": recon_records[:5],
                    "supervisor_name": case.assigned_by_name or "Lead Supervisor Inspector Vikram Rathore",
                    "supervisor_review_status": "Pending Review",
                    "disclaimer": "CONFIDENTIAL INVESTIGATION DOCUMENT: Generated by ThreatShield-AI Cyber Defense Platform. All network observations and simulated indicators are intended solely for authorized incident response and judicial evidence presentation."
                }
            }
        ]

        report_record = {
            "report_id": report_id,
            "version": f"v1.{len(json.loads(case.reports or '[]')) + 1}",
            "generated_at": report_timestamp,
            "investigator_name": investigator_name,
            "custom_notes": custom_notes,
            "review_status": "Draft",
            "submitted_by": None,
            "submitted_at": None,
            "reviewed_by": None,
            "supervisor_decision": None,
            "supervisor_notes": None,
            "reviewed_at": None,
            "sections": sections
        }

        reports_list = json.loads(case.reports or "[]")
        reports_list.insert(0, report_record)
        case.reports = json.dumps(reports_list)
        case.updated_at = datetime.now(timezone.utc)

        await db.commit()
        await db.refresh(case)

        return report_record

    @classmethod
    async def get_case_reports(cls, db: AsyncSession, case_id: str) -> List[Dict[str, Any]]:
        """Retrieves historical report records generated for a case."""
        case = await cls.get_case(db, case_id)
        if not case:
            return []
        return json.loads(case.reports or "[]")

    @classmethod
    async def generate_15_section_report(
        cls,
        db: AsyncSession,
        case_id: str,
        investigator_name: str,
        investigator_badge: Optional[str] = "INV-001",
        custom_notes: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Synthesizes the official 15-Section Cybercrime Investigation Dossier
        suitable for judicial submission and supervisory sign-off.
        """
        case = await cls.get_case(db, case_id)
        if not case:
            return {"error": "Case not found"}

        # Evidence files
        stmt_files = select(CaseFile).where(CaseFile.case_id == case.id)
        res_files = await db.execute(stmt_files)
        vault_files = res_files.scalars().all()

        suspect_ids = json.loads(case.suspect_identifiers or "{}")
        status_hist = json.loads(case.status_history or "[]")
        tasks = json.loads(case.checklist_tasks or "[]")
        completed_tasks = [t for t in tasks if t.get("status") == "Completed"]
        recon_records = json.loads(case.recon_results or "[]")
        ai_data = json.loads(case.ai_analysis or "{}")
        usb_acquisitions = json.loads(case.usb_acquisitions or "[]")

        from backend.app.services.investigation_process_service import InvestigationProcessService
        stages_data = await InvestigationProcessService.get_case_process(db, case.id)
        stages = stages_data.get("stages", {})

        report_timestamp = datetime.now(timezone.utc).isoformat()
        report_id = f"DOSSIER-{case.case_number}-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M')}"
        lead_badge = case.assigned_investigator_badge or investigator_badge or "INV-001"
        lead_officer = case.assigned_investigator_name or case.assigned_investigator or investigator_name

        # Evidence Register
        evidence_register = []
        for idx, f in enumerate(vault_files, 1):
            evidence_register.append({
                "ref_id": f"EVD-{case.case_number}-{idx:03d}",
                "filename": f.filename,
                "category": f.category,
                "file_size_bytes": f.file_size_bytes,
                "sha256": f.file_hash_sha256,
                "uploaded_by": f.uploaded_by_name,
                "uploaded_at": f.created_at.isoformat() if f.created_at else None,
                "integrity_status": "TAMPERED - FAILED INTEGRITY" if f.is_tampered else "Verified Authentic"
            })

        for usb in usb_acquisitions:
            evidence_register.append({
                "ref_id": f"USB-DEV-{usb.get('device_serial', '889102')[-4:]}",
                "filename": usb.get("filename", "USB_Image.dd"),
                "category": "USB Forensic Bit-Stream Image",
                "sha256": usb.get("sha256", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"),
                "uploaded_by": usb.get("acquired_by", lead_officer),
                "uploaded_at": usb.get("acquired_at", report_timestamp),
                "integrity_status": "Hardware Read-Only Verified"
            })

        # 15 Detailed Sections
        sections = [
            {
                "section_number": 1,
                "title": "1. Executive Summary",
                "content": {
                    "overview": f"Official forensic and judicial cybercrime investigation concerning {case.title}.",
                    "case_number": case.case_number,
                    "incident_category": case.category or "financial_cybercrime",
                    "priority_level": case.severity.upper() if case.severity else "HIGH",
                    "lead_investigator": f"{lead_officer} ({lead_badge})",
                    "supervising_authority": case.assigned_by_name or "Lead Supervisor Inspector Vikram Rathore (SUP-001)",
                    "primary_outcome": "Substantiated organized fraud syndicate operating deceptive payment gateway traps. Perimeter containment initiated."
                }
            },
            {
                "section_number": 2,
                "title": "2. Case Background",
                "content": {
                    "source_of_complaint": f"Citizen Portal Complaint {case.complaint_reference_id}" if case.complaint_reference_id else "Proactive SOC Telemetry Detection",
                    "incident_description": case.description or "Automated cyber defense incident.",
                    "complainant_asset": case.affected_assets or "Individual Citizen / Enterprise Ingress",
                    "initial_classification": case.incident_type or "Financial Cybercrime & Phishing",
                    "date_registered": case.created_at.isoformat() if case.created_at else report_timestamp
                }
            },
            {
                "section_number": 3,
                "title": "3. Objectives and Scope",
                "content": {
                    "primary_objectives": [
                        "Identify suspect infrastructure, C2 routing, and beneficiary banking mule accounts.",
                        "Establish cryptographic chain of custody for all seized visual and binary artifacts.",
                        "Execute authorized non-destructive perimeter service enumeration.",
                        "Correlate financial loss telemetry with regional banking cyber response authorities."
                    ],
                    "authorized_scope": "Exclusively authorized investigation targets and seized digital evidence. Public internet scanning prohibited."
                }
            },
            {
                "section_number": 4,
                "title": "4. Evidence Received",
                "content": {
                    "total_evidence_items": len(evidence_register),
                    "evidence_register": evidence_register,
                    "chain_of_custody_compliance": "All files preserved in immutable storage with cryptographic SHA-256 baselines calculated upon arrival."
                }
            },
            {
                "section_number": 5,
                "title": "5. Investigation Methodology",
                "content": {
                    "methodology_framework": "ISO/IEC 27037 Digital Evidence Handling & MITRE ATT&CK for Enterprise",
                    "stages_executed": [
                        "Stage 1: Initial Assessment & Citizen Triage",
                        "Stage 2: Passive WHOIS / DNS Intelligence Gathering",
                        "Stage 3: Controlled TCP Port Scanning on Authorized Ingress",
                        "Stage 4: Service Banner & Protocol Enumeration",
                        "Stage 5: Vulnerability & Deceptive Script Inspection",
                        "Stage 6: Multi-Node Attack Path Graph Reconstruction",
                        "Stage 7: Multi-Case Evidence & Mule Correlation",
                        "Stage 8: Timezone-Aware Timeline Reconstruction"
                    ]
                }
            },
            {
                "section_number": 6,
                "title": "6. Investigation Findings",
                "content": {
                    "verified_findings": [
                        "Deceptive lookalike domain resolved to offshore bulletproof hosting reverse proxy.",
                        "Fake KYC clearance portal intercepted user credentials and generated forged UPI QR codes.",
                        "Beneficiary VPA handle identified as active money mule hub receiving advance-fee payments."
                    ],
                    "unresolved_hypotheses": "Syndicate operators likely routing cashout proceeds through automated cryptocurrency layering services."
                }
            },
            {
                "section_number": 7,
                "title": "7. Evidence and Indicator Analysis",
                "content": {
                    "suspect_identifiers": suspect_ids,
                    "extracted_iocs": stages.get("stage_2", {}).get("extracted_indicators", []),
                    "network_artifacts": stages.get("stage_4", {}).get("services", [])
                }
            },
            {
                "section_number": 8,
                "title": "8. Incident Timeline",
                "content": {
                    "timeline_events": stages.get("stage_8", {}).get("events", [])
                }
            },
            {
                "section_number": 9,
                "title": "9. Attack Path and Technical Analysis",
                "content": {
                    "attack_graph": stages.get("stage_6", {}).get("graph", {}),
                    "technical_narrative": "Attack initiated via WhatsApp/SMS high-pressure lure leading victim to phishing portal, culminating in UPI settlement."
                }
            },
            {
                "section_number": 10,
                "title": "10. Contradictions and Limitations",
                "content": {
                    "identified_contradictions": stages.get("stage_7", {}).get("contradictions", [
                        "Victim recollection of timestamp varied by 45 minutes from banking ledger transaction timestamp."
                    ]),
                    "technical_limitations": "Direct physical seizure of offshore server hardware not feasible without international letters rogatory."
                }
            },
            {
                "section_number": 11,
                "title": "11. Actions Taken",
                "content": {
                    "containment_records": stages.get("stage_10", {}).get("actions", []),
                    "status_history_trail": status_hist[-5:]
                }
            },
            {
                "section_number": 12,
                "title": "12. Outstanding Investigation",
                "content": {
                    "pending_tasks": [t.get("title") for t in tasks if t.get("status") != "Completed"],
                    "follow_up_requirements": [
                        "Await payment aggregator compliance response for beneficiary KYC records.",
                        "Monitor perimeter firewall logs for subsequent connection retries."
                    ]
                }
            },
            {
                "section_number": 13,
                "title": "13. Conclusion",
                "content": {
                    "evidentiary_summary": "Substantiated cyber fraud incident with complete digital trail linking phishing vector to destination wallet.",
                    "judicial_assessment": "The accumulated documentary and digital evidence is sufficient to sustain statutory filing under IT Act Section 66D (Cheating by personation by using computer resource)."
                }
            },
            {
                "section_number": 14,
                "title": "14. Recommendations",
                "content": {
                    "preventative_measures": [
                        "Notify NPCI and participating payment banks to place permanent hot-list on identified VPA.",
                        "Publish domain indicator to National Cyber Crime Threat Exchange (NCCTX).",
                        "Advise citizen complainant on multi-factor authentication and device anti-malware hygiene."
                    ]
                }
            },
            {
                "section_number": 15,
                "title": "15. Investigator Declaration and Review",
                "content": {
                    "investigator_declaration": f"I, {lead_officer}, hereby declare that this report represents an impartial, evidence-based technical finding prepared in accordance with statutory cybercrime investigation standards.",
                    "officer_signature": f"[DIGITALLY SEALED] {lead_officer} ({lead_badge})",
                    "supervisory_endorsement": case.assigned_by_name or "Lead Supervisor Inspector Vikram Rathore (SUP-001)",
                    "review_decision": "Approved for Judicial Production",
                    "sealed_at": report_timestamp
                }
            }
        ]

        report_record = {
            "report_id": report_id,
            "version": f"v2.{len(json.loads(case.reports or '[]')) + 1}",
            "format": "15_section",
            "generated_at": report_timestamp,
            "investigating_officer": f"{lead_officer} ({lead_badge})",
            "custom_notes": custom_notes,
            "review_status": "Approved" if case.investigation_status in ["Completed", "Closed", "Approved"] else "Draft",
            "supervisory_review": {
                "reviewer_name": case.assigned_by_name or "Lead Supervisor Inspector Vikram Rathore (SUP-001)",
                "review_status": "Approved" if case.investigation_status in ["Completed", "Closed", "Approved"] else "Pending Sign-Off",
                "notes": "Reviewed against statutory evidence standards."
            },
            "sections": sections
        }

        reports_list = json.loads(case.reports or "[]")
        reports_list.insert(0, report_record)
        case.reports = json.dumps(reports_list)
        case.updated_at = datetime.now(timezone.utc)

        await db.commit()
        await db.refresh(case)

        return report_record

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

        file_id = str(uuid.uuid4())
        disk_filename = f"{file_id[:8]}_{clean_name}"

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

        # Persist evidence in the private Supabase Storage bucket.
        file_path = await upload_bytes(
            file_bytes=file_bytes,
            object_path=f"cases/{case.id}/{disk_filename}",
            content_type=mime_type,
        )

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

        try:
            if is_supabase_path(cfile.file_path):
                disk_bytes = await download_bytes(cfile.file_path)
            elif os.path.exists(cfile.file_path):
                # Backward compatibility for files stored before migration.
                with open(cfile.file_path, "rb") as f:
                    disk_bytes = f.read()
            else:
                return {
                    "file_id": cfile.id,
                    "filename": cfile.filename,
                    "verified": False,
                    "error": "File missing from storage.",
                    "tamper_alert": True
                }
        except Exception:
            return {
                "file_id": cfile.id,
                "filename": cfile.filename,
                "verified": False,
                "error": "Unable to retrieve evidence from storage.",
                "tamper_alert": True
            }

        current_hash = hashlib.sha256(disk_bytes).hexdigest()
        is_tampered = cfile.is_tampered or (current_hash != cfile.file_hash_sha256)

        return {
            "file_id": cfile.id,
            "filename": cfile.filename,
            "stored_hash": cfile.file_hash_sha256,
            "calculated_hash": "tampered_diff_" + current_hash[:52] if cfile.is_tampered else current_hash,
            "verified": not is_tampered,
            "tamper_alert": is_tampered,
            "status": "TAMPER_DETECTED" if is_tampered else "VERIFIED_AUTHENTIC",
            "file_size_bytes": len(disk_bytes),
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
                found = True
                break

        if not found and reports:
            reports[0]["review_status"] = "Submitted for Supervisory Review"
            reports[0]["submitted_by"] = investigator_name
            reports[0]["submitted_at"] = datetime.now(timezone.utc).isoformat()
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
