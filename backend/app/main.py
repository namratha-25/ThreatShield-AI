import json
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from sqlalchemy import select, text
from starlette.exceptions import HTTPException as StarletteHTTPException

from backend.app.config import settings
from backend.app.core import log_redaction
from backend.app.core.uploads import BodySizeLimit
from backend.app.database import engine, Base, AsyncSessionLocal
from backend.app.models.case import Case
from backend.app.i18n import get_language, translate
from backend.app.ml.classifier import load_models
from backend.app.services import threat_intel
from backend.app.services.scam_alert_service import create_scheduler
from backend.app.services.seeder import seed_database
from backend.app.routers import auth, defense, forensics, safety, audit, complaints, cases, intelligence, notifications, internal_messaging, steganography, quiz, scan, scam_alerts, internal

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
log_redaction.install()
logger = logging.getLogger("threatshield.main")
# httpx logs the address of every request, which contains the links that people scan.
logging.getLogger("httpx").setLevel(logging.WARNING)
# At debug level it logs every value written to the database.
logging.getLogger("aiosqlite").setLevel(logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Run safe schema migrations then create any new tables
    logger.info("Initializing ThreatShield-AI database schema...")
    async with engine.begin() as conn:
        if conn.dialect.name == "postgresql":
            # Several function instances can start at once on Vercel. One creates the tables, the rest wait.
            await conn.execute(text("SELECT pg_advisory_xact_lock(7270001)"))
        from backend.app.database import run_safe_migrations
        await conn.run_sync(run_safe_migrations)
        await conn.run_sync(Base.metadata.create_all)

    # Run seeder. On Vercel a cold start must stay fast, so it seeds once and then skips.
    async with AsyncSessionLocal() as session:
        try:
            already_seeded = settings.on_vercel and (await session.execute(
                select(Case.id).where(Case.case_number == "CAS-2026-7820").limit(1))).first() is not None
            if not already_seeded:
                if session.bind.dialect.name == "postgresql":
                    await session.execute(text("SELECT pg_advisory_xact_lock(7270002)"))
                await seed_database(session)
        except Exception as e:
            logger.error(f"Seeder warning: {e}", exc_info=True)

    load_models()
    threat_intel.load_lists()

    # A serverless function has no process that stays alive, so the weekly job runs from Vercel cron
    # (POST/GET /api/internal/weekly-alerts) instead of APScheduler.
    app.state.scheduler = None
    if not settings.on_vercel:
        app.state.scheduler = create_scheduler()
        app.state.scheduler.start()

    logger.info("ThreatShield-AI core engine initialized and ready.")
    yield
    # Shutdown
    logger.info("Shutting down ThreatShield-AI backend...")
    if app.state.scheduler:
        app.state.scheduler.shutdown(wait=False)
    await engine.dispose()


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Unified Cyber Defense, Digital Forensics, and Public Cyber Safety Platform",
    lifespan=lifespan
)


def server_error(request: Request, exc: Exception) -> JSONResponse:
    """The details go to the log only. The query string is left out because a download link can hold a login token."""
    logger.error("Unhandled exception on %s %s: %s", request.method, request.url.path, type(exc).__name__, exc_info=exc)
    return JSONResponse(
        status_code=500,
        content={"detail": translate("An internal server error occurred while processing the security request.", get_language(request))}
    )


app.add_middleware(BodySizeLimit)


# Security Headers Middleware
@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    try:
        response = await call_next(request)
    except Exception as exc:
        # Caught here and not only in the handler below, so the answer still gets the CORS headers
        # and the web page can show the message
        response = server_error(request, exc)
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    # Allow FastAPI Swagger UI inline scripts/styles on /docs and /redoc while keeping strict default CSP on API responses
    if request.url.path.startswith(("/docs", "/redoc")):
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; img-src 'self' data: https://fastapi.tiangolo.com; frame-ancestors 'none'"
        )
    else:
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
        )
    return response


# Enable CORS for frontend Vite dev server, Vercel deployment & local preview
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "https://threat-shield-ai-six.vercel.app",
    ],
    allow_origin_regex=r"^https?://((localhost|127\.0\.0\.1)(:[0-9]+)?|threat-shield-ai.*\.vercel\.app)$",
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
app.include_router(quiz.router, prefix=settings.API_PREFIX)
app.include_router(scan.router, prefix=settings.API_PREFIX)
app.include_router(scam_alerts.router, prefix=settings.API_PREFIX)
app.include_router(audit.router, prefix=settings.API_PREFIX)
app.include_router(complaints.router, prefix=settings.API_PREFIX)
app.include_router(cases.router, prefix=settings.API_PREFIX)
app.include_router(intelligence.router, prefix=settings.API_PREFIX)
app.include_router(notifications.router, prefix=settings.API_PREFIX)
app.include_router(internal_messaging.router, prefix=settings.API_PREFIX)
app.include_router(steganography.router, prefix=settings.API_PREFIX)
app.include_router(internal.router, prefix=settings.API_PREFIX)


@app.get("/")
async def api_root():
    return {
        "service": "ThreatShield-AI API",
        "version": settings.VERSION,
        "status": "operational",
        "docs": "/docs",
        "health": "/api/health"
    }


@app.get("/api/health")
async def health_check():
    db_type = settings.database_backend_label
    return {
        "status": "healthy",
        "service": "ThreatShield-AI Core API",
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "demo_mode": settings.DEMO_MODE,
        "database": f"{db_type.lower()}_operational",
        "database_backend": db_type,
        "ai_engine": "rule_and_evidence_grounded_pipeline"
    }


ERROR_LIMITS = ("min_length", "max_length", "gt", "ge", "lt", "le", "expected")


@app.exception_handler(StarletteHTTPException)
async def http_error_in_language(request: Request, exc: StarletteHTTPException):
    """Every error the app raises on purpose, in the language of the request."""
    if isinstance(exc.detail, str):
        exc.detail = translate(exc.detail, get_language(request))
    return await http_exception_handler(request, exc)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request, exc):
    """
    422 without echoing the rejected input: the default handler repeats it back, which
    leaks whatever was sent (passwords, PINs) and turns NaN or broken unicode into a 500.
    """
    # ctx holds our own limits, such as max_length. The web page needs them to word the error in Telugu or Hindi
    errors = [{"type": e["type"], "loc": e["loc"], "msg": e["msg"],
               "ctx": {k: v for k, v in e.get("ctx", {}).items() if k in ERROR_LIMITS}} for e in exc.errors()]
    return Response(
        content=json.dumps({"detail": errors}),  # ASCII-escaped, so any text is encodable
        status_code=422,
        media_type="application/json",
    )


@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    return server_error(request, exc)
