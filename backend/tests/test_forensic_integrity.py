"""Evidence hash checks use the stored file, and forensic reports and citizen updates contain only what was recorded."""
import json
from pathlib import Path

import pytest
from sqlalchemy import select

from backend.app.config import settings
from backend.app.database import AsyncSessionLocal
from backend.app.models.case import Case
from backend.app.models.case_file import CaseFile
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.forensics import EvidenceItem, ForensicInvestigation
from backend.app.services import demo_complaint
from backend.app.services.evidence_integrity import check_stored_file
from backend.tests.test_r2_demo_flow import client, login, new_case, pdf_text  # noqa: F401 (client is a fixture)

INVENTED = [
    "reasonable doubt", "proven", "65B", "79A", "Elena Vance", "FOR-2026-092", "CMP-2026-REF", "100%", "sealed", "statutory", "judicial",
    "court admissible", "hereby declare", "signature", "certified", "write-block", "Westfeld", "GhostCollector", "Ramesh Sharma",
    "quickrefunder99", "syndicate", "match origin intake digests", "confirms artifact", "Encrypted digital vault", "DEU-01", "Vault A-1", "Lab 04",
]


def squash(text):
    return "".join(text.split()).lower()


def invented_in(text):
    return [phrase for phrase in INVENTED if squash(phrase) in squash(text)]


async def new_investigation(client, **fields):  # noqa: F811
    response = await client.post("/api/forensics/investigations/create", json={"title": "Phone examination", **fields})
    assert response.status_code == 200, response.text
    return response.json()


async def upload(client, case_id, name="photo.txt", content=b"original bytes"):  # noqa: F811
    response = await client.post("/api/forensics/evidence/upload", data={"case_id": case_id}, files={"file": (name, content)})
    assert response.status_code == 200, response.text
    return response.json()


def stored_file(evidence):
    return next(Path(settings.UPLOAD_DIR).glob(f"{evidence['id']}_*"))


def alter(path, change):
    if change == "modified":
        path.write_bytes(b"modified bytes")
    elif change == "missing":
        path.unlink()


CHANGES = [
    ("unchanged", True, "INTEGRITY_MATCH", "matched", "VERIFIED_AUTHENTIC"),
    ("modified", False, "INTEGRITY_MISMATCH", "failed", "TAMPER_DETECTED"),
    ("missing", False, "FILE_MISSING", "failed", "FILE_MISSING"),
]


@pytest.mark.parametrize("change, passes, result, custody, _status", CHANGES)
async def test_forensic_evidence_check(client, change, passes, result, custody, _status):  # noqa: F811
    await login(client, "digital_forensics")
    inv = await new_investigation(client)
    evidence = await upload(client, inv["case_id"])
    alter(stored_file(evidence), change)

    # A hash sent by the caller changes nothing: the old check compared it with the recorded one
    body = {"evidence_id": evidence["id"], "comparison_hash": evidence["file_hash_sha256"]}
    check = (await client.post("/api/forensics/evidence/verify-integrity", json=body)).json()
    assert (check["is_match"], check["result"]) == (passes, result)
    second = (await client.post(f"/api/forensics/evidence/{evidence['id']}/verify-hash")).json()
    assert second["integrity_verified"] is passes
    if change == "missing":
        assert check["explanation"] == second["detail"] == "File missing"
        assert check["calculated_hash"] is second["computed_sha256"] is None

    chain = (await client.get(f"/api/forensics/evidence/{evidence['id']}/chain-of-custody")).json()
    assert [c["integrity_check"] for c in chain] == ["not_checked", custody, custody]
    report = (await client.get(f"/api/forensics/reports/{inv['case_id']}")).json()
    assert report["integrity_verification_passed"] is passes

    text = pdf_text((await client.get(f"/api/forensics/investigations/{inv['id']}/report/pdf")).content)
    expected = {"unchanged": "photo.txt: MATCHED", "modified": "photo.txt: FAILED: hash does not match", "missing": "photo.txt: FAILED: File missing"}[change]
    assert squash(expected) in squash(text)
    assert ("MATCHED" in text) is passes


@pytest.mark.parametrize("change, passes, _result, _custody, status", CHANGES)
async def test_case_file_check(client, change, passes, _result, _custody, status):  # noqa: F811
    await login(client)
    case = await new_case(client, "Case file check", "Nothing known yet.")
    added = await client.post(f"/api/cases/{case['id']}/files", files={"files": ("chat.txt", b"original bytes")})
    file_id = added.json()["files"][0]["id"]
    async with AsyncSessionLocal() as db:
        path = Path((await db.get(CaseFile, file_id)).file_path)
    alter(path, change)
    url = f"/api/cases/{case['id']}/files/{file_id}"
    check = await client.post(f"{url}/verify")
    assert check.status_code == 200
    assert (check.json()["verified"], check.json()["status"], check.json()["simulated"]) == (passes, status, False)
    if change == "missing":
        assert check.json()["detail"] == "File missing"

    # The tamper test is marked as a test, and cannot hide a real failure
    await client.post(f"{url}/test-tamper")
    test = (await client.post(f"{url}/verify")).json()
    assert (test["verified"], test["simulated"]) == (False, passes)


async def test_manual_custody_entry_cannot_claim_a_hash_check(client):  # noqa: F811
    await login(client, "digital_forensics")
    inv = await new_investigation(client)
    evidence = await upload(client, inv["case_id"])
    entry = {"action": "Stored file hash check", "performed_by_name": "Someone Else", "hash_verified": True, "before_hash": "ab", "after_hash": "ab",
             "transferee_name": "Lab A", "dest_location": "Shelf 3"}
    saved = (await client.post(f"/api/forensics/evidence/{evidence['id']}/chain-of-custody", json=entry)).json()
    assert (saved["integrity_check"], saved["hash_verified"]) == ("not_checked", False)
    assert (saved["transferee_name"], saved["dest_location"]) == ("Lab A", "Shelf 3")
    assert saved["performed_by_name"] != "Someone Else"


async def test_empty_investigation_report_invents_nothing(client):  # noqa: F811
    await login(client, "digital_forensics")
    inv = await new_investigation(client)
    data = (await client.get(f"/api/forensics/investigations/{inv['id']}/report-data")).json()
    assert data["case_number"] == inv["case_number"]
    for name in ("objectives", "checklist", "evidence", "examinations", "timeline", "hypotheses", "chain_of_custody"):
        assert data[name] == [], name
    assert data["findings"] == {}
    entered = {"Case number": inv["case_number"], "Title": "Phone examination", "Priority": "high", "Status": "Open",
               "Assigned investigator": data["generated_by"]}
    assert {name: value for name, value in data["details"].items() if value} == entered

    # The demo account has the name that used to be printed for everyone
    async with AsyncSessionLocal() as db:
        (await db.get(ForensicInvestigation, inv["id"])).investigator_name = None
        await db.commit()
    text = pdf_text((await client.get(f"/api/forensics/investigations/{inv['id']}/report/pdf")).content)
    assert squash(inv["case_number"]) in squash(text)
    text = text.replace("".join(f"by {data['generated_by']}".split()), "")
    assert invented_in(text) == []
    assert squash("Assigned investigator: No data recorded") in squash(text)
    # Allegation, plan, evidence, integrity, examinations, timeline, hypotheses, findings and custody
    assert squash(text).count("nodatarecorded") >= 9
    assert "MATCHED" not in text


async def test_report_shows_the_saved_records(client):  # noqa: F811
    await login(client, "digital_forensics")
    inv = await new_investigation(client, allegation="Phone was used to send threats")
    await upload(client, inv["case_id"], "call-log.txt")
    url = f"/api/forensics/investigations/{inv['id']}"
    stages = {
        2: {"checklist": [{"id": "1", "task": "Read the call log", "status": "completed"}]},
        5: {"examinations": [{"tool": "Text viewer", "findings": "Three calls on 4 May"}]},
        6: {"timeline": [{"time": "2026-05-04 10:00", "source": "Call log", "event": "First call"}]},
        7: {"hypotheses": [{"hypothesis": "The owner made the calls", "verdict": "Open"}]},
        8: {"established_facts": ["The SIM was active"]},
    }
    for number, data in stages.items():
        assert (await client.post(f"{url}/stage/{number}", json={"stage_num": number, "stage_data": data})).status_code == 200
    # The portal's own stage numbers differ from the stored ones: these saves must not erase records
    for number, data in ((6, {"hypotheses": []}), (7, {}), (8, {})):
        await client.post(f"{url}/stage/{number}", json={"stage_num": number, "stage_data": data})

    text = squash(pdf_text((await client.get(f"{url}/report/pdf")).content))
    for recorded in ("Phone was used to send threats", "Read the call log", "Three calls on 4 May", "First call",
                     "The owner made the calls", "The SIM was active", "call-log.txt", "hash not checked"):
        assert squash(recorded) in text, recorded

    # The same report by case ID and by case number
    for key in (inv["case_id"], inv["case_number"]):
        assert squash("The SIM was active") in squash(pdf_text((await client.get(f"/api/forensics/reports/{key}/pdf")).content))


async def test_investigation_from_a_complaint_starts_without_a_plan(client):  # noqa: F811
    sent = await client.post("/api/complaints", json={
        "incident_type": "Digital Evidence Tampering", "victim_name": "Kavita Rao",
        "description": "Forged document. Please check the image manipulation, metadata and EXIF geotag."})
    case_id = sent.json()["complaint"]["assigned_case_id"]
    async with AsyncSessionLocal() as db:
        inv = (await db.execute(select(ForensicInvestigation).where(ForensicInvestigation.case_id == case_id))).scalar_one()
        assert json.loads(inv.stage_2_plan_json) == {}
        assert json.loads(inv.stage_1_intake_json)["incident_date"] is None


async def test_demo_evidence_has_real_labelled_files(client):  # noqa: F811
    await login(client, "digital_forensics")
    items = [e for e in (await client.get("/api/forensics/evidence")).json() if e["is_demo"]]
    assert sorted(e["filename"] for e in items) == ["[DEMO DATA] fake_offer_letter.png", "[DEMO DATA] payment_qr_receipt.png"]
    for item in items:
        check = (await client.post("/api/forensics/evidence/verify-integrity", json={"evidence_id": item["id"]})).json()
        assert (check["is_match"], check["result"]) == (True, "INTEGRITY_MATCH")


async def test_demo_complaint_is_labelled(client):  # noqa: F811
    await login(client, "citizen_aarav")        # the conversation is only for the owner and staff
    tracking = (await client.get("/api/complaints/CMP-2026-4491/tracking")).json()
    seeded = [u for u in tracking["status_updates"] if u["timestamp"].startswith("2026-10-2")]
    assert len(seeded) == 3 and all(u["title"].startswith("[DEMO DATA] ") for u in seeded)
    claims = [m["message"] for m in tracking["public_messages"] if "freezing request" in m["message"] or "Axis Bank" in m["message"]]
    assert len(claims) == 2 and all(m.startswith("[DEMO DATA] ") for m in claims)


async def test_old_demo_records_are_upgraded_once(client):  # noqa: F811
    """Puts the records back as earlier versions seeded them. Nothing is committed."""
    async with AsyncSessionLocal() as db:
        complaint = (await db.execute(select(CitizenComplaint).where(CitizenComplaint.reference_id == demo_complaint.REFERENCE))).scalar_one()
        real = {"timestamp": "2026-12-01T09:00:00Z", "title": "A real update", "message": "Real"}
        complaint.citizen_notifications = json.dumps(demo_complaint.UPDATES + [real])
        item = (await db.execute(select(EvidenceItem).where(EvidenceItem.filename == "[DEMO DATA] fake_offer_letter.png"))).scalar_one()
        item.filename, item.file_hash_sha256 = "fake_offer_letter.png", demo_complaint.OLD_HASHES["fake_offer_letter.png"]
        await db.flush()

        assert await demo_complaint.upgrade_demo_complaint(db) == 4
        await db.flush()
        titles = [u["title"] for u in json.loads(complaint.citizen_notifications)]
        assert titles == ["[DEMO DATA] " + u["title"] for u in demo_complaint.UPDATES] + ["A real update"]
        assert check_stored_file(item.file_path, item.file_hash_sha256)["passed"]

        # A hash that no longer matches is left alone: the upgrade must not hide tampering
        item.file_hash_sha256 = "0" * 64
        await db.flush()
        assert await demo_complaint.upgrade_demo_complaint(db) == 0
        assert not check_stored_file(item.file_path, item.file_hash_sha256)["passed"]
        await db.rollback()


async def test_citizen_sees_only_recorded_updates(client):  # noqa: F811
    sent = await client.post("/api/complaints", json={
        "incident_type": "UPI Payment Fraud", "victim_name": "Asha Rao", "financial_loss_amount": 500, "description": "I paid a fake seller by UPI."})
    reference = sent.json()["reference_id"]
    url = f"/api/complaints/{reference}/tracking"
    before = (await client.get(url)).json()
    assert "next_expected_step" not in before
    recorded = sent.json()["complaint"]["citizen_notifications"]
    assert [u["title"] for u in before["status_updates"]] == [n["title"] for n in recorded]

    async with AsyncSessionLocal() as db:
        case = (await db.execute(select(Case).where(Case.complaint_reference_id == reference))).scalar_one()
    await login(client)
    changed = await client.patch(f"/api/cases/{case.id}/status", json={"status": "Investigation in Progress", "reason": "SECRET lead on the suspect"})
    assert changed.status_code == 200, changed.text
    client.headers.pop("Authorization")
    after = (await client.get(url)).json()
    assert after["citizen_status"] == "Investigation in Progress"
    assert len(after["status_updates"]) == len(before["status_updates"]) + 1
    assert after["status_updates"][-1]["title"] == "Investigation in Progress"
    for phrase in ("SECRET", "lien", "freez", "repository", "Technical analysis of server"):
        assert phrase.lower() not in json.dumps(after).lower(), phrase


async def test_marking_a_stage_complete(client):  # noqa: F811
    """The same request as the Mark Stage Completed button."""
    await login(client)
    case = await new_case(client, "Stage case", "Nothing known yet.")
    page = (Path(__file__).parents[2] / "frontend/src/components/defense/InvestigationProcess.tsx").read_text(encoding="utf-8")
    assert "/investigation-process/stage_${stageId}`" in page
    response = await client.patch(f"/api/cases/{case['id']}/investigation-process/stage_4", json={"status": "completed"})
    assert response.status_code == 200
    assert (response.json()["stage_key"], response.json()["stage"]["status"]) == ("stage_4", "completed")
    stages = (await client.get(f"/api/cases/{case['id']}")).json()["investigation_process_stages"]
    assert list(stages) == ["stage_4"]      # the sample content of the other stages is not saved with it
    assert stages["stage_4"]["last_updated_by"]
