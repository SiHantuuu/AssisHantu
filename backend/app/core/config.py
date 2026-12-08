from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = "postgresql+psycopg://postgres:changeme_db@localhost:5432/assisthantu"
    JWT_SECRET_KEY: str = "dev-secret-change-in-production"
    JWT_EXPIRE_MINUTES: int = 43200
    ADMIN_USERNAME: str = "owner"
    ADMIN_PASSWORD: str = "changeme123"

    CORS_ORIGINS: str = "http://localhost:5173"
    TZ: str = "Asia/Jakarta"

    AI_VISION_PROVIDER: str = "gemini"
    AI_VISION_API_KEY: str = ""

    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_CLAIM_EMAIL: str = "mailto:owner@example.com"

    YAHOO_CALENDAR_ICS_URL: str = ""
    UPLOAD_DIR: str = "./uploads"

    FIREBASE_CREDENTIALS_PATH: str = ""
    FIREBASE_PROJECT_ID: str = ""
    ALLOWED_EMAILS: str = ""

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def allowed_emails_set(self) -> set[str]:
        return {e.strip().lower() for e in self.ALLOWED_EMAILS.split(",") if e.strip()}


@lru_cache
def get_settings() -> Settings:
    return Settings()
