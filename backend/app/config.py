import os
from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional


DEFAULT_JWT_SECRET = "threatshield-ai-demo-secret-key-2026-secure-default"
# Both are published in the repository, so anyone could sign a login token with them
PUBLIC_JWT_SECRETS = (DEFAULT_JWT_SECRET, "replace_with_a_random_secret_at_least_32_characters")


# Vercel sets VERCEL=1 in every build and function. Its disk is read-only except /tmp.
ON_VERCEL = os.getenv("VERCEL", "").strip().lower() in ("1", "true")


class Settings(BaseSettings):
    PROJECT_NAME: str = "ThreatShield-AI"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")

    # Controlled Demo Mode:
    # - In development/testing, defaults to True unless DEMO_MODE=false
    # - In production, defaults to False unless DEMO_MODE=true
    DEMO_MODE: Optional[bool] = None

    # Server & API
    PORT: int = int(os.getenv("PORT", "8000"))
    API_PREFIX: str = "/api"

    # JWT & Auth
    JWT_SECRET: str = DEFAULT_JWT_SECRET
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    # OTP & Rate Limiting
    OTP_EXPIRE_MINUTES: int = 5
    OTP_MAX_ATTEMPTS: int = 5
    LOGIN_RATE_LIMIT_ATTEMPTS: int = 5
    LOGIN_RATE_LIMIT_WINDOW_SECONDS: int = 60
    # Turn on only behind a reverse proxy that sets X-Forwarded-For. Otherwise a caller could
    # send a new address with every request and never reach a limit.
    TRUST_PROXY_HEADERS: bool = False

    # Database (Defaults to SQLite async engine for local dev; supports PostgreSQL / Supabase)
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./data/threatshield.db")

    # Optional Supabase integration
    SUPABASE_URL: Optional[str] = os.getenv("SUPABASE_URL", None)
    SUPABASE_ANON_KEY: Optional[str] = os.getenv("SUPABASE_ANON_KEY", None)
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = os.getenv("SUPABASE_SERVICE_ROLE_KEY", None)

    # Optional LLM API integration
    GEMINI_API_KEY: Optional[str] = os.getenv("GEMINI_API_KEY", None)
    OPENAI_API_KEY: Optional[str] = os.getenv("OPENAI_API_KEY", None)

    # Optional VirusTotal lookups for /api/scan. SecretStr, so printing the settings does not show it.
    VIRUSTOTAL_API_KEY: SecretStr = SecretStr("")

    # Optional email for the weekly scam alerts. Emails are skipped while any of these is empty.
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587  # 587 uses STARTTLS, 465 uses SSL
    SMTP_USER: str = ""
    SMTP_PASSWORD: SecretStr = SecretStr("")
    SMTP_FROM: str = ""

    # Uploads directory
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "/tmp/uploads" if ON_VERCEL else "./uploads")
    DATA_DIR: str = os.getenv("DATA_DIR", "/tmp/data" if ON_VERCEL else "./data")

    # Vercel cron calls /api/internal/weekly-alerts with "Authorization: Bearer <CRON_SECRET>".
    # The endpoint stays switched off while this is empty.
    CRON_SECRET: SecretStr = SecretStr("")

    # Demo accounts in production. Without a password the accounts of that group are not created,
    # so the passwords written in the README never work on a deployed site.
    DEMO_CITIZEN_PASSWORD: SecretStr = SecretStr("")
    DEMO_INVESTIGATOR_PASSWORD: SecretStr = SecretStr("")
    DEMO_ADMIN_PASSWORD: SecretStr = SecretStr("")

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() in ("production", "prod")

    @model_validator(mode="after")
    def _demo_mode_default(self):
        # Here and not from os.getenv, so ENVIRONMENT=production in .env turns demo mode off too
        if self.DEMO_MODE is None:
            self.DEMO_MODE = not self.is_production
        return self

    def validate_production_security(self) -> None:
        """Refuses to start in production with a JWT secret that is public or easy to guess."""
        if self.is_production and (self.JWT_SECRET in PUBLIC_JWT_SECRETS or len(self.JWT_SECRET.strip()) < 32):
            raise ValueError("Production requires a custom JWT_SECRET of at least 32 characters.")

    @property
    def on_vercel(self) -> bool:
        return ON_VERCEL

    def validate_vercel_environment(self) -> None:
        """On Vercel the disk is temporary, so the data and the evidence must live outside it."""
        if not ON_VERCEL:
            return
        problems = []
        if not (self.DATABASE_URL or "").lower().startswith(("postgres://", "postgresql://", "postgresql+asyncpg://")):
            problems.append("DATABASE_URL must be a Postgres URL (SQLite is not allowed on Vercel)")
        if not (self.SUPABASE_URL and self.SUPABASE_SERVICE_ROLE_KEY):
            problems.append("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for evidence storage")
        if not self.is_production:
            problems.append("ENVIRONMENT must be production")
        if problems:
            raise ValueError("Vercel configuration: " + "; ".join(problems) + ".")

    @property
    def database_backend_label(self) -> str:
        url = (self.DATABASE_URL or "").lower()
        if "postgres" in url:
            return "PostgreSQL"
        if "sqlite" in url:
            return "SQLite"
        return "Relational SQL"


settings = Settings()
settings.validate_production_security()
settings.validate_vercel_environment()
