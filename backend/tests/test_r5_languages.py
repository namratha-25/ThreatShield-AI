"""R5 check 1: English, Telugu and Hindi, with the language the citizen chose."""
import json
import re
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text

from backend.app.database import AsyncSessionLocal, run_safe_migrations
from backend.app.i18n import MESSAGES_FILE, translate
from backend.app.models.scam_alert import AlertSubscription
from backend.app.models.user import User
from backend.app.services.scam_alert_service import text_in
from backend.tests.r4 import COMPLAINT, client, login, no_limits, own_database, own_files, user_with  # noqa: F401

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = {"te": re.compile(r"[\u0c00-\u0c7f]"), "hi": re.compile(r"[\u0900-\u097f]")}
SCAM = "URGENT: your SBI account will be blocked tonight. Share the OTP to update KYC."


def _flat(node, path=""):
    for key, value in node.items():
        yield from _flat(value, f"{path}{key}.") if isinstance(value, dict) else [(path + key, value)]


def _app_texts(lang):
    return dict(_flat(json.loads((ROOT / f"frontend/src/i18n/{lang}.json").read_text(encoding="utf-8"))))


@pytest.mark.parametrize("lang", ["te", "hi"])
def test_app_texts_are_complete(lang):
    """The same keys in every language, with the same {{values}} and **bold** marks."""
    english, other = _app_texts("en"), _app_texts(lang)
    assert english.keys() == other.keys()
    for key, value in english.items():
        assert other[key].strip(), key
        if key != "errors.types.other":     # its English {{msg}} is left out on purpose
            assert set(re.findall(r"{{\w+}}", value)) == set(re.findall(r"{{\w+}}", other[key])), key
        assert value.count("**") == other[key].count("**"), key


def test_every_key_used_in_the_app_exists():
    known = _app_texts("en")
    for file in (ROOT / "frontend/src").rglob("*.ts*"):
        for key in re.findall(r"""\bt\(\s*['"]([\w-]+(?:\.[\w-]+)+)['"]""", file.read_text(encoding="utf-8")):
            assert key in known or f"{key}_other" in known, f"{file.name}: {key}"


def test_server_texts_are_complete():
    for entry in json.loads(MESSAGES_FILE.read_text(encoding="utf-8")):
        names = set(re.findall(r"{\w+}", entry["en"]))
        for lang, script in SCRIPT.items():
            assert script.search(entry[lang]), entry["en"]
            assert set(re.findall(r"{\w+}", entry[lang])) <= names, entry["en"]


def test_text_we_did_not_write_is_unchanged():
    assert translate("My own words about the case", "te") == "My own words about the case"
    assert translate(None, "hi") is None


@pytest.mark.parametrize("lang", ["te", "hi"])
async def test_scan_reasons_are_in_the_chosen_language(client, no_limits, lang):
    english = (await client.post("/api/scan", data={"message": SCAM})).json()
    res = await client.post("/api/scan", data={"message": SCAM}, headers={"Accept-Language": lang})
    assert res.status_code == 200
    data = res.json()
    assert data["verdict"] == english["verdict"] and len(data["reasons"]) == len(english["reasons"]) > 0
    for reason in data["reasons"]:
        assert SCRIPT[lang].search(reason["detail"]), reason


@pytest.mark.parametrize("lang", ["te", "hi"])
async def test_errors_are_in_the_chosen_language(client, no_limits, lang):
    res = await client.get("/api/auth/me", headers={"Accept-Language": lang})
    assert res.status_code == 401 and SCRIPT[lang].search(res.json()["detail"])


async def test_unknown_language_gets_english(client, no_limits):
    plain = (await client.get("/api/auth/me")).json()
    assert (await client.get("/api/auth/me", headers={"Accept-Language": "fr-FR,fr;q=0.9"})).json() == plain


@pytest.mark.parametrize("lang", ["te", "hi"])
async def test_complaint_updates_follow_the_language(client, no_limits, lang):
    headers = await login("citizen")
    sent = await client.post("/api/complaints", json=COMPLAINT, headers=headers)
    number = sent.json()["reference_id"]
    res = await client.get(f"/api/complaints/{number}/tracking", headers={**headers, "Accept-Language": lang})
    assert res.status_code == 200
    updates = res.json()["status_updates"]
    assert updates and all(SCRIPT[lang].search(u["title"]) and SCRIPT[lang].search(u["message"]) for u in updates)


async def test_language_is_saved_to_the_profile_and_the_alerts(client, no_limits):
    user = await user_with("citizen")
    headers = await login("citizen")
    async with AsyncSessionLocal() as db:
        await db.merge(AlertSubscription(user_id=user.id, language="en"))
        await db.commit()
    res = await client.put("/api/auth/me/language", json={"language": "hi"}, headers=headers)
    assert res.status_code == 200
    assert (await client.get("/api/auth/me", headers=headers)).json()["language"] == "hi"
    async with AsyncSessionLocal() as db:
        assert (await db.get(AlertSubscription, user.id)).language == "hi"


async def test_language_route_refuses_bad_input_and_strangers(client, no_limits):
    headers = await login("citizen")
    assert (await client.put("/api/auth/me/language", json={"language": "fr"}, headers=headers)).status_code == 422
    assert (await client.put("/api/auth/me/language", json={"language": "te"})).status_code == 401


def test_alert_without_hindi_is_shown_in_english():
    alert = {"en": {"title": "Fake parcel calls"}, "te": {"title": "నకిలీ పార్సిల్ కాల్స్"}}
    assert text_in(alert, "hi") == alert["en"] and text_in(alert, "te") == alert["te"]


def test_migration_keeps_the_language_chosen_for_alerts():
    engine = create_engine("sqlite://")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE users (id VARCHAR PRIMARY KEY, role VARCHAR)"))
        conn.execute(text("CREATE TABLE alert_subscriptions (user_id VARCHAR, language VARCHAR)"))
        conn.execute(text("INSERT INTO users VALUES ('a', 'citizen'), ('b', 'citizen')"))
        conn.execute(text("INSERT INTO alert_subscriptions VALUES ('a', 'te')"))
        run_safe_migrations(conn)
        conn.execute(text("UPDATE users SET language = 'hi' WHERE id = 'a'"))
        run_safe_migrations(conn)     # a later start must not undo the citizen's choice
        assert dict(conn.execute(text("SELECT id, language FROM users")).all()) == {"a": "hi", "b": None}
