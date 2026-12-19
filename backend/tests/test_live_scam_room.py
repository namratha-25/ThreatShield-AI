"""Live Scam Room: scenario data, server-side grading, per-user progress, access control."""
import asyncio
import random

import pytest
from httpx import AsyncClient, ASGITransport

from backend.app.main import app
from backend.app.services import scam_room_service
from backend.app.services.scam_room_service import (
    ScenarioDataError,
    load_scenarios,
    validate_scenarios,
)

EXPECTED_IDS = [
    "olx_buyer_qr",
    "refund_collect_request",
    "bank_debit_alert",
    "fake_customer_care",
    "sent_by_mistake",
    "friend_split_bill",
    "fake_kyc_link",
    "lottery_cashback_collect",
]


@pytest.fixture(autouse=True)
def reset_scam_room_limiter():
    scam_room_service.scam_room_rate_limiter.clear()
    yield
    scam_room_service.scam_room_rate_limiter.clear()


async def _new_citizen_headers(ac: AsyncClient) -> dict:
    """Signs in a brand-new citizen through the OTP flow, so progress starts empty."""
    mobile = "9" + "".join(random.choice("0123456789") for _ in range(9))
    send = await ac.post("/api/auth/citizen/send-otp", json={"mobile_number": mobile})
    assert send.status_code == 200, send.text
    verify = await ac.post(
        "/api/auth/citizen/verify-otp",
        json={"mobile_number": mobile, "otp": send.json()["demo_otp"]},
    )
    assert verify.status_code == 200, verify.text
    return {"Authorization": f"Bearer {verify.json()['access_token']}"}


async def _attempt(ac, headers, scenario_id, actions, flags=None):
    return await ac.post(
        "/api/safety/scam-room/attempts",
        json={"scenario_id": scenario_id, "actions": actions, "flags_spotted": flags or []},
        headers=headers,
    )


def test_scenario_file_is_complete_and_bilingual():
    scenarios = load_scenarios()
    assert [s["id"] for s in scenarios] == EXPECTED_IDS
    assert sum(1 for s in scenarios if s["kind"] == "genuine") == 2
    for sc in scenarios:
        texts = {m["id"]: m for m in sc["messages"] + (sc.get("reply") or {}).get("follow_up", [])}
        for flag in sc["flags"]:
            for lang in ("en", "te"):
                assert flag["phrase"][lang] in texts[flag["message"]][lang], (sc["id"], flag["id"], lang)
        if sc["kind"] == "scam":
            assert sc["correct_actions"] == ["block"]
            assert len(sc["flags"]) >= 3
            assert sc["outcomes"]["pay"]["loss"] > 0
        else:
            assert sc["flags"] == []
            assert "block" not in sc["correct_actions"]


def test_validator_rejects_a_phrase_missing_from_its_message():
    import copy
    data = {"scenarios": copy.deepcopy(load_scenarios())}
    data["scenarios"][0]["flags"][0]["phrase"]["te"] = "ఈ పదం సందేశంలో లేదు"
    with pytest.raises(ScenarioDataError):
        validate_scenarios(data)


@pytest.mark.asyncio
async def test_scenarios_endpoint_is_public():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/api/safety/scam-room/scenarios")
        assert res.status_code == 200
        body = res.json()
        assert body["total_levels"] == 8
        assert body["scenarios"][0]["title"]["te"]


@pytest.mark.asyncio
async def test_progress_and_attempts_require_a_citizen_role():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        assert (await ac.get("/api/safety/scam-room/progress")).status_code == 401
        assert (await _attempt(ac, {}, "olx_buyer_qr", ["block"])).status_code == 401

        staff = await ac.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        staff_headers = {"Authorization": f"Bearer {staff.json()['access_token']}"}
        assert (await ac.get("/api/safety/scam-room/progress", headers=staff_headers)).status_code == 403
        assert (await _attempt(ac, staff_headers, "olx_buyer_qr", ["block"])).status_code == 403

        safety = await ac.post("/api/auth/demo-login", json={"role": "public_safety"})
        safety_headers = {"Authorization": f"Bearer {safety.json()['access_token']}"}
        assert (await ac.get("/api/safety/scam-room/progress", headers=safety_headers)).status_code == 200


@pytest.mark.asyncio
async def test_server_grades_every_kind_of_play():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        h = await _new_citizen_headers(ac)

        # Paying a scammer: wrong, loses the scenario's amount; spotted flags still count.
        res = await _attempt(ac, h, "olx_buyer_qr", ["pay"], ["f3"])
        assert res.status_code == 200, res.text
        g = res.json()
        assert (g["correct"], g["points"], g["loss"]) == (False, 10, 8500)

        # Blocking straight away, with two real flags, one of them sent twice.
        g = (await _attempt(ac, h, "olx_buyer_qr", ["block"], ["f1", "f3", "f3"])).json()
        assert (g["correct"], g["points"], g["loss"]) == (True, 120, 0)
        assert g["spotted_flags"] == ["f1", "f3"]
        # f5 is in the follow-up message, which only appears after replying.
        assert g["missed_flags"] == ["f2", "f4"]
        assert g["max_points"] == 140

        # A flag from a message the player never saw does not count.
        g = (await _attempt(ac, h, "olx_buyer_qr", ["block"], ["f5"])).json()
        assert (g["points"], g["spotted_flags"]) == (100, [])

        # Replying first, then blocking: correct but fewer points; the follow-up flag now counts.
        g = (await _attempt(ac, h, "refund_collect_request", ["reply", "block"], ["f4"])).json()
        assert (g["correct"], g["points"], g["spotted_flags"]) == (True, 80, ["f4"])

        # Replying first, then paying: wrong.
        g = (await _attempt(ac, h, "sent_by_mistake", ["reply", "pay"])).json()
        assert (g["correct"], g["loss"]) == (False, 5000)

        # Genuine messages: paying or replying to a friend is right, blocking is a false alarm.
        assert (await _attempt(ac, h, "friend_split_bill", ["pay"])).json()["correct"] is True
        assert (await _attempt(ac, h, "friend_split_bill", ["reply"])).json()["correct"] is True
        g = (await _attempt(ac, h, "bank_debit_alert", ["block"])).json()
        assert (g["correct"], g["points"], g["loss"]) == (False, 0, 0)
        assert (await _attempt(ac, h, "bank_debit_alert", ["reply"])).json()["points"] == 100


@pytest.mark.asyncio
async def test_illegal_plays_are_rejected():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        h = await _new_citizen_headers(ac)
        assert (await _attempt(ac, h, "no_such_level", ["block"])).status_code == 404
        assert (await _attempt(ac, h, "olx_buyer_qr", ["reply"])).status_code == 422
        assert (await _attempt(ac, h, "olx_buyer_qr", ["reply", "reply"])).status_code == 422
        assert (await _attempt(ac, h, "olx_buyer_qr", ["block", "pay"])).status_code == 422
        assert (await _attempt(ac, h, "friend_split_bill", ["reply", "pay"])).status_code == 422
        assert (await _attempt(ac, h, "olx_buyer_qr", ["hack"])).status_code == 422
        assert (await _attempt(ac, h, "olx_buyer_qr", [])).status_code == 422

        progress = (await ac.get("/api/safety/scam-room/progress", headers=h)).json()
        assert progress["completed_levels"] == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("scenario_id", ["no_such_level", "OLX_BUYER_QR", "../etc", "' OR 1=1 --", "స్కామ్", "x" * 64])
async def test_unknown_scenario_is_404(scenario_id):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        h = await _new_citizen_headers(ac)
        assert (await _attempt(ac, h, scenario_id, ["block"])).status_code == 404


@pytest.mark.asyncio
async def test_unknown_flags_are_rejected_and_nothing_is_saved():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        h = await _new_citizen_headers(ac)
        res = await _attempt(ac, h, "olx_buyer_qr", ["block"], ["f1", "not_a_flag"])
        assert res.status_code == 422
        assert "flag" in res.json()["detail"]
        # A genuine message has no red flags at all.
        assert (await _attempt(ac, h, "friend_split_bill", ["pay"], ["f1"])).status_code == 422
        progress = (await ac.get("/api/safety/scam-room/progress", headers=h)).json()
        assert progress["completed_levels"] == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("raw", [
    "",
    "not json",
    "[]",
    "null",
    "{}",
    '{"scenario_id": "olx_buyer_qr"}',
    '{"scenario_id": "olx_buyer_qr", "actions": []}',
    '{"scenario_id": "olx_buyer_qr", "actions": null}',
    '{"scenario_id": "olx_buyer_qr", "actions": "block"}',
    '{"scenario_id": "olx_buyer_qr", "actions": [1]}',
    '{"scenario_id": "olx_buyer_qr", "actions": [NaN]}',
    '{"scenario_id": "olx_buyer_qr", "actions": ["reply", "reply", "block"]}',
    '{"scenario_id": "", "actions": ["block"]}',
    '{"scenario_id": 7, "actions": ["block"]}',
    '{"scenario_id": "olx_buyer_qr", "actions": ["block"], "flags_spotted": null}',
    '{"scenario_id": "olx_buyer_qr", "actions": ["block"], "flags_spotted": "f1"}',
    '{"scenario_id": "olx_buyer_qr", "actions": ["block"], "flags_spotted": [""]}',
    '{"scenario_id": "olx_buyer_qr", "actions": ["block"], "flags_spotted": [{"id": "f1"}]}',
    '{"scenario_id": "olx_buyer_qr", "actions": ["block"], "flags_spotted": ["\\ud800"]}',
    '{"scenario_id": "\\ud800", "actions": ["block"]}',
])
async def test_malformed_bodies_are_422_never_500(raw):
    # raise_app_exceptions=False: an unhandled error shows up as a real 500, as it would for a client.
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        h = await _new_citizen_headers(ac)
        res = await ac.post(
            "/api/safety/scam-room/attempts",
            content=raw.encode(),
            headers={**h, "Content-Type": "application/json"},
        )
        assert res.status_code == 422, res.text
        assert res.json()["detail"]


@pytest.mark.asyncio
async def test_simultaneous_first_attempts_do_not_crash():
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        h = await _new_citizen_headers(ac)
        results = await asyncio.gather(
            *(_attempt(ac, h, "olx_buyer_qr", ["block"]) for _ in range(5))
        )
        assert [r.status_code for r in results] == [200] * 5
        progress = (await ac.get("/api/safety/scam-room/progress", headers=h)).json()
        assert (progress["completed_levels"], progress["total_score"]) == (1, 100)
        assert progress["levels"][0]["attempts"] == 5


@pytest.mark.asyncio
async def test_progress_keeps_best_score_and_is_per_user():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        alice = await _new_citizen_headers(ac)
        bob = await _new_citizen_headers(ac)

        fresh = (await ac.get("/api/safety/scam-room/progress", headers=alice)).json()
        assert (fresh["completed_levels"], fresh["next_level"], fresh["total_score"]) == (0, 0, 0)
        assert fresh["total_levels"] == 8 and fresh["max_score"] == 1030

        await _attempt(ac, alice, "olx_buyer_qr", ["block"], ["f1", "f2"])  # 120
        await _attempt(ac, alice, "olx_buyer_qr", ["pay"])                  # 0: best stays 120
        res = await _attempt(ac, alice, "refund_collect_request", ["block"])  # 100
        progress = res.json()["progress"]

        assert progress["completed_levels"] == 2
        assert progress["next_level"] == 2
        assert progress["total_score"] == 220
        level1 = progress["levels"][0]
        assert (level1["attempts"], level1["best_points"], level1["ever_correct"]) == (2, 120, True)
        assert level1["last_action"] == "pay" and level1["last_points"] == 0

        # Reading it back gives the same saved state.
        again = (await ac.get("/api/safety/scam-room/progress", headers=alice)).json()
        assert again["total_score"] == 220 and again["next_level"] == 2

        # Another user's progress is untouched.
        other = (await ac.get("/api/safety/scam-room/progress", headers=bob)).json()
        assert (other["completed_levels"], other["total_score"]) == (0, 0)


@pytest.mark.asyncio
async def test_attempts_are_rate_limited():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        h = await _new_citizen_headers(ac)
        for _ in range(30):
            assert (await _attempt(ac, h, "friend_split_bill", ["pay"])).status_code == 200
        res = await _attempt(ac, h, "friend_split_bill", ["pay"])
        assert res.status_code == 429
        assert "Scam Room" in res.json()["detail"]


@pytest.mark.asyncio
async def test_upi_analyze_reports_the_words_it_matched():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post("/api/safety/upi-analyze", json={
            "message_or_vpa": "Customer Support: share your SCREEN to get the refund",
            "transaction_direction": "sending",
        })
        assert res.status_code == 200
        body = res.json()
        assert body["risk_verdict"] == "HIGH_RISK_SCAM"
        assert body["matched_terms"] == ["screen"]

        calm = (await ac.post("/api/safety/upi-analyze", json={
            "message_or_vpa": "priya.dinner@okbank", "transaction_direction": "sending",
        })).json()
        assert calm["risk_verdict"] == "CAUTION_VERIFY" and calm["matched_terms"] == []
