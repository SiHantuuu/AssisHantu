from datetime import date, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models.money import FixedInvestment, NetWorthSnapshot, Wallet
from app.routers.money_advanced import compute_fixed_investment_metrics
from app.services.stocks import build_watchlist_summary

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")


def upsert_net_worth_snapshot(
    db: Session, user_id: int, snapshot_date: date | None = None
) -> NetWorthSnapshot:
    ref_date = snapshot_date or datetime.now(JAKARTA_TZ).date()

    liquid_balance = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Wallet.balance), 0)).where(Wallet.user_id == user_id)
        )
        or 0
    )
    fixed_items = db.scalars(
        select(FixedInvestment).where(FixedInvestment.user_id == user_id)
    ).all()
    fixed_total = Decimal("0.00")
    for inv in fixed_items:
        m = compute_fixed_investment_metrics(inv, ref_date)
        fixed_total += Decimal(str(m["current_value"]))

    stock_summary = build_watchlist_summary(db, user_id)
    stock_total = Decimal(stock_summary.total_portfolio_idr)
    net_worth = liquid_balance + fixed_total + stock_total

    stmt = (
        pg_insert(NetWorthSnapshot)
        .values(
            user_id=user_id,
            snapshot_date=ref_date,
            liquid_balance=liquid_balance,
            fixed_investment_total=fixed_total,
            stock_portfolio_idr=stock_total,
            net_worth=net_worth,
        )
        .on_conflict_do_update(
            constraint="uq_net_worth_snapshots_user_date",
            set_={
                "liquid_balance": liquid_balance,
                "fixed_investment_total": fixed_total,
                "stock_portfolio_idr": stock_total,
                "net_worth": net_worth,
            },
        )
    )
    db.execute(stmt)
    db.commit()

    row = db.scalar(
        select(NetWorthSnapshot).where(
            NetWorthSnapshot.user_id == user_id,
            NetWorthSnapshot.snapshot_date == ref_date,
        )
    )
    assert row is not None
    return row


def list_net_worth_history(
    db: Session, user_id: int, range_key: str = "3m"
) -> list[dict[str, str]]:
    # Always ensure today's snapshot is fresh
    today = datetime.now(JAKARTA_TZ).date()
    upsert_net_worth_snapshot(db, user_id, today)

    stmt = select(NetWorthSnapshot).where(NetWorthSnapshot.user_id == user_id)
    if range_key == "3m":
        stmt = stmt.where(NetWorthSnapshot.snapshot_date >= today - timedelta(days=90))
    elif range_key == "1y":
        stmt = stmt.where(NetWorthSnapshot.snapshot_date >= today - timedelta(days=365))
    stmt = stmt.order_by(NetWorthSnapshot.snapshot_date.asc())

    rows = db.scalars(stmt).all()
    return [
        {
            "date": r.snapshot_date.isoformat(),
            "liquid_balance": str(r.liquid_balance),
            "fixed_investment_total": str(r.fixed_investment_total),
            "stock_portfolio_idr": str(r.stock_portfolio_idr),
            "net_worth": str(r.net_worth),
        }
        for r in rows
    ]
