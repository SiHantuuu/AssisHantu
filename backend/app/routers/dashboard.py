from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Any
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.money import FixedInvestment, Transaction, Wallet
from app.models.productivity import CalendarEvent
from app.models.system import User
from app.routers.money_advanced import compute_fixed_investment_metrics
from app.services.money_core import _month_bounds_utc
from app.services.period import compute_period_prediction
from app.services.stocks import build_watchlist_summary

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
router = APIRouter(prefix="/dashboard", tags=["dashboard"], dependencies=[Depends(get_current_user)])


@router.get("/summary")
def get_dashboard_summary(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    now_jkt = datetime.now(JAKARTA_TZ)
    month_year = f"{now_jkt.year:04d}-{now_jkt.month:02d}"
    start_utc, end_utc = _month_bounds_utc(month_year)

    liquid_balance = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Wallet.balance), 0)).where(Wallet.user_id == current_user.id)
        )
        or 0
    )
    fixed_items = db.scalars(
        select(FixedInvestment).where(FixedInvestment.user_id == current_user.id)
    ).all()
    fixed_principal = Decimal("0.00")
    fixed_accrued = Decimal("0.00")
    fixed_total = Decimal("0.00")
    today_jkt = now_jkt.date()
    for inv in fixed_items:
        m = compute_fixed_investment_metrics(inv, today_jkt)
        fixed_principal += Decimal(inv.principal_amount)
        fixed_accrued += Decimal(str(m["accrued_net_return"]))
        fixed_total += Decimal(str(m["current_value"]))

    stock_summary = build_watchlist_summary(db, current_user.id)
    stock_total = stock_summary.total_portfolio_idr
    net_worth = liquid_balance + fixed_total + stock_total

    monthly_income = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Transaction.amount), 0)).where(
                Transaction.user_id == current_user.id,
                Transaction.type == "income",
                Transaction.transaction_date >= start_utc,
                Transaction.transaction_date < end_utc,
            )
        )
        or 0
    )
    monthly_expense = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Transaction.amount + Transaction.admin_fee), 0)).where(
                Transaction.user_id == current_user.id,
                Transaction.type == "expense",
                Transaction.transaction_date >= start_utc,
                Transaction.transaction_date < end_utc,
            )
        )
        or 0
    )
    savings_rate = (
        round(float(((monthly_income - monthly_expense) / monthly_income) * Decimal("100")), 1)
        if monthly_income > 0
        else 0.0
    )

    _, period_pred = compute_period_prediction(db, current_user.id)

    upcoming = db.scalars(
        select(CalendarEvent)
        .where(
            CalendarEvent.user_id == current_user.id,
            CalendarEvent.start_time >= datetime.now(UTC),
        )
        .order_by(CalendarEvent.start_time.asc())
        .limit(3)
    ).all()
    upcoming_events = [
        {
            "id": ev.id,
            "title": ev.title,
            "start_time": ev.start_time.isoformat(),
            "days_left": max(0, (ev.start_time.astimezone(JAKARTA_TZ).date() - now_jkt.date()).days),
        }
        for ev in upcoming
    ]

    mini_watchlist = [
        {
            "symbol": s.symbol,
            "current_price": str(s.current_price) if s.current_price is not None else None,
            "change_percent": str(s.change_percent) if s.change_percent is not None else "0",
            "currency": s.currency,
        }
        for s in stock_summary.items[:5]
    ]

    return {
        "net_worth": str(net_worth),
        "liquid_balance": str(liquid_balance),
        "fixed_investment_principal": str(fixed_principal),
        "fixed_investment_return": str(fixed_accrued),
        "fixed_investment_total": str(fixed_total),
        "stock_portfolio_idr": str(stock_total),
        "monthly_income": str(monthly_income),
        "monthly_expense": str(monthly_expense),
        "savings_rate_percent": savings_rate,
        "period_status": period_pred.status_label,
        "upcoming_events": upcoming_events,
        "mini_watchlist": mini_watchlist,
    }
