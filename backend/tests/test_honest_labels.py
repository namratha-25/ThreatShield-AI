"""Seeded items are labelled, and simulated or experimental features do not claim real results."""
import io
import json
import math
import struct
import wave

from sqlalchemy import select

from backend.app.database import AsyncSessionLocal
from backend.app.models.case import Case
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.firewall import FirewallRule
from backend.app.models.internal_message import InternalConversation
from backend.app.services import demo_labels
from backend.app.services.demo_complaint import LABEL
from backend.tests.test_r2_demo_flow import client, login  # noqa: F401


def wav(samples, rate=16000):
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(struct.pack(f"<{len(samples)}h", *samples))
    return buffer.getvalue()


async def test_seeded_items_are_labelled(client):  # noqa: F811
    async with AsyncSessionLocal() as db:
        for model, field, texts in demo_labels.SEEDED_TEXT:
            saved = set((await db.execute(select(getattr(model, field)))).scalars())
            assert {LABEL + text for text in texts} <= saved, (model.__name__, field)
            assert not saved & set(texts)
        case = (await db.execute(select(Case).where(Case.case_number == "CAS-2026-7820"))).scalar_one()
        for field, titles in demo_labels.CASE_ITEMS.items():
            assert {LABEL + t for t in titles} <= {item["title"] for item in json.loads(getattr(case, field))}
        for reference in demo_labels.COMPLAINTS:
            complaint = (await db.execute(select(CitizenComplaint).where(CitizenComplaint.reference_id == reference))).scalar_one()
            assert complaint.description.startswith(LABEL)
            assert json.loads(complaint.citizen_notifications)[0]["title"].startswith(LABEL)


async def test_older_records_are_labelled_once_and_user_records_are_not(client):  # noqa: F811
    """Puts some records back as earlier versions seeded them. Nothing is committed."""
    async with AsyncSessionLocal() as db:
        rule = (await db.execute(select(FirewallRule).where(FirewallRule.target_value == "194.26.29.112"))).scalars().first()
        rule.rule_name = "Block Ingress Brute-Force Botnet"
        mine = FirewallRule(rule_name="My own rule", target_value="203.0.113.9")
        conversation = (await db.execute(select(InternalConversation).where(InternalConversation.is_direct))).scalars().first()
        conversation.last_message_preview = "A real reply"
        db.add(mine)

        assert await demo_labels.label_seeded_items(db) == 1
        assert rule.rule_name == LABEL + "Block Ingress Brute-Force Botnet"
        assert (mine.rule_name, conversation.last_message_preview) == ("My own rule", "A real reply")
        assert await demo_labels.label_seeded_items(db) == 0
        await db.rollback()


async def screen(client, name, data):  # noqa: F811
    response = await client.post("/api/safety/audio-screen", files={"file": (name, data)})
    assert response.status_code == 200
    result = response.json()
    assert result["experimental"] is True and result["disclaimer"].startswith("Experimental")
    assert not [key for key in result if "confidence" in key]
    return result


async def test_voice_check_is_experimental_without_confidence(client):  # noqa: F811
    tone = await screen(client, "tone.wav", wav([int(8000 * math.sin(i / 6)) for i in range(32000)]))
    assert (tone["verdict"], tone["flagged"]) == ("possible synthetic voice", True)
    assert tone["acoustic_checks"] == ["Share of silence", "Changes in loudness"]


async def test_voice_check_does_not_judge_files_it_cannot_read(client):  # noqa: F811
    for name in ("note.mp3", "broken.wav"):
        result = await screen(client, name, b"ID3" + b"\x01" * 9000)
        assert (result["verdict"], result["flagged"], result["acoustic_checks"]) == ("inconclusive", False, [])
        assert result["sample_rate"] is None and result["duration_seconds"] is None


async def test_containment_says_it_is_simulated(client):  # noqa: F811
    await login(client, "cyber_defense")
    case = next(c for c in (await client.get("/api/cases")).json()["cases"] if c["case_number"] == "CAS-2026-7820")
    answer = (await client.post(f"/api/cases/{case['id']}/containment/simulate", json={"action_type": "block_ip", "target": "203.0.113.9"})).json()
    assert answer["message"].startswith("Simulated only:") and "No real system was changed" in answer["message"]
    messages = json.dumps((await client.get(f"/api/cases/{case['id']}/messages")).json())
    assert "Simulated containment: BLOCK_IP" in messages and "Action Executed" not in messages
