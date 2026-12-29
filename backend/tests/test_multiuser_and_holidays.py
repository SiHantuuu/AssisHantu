from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.money import MoneyCategory
from app.models.productivity import CalendarEvent


def test_firebase_login_allowlist_and_isolation(
    client: TestClient, db_session: Session, monkeypatch
) -> None:
    # 1. Mock Firebase token verification + ALLOWED_EMAILS
    monkeypatch.setenv("ALLOWED_EMAILS", "teman1@gmail.com,teman2@gmail.com")
    from app.core.config import get_settings

    get_settings.cache_clear()

    def fake_verify_token(id_token: str) -> dict[str, object]:
        if id_token == "tok_teman1":
            return {
                "uid": "fb-uid-1",
                "email": "teman1@gmail.com",
                "email_verified": True,
                "name": "Teman Satu",
                "picture": "https://example.com/1.png",
            }
        if id_token == "tok_teman2":
            return {
                "uid": "fb-uid-2",
                "email": "teman2@gmail.com",
                "email_verified": True,
                "name": "Teman Dua",
                "picture": "https://example.com/2.png",
            }
        return {
            "uid": "fb-uid-outsider",
            "email": "outsider@gmail.com",
            "email_verified": True,
            "name": "Outsider",
        }

    with patch("app.routers.auth.verify_firebase_id_token", side_effect=fake_verify_token):
        # Outsider should be blocked with 403
        resp_out = client.post("/api/v1/auth/firebase", json={"id_token": "tok_outsider"})
        assert resp_out.status_code == 403

        # Teman 1 logs in -> JIT created + default categories seeded
        resp1 = client.post("/api/v1/auth/firebase", json={"id_token": "tok_teman1"})
        assert resp1.status_code == 200
        tok1 = resp1.json()["access_token"]

        # Teman 2 logs in -> JIT created
        resp2 = client.post("/api/v1/auth/firebase", json={"id_token": "tok_teman2"})
        assert resp2.status_code == 200
        tok2 = resp2.json()["access_token"]

    h1 = {"Authorization": f"Bearer {tok1}"}
    h2 = {"Authorization": f"Bearer {tok2}"}

    # Verify /auth/me reports is_google_user=True and email
    me1 = client.get("/api/v1/auth/me", headers=h1)
    assert me1.status_code == 200
    assert me1.json()["email"] == "teman1@gmail.com"
    assert me1.json()["is_google_user"] is True

    # Verify default categories were seeded for Teman 1
    cats1 = client.get("/api/v1/categories", headers=h1)
    assert cats1.status_code == 200
    assert len(cats1.json()) > 0

    # Teman 1 creates wallet, note, and career application
    w1 = client.post(
        "/api/v1/wallets",
        headers=h1,
        json={"name": "BCA Teman 1", "type": "bank", "balance": 5000000},
    )
    assert w1.status_code == 201
    n1 = client.post(
        "/api/v1/notes",
        headers=h1,
        json={"title": "Rahasia Teman 1", "content": "Private"},
    )
    assert n1.status_code == 201
    c1 = client.post(
        "/api/v1/career/applications",
        headers=h1,
        json={"company_name": "PT Rahasia", "role_title": "Backend"},
    )
    assert c1.status_code == 201

    # Teman 2 must NOT see Teman 1's wallet, note, or career application
    assert len(client.get("/api/v1/wallets", headers=h2).json()["items"]) == 0
    assert len(client.get("/api/v1/notes", headers=h2).json()) == 0
    assert client.get("/api/v1/career/applications", headers=h2).json()["summary"]["total"] == 0

    # Teman 2 cannot delete Teman 1's note
    del_resp = client.delete(f"/api/v1/notes/{n1.json()['id']}", headers=h2)
    assert del_resp.status_code == 404

    # Cleanup env cache
    monkeypatch.delenv("ALLOWED_EMAILS", raising=False)
    get_settings.cache_clear()


def test_seed_holidays_cached_in_db(
    client: TestClient, auth_headers: dict[str, str], db_session: Session
) -> None:
    sample_ics = """BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:id-holiday-2026-08-17
SUMMARY:Hari Kemerdekaan RI
DTSTART;VALUE=DATE:20260817
END:VEVENT
END:VCALENDAR
"""
    fetch_calls = 0

    class FakeResponse:
        text = sample_ics

        def raise_for_status(self) -> None:
            return None

    async def fake_get(self, url: str, *args, **kwargs):
        nonlocal fetch_calls
        fetch_calls += 1
        return FakeResponse()

    with patch("httpx.AsyncClient.get", new=fake_get):
        # First call seeds from ICS + curated observances
        r1 = client.post("/api/v1/calendar/seed-holidays?year=2026", headers=auth_headers)
        assert r1.status_code == 200
        body1 = r1.json()
        assert body1["status"] == "ok"
        assert body1["inserted_or_updated"] > 10
        assert fetch_calls == 1

        # Second call without force=true hits DB cache -> 0 external fetches
        r2 = client.post("/api/v1/calendar/seed-holidays?year=2026", headers=auth_headers)
        assert r2.status_code == 200
        assert r2.json()["status"] == "already_cached"
        assert fetch_calls == 1

    events = db_session.scalars(
        select(CalendarEvent).where(CalendarEvent.source.in_(["holiday", "observance"]))
    ).all()
    assert any(e.source == "holiday" and "Kemerdekaan" in e.title for e in events)
    assert any(e.source == "observance" and "Hari Bumi" in e.title for e in events)


def test_verify_firebase_token_uses_public_key_without_service_account(monkeypatch) -> None:
    from app.core.config import get_settings
    from app.routers.auth import verify_firebase_id_token

    monkeypatch.setenv("FIREBASE_CREDENTIALS_PATH", "")
    monkeypatch.setenv("FIREBASE_PROJECT_ID", "assisthantu")
    get_settings.cache_clear()

    called_with: dict[str, object] = {}

    def fake_verify(
        token: str,
        req: object,
        audience: str | None = None,
        clock_skew_in_seconds: int = 0,
    ) -> dict[str, object]:
        called_with["token"] = token
        called_with["audience"] = audience
        called_with["clock_skew_in_seconds"] = clock_skew_in_seconds
        return {"uid": "u-pub", "email": "user@gmail.com"}

    with patch("google.oauth2.id_token.verify_firebase_token", side_effect=fake_verify):
        result = verify_firebase_id_token("sample-jwt")

    assert result["email"] == "user@gmail.com"
    assert called_with == {
        "token": "sample-jwt",
        "audience": "assisthantu",
        "clock_skew_in_seconds": 60,
    }
    get_settings.cache_clear()
