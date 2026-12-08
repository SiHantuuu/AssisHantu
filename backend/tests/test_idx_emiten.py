from decimal import Decimal
from unittest.mock import patch

from fastapi.testclient import TestClient


def test_idx_directory_search_sector_pagination_and_batch_cache(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    # 1. Auto-seeds all 900+ Indonesian IDX emiten on first request
    r_all = client.get("/api/v1/stocks/idx?page=1&limit=20", headers=auth_headers)
    assert r_all.status_code == 200
    body = r_all.json()
    assert body["total"] >= 900
    assert len(body["items"]) == 20

    # 2. Search by code (BBCA)
    r_bbca = client.get("/api/v1/stocks/idx?q=BBCA", headers=auth_headers)
    assert r_bbca.status_code == 200
    items_bbca = r_bbca.json()["items"]
    assert any(i["symbol"] == "BBCA.JK" and i["code"] == "BBCA" for i in items_bbca)

    # 3. Sectors endpoint & filter
    r_sec = client.get("/api/v1/stocks/idx/sectors", headers=auth_headers)
    assert r_sec.status_code == 200
    sectors = r_sec.json()
    assert any(s["sector"] == "Keuangan" and s["count"] > 50 for s in sectors)

    r_fin = client.get("/api/v1/stocks/idx?sector=Keuangan&limit=10", headers=auth_headers)
    assert r_fin.status_code == 200
    assert all(i["sector"] == "Keuangan" for i in r_fin.json()["items"])

    # 3b. Syariah, LQ45, and Board/Health filters
    r_syariah = client.get("/api/v1/stocks/idx?syariah=true&limit=10", headers=auth_headers)
    assert r_syariah.status_code == 200
    assert all(i["is_syariah"] is True for i in r_syariah.json()["items"])

    r_fca = client.get("/api/v1/stocks/idx?board=Pemantauan%20Khusus&limit=10", headers=auth_headers)
    assert r_fca.status_code == 200
    assert all(i["board"] == "Pemantauan Khusus" for i in r_fca.json()["items"])

    r_healthy = client.get("/api/v1/stocks/idx?board=healthy&limit=10", headers=auth_headers)
    assert r_healthy.status_code == 200
    assert all(i["board"] != "Pemantauan Khusus" for i in r_healthy.json()["items"])

    r_lq45 = client.get("/api/v1/stocks/idx?lq45=true&limit=50", headers=auth_headers)
    assert r_lq45.status_code == 200
    assert r_lq45.json()["total"] == 45

    # 4. Batch quotes with 15-min DB cache (0 repeated fetches)
    fetch_calls = 0

    async def fake_batch(symbols: list[str]) -> dict[str, dict[str, object]]:
        nonlocal fetch_calls
        fetch_calls += 1
        return {
            s: {
                "current_price": Decimal("9500.00"),
                "previous_close": Decimal("9400.00"),
                "change_amount": Decimal("100.00"),
                "change_percent": Decimal("1.0638"),
                "currency": "IDR",
            }
            for s in symbols
        }

    with patch("app.services.idx_emiten._fetch_batch_quotes_async", side_effect=fake_batch):
        q1 = client.post(
            "/api/v1/stocks/idx/quote-batch",
            headers=auth_headers,
            json={"symbols": ["BBCA.JK", "BBRI.JK"]},
        )
        assert q1.status_code == 200
        assert q1.json()["BBCA.JK"]["current_price"] == "9500.00"
        assert fetch_calls == 1

        # Second call within 15 min -> served from stock_price_cache, 0 new calls
        q2 = client.post(
            "/api/v1/stocks/idx/quote-batch",
            headers=auth_headers,
            json={"symbols": ["BBCA.JK", "BBRI.JK"]},
        )
        assert q2.status_code == 200
        assert fetch_calls == 1
