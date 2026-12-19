"""The R2 demo from start to finish, the content of the case report PDF, and the linked demo cases."""
import hashlib
import io
import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from pypdf import PdfReader

from backend.app.main import app
from backend.app.services.pdf_service import PDFReportGenerator

SECTIONS = ["A. Case details", "B. Evidence and SHA-256 hashes", "C. Extracted entities", "D. Cross-case links"]


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app, raise_app_exceptions=False), base_url="http://test") as c:
        yield c


async def login(client, role="cyber_defense"):
    response = await client.post("/api/auth/demo-login", json={"role": role})
    assert response.status_code == 200, response.text
    client.cookies.clear()
    client.headers["Authorization"] = f"Bearer {response.json()['access_token']}"


async def new_case(client, title, description):
    response = await client.post("/api/cases", json={"title": title, "description": description})
    assert response.status_code == 201, response.text
    return response.json()["case"]


def pdf_text(content):
    """The text without line breaks or spaces, because long values are wrapped."""
    assert content.startswith(b"%PDF-") and content.rstrip().endswith(b"%%EOF")
    reader = PdfReader(io.BytesIO(content), strict=True)
    return "".join("".join(page.extract_text().split()) for page in reader.pages)


def section(text, number):
    """One of the sections A to D. Section D ends where the generated report starts."""
    marks = ["".join(s.split()) for s in SECTIONS] + ["Reportsections"]
    start = text.index(marks[number])
    return text[start:text.index(marks[number + 1], start)]


async def test_investigator_demo_flow(client):
    tag = uuid.uuid4().hex[:8]
    upi, phone = f"mule{tag}@okaxis", "9" + str(int(tag, 16)).zfill(10)[-9:]

    # 1. Log in and create two cases that share a UPI ID, one of them only through its evidence
    await login(client)
    first = await new_case(client, f"First {tag}", f"Paid Rs 5,000 to {upi}, caller {phone[:5]} {phone[5:]}")
    second = await new_case(client, f"Second {tag}", "Chat export attached.")
    evidence = f"Send the money to {upi.upper()} or see hxxps://www.{tag}[.]top/Pay/".encode()
    upload = await client.post(f"/api/cases/{second['id']}/files", files={"files": ("chat.txt", evidence)})
    assert upload.status_code == 201, upload.text

    # 2. See the extracted entities
    found = (await client.get(f"/api/cases/{second['id']}/entities")).json()
    assert (found["upi_ids"], found["urls"], found["phones"]) == ([upi], [f"{tag}.top/Pay"], [])
    assert (await client.get(f"/api/cases/{first['id']}/entities")).json()["phones"] == [phone]

    # 3. See the two cases linked in the graph
    graph = (await client.get("/api/intelligence/correlations", params={"case_id": first["id"]})).json()["graph"]
    assert {n["id"] for n in graph["nodes"]} == {first["id"], second["id"], f"upi_id:{upi}"}
    assert {(e["source"], e["target"]) for e in graph["edges"]} == {(f"upi_id:{upi}", first["id"]), (f"upi_id:{upi}", second["id"])}

    # 4. Export the report
    report = await client.post(f"/api/cases/{second['id']}/report", json={"format": "15_section"})
    assert report.status_code == 200, report.text
    exported = await client.get(f"/api/cases/{second['id']}/reports/{report.json()['report_id']}/pdf")
    assert exported.status_code == 200 and exported.headers["content-type"] == "application/pdf"
    text = pdf_text(exported.content)
    assert second["case_number"] in section(text, 0) and f"Second{tag}" in section(text, 0)
    assert "chat.txt" in section(text, 1) and hashlib.sha256(evidence).hexdigest() in section(text, 1)
    assert upi in section(text, 2) and f"{tag}.top/Pay" in section(text, 2)
    assert upi in section(text, 3) and f"alsoin{first['case_number']}:First{tag}" in section(text, 3)
    assert f"{tag}.top" not in section(text, 3)     # only in this case


async def test_pdf_lists_every_evidence_file_and_readable_telugu(client):
    await login(client)
    case = await new_case(client, "తెలుగు కేసు 😀", "నాకు 9876501234 నుండి కాల్ వచ్చింది\nరూ. 500 ₹500")
    files = [(f"file{i}.txt", f"{case['id']} {i}".encode()) for i in range(15)]
    response = await client.post(f"/api/cases/{case['id']}/files", files=[("files", f) for f in files])
    assert response.status_code == 201
    text = pdf_text((await client.get(f"/api/cases/{case['id']}/reports/latest/pdf")).content)
    for name, data in files:
        assert name in section(text, 1) and hashlib.sha256(data).hexdigest() in section(text, 1)
    assert "????" not in text and "₹500" in section(text, 0)
    assert any("\u0c00" <= ch <= "\u0c7f" for ch in section(text, 0))


@pytest.mark.parametrize("format", ["13_section", "15_section"])
async def test_pdf_of_an_empty_case_invents_nothing(client, format):
    await login(client)
    case = await new_case(client, "Empty case", "Nothing known yet.")
    assert (await client.post(f"/api/cases/{case['id']}/report", json={"format": format})).status_code == 200
    text = pdf_text((await client.get(f"/api/cases/{case['id']}/reports/latest/pdf")).content)
    assert "Noevidencehasbeenadded" in section(text, 1)
    assert "NophonenumbersUPIIDsorlinks".lower() in section(text, 2).lower().replace(",", "")
    assert "Nothinginthiscaseappearsinanothercase" in section(text, 3)
    for invented in ("phishing_sms_screenshot.png", "e3b0c44298fc", "9876543210", "CAS-2026-9014"):
        assert invented not in text


async def test_pdf_access(client):
    await login(client)
    case = await new_case(client, "Access", "Access test")
    url = f"/api/cases/{case['id']}/reports/latest/pdf"
    assert (await client.get("/api/cases/no-such-case/reports/latest/pdf")).status_code == 404
    await login(client, "public_safety")
    assert (await client.get(url)).status_code == 403
    del client.headers["Authorization"]
    assert (await client.get(url)).status_code == 401


def test_pdf_survives_odd_report_content():
    records = {"exported_at": "now", "details": {"Case number": "X-1", "Title": None, "Description": "a\x00\u202eb (\\) " + "w" * 5000},
               "evidence": [], "entities": [], "links": {"correlations": [], "correlated_cases": [], "total_shared_entities": 0}}
    report = {"sections": [{"title": "1. Odd", "content": {"a": None, "b": [], "c": {"d": [1, {"e": "f"}]}, "g": [{"h": ""}, None]}},
                           {"title": "2. Text", "content": "plain"}, {"title": "3. List", "content": ["x"] * 30}, {}]}
    assert "...and18more" in pdf_text(PDFReportGenerator.generate_pdf(report, records))


async def test_demo_cases_are_linked(client):
    await login(client)
    links = (await client.get("/api/intelligence/correlations")).json()["correlations"]
    demo = {(c["type"], c["value"]): {n for n in c["linked_cases"] if n.startswith("DEMO-")} for c in links}
    expected = {
        ("phone", "9000000101"): {"DEMO-2026-101", "DEMO-2026-102"}, ("url", "demo-bill-update.example/pay"): {"DEMO-2026-101", "DEMO-2026-102"},
        ("upi_id", "demo.billdesk@ybl"): {"DEMO-2026-101", "DEMO-2026-103"}, ("phone", "9000000202"): {"DEMO-2026-103", "DEMO-2026-104"},
    }
    assert {k: v for k, v in demo.items() if v} == expected
