import os

os.environ["DATABASE_URL"] = "postgresql+psycopg://postgres@127.0.0.1:5432/assisthantu_test"
os.environ["JWT_SECRET_KEY"] = "test-secret-key-for-pytest-only"
os.environ["ADMIN_USERNAME"] = "owner"
os.environ["ADMIN_PASSWORD"] = "testpass123"

from collections.abc import Generator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings

get_settings.cache_clear()

from app.core.database import SessionLocal, engine
from app.core.seed import seed_initial_data
from app.main import app


@pytest.fixture(scope="session", autouse=True)
def setup_test_database() -> Generator[None, None, None]:
    alembic_cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    alembic_cfg.set_main_option("sqlalchemy.url", os.environ["DATABASE_URL"])
    command.downgrade(alembic_cfg, "base")
    command.upgrade(alembic_cfg, "head")
    yield
    engine.dispose()


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        # Clean all data tables between tests while preserving schema & trigger
        db.execute(
            text(
                "TRUNCATE TABLE job_applications, ideas, notes, period_cycles, calendar_events, "
                "stock_price_cache, stock_watchlist, fixed_investments, debts, "
                "split_bill_items, split_bills, saving_goals, subscriptions, "
                "monthly_budgets, transactions, money_categories, wallets, "
                "app_settings, push_subscriptions, users RESTART IDENTITY CASCADE;"
            )
        )
        db.commit()
        seed_initial_data(db)
        yield db
    finally:
        db.close()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def auth_headers(client: TestClient) -> dict[str, str]:
    resp = client.post(
        "/api/v1/auth/login",
        json={"username": "owner", "password": "testpass123"},
    )
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
