from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.productivity import PeriodCycle
from app.schemas.calendar_period import PeriodPrediction

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")


def compute_period_prediction(
    db: Session, user_id: int, today_override: date | None = None
) -> tuple[list[PeriodCycle], PeriodPrediction]:
    cycles = list(
        db.scalars(
            select(PeriodCycle)
            .where(PeriodCycle.user_id == user_id)
            .order_by(PeriodCycle.start_date.desc())
        ).all()
    )
    today = today_override or datetime.now(JAKARTA_TZ).date()

    if not cycles:
        return [], PeriodPrediction(
            has_data=False,
            avg_cycle_length=28,
            avg_period_length=5,
            current_phase="Belum ada data",
            status_label="Belum ada catatan siklus",
        )

    recent = cycles[:6]
    cycle_diffs: list[int] = []
    for i in range(len(recent) - 1):
        diff = (recent[i].start_date - recent[i + 1].start_date).days
        if 20 <= diff <= 45:
            cycle_diffs.append(diff)

    avg_cycle = round(sum(cycle_diffs) / len(cycle_diffs)) if cycle_diffs else 28

    period_lengths = [
        (c.end_date - c.start_date).days + 1
        for c in recent
        if c.end_date is not None and 1 <= (c.end_date - c.start_date).days + 1 <= 12
    ]
    avg_period = round(sum(period_lengths) / len(period_lengths)) if period_lengths else 5

    last = cycles[0]
    next_start = last.start_date + timedelta(days=avg_cycle)
    next_end = next_start + timedelta(days=avg_period - 1)
    ovulation = next_start - timedelta(days=14)
    fertile_start = ovulation - timedelta(days=5)
    fertile_end = ovulation + timedelta(days=1)
    pms_start = next_start - timedelta(days=5)
    pms_end = next_start - timedelta(days=1)

    cycle_day = (today - last.start_date).days + 1
    days_until_next = (next_start - today).days

    # Determine current phase
    is_menstruating = (
        (last.end_date is not None and last.start_date <= today <= last.end_date)
        or (last.end_date is None and 0 <= (today - last.start_date).days < avg_period)
    )
    if is_menstruating:
        phase = "Menstruasi"
    elif today == ovulation:
        phase = "Ovulasi"
    elif fertile_start <= today <= fertile_end:
        phase = "Masa Subur"
    elif pms_start <= today <= pms_end:
        phase = "Fase PMS"
    else:
        phase = "Fase Folikuler / Luteal"

    if days_until_next > 0 and days_until_next <= 5:
        status_label = f"H-{days_until_next} Menuju Periode • {phase}"
    else:
        status_label = f"Hari ke-{max(1, cycle_day)} • {phase}"

    return cycles, PeriodPrediction(
        has_data=True,
        avg_cycle_length=avg_cycle,
        avg_period_length=avg_period,
        next_period_start=next_start,
        next_period_end=next_end,
        ovulation_date=ovulation,
        fertile_window_start=fertile_start,
        fertile_window_end=fertile_end,
        pms_window_start=pms_start,
        pms_window_end=pms_end,
        current_cycle_day=max(1, cycle_day),
        days_until_next_period=days_until_next,
        current_phase=phase,
        status_label=status_label,
    )
