"""Cross-case links: only values that really occur in more than one case, compared as stored."""
import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, select

from backend.app.database import AsyncSessionLocal
from backend.app.main import app
from backend.app.models.case_entity import CaseEntity
from backend.scripts.backfill_entities import backfill


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app, raise_app_exceptions=False), base_url="http://test") as c:
        response = await c.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        c.cookies.clear()
        c.headers["Authorization"] = f"Bearer {response.json()['access_token']}"
        yield c


@pytest.fixture
def tag():
    """Makes the values of each test unique, because the database is shared."""
    return uuid.uuid4().hex[:10]


async def new_case(client, description):
    response = await client.post("/api/cases", json={"title": "Link test", "description": description})
    assert response.status_code == 201, response.text
    return response.json()["case"]


async def links(client, case):
    response = await client.get("/api/intelligence/correlations", params={"case_id": case["id"]})
    assert response.status_code == 200, response.text
    return response.json()


async def test_shared_entities_link_cases(client, tag):
    phone = "9" + str(int(tag, 16))[-9:].zfill(9)
    a = await new_case(client, f"Call {phone[:5]} {phone[5:]}, pay X{tag}@YBL")
    b = await new_case(client, f"He used +91{phone} and x{tag}@ybl")
    c = await new_case(client, f"Another one, x{tag}@ybl")
    await new_case(client, f"Unrelated, y{tag}@ybl")
    result = await links(client, a)

    shared = {i["value"]: (i["type"], set(i["linked_cases"])) for i in result["correlations"]}
    numbers = [x["case_number"] for x in (a, b, c)]
    assert shared == {f"x{tag}@ybl": ("upi_id", set(numbers)), phone: ("phone", set(numbers[:2]))}
    assert result["correlations"][0]["type"] == "upi_id"    # shared by most cases
    assert result["total_shared_entities"] == 2
    assert {x["case_number"] for x in result["correlated_cases"]} == set(numbers[1:])

    nodes = {n["id"]: n for n in result["graph"]["nodes"]}
    assert len(nodes) == 5 and len(result["graph"]["edges"]) == 5
    for edge in result["graph"]["edges"]:
        assert nodes[edge["source"]]["type"] != "case" and nodes[edge["target"]]["type"] == "case"
        assert edge["found_in"] == ["Case details"]

    everything = (await client.get("/api/intelligence/correlations")).json()
    assert everything["case_number"] is None and everything["total_shared_entities"] >= 2


async def test_urls_are_compared_in_their_stored_form(client, tag):
    a = await new_case(client, f"see hxxp://WWW.{tag}[.]top/Pay/")
    b = await new_case(client, f"see https://{tag}.top/Pay")
    c = await new_case(client, f"see {tag}.top/Pay")
    await new_case(client, f"see {tag}.top/other and {tag}.top/pay and sub.{tag}.top/Pay")
    result = await links(client, a)
    assert [(i["type"], i["value"], set(i["linked_cases"])) for i in result["correlations"]] == [
        ("url", f"{tag}.top/Pay", {x["case_number"] for x in (a, b, c)})]


async def test_one_case_mentioning_a_value_twice_is_not_a_link(client, tag):
    a = await new_case(client, f"pay x{tag}@ybl")
    for _ in range(2):
        await client.post(f"/api/cases/{a['id']}/files", files={"files": ("a.txt", f"x{tag}@ybl".encode())})
    result = await links(client, a)
    assert result["correlations"] == [] and result["graph"] == {"nodes": [], "edges": []}


async def test_files_link_cases_by_hash_and_content(client, tag):
    a, b = await new_case(client, "First"), await new_case(client, "Second")
    for case in (a, b):
        await client.post(f"/api/cases/{case['id']}/files", files={"files": ("chat.txt", f"x{tag}@ybl".encode())})
    result = await links(client, a)
    assert {i["type"] for i in result["correlations"]} == {"upi_id", "file_hash"}
    assert all(e["found_in"] == ["chat.txt"] for e in result["graph"]["edges"])


async def test_assistant_reports_the_real_links(client, tag):
    a, b = await new_case(client, f"x{tag}@ybl"), await new_case(client, f"x{tag}@ybl")
    response = await client.post(f"/api/cases/{a['id']}/ai-assistant", json={"prompt": "Any links to other cases?"})
    assert response.status_code == 200
    assert b["case_number"] in response.json()["response"] and f"x{tag}@ybl" in response.json()["response"]


async def test_stage_7_shows_only_real_matches(client, tag):
    a, b = await new_case(client, f"x{tag}@ybl"), await new_case(client, f"x{tag}@ybl")
    alone = await new_case(client, "Nothing shared")
    # What earlier versions saved in every case
    old = {"correlations": [{"value": "quickrefunder99@okaxis", "matches": ["Case CAS-2026-9014"], "confidence": 0.98}],
           "correlation_summary": "confirmed multi-case syndicate linkage", "contradictions": [
               "Phishing SMS indicated official municipal electricity cutoff at 21:30, but domain was registered 3 weeks prior.", "My own note"]}
    updated = await client.patch(f"/api/cases/{a['id']}/investigation-process/stage_7", json={"status": "Completed", "data": old})
    assert updated.status_code == 200

    async def stage_7(case):
        return (await client.get(f"/api/cases/{case['id']}/investigation-process")).json()["stages"]["stage_7"]

    stage = await stage_7(a)
    assert [(c["factor"], c["value"], c["matches"]) for c in stage["correlations"]] == [
        ("UPI ID", f"x{tag}@ybl", [f"Case {b['case_number']}"])]
    assert stage["correlations"] == updated.json()["stage"]["correlations"]
    assert stage["status"] == "Completed" and stage["contradictions"] == ["My own note"]
    assert "confidence" not in str(stage) and "syndicate" not in str(stage)
    empty = await stage_7(alone)
    assert empty["correlations"] == [] and empty["contradictions"] == [] and empty["correlation_summary"].startswith("No phone")


async def test_backfill_fills_old_cases_once(client, tag):
    a = await new_case(client, f"x{tag}@ybl")
    await client.post(f"/api/cases/{a['id']}/files", files={"files": ("a.txt", f"f{tag}@ybl".encode())})

    async def values():
        async with AsyncSessionLocal() as db:
            return sorted((await db.execute(select(CaseEntity.value).where(CaseEntity.case_id == a["id"]))).scalars())

    expected = await values()
    assert len(expected) == 2
    async with AsyncSessionLocal() as db:
        await db.execute(delete(CaseEntity).where(CaseEntity.case_id == a["id"]))
        await db.commit()
    assert await backfill() >= 2
    assert await values() == expected
    assert await backfill() == 0


async def test_access_and_bad_input(client):
    url = "/api/intelligence/correlations"
    assert (await client.get(url, params={"case_id": "no-such-case"})).status_code == 404
    login = await client.post("/api/auth/demo-login", json={"role": "public_safety"})
    client.cookies.clear()
    assert (await client.get(url, headers={"Authorization": f"Bearer {login.json()['access_token']}"})).status_code == 403
    del client.headers["Authorization"]
    assert (await client.get(url)).status_code == 401
