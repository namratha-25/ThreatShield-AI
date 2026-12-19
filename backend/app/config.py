import os
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional


def _parse_bool(val: Optional[str], default: bool) -> bool:
    if val is None or val.strip() == "":
        return default
    return val.strip().lower() in ("1", "true", "yes", "on")


class Settings(BaseSettings):
    PROJECT_NAME: str = "ThreatShield-AI"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")

    # Controlled Demo Mode:
    # - In development/testing, defaults to True unless DEMO_MODE=false
    # - In production, defaults to False unless DEMO_MODE=true
    DEMO_MODE: bool = _parse_bool(
        os.getenv("DEMO_MODE"),
        default=(os.getenv("ENVIRONMENT", "development").lower() != "production")
    )

    # Server & API
    PORT: int = int(os.getenv("PORT", "8000"))
    API_PREFIX: str = "/api"

    # JWT & Auth
    JWT_SECRET: str = os.getenv("JWT_SECRET", "threatshield-ai-demo-secret-key-2026-secure-default")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    # OTP & Rate Limiting
    OTP_EXPIRE_MINUTES: int = 5
    OTP_MAX_ATTEMPTS: int = 5
    LOGIN_RATE_LIMIT_ATTEMPTS: int = 5
    LOGIN_RATE_LIMIT_WINDOW_SECONDS: int = 60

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
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "./uploads")
    DATA_DIR: str = os.getenv("DATA_DIR", "./data")

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def database_backend_label(self) -> str:
        url = (self.DATABASE_URL or "").lower()
        if "postgres" in url:
            return "PostgreSQL"
        if "sqlite" in url:
            return "SQLite"
        return "Relational SQL"


settings = Settings()
