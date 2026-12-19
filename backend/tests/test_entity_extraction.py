"""Entity extraction: accuracy on the labelled samples, tricky formats, automatic storage and who may read it."""
import io
import time
import uuid
import zipfile

import pytest
from fpdf import FPDF
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from backend.app.database import AsyncSessionLocal
from backend.app.main import app
from backend.app.models.case_entity import CaseEntity
from backend.app.models.user import User
from backend.app.services import entity_service
from backend.app.services.entity_extractor import extract_entities
from backend.scripts.evaluate_extractor import evaluate

REQUIRED = 0.85


# --- Accuracy ---

def test_accuracy_on_labelled_samples():
    result = evaluate()
    assert result["samples"] == 20
    assert all(s["correct"] >= 10 for s in result["types"].values())
    for name, scores in [*result["types"].items(), ("overall", result["overall"])]:
        assert scores["f1"] >= REQUIRED and scores["accuracy"] >= REQUIRED, (name, scores, result["failures"])


@pytest.mark.parametrize("text,phones", [
    ("+91 98765 43210, 91-98765-43210, 098765 43210, 9876543210", ["9876543210"]),
    ("call 98765 43210 5000 rupees", ["9876543210"]),
    ("9876543210,9123456789 / 8123456789", ["9876543210", "9123456789", "8123456789"]),
    ("९८७६५४३२१० ౯౧౨౩౪౫౬౭౮౯", ["9876543210", "9123456789"]),
    ("నంబర్ 9876543210కి \u202a+91\u00a098765\u201143211\u202c", ["9876543210", "9876543211"]),
    ("KYC fraud\n+91-9848012345\nold\r\n98480 12346\ntotal 500\n9848012347\nref+\n9848012348", ["9848012345", "9848012346", "9848012347", "9848012348"]),
    ("OTP 482913, Rs. 9876543210, 9,876,543,210 and 98XXXXXX10", []),
    ("0866-2345678, 08672-223344, +1 9876543210, +44 7911 123456", []),
    ("a/c no 9876543210, order ID: 9876543210, OD9876543210, UTR 987654321098", []),
    ("6521 3456 7890, 9187 6543 2109, 6522 1234 5678 9012, lat 78.48670000, 98.50 2000.75", []),
    ("18-11-2026 22:41:07 2026-11-18", []),
])
def test_phones(text, phones):
    assert extract_entities(text) == {"phones": phones, "upi_ids": [], "urls": []}


@pytest.mark.parametrize("text,upi_ids", [
    ("Pay RAVI.K-1@OkAxis or ravi.k-1@okaxis", ["ravi.k-1@okaxis"]),
    ("sent to a.b@ybl.Then he left", ["a.b@ybl"]), ("9876543210@ybl", ["9876543210@ybl"]),
    ("UPI ID: shop@newbank", ["shop@newbank"]), ("upi://pay?pa=shop%40ybl&pn=X", ["shop@ybl"]),
    ("a.b@gmail.com x@axisbank.com y@sbi.co.in ravi@gmail root@server available @ paytm", []),
])
def test_upi_ids(text, upi_ids):
    assert extract_entities(text) == {"phones": [], "upi_ids": upi_ids, "urls": []}


@pytest.mark.parametrize("text,urls", [
    ("hxxps://WWW.Bad[.]Site[.]com:443/Pay/ bad(.)site[dot]com/Pay", ["bad.site.com/Pay"]),
    ("(see https://en.wikipedia.org/wiki/A_(b)).", ["en.wikipedia.org/wiki/A_(b)"]),
    ("http://sbi.co.in@evil.top/x", ["evil.top/x"]), ("http://10.0.0.5:8080/a?b=c", ["10.0.0.5:8080/a?b=c"]),
    ("bit.ly/AbC, t.me/x and irctc.co.in.", ["bit.ly/AbC", "t.me/x", "irctc.co.in"]),
    ("invoice.pdf setup.zip com.example.app Mr.Ravi tonight.Call 2.5 http:// http://[::1 http://a:b", []),
])
def test_urls(text, urls):
    assert extract_entities(text) == {"phones": [], "upi_ids": [], "urls": urls}


@pytest.mark.parametrize("text", ["", None, "   ", "\x00\ud800", "@", "@@@..//::", "%40" * 50, 12345])
def test_odd_input_gives_nothing(text):
    assert extract_entities(text) == {"phones": [], "upi_ids": [], "urls": []}


@pytest.mark.parametrize("unit", ["a", "9", "98 ", "a.", "a-", "@", "a@a.", "http://", "h[.]"])
def test_time_grows_linearly(unit):
    for text in (unit * (200_000 // len(unit)), "http://x.com/" + ")" * 200_000):
        started = time.perf_counter()
        extract_entities(text)
        assert time.perf_counter() - started < 5


# --- API ---

@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app, raise_app_exceptions=False), base_url="http://test") as c:
        yield c


async def login(client, role):
    response = await client.post("/api/auth/demo-login", json={"role": role})
    assert response.status_code == 200, response.text
    client.cookies.clear()
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
async def investigator(client):
    return await login(client, "cyber_defense")


async def new_case(client, headers, **fields):
    response = await client.post("/api/cases", headers=headers, json={
        "title": "Entity test", "description": "Nothing to find here.", **fields})
    assert response.status_code == 201, response.text
    return response.json()["case"]["id"]


async def entities(client, headers, case_id):
    response = await client.get(f"/api/cases/{case_id}/entities", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_stored_when_a_case_is_created(client, investigator):
    case_id = await new_case(
        client, investigator, description="Call from +91 98480-12345, paid to fraud.x@ybl via hxxp://pay-x[.]top/a",
        primary_suspect="9848012345", suspect_identifiers={"vpas": ["second@somebank"], "phones": [7012345678], "x": {"y": None}})
    result = await entities(client, investigator, case_id)
    assert set(result["phones"]) == {"9848012345", "7012345678"}
    assert set(result["upi_ids"]) == {"fraud.x@ybl", "second@somebank"}
    assert result["urls"] == ["pay-x.top/a"]
    assert result["total"] == 5 == len(result["entities"])
    assert {s["type"] for e in result["entities"] for s in e["sources"]} == {"case"}
    by_number = await entities(client, investigator, result["case_number"])
    assert by_number == result


async def test_stored_for_cases_made_by_other_portals(client):
    forensics = await login(client, "digital_forensics")
    ids = []
    for _ in range(2):      # twice in one minute used to give a duplicate case number
        response = await client.post("/api/forensics/cases", headers=forensics, data={
            "title": "Seized phone", "description": "Suspect uses 9988776655"})
        assert response.status_code == 200, response.text
        ids.append(response.json()["id"])
    for case_id in ids:
        assert (await entities(client, forensics, case_id))["phones"] == ["9988776655"]


def docx(text, link):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as z:
        z.writestr("word/document.xml", f'<w:document xmlns:w="http://schemas.example.com/w"><w:p><w:r><w:t>{text[:8]}</w:t></w:r><w:r><w:t>{text[8:]}</w:t></w:r></w:p></w:document>')
        z.writestr("word/_rels/document.xml.rels", f'<Relationships><Relationship Target="{link}" TargetMode="External"/></Relationships>')
    return buffer.getvalue()


def xlsx(text, number):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as z:
        z.writestr("xl/sharedStrings.xml", f"<sst><si><t>{text}</t></si></sst>")
        z.writestr("xl/worksheets/sheet1.xml", f"<worksheet><row><c><v>{number}</v></c><c><v>42</v></c></row></worksheet>")
    return buffer.getvalue()


def pdf(text):
    document = FPDF()
    document.add_page()
    document.set_font("helvetica", size=12)
    document.cell(text=text)
    return bytes(document.output())


EML = (b"From: Help <care@mail-x.top>\r\nMessage-ID: <1@mx.google.com>\r\nContent-Type: text/html; charset=utf-8\r\n"
       b"Content-Transfer-Encoding: base64\r\n\r\n"
       b"PGEgaHJlZj0iaHR0cDovL2V2aWwtbGluay50b3AvYSI+Q2xpY2s8L2E+IDk4NzY1NDMyMTA=\r\n")  # <a href="http://evil-link.top/a">Click</a> 9876543210


@pytest.mark.parametrize("name,data,expected", [
    ("chat.txt", "నా నంబర్ 9876543210, ravi@ybl".encode(), ["9876543210", "ravi@ybl"]),
    ("chat16.txt", "call 9876543210".encode("utf-16"), ["9876543210"]),
    ("bank.csv", b"date,payee\n2026-11-18,fraud@ibl\n", ["fraud@ibl"]),
    ("mail.eml", EML, ["9876543210", "evil-link.top/a"]),
    ("note.docx", docx("98765 43210 called", "https://bad-doc.top/x"), ["9876543210", "bad-doc.top/x"]),
    ("list.xlsx", xlsx("pay ravi@ybl", 9876543210), ["9876543210", "ravi@ybl"]),
    ("statement.pdf", pdf("Paid ravi@ybl, call 98765 43210"), ["9876543210", "ravi@ybl"]),
    ("photo.png", b"\x89PNG 9876543210", []), ("broken.pdf", b"%PDF-1.4 9876543210", []), ("broken.docx", b"PK\x03\x04 nope", []),
])
async def test_stored_when_a_file_is_uploaded(client, investigator, name, data, expected):
    case_id = await new_case(client, investigator)
    response = await client.post(f"/api/cases/{case_id}/files", headers=investigator, files={"files": (name, data)})
    assert response.status_code == 201, response.text
    result = await entities(client, investigator, case_id)
    assert result["phones"] + result["upi_ids"] + result["urls"] == expected
    for entity in result["entities"]:
        assert [(s["type"], s["name"]) for s in entity["sources"]] == [("case_file", name)]


async def test_one_entity_from_two_sources_is_merged(client, investigator):
    case_id = await new_case(client, investigator, description="Suspect: 98765 43210")
    await client.post(f"/api/cases/{case_id}/files", headers=investigator, files={"files": ("a.txt", b"+919876543210")})
    result = await entities(client, investigator, case_id)
    assert result["total"] == 1 and [s["type"] for s in result["entities"][0]["sources"]] == ["case", "case_file"]


async def test_stored_for_forensic_evidence(client):
    forensics = await login(client, "digital_forensics")
    case = await client.post("/api/forensics/cases", headers=forensics, data={"title": "Evidence case"})
    case_id = case.json()["id"]
    response = await client.post("/api/forensics/evidence/upload", headers=forensics, data={"case_id": case_id},
                                 files={"file": ("export.txt", b"upi collect from mule77@ibl")})
    assert response.status_code == 200, response.text
    result = await entities(client, forensics, case_id)
    assert result["upi_ids"] == ["mule77@ibl"] and result["entities"][0]["sources"][0]["type"] == "evidence"


async def test_stored_for_evidence_from_a_citizen(client, investigator):
    complaint = await client.post("/api/complaints", json={
        "victim_name": "Test Victim", "contact_email": "v@example.com", "contact_phone": "9000000001",
        "incident_type": "UPI Payment Fraud", "description": "Paid a fraudster, his number is 9111122223", "suspect_vpa": "cheat@ybl"})
    assert complaint.status_code in (200, 201), complaint.text
    body = complaint.json()
    reference = body.get("reference_id") or body["complaint"]["reference_id"]
    promoted = await client.post(f"/api/complaints/{reference}/promote", headers=investigator, json={})
    assert promoted.status_code in (200, 201), promoted.text
    # A name with folders must not write outside the complaint's own folder
    upload = await client.post(f"/api/complaints/{reference}/evidence", headers=await login(client, "citizen_9000000001"), files={"file": ("../../../x/chat.txt", b"see hxxp://cheat-site[.]top")})
    assert upload.status_code == 200, upload.text
    assert upload.json()["filename"] == "CITIZEN_chat.txt"
    async with AsyncSessionLocal() as db:
        from backend.app.models.complaint import CitizenComplaint
        case_id = (await db.execute(select(CitizenComplaint.assigned_case_id).where(CitizenComplaint.reference_id == reference))).scalar_one()
    result = await entities(client, investigator, case_id)
    assert (result["phones"], result["upi_ids"], result["urls"]) == (["9111122223"], ["cheat@ybl"], ["cheat-site.top"])


async def test_message_saved_by_a_citizen(client, investigator):
    citizen = await login(client, "public_safety")
    response = await client.post("/api/safety/scan", headers=citizen, json={
        "message_text": "Your KYC expired, pay at http://kyc-now.top/a or call 9876501234", "source_channel": "sms", "save_to_cases": True})
    assert response.status_code == 200, response.text
    async with AsyncSessionLocal() as db:
        row = (await db.execute(select(CaseEntity).where(CaseEntity.value == "9876501234").order_by(CaseEntity.created_at.desc()))).scalars().first()
    assert row.source_type == "message"
    assert "kyc-now.top/a" in (await entities(client, investigator, row.case_id))["urls"]


async def test_failed_extraction_never_blocks_a_case_or_upload(client, investigator, monkeypatch, caplog):
    def explode(text):
        raise RuntimeError("secret 9876543210")
    monkeypatch.setattr(entity_service, "extract_entities", explode)
    case_id = await new_case(client, investigator, description="call 9876543210")
    response = await client.post(f"/api/cases/{case_id}/files", headers=investigator, files={"files": ("a.txt", b"9876543210")})
    assert response.status_code == 201
    assert (await entities(client, investigator, case_id))["total"] == 0
    assert "9876543210" not in caplog.text


async def test_only_investigators_and_admin_may_read(client, investigator):
    case_id = await new_case(client, investigator, description="call 9876543210")
    url = f"/api/cases/{case_id}/entities"
    assert (await client.get(url)).status_code == 401
    response = await client.get(url, headers=await login(client, "public_safety"))
    assert response.status_code == 403 and "9876543210" not in response.text
    for role in ("investigator", "cyber_defense", "digital_forensics", "steganography_analyst", "supervisor"):
        assert (await client.get(url, headers=await login(client, role))).status_code == 200

    # There is no demo login for these two roles, so change the role of a throwaway user
    from backend.app.core.security import create_access_token
    async with AsyncSessionLocal() as db:
        user = User(email=f"{uuid.uuid4().hex}@example.com", hashed_password="x", full_name="Role Test", role="citizen")
        db.add(user)
        await db.commit()
        for role, status in (("citizen", 403), ("admin", 200)):
            user.role = role
            await db.commit()
            headers = {"Authorization": f"Bearer {create_access_token({'sub': user.id})}"}
            assert (await client.get(url, headers=headers)).status_code == status
        await db.delete(user)
        await db.commit()


async def test_bad_input_gets_a_4xx(client, investigator):
    for missing in ("no-such-case", "%00", "' OR 1=1 --"):
        assert (await client.get(f"/api/cases/{missing}/entities", headers=investigator)).status_code == 404
    upload = {"files": ("a.txt", b"9876543210")}
    assert (await client.post("/api/cases/no-such-case/files", headers=investigator, files=upload)).status_code == 404
    case_id = await new_case(client, investigator)
    assert (await client.post(f"/api/cases/{case_id}/files", headers=investigator, files={"files": ("a.txt", b"")})).status_code == 400
    for fields in ({"title": " ", "description": "x"}, {"title": "x", "description": ""}, {"title": "x" * 301, "description": "x"},
                   {"title": "x", "description": "x" * 20001}, {"title": "x"}, {"title": 5, "description": ["x"]}):
        assert (await client.post("/api/cases", headers=investigator, json=fields)).status_code == 422, fields
