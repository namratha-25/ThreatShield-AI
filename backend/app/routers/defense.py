import json
import uuid
from fastapi import APIRouter, Depends, HTTPException, Path, status, Request, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from typing import Annotated, List, Optional, Dict, Any
import datetime

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.incident import Incident
from backend.app.models.case import Case
from backend.app.models.firewall import FirewallRule, FirewallAuditLog
from backend.app.models.report import SavedReport
from backend.app.schemas.defense import (
    LogAnalysisRequest,
    LogAnalysisResponse,
    IncidentCreate,
    IncidentStageUpdate,
    IncidentClosureRequest,
    IncidentReopenRequest,
    AttachLogToIncidentRequest,
    IncidentResponse,
    StegoScanResponse,
    ContainmentActionRequest,
    ContainmentActionResponse,
    TrafficSimulationRequest,
    CryptoDemoRequest,
    CryptoEncryptRequest,
    CryptoEncryptResponse,
    CryptoDecryptRequest,
    CryptoDecryptResponse,
    FirewallRuleCreate,
    FirewallRuleUpdate,
    FirewallTestRequest,
    FirewallTestResponse,
)
from backend.app.core.dependencies import AuditTrail, limit_new_cases, limit_uploads, require_role, record_audit
from backend.app.core.uploads import IMAGES, read_upload, safe_filename
from backend.app.services.ai_engine import ThreatShieldAIEngine
from backend.app.services.defense_simulator import DefenseSimulatorService
from backend.app.services.forensics_engine import ForensicsEngine
from backend.app.services.forensics_simulator import ForensicsSimulatorService
from backend.app.schemas.forensics import StegoDemoRequest

router = APIRouter(prefix="/defense", tags=["AI Cyber Defense"])

# General investigators and admin are let in by each of these (see role_allowed)
defense_guard = require_role(["cyber_defense", "supervisor"])
# Log analysis and reading incidents. Firewall, containment and closing incidents stay with defense_guard.
monitoring_guard = require_role(["cyber_defense", "soc_analyst", "supervisor"])
stego_tools_guard = require_role(["cyber_defense", "supervisor", "digital_forensics"])

@router.get("/overview")
async def get_defense_overview(
    current_user: User = Depends(monitoring_guard),
    db: AsyncSession = Depends(get_db)
):
    """Provides high-level SOC dashboard metrics and active threat telemetry."""
    stmt = select(Incident).order_by(desc(Incident.created_at))
    result = await db.execute(stmt)
    incidents = result.scalars().all()

    total = len(incidents)
    critical_count = sum(1 for i in incidents if i.severity == "critical")
    high_count = sum(1 for i in incidents if i.severity == "high")
    contained_count = sum(1 for i in incidents if i.containment_status == "simulated_blocked")
    active_threats = total - contained_count

    # Recent IOCs
    recent_iocs = []
    for inc in incidents[:5]:
        iocs = json.loads(inc.parsed_iocs_json or "[]")
        for ioc in iocs:
            recent_iocs.append({
                **ioc,
                "incident_title": inc.title,
                "timestamp": inc.created_at.isoformat() if inc.created_at else None
            })

    return {
        "metrics": {
            "total_incidents": total,
            "active_threats": active_threats,
            "critical_priority": critical_count,
            "high_priority": high_count,
            "simulated_contained": contained_count
        },
        "recent_iocs": recent_iocs[:10],
        "system_status": "MONITORING_ACTIVE",
        "waf_engine_status": "ENGAGED"
    }

@router.get("/incidents")
async def list_incidents(
    severity: Optional[str] = None,
    current_user: User = Depends(monitoring_guard),
    db: AsyncSession = Depends(get_db)
):
    """Lists cyber defense incidents with optional severity filter."""
    stmt = select(Incident).order_by(desc(Incident.created_at))
    if severity and severity != "all":
        stmt = stmt.where(Incident.severity == severity)
    
    result = await db.execute(stmt)
    incidents = result.scalars().all()
    return [i.to_dict() for i in incidents]

@router.get("/incidents/{incident_id}")
async def get_incident(
    incident_id: str,
    current_user: User = Depends(monitoring_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Incident).where(Incident.id == incident_id)
    result = await db.execute(stmt)
    incident = result.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident record not found.")
    return incident.to_dict()

@router.post("/analyze-logs", response_model=LogAnalysisResponse)
async def analyze_security_logs(
    payload: LogAnalysisRequest,
    request: Request,
    current_user: User = Depends(monitoring_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Structured analysis of supplied logs:
    - Extracts observed facts vs generated hypotheses
    - Discovers IOCs and MITRE ATT&CK techniques
    - Suggests containment options
    """
    analysis = ThreatShieldAIEngine.analyze_logs(payload.raw_logs)

    incident_id = None
    if payload.save_as_incident:
        # Create Case first
        case = Case(
            case_number=f"INC-{datetime.datetime.now().strftime('%Y%m%d%H%M')}-{uuid.uuid4().hex[:6].upper()}",
            title=payload.title or "Security Log Incident",
            description=analysis["summary"],
            portal_type="cyber_defense",
            status="active",
            severity=analysis["severity"],
            created_by_id=current_user.id
        )
        db.add(case)
        await db.flush()

        # Create Incident
        inc = Incident(
            case_id=case.id,
            title=payload.title or "Security Log Incident",
            raw_logs=payload.raw_logs,
            parsed_iocs_json=json.dumps(analysis["iocs_detected"]),
            severity=analysis["severity"],
            mitre_techniques_json=json.dumps(analysis["mitre_techniques"]),
            attack_hypothesis=analysis["attack_hypothesis"],
            observed_facts="\n".join(analysis["observed_facts"]),
            recommended_actions_json=json.dumps(analysis["recommended_containment"]),
            containment_status="uncontained",
            is_demo=False
        )
        db.add(inc)
        await db.flush()
        incident_id = inc.id

        # Audit
        await record_audit(
            db=db,
            action="INCIDENT_CREATE_FROM_LOGS",
            resource_type="incident",
            resource_id=incident_id,
            user=current_user,
            details={"severity": analysis["severity"], "iocs_count": len(analysis["iocs_detected"])},
            request=request
        )

    return LogAnalysisResponse(
        incident_id=incident_id,
        summary=analysis["summary"],
        severity=analysis["severity"],
        confidence_score=analysis["confidence_score"],
        iocs_detected=analysis["iocs_detected"],
        mitre_techniques=analysis["mitre_techniques"],
        observed_facts=analysis["observed_facts"],
        attack_hypothesis=analysis["attack_hypothesis"],
        recommended_containment=analysis["recommended_containment"],
        alerts=analysis.get("alerts", []),
        analysis_engine=analysis["analysis_engine"],
        timestamp=analysis["timestamp"]
    )

@router.post("/containment", response_model=ContainmentActionResponse)
async def execute_containment(
    payload: ContainmentActionRequest,
    request: Request,
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Executes a simulated containment action.
    Strictly verifies investigator confirmation, enforces SIMULATED flag,
    and updates incident state while writing to audit log.
    """
    if not payload.confirmed_by_investigator:
        raise HTTPException(
            status_code=400,
            detail="Containment action rejected: Requires explicit investigator confirmation."
        )

    stmt = select(Incident).where(Incident.id == payload.incident_id)
    result = await db.execute(stmt)
    incident = result.scalar_one_or_none()

    if not incident:
        raise HTTPException(status_code=404, detail="Target incident not found.")

    # Update incident containment state
    incident.containment_status = "simulated_blocked"
    await db.flush()

    audit_entry_action = f"SIMULATED_CONTAINMENT_{payload.target_type.upper()}"
    await record_audit(
        db=db,
        action=audit_entry_action,
        resource_type="incident",
        resource_id=incident.id,
        user=current_user,
        details={
            "target": payload.target_value,
            "action_type": payload.target_type,
            "simulated": True,
            "notes": payload.notes
        },
        request=request
    )

    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    return ContainmentActionResponse(
        success=True,
        action_type=payload.target_type,
        target=payload.target_value,
        status="SIMULATED_ACTIVE",
        is_simulated=True,
        audit_id=f"AUDIT-CONT-{incident.id[:8]}",
        timestamp=now_iso,
        message=f"[SIMULATED] Successfully deployed simulated perimeter rule: BLOCK '{payload.target_value}'."
    )

@router.get("/cases")
async def list_defense_cases(
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db)
):
    """Lists all cases registered under the Cyber Defense portal."""
    stmt = select(Case).where(Case.portal_type == "cyber_defense").order_by(desc(Case.created_at))
    result = await db.execute(stmt)
    cases = result.scalars().all()
    return [c.to_dict() for c in cases]

@router.get("/investigations")
async def list_investigation_scenarios(
    current_user: User = Depends(defense_guard)
):
    """Returns guided 12-step cyber incident investigation scenarios."""
    return DefenseSimulatorService.get_scenarios()

@router.get("/investigations/{scenario_id}")
async def get_investigation_scenario(
    scenario_id: str,
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db)
):
    if scenario_id == "active":
        return await get_active_investigation(current_user=current_user, db=db)
    
    # Check if scenario_id matches an Incident in the database
    stmt = select(Incident).where((Incident.id == scenario_id) | (Incident.case_id == scenario_id))
    res = await db.execute(stmt)
    incident = res.scalar_one_or_none()
    if incident:
        return incident.to_dict()

    sc = DefenseSimulatorService.get_scenario_by_id(scenario_id)
    if not sc:
        raise HTTPException(status_code=404, detail="Investigation scenario or incident not found.")
    return sc

@router.post("/simulate-traffic")
async def simulate_network_traffic(
    payload: TrafficSimulationRequest,
    current_user: User = Depends(defense_guard)
):
    """
    Tests live synthetic packet streams against simulated firewall containment rules.
    Verifies that malicious traffic is blocked while benign traffic remains unaffected.
    """
    return DefenseSimulatorService.simulate_traffic_stream(
        blocked_ips=payload.blocked_ips,
        blocked_domains=payload.blocked_domains,
        packet_count=payload.packet_count
    )

@router.post("/crypto-demo")
async def run_crypto_demonstration(
    payload: CryptoDemoRequest,
    current_user: User = Depends(defense_guard)
):
    """
    Interactive defensive cryptography demonstration (SHA-256, HMAC, AES-256-GCM, RSA Signatures).
    """
    return DefenseSimulatorService.run_crypto_demo(
        operation=payload.operation,
        data=payload.data,
        key_or_param=payload.key_or_param
    )

@router.get("/analytics")
async def get_incident_analytics(
    current_user: User = Depends(defense_guard)
):
    """
    Aggregates incident, severity, MTTD/MTTR, and attack category analytics for visualizations.
    """
    return DefenseSimulatorService.get_crime_analytics()


# ============================================================================
# 8-STAGE PERSISTENT INCIDENT INVESTIGATION WORKFLOW
# ============================================================================

@router.get("/investigations/active")
async def get_active_investigation(
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Fetches the active 8-stage cyber incident investigation.
    If none exists, initializes and persists Operation ShadowVault with full 8-stage assessment data.
    """
    stmt = select(Incident).order_by(desc(Incident.created_at))
    res = await db.execute(stmt)
    incident = res.scalars().first()

    template = DefenseSimulatorService.get_default_security_assessment_template()
    legacy_template = DefenseSimulatorService.get_seeded_incident_template()

    if not incident:
        case = Case(
            case_number=f"INC-{datetime.datetime.now().strftime('%Y%m%d%H%M')}-{uuid.uuid4().hex[:6].upper()}",
            title=template["title"],
            description=template["category"],
            portal_type="cyber_defense",
            status="active",
            severity=template["severity"],
            created_by_id=current_user.id
        )
        db.add(case)
        await db.flush()

        incident = Incident(
            case_id=case.id,
            title=template["title"],
            description="FinTech Core Banking API Gateway 8-Stage Security Assessment",
            category=template["category"],
            detection_source=template["detection_source"],
            affected_asset=template["affected_asset"],
            target_host=template["target_host"],
            scope_target=template["scope_target"],
            discovery_time=template["discovery_time"],
            investigator_name=template["investigator_name"],
            raw_logs=legacy_template["raw_logs"],
            current_stage=template["current_stage"],
            is_closed=template["is_closed"],
            stage_status_json=json.dumps(template["stage_status"]),
            stage_1_recon_json=json.dumps(template["stage_1_recon"]),
            stage_2_portscan_json=json.dumps(template["stage_2_portscan"]),
            stage_3_enumeration_json=json.dumps(template["stage_3_enumeration"]),
            stage_4_vuln_analysis_json=json.dumps(template["stage_4_vuln_analysis"]),
            stage_5_attack_path_json=json.dumps(template["stage_5_attack_path"]),
            stage_6_exploitation_json=json.dumps(template["stage_6_exploitation"]),
            stage_7_post_exploitation_json=json.dumps(template["stage_7_post_exploitation"]),
            stage_8_report_json=json.dumps(template["stage_8_report"]),
            # Legacy backward compatibility fields
            scope_assessment_json=json.dumps(legacy_template["scope_assessment"]),
            evidence_links_json=json.dumps(legacy_template["evidence_links"]),
            parsed_iocs_json=json.dumps(legacy_template["parsed_iocs"]),
            severity=template["severity"],
            mitre_techniques_json=json.dumps(legacy_template["mitre_techniques"]),
            attack_hypothesis=legacy_template["attack_hypothesis"],
            observed_facts=legacy_template["observed_facts"],
            technical_analysis_json=json.dumps(legacy_template["technical_analysis"]),
            attack_path_json=json.dumps(template["stage_5_attack_path"]),
            recommended_actions_json=json.dumps(legacy_template["recommended_actions"]),
            containment_status=legacy_template["containment_status"],
            containment_decision_json=json.dumps(legacy_template["containment_decision"]),
            verification_results_json=json.dumps(legacy_template["verification_results"]),
            closure_report_json=json.dumps(template["stage_8_report"]),
            is_demo=True
        )
        db.add(incident)
        await db.commit()
        await db.refresh(incident)
    else:
        # If existing record lacks the new 8-stage assessment fields, backfill them
        if not incident.stage_1_recon_json or incident.stage_1_recon_json in ["{}", "null"]:
            incident.target_host = incident.target_host or template["target_host"]
            incident.scope_target = incident.scope_target or template["scope_target"]
            incident.stage_1_recon_json = json.dumps(template["stage_1_recon"])
            incident.stage_2_portscan_json = json.dumps(template["stage_2_portscan"])
            incident.stage_3_enumeration_json = json.dumps(template["stage_3_enumeration"])
            incident.stage_4_vuln_analysis_json = json.dumps(template["stage_4_vuln_analysis"])
            incident.stage_5_attack_path_json = json.dumps(template["stage_5_attack_path"])
            incident.stage_6_exploitation_json = json.dumps(template["stage_6_exploitation"])
            incident.stage_7_post_exploitation_json = json.dumps(template["stage_7_post_exploitation"])
            incident.stage_8_report_json = json.dumps(template["stage_8_report"])
            await db.commit()
            await db.refresh(incident)

    return incident.to_dict()


@router.post("/investigations/create", dependencies=[limit_new_cases])
async def create_investigation(
    payload: Optional[IncidentCreate] = None,
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    """
    Creates a new 8-stage incident investigation.
    """
    case_num = f"INC-{datetime.datetime.now().strftime('%Y%m%d%H%M')}-{uuid.uuid4().hex[:6].upper()}"
    title = payload.title if payload and payload.title else "Operation ShadowVault: FinTech API Security Assessment"
    desc = payload.description if payload and payload.description else "Case-driven security assessment initialized via workbench"
    severity = payload.severity if payload and payload.severity else "critical"

    case = Case(
        case_number=case_num,
        title=title,
        description=desc,
        portal_type="cyber_defense",
        status="active",
        severity=severity,
        created_by_id=current_user.id
    )
    db.add(case)
    await db.flush()

    template = DefenseSimulatorService.get_default_security_assessment_template()
    legacy = DefenseSimulatorService.get_seeded_incident_template()

    # Prepopulate custom target if provided
    target_host = payload.target_host if payload and payload.target_host else template["target_host"]
    scope_target = payload.scope_target if payload and payload.scope_target else template["scope_target"]

    stage_1 = dict(template["stage_1_recon"])
    stage_1["target_ip"] = target_host.split(" ")[0]
    stage_1["target_domain"] = f"api-{case_num.lower()}.internal"

    incident = Incident(
        case_id=case.id,
        title=title,
        description=desc,
        category=payload.category if payload and payload.category else template["category"],
        detection_source=payload.detection_source if payload and payload.detection_source else template["detection_source"],
        affected_asset=payload.affected_asset if payload and payload.affected_asset else template["affected_asset"],
        target_host=target_host,
        scope_target=scope_target,
        discovery_time=datetime.datetime.now(datetime.timezone.utc).isoformat(),
        investigator_name=current_user.full_name,
        raw_logs=payload.raw_logs if payload and payload.raw_logs else legacy["raw_logs"],
        current_stage=1,
        is_closed=False,
        stage_status_json=json.dumps({"stage_1": {"status": "in_progress", "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat()}}),
        stage_1_recon_json=json.dumps(stage_1),
        stage_2_portscan_json=json.dumps(template["stage_2_portscan"]),
        stage_3_enumeration_json=json.dumps(template["stage_3_enumeration"]),
        stage_4_vuln_analysis_json=json.dumps(template["stage_4_vuln_analysis"]),
        stage_5_attack_path_json=json.dumps(template["stage_5_attack_path"]),
        stage_6_exploitation_json=json.dumps(template["stage_6_exploitation"]),
        stage_7_post_exploitation_json=json.dumps(template["stage_7_post_exploitation"]),
        stage_8_report_json=json.dumps(template["stage_8_report"]),
        # Legacy fields
        scope_assessment_json=json.dumps(legacy["scope_assessment"]),
        evidence_links_json=json.dumps(legacy["evidence_links"]),
        parsed_iocs_json=json.dumps(legacy["parsed_iocs"]),
        severity=severity,
        mitre_techniques_json=json.dumps(legacy["mitre_techniques"]),
        attack_hypothesis=legacy["attack_hypothesis"],
        observed_facts=legacy["observed_facts"],
        technical_analysis_json=json.dumps(legacy["technical_analysis"]),
        attack_path_json=json.dumps(template["stage_5_attack_path"]),
        recommended_actions_json=json.dumps(legacy["recommended_actions"]),
        containment_status="uncontained",
        containment_decision_json=json.dumps(legacy["containment_decision"]),
        verification_results_json=json.dumps(legacy["verification_results"]),
        closure_report_json=json.dumps({}),
        is_demo=False
    )
    db.add(incident)
    await db.commit()
    await db.refresh(incident)

    await audit.log("CASE_CREATED", "case", case.case_number, title=title, severity=severity, incident=incident.id)
    return incident.to_dict()


@router.post("/investigations/{incident_id}/stage/{stage_num}")
async def update_investigation_stage(
    incident_id: str,
    stage_num: Annotated[int, Path(ge=1, le=8)],
    payload: IncidentStageUpdate,
    request: Request = None,
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Incident).where(Incident.id == incident_id)
    res = await db.execute(stmt)
    incident = res.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident record not found.")

    data = payload.stage_data or {}

    if stage_num == 1:
        incident.stage_1_recon_json = json.dumps(data)
        if "title" in data: incident.title = data["title"]
        if "category" in data: incident.category = data["category"]
        if "severity" in data: incident.severity = data["severity"]
        if "detection_source" in data: incident.detection_source = data["detection_source"]
        if "affected_asset" in data: incident.affected_asset = data["affected_asset"]
        if "investigator_name" in data: incident.investigator_name = data["investigator_name"]
        if "target_host" in data: incident.target_host = data["target_host"]
        if "scope_target" in data: incident.scope_target = data["scope_target"]
    elif stage_num == 2:
        incident.stage_2_portscan_json = json.dumps(data)
        incident.scope_assessment_json = json.dumps(data)
    elif stage_num == 3:
        incident.stage_3_enumeration_json = json.dumps(data)
        if "evidence_links" in data:
            incident.evidence_links_json = json.dumps(data["evidence_links"])
    elif stage_num == 4:
        incident.stage_4_vuln_analysis_json = json.dumps(data)
        incident.technical_analysis_json = json.dumps(data)
        if "parsed_iocs" in data:
            incident.parsed_iocs_json = json.dumps(data["parsed_iocs"])
        if "mitre_techniques" in data:
            incident.mitre_techniques_json = json.dumps(data["mitre_techniques"])
        if "attack_hypothesis" in data:
            incident.attack_hypothesis = data["attack_hypothesis"]
        if "observed_facts" in data:
            incident.observed_facts = data["observed_facts"]
    elif stage_num == 5:
        incident.stage_5_attack_path_json = json.dumps(data)
        incident.attack_path_json = json.dumps(data)
    elif stage_num == 6:
        incident.stage_6_exploitation_json = json.dumps(data)
        incident.containment_decision_json = json.dumps(data)
        if data.get("containment_status"):
            incident.containment_status = data["containment_status"]
    elif stage_num == 7:
        incident.stage_7_post_exploitation_json = json.dumps(data)
        incident.verification_results_json = json.dumps(data)
    elif stage_num == 8:
        incident.stage_8_report_json = json.dumps(data)
        incident.closure_report_json = json.dumps(data)

    status_map = json.loads(incident.stage_status_json or "{}")
    stage_key = f"stage_{stage_num}"
    status_map[stage_key] = {
        "status": "completed",
        "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "notes": payload.notes or ""
    }
    if payload.reason_if_skipped:
        status_map[stage_key]["status"] = "skipped"
        status_map[stage_key]["reason"] = payload.reason_if_skipped

    incident.stage_status_json = json.dumps(status_map)

    if payload.advance_stage and stage_num < 8:
        incident.current_stage = max(incident.current_stage, stage_num + 1)
        next_stage_key = f"stage_{incident.current_stage}"
        if next_stage_key not in status_map or status_map[next_stage_key].get("status") == "pending":
            status_map[next_stage_key] = {
                "status": "in_progress",
                "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
            }
            incident.stage_status_json = json.dumps(status_map)

    await db.commit()
    await db.refresh(incident)

    await record_audit(
        db=db,
        action=f"INCIDENT_STAGE_{stage_num}_UPDATE",
        resource_type="incident",
        resource_id=incident.id,
        user=current_user,
        details={"stage_num": stage_num, "advance_stage": payload.advance_stage},
        request=request
    )

    return incident.to_dict()


@router.post("/investigations/{incident_id}/close")
async def close_investigation(
    incident_id: str,
    payload: IncidentClosureRequest,
    request: Request = None,
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Incident).where(Incident.id == incident_id)
    res = await db.execute(stmt)
    incident = res.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found.")

    incident.is_closed = True
    incident.current_stage = 8
    closure_dict = payload.model_dump()
    closure_dict["closed_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    closure_dict["closed_by"] = current_user.full_name
    incident.closure_report_json = json.dumps(closure_dict)

    status_map = json.loads(incident.stage_status_json or "{}")
    status_map["stage_8"] = {
        "status": "completed",
        "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }
    incident.stage_status_json = json.dumps(status_map)

    report = SavedReport(
        report_type="cyber_defense_incident",
        case_or_incident_id=incident.id,
        title=f"Incident Closure Report - {incident.title}",
        created_by_id=current_user.id,
        created_by_name=current_user.full_name,
        report_data_json=json.dumps(closure_dict)
    )
    db.add(report)
    await db.commit()
    await db.refresh(incident)

    await record_audit(
        db=db,
        action="INCIDENT_INVESTIGATION_CLOSED",
        resource_type="incident",
        resource_id=incident.id,
        user=current_user,
        details={"root_cause": payload.root_cause},
        request=request
    )

    return incident.to_dict()


@router.post("/investigations/{incident_id}/reopen")
async def reopen_investigation(
    incident_id: str,
    payload: IncidentReopenRequest,
    request: Request = None,
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Incident).where(Incident.id == incident_id)
    res = await db.execute(stmt)
    incident = res.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found.")

    incident.is_closed = False
    status_map = json.loads(incident.stage_status_json or "{}")
    status_map["reopened"] = {
        "reopened_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "reopened_by": current_user.full_name,
        "reason": payload.reopen_reason
    }
    incident.stage_status_json = json.dumps(status_map)

    await db.commit()
    await db.refresh(incident)

    await record_audit(
        db=db,
        action="INCIDENT_INVESTIGATION_REOPENED",
        resource_type="incident",
        resource_id=incident.id,
        user=current_user,
        details={"reason": payload.reopen_reason},
        request=request
    )

    return incident.to_dict()


# ============================================================================
# PERSISTENT SIMULATED FIREWALL CONSOLE
# ============================================================================

@router.get("/firewall/rules")
async def list_firewall_rules(
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(FirewallRule).order_by(FirewallRule.priority.asc(), desc(FirewallRule.created_at))
    res = await db.execute(stmt)
    rules = res.scalars().all()
    return [r.to_dict() for r in rules]


@router.post("/firewall/rules")
async def create_firewall_rule(
    payload: FirewallRuleCreate,
    request: Request = None,
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    rule = FirewallRule(
        rule_name=payload.rule_name,
        target_type=payload.target_type,
        target_value=payload.target_value.strip(),
        action=payload.action,
        priority=payload.priority,
        match_reason=payload.match_reason,
        incident_id=payload.incident_id,
        created_by_id=current_user.id
    )
    db.add(rule)
    await db.flush()

    entry = FirewallAuditLog(
        rule_id=rule.id,
        action="CREATED",
        performed_by_name=current_user.full_name,
        details_json=json.dumps({"target": rule.target_value, "action": rule.action, "priority": rule.priority})
    )
    db.add(entry)
    await db.commit()
    await db.refresh(rule)

    await audit.log("FIREWALL_RULE_CREATED", "firewall_rule", rule.id, target=rule.target_value, rule_action=rule.action, simulated=True)
    return rule.to_dict()


@router.put("/firewall/rules/{rule_id}")
async def update_firewall_rule(
    rule_id: str,
    payload: FirewallRuleUpdate,
    request: Request = None,
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    stmt = select(FirewallRule).where(FirewallRule.id == rule_id)
    res = await db.execute(stmt)
    rule = res.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="Firewall rule not found.")

    if payload.rule_name is not None: rule.rule_name = payload.rule_name
    if payload.action is not None: rule.action = payload.action
    if payload.priority is not None: rule.priority = payload.priority
    if payload.is_active is not None: rule.is_active = payload.is_active
    if payload.match_reason is not None: rule.match_reason = payload.match_reason

    entry = FirewallAuditLog(
        rule_id=rule.id,
        action="UPDATED",
        performed_by_name=current_user.full_name,
        details_json=json.dumps({"is_active": rule.is_active, "action": rule.action, "priority": rule.priority})
    )
    db.add(entry)
    await db.commit()
    await db.refresh(rule)

    await audit.log("FIREWALL_RULE_UPDATED", "firewall_rule", rule.id, target=rule.target_value, rule_action=rule.action, active=rule.is_active, simulated=True)
    return rule.to_dict()


@router.delete("/firewall/rules/{rule_id}")
async def delete_firewall_rule(
    rule_id: str,
    request: Request = None,
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db),
    audit: AuditTrail = Depends()
):
    stmt = select(FirewallRule).where(FirewallRule.id == rule_id)
    res = await db.execute(stmt)
    rule = res.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="Firewall rule not found.")

    entry = FirewallAuditLog(
        rule_id=rule.id,
        action="DELETED",
        performed_by_name=current_user.full_name,
        details_json=json.dumps({"target": rule.target_value, "rule_name": rule.rule_name})
    )
    db.add(entry)
    await db.delete(rule)
    await db.commit()

    await audit.log("FIREWALL_RULE_DELETED", "firewall_rule", rule_id, target=rule.target_value, simulated=True)
    return {"success": True, "deleted_rule_id": rule_id}


@router.get("/firewall/audit")
async def list_firewall_audit(
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(FirewallAuditLog).order_by(desc(FirewallAuditLog.timestamp)).limit(50)
    res = await db.execute(stmt)
    logs = res.scalars().all()
    return [l.to_dict() for l in logs]


@router.post("/firewall/test", response_model=FirewallTestResponse)
async def test_firewall_packet(
    payload: FirewallTestRequest,
    current_user: User = Depends(defense_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Evaluates simulated packet against active database firewall rules.
    """
    stmt = select(FirewallRule).where(FirewallRule.is_active == True).order_by(FirewallRule.priority.asc())
    res = await db.execute(stmt)
    active_rules = res.scalars().all()

    matched_rule = None
    for r in active_rules:
        target = r.target_value.strip().lower()
        if r.target_type in ["ip", "cidr"]:
            if target == payload.src_ip.strip().lower() or target in payload.src_ip.strip().lower():
                matched_rule = r
                break
        elif r.target_type == "domain" and payload.domain:
            if target == payload.domain.strip().lower() or target in payload.domain.strip().lower():
                matched_rule = r
                break

    if matched_rule:
        action = "DROP" if matched_rule.action == "deny" else "FORWARD"
        status_val = "SIMULATED_BLOCKED" if matched_rule.action == "deny" else "ALLOWED"
        explanation = (
            f"[SIMULATED] Packet matched active rule '{matched_rule.rule_name}' "
            f"(Priority {matched_rule.priority}, Target: '{matched_rule.target_value}'). "
            f"Rule action: {action}. Packet was {status_val}."
        )
        before = "100% throughput accepted at perimeter ingress before containment rule was provisioned."
        after = f"Packet matching '{matched_rule.target_value}' dropped with 0 bytes transmitted to internal service."
    else:
        action = "FORWARD"
        status_val = "ALLOWED"
        explanation = (
            f"[SIMULATED] Source IP '{payload.src_ip}' and domain '{payload.domain or 'N/A'}' "
            f"did not match any of {len(active_rules)} active perimeter containment rules. "
            f"Default policy: FORWARD / ALLOW."
        )
        before = "Traffic allowed under default policy."
        after = "Traffic allowed under default policy."

    audit = FirewallAuditLog(
        rule_id=matched_rule.id if matched_rule else None,
        action="PACKET_EVALUATED",
        performed_by_name=current_user.full_name,
        details_json=json.dumps({
            "src_ip": payload.src_ip,
            "domain": payload.domain,
            "port": payload.port,
            "action": action,
            "status": status_val,
            "rule_name": matched_rule.rule_name if matched_rule else "DEFAULT_POLICY"
        })
    )
    db.add(audit)
    await db.commit()

    return FirewallTestResponse(
        action=action,
        status=status_val,
        matched_rule=matched_rule.to_dict() if matched_rule else None,
        explanation=explanation,
        latency_ms=1.45,
        before_containment=before,
        after_containment=after
    )


# ============================================================================
# DEDICATED CRYPTOGRAPHY LABORATORY (DUAL-MODE)
# ============================================================================

@router.post("/crypto/encrypt", response_model=CryptoEncryptResponse)
async def crypto_encrypt(
    payload: CryptoEncryptRequest,
    current_user: User = Depends(defense_guard)
):
    if not payload.plaintext or not payload.plaintext.strip():
        raise HTTPException(status_code=400, detail="Plaintext input cannot be empty.")
    try:
        res = DefenseSimulatorService.crypto_encrypt(
            algorithm=payload.algorithm,
            plaintext=payload.plaintext,
            key_or_param=payload.key_or_param
        )
        return CryptoEncryptResponse(**res)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.post("/crypto/decrypt", response_model=CryptoDecryptResponse)
async def crypto_decrypt(
    payload: CryptoDecryptRequest,
    current_user: User = Depends(defense_guard)
):
    if not payload.ciphertext or not payload.ciphertext.strip():
        raise HTTPException(status_code=400, detail="Ciphertext input cannot be empty.")
    try:
        res = DefenseSimulatorService.crypto_decrypt(
            algorithm=payload.algorithm,
            ciphertext=payload.ciphertext,
            key_or_param=payload.key_or_param,
            nonce_hex=payload.nonce_hex
        )
        return CryptoDecryptResponse(**res)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


# ============================================================================
# STEGANOGRAPHY INSPECTION LABORATORY (CYBER DEFENSE ONLY)
# ============================================================================

@router.post("/steganography/scan", response_model=StegoScanResponse, dependencies=[limit_uploads])
async def scan_steganography_carrier(
    file: UploadFile = File(...),
    current_user: User = Depends(stego_tools_guard)
):
    """
    Analyzes uploaded image for steganographic anomalies:
    - Lossless LSB bit-plane verification & payload extraction
    - Structural EOF markers (JPEG FF D9, PNG IEND, GIF 3B)
    - Shannon byte entropy measurement
    - Deterministic classification: CLEAN, APPENDED_PAYLOAD, LSB_PAYLOAD, MODIFIED_IRRELEVANT_BYTES, MALFORMED_UNSUPPORTED
    - Honest forensic limitations disclosure
    """
    contents = await read_upload(file, IMAGES, max_mb=20)
    filename = safe_filename(file.filename, "carrier.png")
    result = ForensicsEngine.screen_steganography(contents, filename)
    return StegoScanResponse(
        filename=filename,
        file_size_bytes=len(contents),
        mime_type=file.content_type or "image/unknown",
        **result
    )

@router.post("/steganography/demo-embed")
async def run_defense_steganography_demonstration(
    payload: StegoDemoRequest,
    current_user: User = Depends(stego_tools_guard)
):
    """
    Demonstrates hiding a harmless text payload into an isolated test copy of an image carrier
    and verifies hash deviation. Explains that changing a file's hash proves bytes changed,
    not necessarily steganography.
    """
    return ForensicsSimulatorService.run_steganography_demo_embed(payload.secret_message)

@router.get("/steganography/fixtures")
async def list_steganography_fixtures(
    current_user: User = Depends(stego_tools_guard)
):
    """Returns catalog of 5 ground-truth steganography test fixtures."""
    from backend.app.services.steganography_service import SteganographyService
    fixtures = SteganographyService.create_test_fixtures()
    summary = []
    for key, data in fixtures.items():
        summary.append({
            "fixture_id": key,
            "filename": data["filename"],
            "size_bytes": len(data["bytes"]),
            "expected_classification": data["expected_classification"],
            "description": f"Standard ground-truth scenario: {key.replace('_', ' ').title()}"
        })
    return {"fixtures": summary}

@router.get("/steganography/fixtures/{fixture_id}/scan")
async def scan_steganography_fixture(
    fixture_id: str,
    current_user: User = Depends(stego_tools_guard)
):
    """Scans one of the 5 ground-truth test fixtures directly and returns forensic analysis."""
    from backend.app.services.steganography_service import SteganographyService
    fixtures = SteganographyService.create_test_fixtures()
    key = fixture_id.upper()
    if key not in fixtures:
        raise HTTPException(
            status_code=404,
            detail=f"Fixture '{fixture_id}' not found. Available: {list(fixtures.keys())}"
        )
    fix_data = fixtures[key]
    result = SteganographyService.classify_carrier(fix_data["bytes"], fix_data["filename"])
    return {
        "fixture_id": key,
        "filename": fix_data["filename"],
        "file_size_bytes": len(fix_data["bytes"]),
        "expected_classification": fix_data["expected_classification"],
        "matches_expectation": result["classification"] == fix_data["expected_classification"],
        **result
    }



# ============================================================================
# LOG TRIAGE CONSOLE: ATTACH TO INCIDENT
# ============================================================================

@router.post("/logs/attach-to-incident")
async def attach_logs_to_incident(
    payload: AttachLogToIncidentRequest,
    request: Request = None,
    current_user: User = Depends(monitoring_guard),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Incident).where(Incident.id == payload.incident_id)
    res = await db.execute(stmt)
    incident = res.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident record not found.")

    if incident.raw_logs:
        incident.raw_logs = f"{incident.raw_logs}\n\n--- Attached Log Triage Segment ---\n{payload.raw_logs}"
    else:
        incident.raw_logs = payload.raw_logs

    existing_iocs = json.loads(incident.parsed_iocs_json or "[]")
    new_iocs = payload.parsed_analysis.iocs_detected
    seen = {f"{i.get('type')}:{i.get('value')}" for i in existing_iocs}
    for i in new_iocs:
        key = f"{i.get('type')}:{i.get('value')}"
        if key not in seen:
            existing_iocs.append(i)
            seen.add(key)
    incident.parsed_iocs_json = json.dumps(existing_iocs)

    await db.commit()
    await db.refresh(incident)

    await record_audit(
        db=db,
        action="INCIDENT_ATTACH_LOGS",
        resource_type="incident",
        resource_id=incident.id,
        user=current_user,
        details={"appended_chars": len(payload.raw_logs), "total_iocs": len(existing_iocs)},
        request=request
    )

    return incident.to_dict()

