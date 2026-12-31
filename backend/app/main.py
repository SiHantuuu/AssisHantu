import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import SessionLocal, get_db
from app.core.seed import seed_initial_data
from app.jobs.scheduler import start_scheduler, stop_scheduler
from app.routers import (
    auth,
    calendar_period,
    career,
    dashboard,
    data_portability,
    finance_smart,
    money_advanced,
    money_core,
    productivity_pro,
    push_settings,
    relationship,
    search,
    shared_spaces,
    stocks,
    todos,
    uploads,
    workspace,
)

logger = logging.getLogger(__name__)
settings = get_settings()

_WEAK_JWT_SECRETS = {
    "dev-secret-change-in-production",
    "replace_with_64_char_random_hex_string",
    "changeme",
    "secret",
}


def _check_runtime_security() -> None:
    cfg = get_settings()
    if cfg.JWT_SECRET_KEY in _WEAK_JWT_SECRETS or len(cfg.JWT_SECRET_KEY) < 32:
        msg = "JWT_SECRET_KEY lemah atau masih memakai nilai default (minimal 32 karakter acak)."
        if cfg.is_production:
            raise RuntimeError(msg)
        logger.warning("SECURITY WARNING: %s", msg)


@asynccontextmanager
async def lifespan(_: FastAPI):
    _check_runtime_security()
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    db = SessionLocal()
    try:
        seed_initial_data(db)
    except Exception:
        db.rollback()
    finally:
        db.close()
    start_scheduler()
    try:
        yield
    finally:
        stop_scheduler()


app = FastAPI(
    title="AssistHantu API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.api_docs_enabled else None,
    redoc_url="/redoc" if settings.api_docs_enabled else None,
    openapi_url="/openapi.json" if settings.api_docs_enabled else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")
app.include_router(money_core.router, prefix="/api/v1")
app.include_router(money_advanced.router, prefix="/api/v1")
app.include_router(finance_smart.router, prefix="/api/v1")
app.include_router(data_portability.router, prefix="/api/v1")
app.include_router(stocks.router, prefix="/api/v1")
app.include_router(calendar_period.router, prefix="/api/v1")
app.include_router(productivity_pro.router, prefix="/api/v1")
app.include_router(workspace.router, prefix="/api/v1")
app.include_router(career.router, prefix="/api/v1")
app.include_router(push_settings.router, prefix="/api/v1")
app.include_router(relationship.router, prefix="/api/v1")
app.include_router(search.router, prefix="/api/v1")
app.include_router(shared_spaces.router, prefix="/api/v1")
app.include_router(todos.router, prefix="/api/v1")
app.include_router(uploads.router, prefix="/api/v1")


@app.get("/api/v1/health", tags=["system"])
def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "unavailable"
    return {"status": "ok", "db": db_status}
