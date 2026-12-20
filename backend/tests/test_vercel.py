"""One-project Vercel deployment: cron endpoint, configuration checks, pooler-safe engine, demo passwords."""
import httpx
import pytest
from pydantic import SecretStr

from backend.app import config
from backend.app.config import settings
from backend.app.database import engine_settings
from backend.app.main import app
from backend.app.services import scam_alert_service
from backend.app.services.seeder import DEMO_ACCOUNTS, demo_password

URL = "/api/internal/weekly-alerts"


@pytest.fixture
async def client():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


async def test_cron_is_off_without_a_secret(client, monkeypatch):
    monkeypatch.setattr(settings, "CRON_SECRET", SecretStr(""))
    assert (await client.post(URL)).status_code == 401
    assert (await client.post(URL, headers={"Authorization": "Bearer "})).status_code == 401


@pytest.mark.parametrize("header", [None, "Bearer wrong", "wrong-secret-value-123", "Bearer "])
async def test_cron_rejects_wrong_credentials(client, monkeypatch, header):
    monkeypatch.setattr(settings, "CRON_SECRET", SecretStr("cron-secret-value-123"))
    headers = {"Authorization": header} if header is not None else {}
    assert (await client.post(URL, headers=headers)).status_code == 401
    assert (await client.get(URL, headers=headers)).status_code == 401


@pytest.mark.parametrize("method", ["GET", "POST"])
async def test_cron_runs_the_job_with_the_secret(client, monkeypatch, method):
    monkeypatch.setattr(settings, "CRON_SECRET", SecretStr("cron-secret-value-123"))
    calls = []

    async def fake(db, trigger, **kwargs):
        calls.append(trigger)
        return [{"channel": "in_app"}]

    monkeypatch.setattr(scam_alert_service, "send_weekly_alerts", fake)
    response = await client.request(method, URL, headers={"Authorization": "Bearer cron-secret-value-123"})
    assert response.status_code == 200 and response.json()["status"] == "sent"
    assert calls == ["schedule"]
    assert "cron-secret-value-123" not in response.text


def test_vercel_refuses_sqlite_and_missing_storage(monkeypatch):
    monkeypatch.setattr(config, "ON_VERCEL", True)
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "DATABASE_URL", "sqlite+aiosqlite:///./data/x.db")
    monkeypatch.setattr(settings, "SUPABASE_URL", None)
    with pytest.raises(ValueError) as error:
        settings.validate_vercel_environment()
    assert "SQLite" in str(error.value) and "SUPABASE_URL" in str(error.value)
    monkeypatch.setattr(settings, "DATABASE_URL", "postgresql://u:p@db.example.com:6543/postgres")
    monkeypatch.setattr(settings, "SUPABASE_URL", "https://x.supabase.co")
    monkeypatch.setattr(settings, "SUPABASE_SERVICE_ROLE_KEY", "key")
    settings.validate_vercel_environment()   # complete: no error


def test_not_on_vercel_nothing_is_required():
    settings.validate_vercel_environment()


def test_pooler_safe_engine_on_vercel():
    url, args, options = engine_settings("postgresql+asyncpg://u:p@h:6543/db?sslmode=require", True)
    assert "sslmode" not in url and args["ssl"] == "require"
    assert args["statement_cache_size"] == 0 and args["prepared_statement_cache_size"] == 0
    assert args["prepared_statement_name_func"]() != args["prepared_statement_name_func"]()
    assert options["poolclass"].__name__ == "NullPool"


def test_engine_off_vercel_keeps_defaults():
    _, args, options = engine_settings("sqlite+aiosqlite:///./x.db", False)
    assert args == {"check_same_thread": False} and options == {}
    _, args, options = engine_settings("postgresql+asyncpg://u:p@h/db", False)
    assert args == {} and options == {}


def test_demo_passwords_in_production(monkeypatch):
    citizen = next(a for a in DEMO_ACCOUNTS if a["email"].startswith("9876543210@"))
    admin = next(a for a in DEMO_ACCOUNTS if a["role"] == "admin")
    officer = next(a for a in DEMO_ACCOUNTS if a["role"] == "cyber_defense")
    assert demo_password(admin) == admin["password"]            # development keeps the documented one
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    for account in (citizen, admin, officer):
        assert demo_password(account) is None                   # no env password: not created
    monkeypatch.setattr(settings, "DEMO_ADMIN_PASSWORD", SecretStr("A-from-env"))
    monkeypatch.setattr(settings, "DEMO_INVESTIGATOR_PASSWORD", SecretStr("I-from-env"))
    monkeypatch.setattr(settings, "DEMO_CITIZEN_PASSWORD", SecretStr("C-from-env"))
    assert (demo_password(admin), demo_password(officer), demo_password(citizen)) == ("A-from-env", "I-from-env", "C-from-env")


SPECIALISTS = ["inv001", "soc001", "supervisor", "forensics", "stego", "safety"]


def test_specialist_demo_accounts_use_investigator_password(monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "DEMO_INVESTIGATOR_PASSWORD", SecretStr("I-from-env"))
    monkeypatch.setattr(settings, "DEMO_CITIZEN_PASSWORD", SecretStr("C-from-env"))
    monkeypatch.setattr(settings, "DEMO_ADMIN_PASSWORD", SecretStr("A-from-env"))
    by_email = {a["email"]: a for a in DEMO_ACCOUNTS}
    for name in SPECIALISTS:
        assert demo_password(by_email[f"{name}@threatshield.demo"]) == "I-from-env", name
    assert demo_password(by_email["9876543210@citizen.threatshield.demo"]) == "C-from-env"
    assert demo_password(by_email["admin@threatshield.demo"]) == "A-from-env"


def test_no_readme_password_works_in_production(monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    for name in ("DEMO_INVESTIGATOR_PASSWORD", "DEMO_CITIZEN_PASSWORD", "DEMO_ADMIN_PASSWORD"):
        monkeypatch.setattr(settings, name, SecretStr(""))
    for account in DEMO_ACCOUNTS:
        assert demo_password(account) is None, account["email"]


@pytest.mark.asyncio
async def test_demo_accounts_endpoint_has_no_passwords(monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "DEMO_MODE", True)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/auth/demo-accounts")
    assert res.status_code == 200 and len(res.json()) == 9
    allowed = {"id", "title", "role", "email", "description", "portal_path"}
    secrets = {a["password"] for a in DEMO_ACCOUNTS}
    for item in res.json():
        assert set(item) <= allowed
        assert not any(sec in str(item) for sec in secrets)
