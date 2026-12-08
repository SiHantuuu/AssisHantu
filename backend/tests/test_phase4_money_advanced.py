from datetime import date, timedelta

from fastapi.testclient import TestClient


def test_split_bill_proportional_and_debt_payment(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    # Wallet with 1,000,000
    w = client.post(
        "/api/v1/wallets",
        json={"name": "BCA", "type": "bank", "initial_balance": "1000000"},
        headers=auth_headers,
    ).json()

    # Split Bill: Me=100k, Budi=100k, tax_and_fee=20k -> total=220k, Budi owes 110k
    sb = client.post(
        "/api/v1/split-bills",
        json={
            "title": "Makan Bareng",
            "tax_and_fee": "20000",
            "paid_by_wallet_id": w["id"],
            "items": [
                {"item_name": "Steak", "price": "100000", "assigned_to": "Me"},
                {"item_name": "Pasta", "price": "100000", "assigned_to": "Budi"},
            ],
        },
        headers=auth_headers,
    )
    assert sb.status_code == 201
    assert float(sb.json()["total_amount"]) == 220000.0

    # Wallet balance should now be 780,000
    wallets = client.get("/api/v1/wallets", headers=auth_headers).json()
    assert float(wallets["total_balance"]) == 780000.0

    # Debts should contain 1 receivable from Budi for 110,000
    debts = client.get("/api/v1/debts?type=receivable", headers=auth_headers).json()
    assert len(debts) == 1
    assert debts[0]["person_name"] == "Budi"
    assert float(debts[0]["amount"]) == 110000.0

    # Pay partial 60,000
    pay1 = client.post(
        f"/api/v1/debts/{debts[0]['id']}/pay",
        json={"amount": "60000", "wallet_id": w["id"]},
        headers=auth_headers,
    )
    assert pay1.status_code == 200
    assert pay1.json()["status"] == "partial"

    # Wallet balance should now be 840,000
    wallets2 = client.get("/api/v1/wallets", headers=auth_headers).json()
    assert float(wallets2["total_balance"]) == 840000.0

    # Delete split bill -> deletes associated debt atomically
    del_sb = client.delete(f"/api/v1/split-bills/{sb.json()['id']}", headers=auth_headers)
    assert del_sb.status_code == 204
    assert client.get("/api/v1/debts", headers=auth_headers).json() == []


def test_smart_saving_planner_and_subscriptions(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    w = client.post(
        "/api/v1/wallets",
        json={"name": "BCA", "type": "bank", "initial_balance": "0"},
        headers=auth_headers,
    ).json()

    # Record income 10,000,000 and expense 4,000,000
    client.post(
        "/api/v1/transactions",
        json={"type": "income", "amount": "10000000", "wallet_id": w["id"]},
        headers=auth_headers,
    )
    client.post(
        "/api/v1/transactions",
        json={"type": "expense", "amount": "4000000", "wallet_id": w["id"]},
        headers=auth_headers,
    )

    deadline = (date.today() + timedelta(days=365)).isoformat()
    plan = client.post(
        "/api/v1/saving-goals/smart-plan",
        json={"target_amount": "12000000", "current_amount": "0", "deadline": deadline},
        headers=auth_headers,
    )
    assert plan.status_code == 200
    assert plan.json()["feasibility"] in ("feasible", "tight")
