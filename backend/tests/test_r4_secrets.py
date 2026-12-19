"""R4 check 3: no secret in a response or a log line, bcrypt passwords, and a safe JWT secret in production."""
import asyncio
import logging
import re
import subprocess

import pytest
from pydantic import SecretStr
from sqlalchemy import select

from backend.app.config import DEFAULT_JWT_SECRET, PUBLIC_JWT_SECRETS, Settings, settings
from backend.app.core.log_redaction import SECRET_SETTINGS
from backend.app.core.security import get_password_hash, verify_password
from backend.app.database import AsyncSessionLocal
from backend.app.models.otp import OTPChallenge
from backend.app.models.user import User
from backend.tests.r4 import EMAILS, client, login, make_records, no_limits, own_database, own_files, real_path  # noqa: F401
from backend.tests.test_role_matrix import registered_routes

SECRET_FIELDS = {"hashed_password", "password", "password_hash", "otp", "otp_code", "otp_hash", "demo_otp", "access_token", "token",
                 "jwt_secret", "api_key", "smtp_password", "secret"}


@pytest.fixture
def planted(monkeypatch):
    """A recognisable value for every secret setting."""
    values = {name: f"planted-{name.lower()}-0123456789-0123456789" for name in SECRET_SETTINGS}
    for name, value in values.items():
        secret = isinstance(getattr(settings, name), SecretStr)
        monkeypatch.setattr(settings, name, SecretStr(value) if secret else value)
    return list(values.values())


def values_in(data, key=""):
    if isinstance(data, dict):
        for name, value in data.items():
            yield from values_in(value, name)
    elif isinstance(data, list):
        for value in data:
            yield from values_in(value, key)
    else:
        yield key, data


async def test_no_get_response_contains_a_secret(client, no_limits, planted):
    ids = await make_records(client)
    code = (await client.post("/api/auth/citizen/send-otp", json={"mobile_number": "9876543210"})).json()["demo_otp"]
    async with AsyncSessionLocal() as db:
        hashes = [*(await db.execute(select(User.hashed_password))).scalars(), *(await db.execute(select(OTPChallenge.otp_hash))).scalars()]
    assert len(hashes) > 8
    forbidden = [*planted, *hashes]
    routes = sorted(r.split()[1] for r in registered_routes() if r.startswith("GET"))
    leaks, answered = [], set()
    for role in EMAILS:
        headers = await login(role)
        for path in routes:
            response = await client.get(real_path(path, ids), headers=headers)
            assert response.status_code < 500, (role, path)
            if response.status_code == 200:
                answered.add(path)
            text = response.content.decode("latin-1")
            if any(s in text for s in forbidden) or re.search(r"\$2[aby]\$\d\d\$|eyJ[\w-]{10,}\.[\w-]+\.", text):
                leaks.append((role, path, "a secret value"))
            if "json" in response.headers.get("content-type", ""):
                for name, value in values_in(response.json()):
                    if name.lower() in SECRET_FIELDS and value or isinstance(value, str) and re.search(rf"(?<!\w){code}(?!\w)", value):
                        leaks.append((role, path, name))
    assert leaks == []
    # Nearly all routes were really read, not just refused. The rest need a record that this test does not have.
    assert len(answered) >= len(routes) - 4, set(routes) - answered


async def test_the_openapi_schema_has_no_password_field_in_a_response(client):
    schemas = (await client.get("/openapi.json")).json()["components"]["schemas"]
    assert not {"hashed_password", "otp_hash"} & {field for s in schemas.values() for field in s.get("properties", {})}


async def test_logs_never_contain_a_secret(client, no_limits, planted, caplog, monkeypatch):
    headers = await login("admin")
    token = headers["Authorization"].split()[1]
    with caplog.at_level(logging.DEBUG):
        await client.post("/api/auth/login", json={"email": EMAILS["admin"], "password": "a-typed-password-1"})
        await client.post("/api/auth/login", json={"email": 5, "password": "a-typed-password-1"})
        code = (await client.post("/api/auth/citizen/send-otp", json={"mobile_number": "9876543210"})).json()["demo_otp"]
        answer = (await client.post("/api/auth/citizen/verify-otp", json={"mobile_number": "9876543210", "otp": code})).json()
        # A crash while a token is in the address, with a database error that names a password hash
        user = User(email=EMAILS["admin"], hashed_password=get_password_hash("x"), full_name="Copy", role="citizen")

        async def crash(*args, **kwargs):
            async with AsyncSessionLocal() as db:
                db.add(user)
                await db.commit()
        monkeypatch.setattr("backend.app.routers.forensics.build_forensic_report", crash)
        ids = (await client.get("/api/forensics/investigations/active", headers=headers)).json()
        response = await client.get(f"/api/forensics/investigations/{ids['id']}/pdf?token={token}")
        assert response.status_code == 500
        logging.getLogger("uvicorn.access").info('%s - "%s %s HTTP/%s" %d', "127.0.0.1:1", "GET", f"/api/x?token={token}&a=1", "1.1", 200)
        logging.getLogger("any").warning(f"{user.hashed_password} {planted}")
        logging.getLogger("any").error("failed: %s", ValueError(planted[0]))
    assert "IntegrityError" in caplog.text and "token=[hidden]&a=1" in caplog.text
    for secret in (token, answer["access_token"], code, user.hashed_password, "a-typed-password-1", *planted):
        assert secret not in caplog.text


# --- Configuration ---

def production(**values):
    return Settings(_env_file=None, ENVIRONMENT="production", **values)


@pytest.mark.parametrize("secret", [*PUBLIC_JWT_SECRETS, "", "short", "x" * 31, " " * 40])
def test_production_refuses_a_public_or_short_jwt_secret(secret):
    with pytest.raises(ValueError, match="JWT_SECRET") as error:
        production(JWT_SECRET=secret).validate_production_security()
    assert not secret.strip() or secret not in str(error.value)


def test_a_good_secret_or_a_development_server_starts():
    production(JWT_SECRET="x" * 32).validate_production_security()
    Settings(_env_file=None, ENVIRONMENT="development", JWT_SECRET=DEFAULT_JWT_SECRET).validate_production_security()


async def test_the_server_itself_does_not_start(tmp_path):
    import os
    import sys
    code = "import backend.app.main"
    env = {**os.environ, "ENVIRONMENT": "prod", "JWT_SECRET": DEFAULT_JWT_SECRET, "DATABASE_URL": f"sqlite+aiosqlite:///{tmp_path.as_posix()}/x.db"}
    run = await asyncio.to_thread(subprocess.run, [sys.executable, "-c", code], env=env, capture_output=True, text=True)
    assert run.returncode != 0 and "Production requires a custom JWT_SECRET" in run.stderr


def test_demo_mode_is_off_in_production(tmp_path, monkeypatch):
    for name in ("DEMO_MODE", "ENVIRONMENT"):
        monkeypatch.delenv(name, raising=False)
    (tmp_path / ".env").write_text("ENVIRONMENT=production\n")      # only in the file, not in the environment
    assert Settings(_env_file=tmp_path / ".env").DEMO_MODE is False
    assert Settings(_env_file=None, ENVIRONMENT="development").DEMO_MODE is True
    assert production(DEMO_MODE=True).DEMO_MODE is True


async def test_passwords_are_bcrypt_hashes():
    async with AsyncSessionLocal() as db:
        hashes = (await db.execute(select(User.hashed_password))).scalars().all()
    assert hashes and all(re.fullmatch(r"\$2b\$\d\d\$[./A-Za-z0-9]{53}", h) for h in hashes)
    one, two = get_password_hash("pass"), get_password_hash("pass")
    assert one != two and verify_password("pass", one) and not verify_password("Pass", one)


def test_env_file_is_ignored_by_git():
    def git(*args):
        return subprocess.run(["git", *args], capture_output=True, text=True)
    if git("rev-parse").returncode:
        pytest.skip("not a git checkout")
    assert git("check-ignore", ".env").returncode == 0
    assert git("ls-files", ".env").stdout == "" and git("log", "--all", "--oneline", "--", ".env").stdout == ""
