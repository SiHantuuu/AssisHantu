from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_ENV: str = "development"
    ENABLE_API_DOCS: bool | None = None

    DATABASE_URL: str = "postgresql+psycopg://postgres:changeme_db@localhost:5432/assisthantu"
    JWT_SECRET_KEY: str = "dev-secret-change-in-production"
    JWT_EXPIRE_MINUTES: int = 10080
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
    ALLOW_OPEN_REGISTRATION: bool = False
    MAX_USERS: int = 0

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.strip().lower() in {"prod", "production"}

    @property
    def api_docs_enabled(self) -> bool:
        if self.ENABLE_API_DOCS is not None:
            return self.ENABLE_API_DOCS
        return not self.is_production

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def allowed_emails_set(self) -> set[str]:
        return {e.strip().lower() for e in self.ALLOWED_EMAILS.split(",") if e.strip()}


@lru_cache
def get_settings() -> Settings:
    return Settings()
