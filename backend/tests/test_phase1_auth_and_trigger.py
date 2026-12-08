from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.money import Transaction, Wallet


def test_auth_login_me_and_pin_flow(client: TestClient) -> None:
    # Bad login
    bad = client.post("/api/v1/auth/login", json={"username": "owner", "password": "wrong"})
    assert bad.status_code == 401

    # Valid login
    resp = client.post("/api/v1/auth/login", json={"username": "owner", "password": "testpass123"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["has_pin"] is False
    headers = {"Authorization": f"Bearer {data['access_token']}"}

    # /me
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["username"] == "owner"

    # Set PIN
    pin_resp = client.post(
        "/api/v1/auth/pin",
        json={"pin": "123456", "current_password": "testpass123"},
        headers=headers,
    )
    assert pin_resp.status_code == 200
    assert pin_resp.json()["has_pin"] is True

    # Verify PIN
    assert (
        client.post("/api/v1/auth/verify-pin", json={"pin": "123456"}, headers=headers).status_code
        == 200
    )
    assert (
        client.post("/api/v1/auth/verify-pin", json={"pin": "000000"}, headers=headers).status_code
        == 401
    )


def test_wallet_balance_trigger_insert_update_delete(db_session: Session) -> None:
    from sqlalchemy import select
    from app.models.system import User

    user = db_session.scalar(select(User))
    assert user is not None

    bca = Wallet(user_id=user.id, name="BCA", type="bank")
    gopay = Wallet(user_id=user.id, name="GoPay", type="ewallet")
    db_session.add_all([bca, gopay])
    db_session.commit()
    db_session.refresh(bca)
    db_session.refresh(gopay)

    # 1. Income +1,000,000
    tx_inc = Transaction(user_id=user.id, type="income", amount=Decimal("1000000.00"), wallet_id=bca.id)
    db_session.add(tx_inc)
    db_session.commit()
    db_session.refresh(bca)
    assert bca.balance == Decimal("1000000.00")

    # 2. Expense 150,000 + admin_fee 2,500
    tx_exp = Transaction(
        user_id=user.id,
        type="expense",
        amount=Decimal("150000.00"),
        admin_fee=Decimal("2500.00"),
        wallet_id=bca.id,
    )
    db_session.add(tx_exp)
    db_session.commit()
    db_session.refresh(bca)
    assert bca.balance == Decimal("847500.00")

    # 3. Transfer 200,000 + admin_fee 6,500 from BCA -> GoPay
    tx_trf = Transaction(
        user_id=user.id,
        type="transfer",
        amount=Decimal("200000.00"),
        admin_fee=Decimal("6500.00"),
        wallet_id=bca.id,
        target_wallet_id=gopay.id,
    )
    db_session.add(tx_trf)
    db_session.commit()
    db_session.refresh(bca)
    db_session.refresh(gopay)
    assert bca.balance == Decimal("641000.00")
    assert gopay.balance == Decimal("200000.00")

    # 4. Update transfer amount from 200,000 -> 300,000
    tx_trf.amount = Decimal("300000.00")
    db_session.commit()
    db_session.refresh(bca)
    db_session.refresh(gopay)
    assert bca.balance == Decimal("541000.00")
    assert gopay.balance == Decimal("300000.00")

    # 5. Delete transfer -> balances revert cleanly
    db_session.delete(tx_trf)
    db_session.commit()
    db_session.refresh(bca)
    db_session.refresh(gopay)
    assert bca.balance == Decimal("847500.00")
    assert gopay.balance == Decimal("0.00")
