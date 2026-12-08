from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.productivity import StockPriceCache, StockWatchlist
from app.models.system import User
from app.services.stocks import build_watchlist_summary, set_usd_idr_rate


def test_stock_portfolio_idr_and_usd_conversion(db_session: Session) -> None:
    user = db_session.scalar(select(User))
    assert user is not None
    set_usd_idr_rate(db_session, Decimal("16000"))

    # 10 lots BBCA.JK = 1000 shares @ avg 9000, current 9500 -> MV 9,500,000, PL +500,000
    w1 = StockWatchlist(
        user_id=user.id,
        symbol="BBCA.JK",
        display_name="Bank Central Asia",
        owned_shares=Decimal("1000"),
        avg_buy_price=Decimal("9000"),
    )
    # 2 shares AAPL @ avg $200, current $220 -> MV 2*220*16000 = 7,040,000, PL +640,000
    w2 = StockWatchlist(
        user_id=user.id,
        symbol="AAPL",
        display_name="Apple Inc.",
        owned_shares=Decimal("2"),
        avg_buy_price=Decimal("200"),
    )
    db_session.add_all([w1, w2])
    db_session.flush()

    db_session.add_all(
        [
            StockPriceCache(
                symbol="BBCA.JK",
                current_price=Decimal("9500"),
                previous_close=Decimal("9400"),
                change_amount=Decimal("100"),
                change_percent=Decimal("1.0638"),
                currency="IDR",
            ),
            StockPriceCache(
                symbol="AAPL",
                current_price=Decimal("220"),
                previous_close=Decimal("215"),
                change_amount=Decimal("5"),
                change_percent=Decimal("2.3256"),
                currency="USD",
            ),
        ]
    )
    db_session.commit()

    summary = build_watchlist_summary(db_session, user.id)
    assert summary.total_portfolio_idr == Decimal("16540000.00")
    assert summary.items[0].unrealized_pl_idr == Decimal("500000.00")
    assert summary.items[1].unrealized_pl_idr == Decimal("640000.00")
