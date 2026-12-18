import pytest
from backend.app.database import engine, Base, AsyncSessionLocal, run_safe_migrations
from backend.app.services.seeder import seed_database
from backend.app.core.rate_limit import auth_rate_limiter


@pytest.fixture(autouse=True)
def reset_auth_rate_limiter_per_test():
    """Ensures unrelated test functions start with a clean per-IP rate-limit window."""
    auth_rate_limiter.clear()
    yield
    auth_rate_limiter.clear()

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
