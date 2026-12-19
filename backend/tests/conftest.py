import httpx
import pytest
from pydantic import SecretStr
from backend.app.config import settings
from backend.app.database import engine, Base, AsyncSessionLocal, run_safe_migrations
from backend.app.services.seeder import seed_database
from backend.app.core.rate_limit import auth_rate_limiter
from backend.app.services import scam_digest, threat_intel


@pytest.fixture(autouse=True)
def reset_auth_rate_limiter_per_test():
    """Ensures unrelated test functions start with a clean per-IP rate-limit window."""
    auth_rate_limiter.clear()
    yield
    auth_rate_limiter.clear()


@pytest.fixture(autouse=True)
def no_real_virustotal(monkeypatch):
    """No test may call VirusTotal, even on a machine with a key in .env."""
    def refuse(request):
        raise AssertionError("A test tried to call VirusTotal")

    monkeypatch.setattr(settings, "VIRUSTOTAL_API_KEY", SecretStr(""))
    monkeypatch.setattr(threat_intel, "transport", httpx.MockTransport(refuse))
    threat_intel.reset()
    yield
    threat_intel.reset()


@pytest.fixture(autouse=True)
def no_real_alerts(monkeypatch):
    """No test may send email, or add its scans to the weekly digest of the database in use."""
    async def ignore(*args):
        pass

    monkeypatch.setattr(scam_digest, "record_scan", ignore)
    monkeypatch.setattr(settings, "SMTP_HOST", "")


@pytest.fixture(scope="session", autouse=True)
async def initialize_test_database():
    """Initializes tables and seeds demo users before running test session."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.run_sync(run_safe_migrations)
    
    async with AsyncSessionLocal() as session:
        await seed_database(session)

    yield

    # Clean up
    await engine.dispose()
