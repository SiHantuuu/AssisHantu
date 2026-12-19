from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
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
    money_advanced,
    money_core,
    push_settings,
    stocks,
    workspace,
)

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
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
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")
app.include_router(money_core.router, prefix="/api/v1")
app.include_router(money_advanced.router, prefix="/api/v1")
app.include_router(stocks.router, prefix="/api/v1")
app.include_router(calendar_period.router, prefix="/api/v1")
app.include_router(workspace.router, prefix="/api/v1")
app.include_router(career.router, prefix="/api/v1")
app.include_router(push_settings.router, prefix="/api/v1")

_upload_dir = Path(settings.UPLOAD_DIR)
_upload_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(_upload_dir)), name="uploads")


@app.get("/api/v1/health", tags=["system"])
def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "unavailable"
    return {"status": "ok", "db": db_status}
