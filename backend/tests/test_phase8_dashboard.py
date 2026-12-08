from fastapi.testclient import TestClient


def test_dashboard_summary_and_settings(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    w = client.post(
        "/api/v1/wallets",
        json={"name": "BCA", "type": "bank", "initial_balance": "2000000"},
        headers=auth_headers,
    )
    assert w.status_code == 201

    dash = client.get("/api/v1/dashboard/summary", headers=auth_headers)
    assert dash.status_code == 200
    body = dash.json()
    assert float(body["liquid_balance"]) == 2000000.0
    assert float(body["net_worth"]) >= 2000000.0
    assert "period_status" in body
    assert "upcoming_events" in body
    assert "mini_watchlist" in body

    upd = client.put(
        "/api/v1/settings",
        json={"yahoo_calendar": {"mode": "ics", "ics_url": "https://example.com/cal.ics"}},
        headers=auth_headers,
    )
    assert upd.status_code == 200
    assert upd.json()["yahoo_calendar"]["ics_url"] == "https://example.com/cal.ics"
