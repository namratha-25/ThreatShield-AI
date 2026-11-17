import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional

class Settings(BaseSettings):
    PROJECT_NAME: str = "ThreatShield-AI"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")

    # Server & API
    PORT: int = int(os.getenv("PORT", "8000"))
    API_PREFIX: str = "/api"

    # JWT & Auth
    JWT_SECRET: str = os.getenv(
        "JWT_SECRET",
        "threatshield-ai-demo-secret-key-2026-secure-default"
    )

    def validate_production_security(self):
        if self.ENVIRONMENT.lower() in ("production", "prod"):
            if (
                self.JWT_SECRET == "threatshield-ai-demo-secret-key-2026-secure-default"
                or len(self.JWT_SECRET) < 32
            ):
                raise ValueError(
                    "Production requires a custom JWT_SECRET of at least 32 characters."
                )

    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    # Database (Defaults to SQLite async engine for out-of-the-box local operation)
    FRONTEND_ORIGIN: Optional[str] = os.getenv("FRONTEND_ORIGIN", None)
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./data/threatshield.db")

    # Optional Supabase integration
    SUPABASE_URL: Optional[str] = os.getenv("SUPABASE_URL", None)
    SUPABASE_ANON_KEY: Optional[str] = os.getenv("SUPABASE_ANON_KEY", None)
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = os.getenv("SUPABASE_SERVICE_ROLE_KEY", None)

    # Optional LLM API integration
    GEMINI_API_KEY: Optional[str] = os.getenv("GEMINI_API_KEY", None)
    OPENAI_API_KEY: Optional[str] = os.getenv("OPENAI_API_KEY", None)

    # Uploads directory
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "./uploads")
    DATA_DIR: str = os.getenv("DATA_DIR", "./data")

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()
settings.validate_production_security()
