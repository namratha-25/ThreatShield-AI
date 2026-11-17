import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import backend.app.models
from backend.app.config import settings
from backend.app.database import engine, Base, AsyncSessionLocal
from backend.app.services.seeder import seed_database
from backend.app.routers import auth, defense, forensics, safety, audit, complaints, cases, intelligence, notifications, internal_messaging, steganography

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("threatshield.main")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Run safe schema migrations then create any new tables
    logger.info("Initializing ThreatShield-AI database schema...")
    async with engine.begin() as conn:
        from backend.app.database import run_safe_migrations
        await conn.run_sync(run_safe_migrations)
        await conn.run_sync(Base.metadata.create_all)

    # Run seeder
    async with AsyncSessionLocal() as session:
        try:
            await seed_database(session)
        except Exception as e:
            logger.error(f"Seeder warning: {e}", exc_info=True)

    logger.info("ThreatShield-AI core engine initialized and ready.")
    yield
    # Shutdown
    logger.info("Shutting down ThreatShield-AI backend...")
    await engine.dispose()

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Unified Cyber Defense, Digital Forensics, and Public Cyber Safety Platform",
    lifespan=lifespan
)

# Enable CORS for frontend Vite dev server & direct client access
allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]

if settings.FRONTEND_ORIGIN:
    allowed_origins.append(settings.FRONTEND_ORIGIN.rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# Mount API routers
app.include_router(auth.router, prefix=settings.API_PREFIX)
app.include_router(defense.router, prefix=settings.API_PREFIX)
app.include_router(forensics.router, prefix=settings.API_PREFIX)
app.include_router(safety.router, prefix=settings.API_PREFIX)
app.include_router(audit.router, prefix=settings.API_PREFIX)
app.include_router(complaints.router, prefix=settings.API_PREFIX)
app.include_router(cases.router, prefix=settings.API_PREFIX)
app.include_router(intelligence.router, prefix=settings.API_PREFIX)
app.include_router(notifications.router, prefix=settings.API_PREFIX)
app.include_router(internal_messaging.router, prefix=settings.API_PREFIX)
app.include_router(steganography.router, prefix=settings.API_PREFIX)

@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "ThreatShield-AI Core API",
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "database": engine.url.get_backend_name(),
        "ai_engine": "heuristic_behavioral_pipeline_active"
    }

@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    logger.error(f"Unhandled exception on {request.url}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred while processing the security request."}
    )
