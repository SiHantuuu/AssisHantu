from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient


def test_wallets_transactions_and_budgets_flow(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    # Create wallet with initial balance 5,000,000
    w1 = client.post(
        "/api/v1/wallets",
        json={"name": "BCA", "type": "bank", "initial_balance": "5000000"},
        headers=auth_headers,
    )
    assert w1.status_code == 201
    w1_id = w1.json()["id"]
    assert float(w1.json()["balance"]) == 5000000.0

    # List categories & pick an expense category
    cats = client.get("/api/v1/categories?type=expense", headers=auth_headers).json()
    food_cat_id = cats[0]["id"]

    now_jkt = datetime.now(ZoneInfo("Asia/Jakarta"))
    month_year = f"{now_jkt.year:04d}-{now_jkt.month:02d}"

    # Set budget 1,000,000
    b = client.put(
        "/api/v1/budgets",
        json={"category_id": food_cat_id, "month_year": month_year, "limit_amount": "1000000"},
        headers=auth_headers,
    )
    assert b.status_code == 200
    assert b.json()["status"] == "safe"

    # Expense 850,000 -> warning (85%)
    tx = client.post(
        "/api/v1/transactions",
        json={
            "type": "expense",
            "amount": "850000",
            "wallet_id": w1_id,
            "category_id": food_cat_id,
            "note": "Makan malam",
        },
        headers=auth_headers,
    )
    assert tx.status_code == 201

    budgets = client.get(f"/api/v1/budgets?month={month_year}", headers=auth_headers).json()
    assert budgets[0]["status"] == "warning"
    assert budgets[0]["percent"] == 85.0

    # Reports overview
    rep = client.get("/api/v1/reports/overview?months=3", headers=auth_headers)
    assert rep.status_code == 200
    assert len(rep.json()["monthly_cashflow"]) == 3
    assert len(rep.json()["expense_by_category"]) >= 1

    # Wallets period=daily vs monthly
    w_daily = client.get("/api/v1/wallets?period=daily", headers=auth_headers)
    assert w_daily.status_code == 200
    assert float(w_daily.json()["total_monthly_expense"]) == 850000.0
