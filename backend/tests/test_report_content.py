"""Case reports contain what is recorded for the case and nothing else, on screen and in the PDF."""
import json

import pytest
from sqlalchemy import select

from backend.app.database import AsyncSessionLocal
from backend.app.models.case import Case
from backend.app.models.forensics import EvidenceItem
from backend.tests.test_r2_demo_flow import client, login, new_case, pdf_text  # noqa: F401 (client is a fixture)

# From the old report templates, and from the stage, AI plan and reconnaissance data they copied
INVENTED = [
    "Coercive Impersonation", "Typosquatting", "target financial endpoints", "Financial Account Holder", "Internal SOC Perimeter Detection",
    "Seized Evidence Cryptographic Integrity Verification", "SOC-SOP-2026-04", "IT Act", "1930 Helpline", "Tier-3", "ISO/IEC 27037", "MITRE",
    "write-blocking", "Dual-hash", "Passive DNS", "TLS/SSL Certificate Inspector", "Steganography Engine", "Consumer payment credentials",
    "Unidentified actor", "syndicate", "bulletproof", "transient redirection", "AI SOC Engine", "Corporate Impersonation", "8.4 / 10",
    "lateral traversal", "C2 IPs", "C2 routing", "Revoke active session", "NPCI", "DMARC", "KYC", "substantiate", "cryptographic custody", "Vikram Rathore",
    "judicial", "simulated indicators", "Perimeter containment", "Proactive SOC Telemetry", "Individual Citizen", "mule", "chain of custody",
    "immutable storage", "Controlled TCP Port Scanning", "Attack Path Graph", "forged UPI", "cryptocurrency", "WhatsApp", "letters rogatory",
    "payment aggregator", "perimeter firewall", "digital trail", "Section 66D", "National Cyber Crime Threat Exchange", "multi-factor",
    "hereby declare", "DIGITALLY SEALED", "Approved for", "statutory", "Verified Authentic", "Hardware Read-Only", "standard template",
    "194.26.29.112", "198.51.100.24", "secure-apex-login.com", "quickrefunder99", "Nginx", "OpenSSH", "NameCheap", "Axis Bank", "apex-support",
    "e-KYC_Update_Mandate", "2026-10-26",
]


def squash(text):
    return "".join(text.split()).lower()


def invented_in(text):
    return [phrase for phrase in INVENTED if squash(phrase) in squash(text)]


async def all_report_text(client, case_id, report):
    """The same report as returned on creation, in the report list, in the case (which the page shows) and as a PDF."""
    listed = (await client.get(f"/api/cases/{case_id}/reports")).json()["reports"][0]
    in_case = (await client.get(f"/api/cases/{case_id}")).json()["reports"][0]
    assert listed == in_case and listed["report_id"] == report["report_id"]
    pdf = await client.get(f"/api/cases/{case_id}/reports/{report['report_id']}/pdf")
    assert pdf.status_code == 200
    return json.dumps(report, ensure_ascii=False), json.dumps(listed, ensure_ascii=False), pdf_text(pdf.content)


@pytest.mark.parametrize("format, total", [("13_section", 13), ("15_section", 15)])
async def test_empty_case_report_invents_nothing(client, format, total):  # noqa: F811
    await login(client)
    case = await new_case(client, "Empty case", "Nothing known yet.")
    # These fill the case with the app's own sample data, which must not reach a report
    assert (await client.get(f"/api/cases/{case['id']}/investigation-process")).status_code == 200
    assert (await client.post(f"/api/cases/{case['id']}/ai-plan")).status_code == 200
    for command in ("whois", "dns", "port scan"):
        assert (await client.post(f"/api/cases/{case['id']}/recon", json={"target": "a.example", "command": command})).status_code == 200

    report = (await client.post(f"/api/cases/{case['id']}/report", json={"format": format})).json()
    assert len(report["sections"]) == total
    for text in await all_report_text(client, case["id"], report):
        assert invented_in(text) == []
        assert squash("No data recorded") in squash(text)

    content = {s["title"].split(". ", 1)[1]: s["content"] for s in report["sections"]}
    empty = {
        "13_section": ["Scope and Authorization", "Investigation Methodology", "Tools and Techniques Used", "Technical Findings",
                       "AI-Assisted Analysis", "Response and Recommendations", "Conclusion"],
        "15_section": ["Objectives and Scope", "Evidence Received", "Investigation Methodology", "Investigation Findings",
                       "Evidence and Indicator Analysis", "Attack Path and Technical Analysis", "Contradictions and Limitations",
                       "Conclusion", "Recommendations"],
    }[format]
    assert {title: content[title] for title in empty} == dict.fromkeys(empty, "No data recorded")


@pytest.mark.parametrize("format", ["13_section", "15_section"])
async def test_report_shows_what_was_recorded(client, format):  # noqa: F811
    await login(client)
    case = await new_case(client, "Recorded case", "Caller used 9876501234.")
    url = f"/api/cases/{case['id']}"
    finding = {"title": "Number is a SIM box", "evidence_reference": "chat.txt", "details": "Seen in the call log", "severity": "high"}
    assert (await client.post(f"{url}/findings", json=finding)).status_code == 200
    assert (await client.post(f"{url}/containment/simulate", json={"action_type": "block_ip", "target": "203.0.113.9"})).status_code == 200
    assert (await client.patch(f"{url}/checklist/task-1", json={"status": "Completed", "notes": "Read it twice"})).status_code == 200
    async with AsyncSessionLocal() as db:
        stored = (await db.execute(select(Case).where(Case.id == case["id"]))).scalar_one()
        db.add(EvidenceItem(case_id=stored.id, filename="phone.img", file_path="x", file_hash_sha256="ab" * 32, uploaded_by_id=stored.created_by_id))
        await db.commit()

    report = (await client.post(f"{url}/report", json={"format": format})).json()
    for text in await all_report_text(client, case["id"], report):
        for recorded in ("Number is a SIM box", "Seen in the call log", "203.0.113.9", "not applied to a real system",
                         "9876501234", "phone.img", "ab" * 32, "Read it twice", "1 of 12 tasks completed"):
            assert squash(recorded) in squash(text), recorded
        # Names and notes that are only defaults
        for default in ("Elena Vance", "Seized Target Device", "Automated quarantine"):
            assert squash(default) not in squash(text), default

    # A review reaches the last section
    await client.post(f"{url}/report/submit-review", json={"report_id": report["report_id"]})
    await login(client, "supervisor")
    review = await client.post(f"{url}/report/{report['report_id']}/supervisor-review", json={"decision": "returned", "supervisor_notes": "Add the CDR"})
    assert review.status_code == 200
    last = (await client.get(f"{url}/reports")).json()["reports"][0]["sections"][-1]["content"]
    assert (last["review_status"], last["supervisor_notes"]) == ("Returned with Revision Requests", "Add the CDR")


async def test_reports_saved_by_earlier_versions_hide_their_invented_text(client):  # noqa: F811
    await login(client)
    case = await new_case(client, "Old report", "Nothing known yet.")
    old = {"report_id": "DOSSIER-OLD", "version": "v2.1", "format": "15_section", "generated_at": "2026-11-01T10:00:00+00:00", "review_status": "Approved",
           "supervisory_review": {"reviewer_name": "Lead Supervisor Inspector Vikram Rathore", "notes": "Reviewed against statutory evidence standards."},
           "sections": [{"section_number": 1, "title": "1. Executive Summary", "content": {"primary_outcome": "Substantiated organized fraud syndicate"}}]}
    async with AsyncSessionLocal() as db:
        (await db.execute(select(Case).where(Case.id == case["id"]))).scalar_one().reports = json.dumps([old])
        await db.commit()
    listed = (await client.get(f"/api/cases/{case['id']}/reports")).json()["reports"][0]
    for text in await all_report_text(client, case["id"], listed):
        assert invented_in(text) == []
        assert squash("Generate a new report") in squash(text)
    assert listed["review_status"] == "Draft"
