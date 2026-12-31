from datetime import date, datetime, timedelta
from typing import Annotated, Any, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.system import User

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")

router = APIRouter(
    prefix="/todos",
    tags=["todos"],
    dependencies=[Depends(get_current_user)],
)

DifficultyKind = Literal["high", "medium", "low"]
QuadrantKind = Literal["do_now", "schedule", "quick_win", "later"]

QUADRANT_ORDER = {"do_now": 1, "schedule": 2, "quick_win": 3, "later": 4}
DAY_LABELS_ID = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]


def _today_jkt() -> date:
    return datetime.now(JAKARTA_TZ).date()


def classify_quadrant(
    difficulty: DifficultyKind,
    due_date: date | None,
    ref_date: date,
) -> QuadrantKind:
    is_urgent = due_date is not None and (due_date - ref_date).days <= 2
    if difficulty == "high":
        return "do_now" if is_urgent else "schedule"
    if difficulty == "medium":
        return "quick_win" if is_urgent else "schedule"
    return "quick_win" if is_urgent else "later"


def _ser(row: Any) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in dict(row).items():
        if isinstance(v, (datetime, date)):
            out[k] = v.isoformat()
        else:
            out[k] = v
    return out


class TodoCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    note: str = Field(default="", max_length=1000)
    difficulty: DifficultyKind = "medium"
    due_date: date | None = None
    quadrant: QuadrantKind | None = None
    is_recurring: bool = False
    todo_date: date | None = None


class TodoUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    note: str | None = Field(default=None, max_length=1000)
    difficulty: DifficultyKind | None = None
    due_date: date | None = None
    quadrant: QuadrantKind | None = None
    quadrant_manual: bool | None = None
    is_recurring: bool | None = None


@router.get("")
def list_todos(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    target_date: date | None = Query(default=None, alias="date"),
) -> dict[str, Any]:
    day = target_date or _today_jkt()

    rows = db.execute(
        text(
            """
            SELECT t.*,
                   (l.id IS NOT NULL) AS completed
            FROM daily_todos t
            LEFT JOIN daily_todo_logs l
              ON l.todo_id = t.id AND l.completed_date = :day
            WHERE t.user_id = :uid
              AND (t.is_recurring = TRUE OR t.todo_date = :day)
            ORDER BY t.id DESC
            """
        ),
        {"uid": current_user.id, "day": day},
    ).mappings().all()

    items: list[dict[str, Any]] = []
    for r in rows:
        item = _ser(r)
        # Re-evaluate non-manual quadrant dynamically relative to viewed day
        if not r["quadrant_manual"]:
            item["quadrant"] = classify_quadrant(r["difficulty"], r["due_date"], day)
        items.append(item)

    items.sort(
        key=lambda x: (
            1 if x["completed"] else 0,
            QUADRANT_ORDER.get(x["quadrant"], 9),
            -int(x["id"]),
        )
    )

    completed_count = sum(1 for x in items if x["completed"])
    total_count = len(items)

    # Last 7 days summary + streak up to today
    today = _today_jkt()
    start_7d = today - timedelta(days=6)
    log_counts_rows = db.execute(
        text(
            """
            SELECT completed_date, COUNT(*) AS cnt
            FROM daily_todo_logs
            WHERE user_id = :uid AND completed_date >= :start_d
            GROUP BY completed_date
            """
        ),
        {"uid": current_user.id, "start_d": today - timedelta(days=60)},
    ).mappings().all()
    counts_by_date: dict[date, int] = {r["completed_date"]: int(r["cnt"]) for r in log_counts_rows}

    last_7_days = []
    for i in range(7):
        d = start_7d + timedelta(days=i)
        last_7_days.append(
            {
                "date": d.isoformat(),
                "label": DAY_LABELS_ID[d.weekday()],
                "completed_count": counts_by_date.get(d, 0),
            }
        )

    streak_days = 0
    cursor = today if counts_by_date.get(today, 0) > 0 else today - timedelta(days=1)
    while counts_by_date.get(cursor, 0) > 0:
        streak_days += 1
        cursor -= timedelta(days=1)

    return {
        "date": day.isoformat(),
        "completed_count": completed_count,
        "total_count": total_count,
        "streak_days": streak_days,
        "last_7_days": last_7_days,
        "items": items,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_todo(
    payload: TodoCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    ref_day = payload.todo_date or _today_jkt()
    if payload.quadrant is not None:
        quadrant = payload.quadrant
        quadrant_manual = True
    else:
        quadrant = classify_quadrant(payload.difficulty, payload.due_date, ref_day)
        quadrant_manual = False

    row = db.execute(
        text(
            """
            INSERT INTO daily_todos
                (user_id, title, note, difficulty, due_date, quadrant, quadrant_manual, is_recurring, todo_date)
            VALUES
                (:uid, :title, :note, :difficulty, :due_date, :quadrant, :quadrant_manual, :is_recurring, :todo_date)
            RETURNING *
            """
        ),
        {
            "uid": current_user.id,
            "title": payload.title.strip(),
            "note": payload.note.strip(),
            "difficulty": payload.difficulty,
            "due_date": payload.due_date,
            "quadrant": quadrant,
            "quadrant_manual": quadrant_manual,
            "is_recurring": payload.is_recurring,
            "todo_date": ref_day,
        },
    ).mappings().one()
    db.commit()
    item = _ser(row)
    item["completed"] = False
    return item


@router.post("/{todo_id}/toggle")
def toggle_todo(
    todo_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    target_date: date | None = Query(default=None, alias="date"),
) -> dict[str, Any]:
    day = target_date or _today_jkt()
    exists = db.execute(
        text("SELECT id FROM daily_todos WHERE id = :id AND user_id = :uid"),
        {"id": todo_id, "uid": current_user.id},
    ).first()
    if exists is None:
        raise HTTPException(status_code=404, detail="Tugas tidak ditemukan")

    existing_log = db.execute(
        text(
            "SELECT id FROM daily_todo_logs WHERE todo_id = :tid AND completed_date = :day"
        ),
        {"tid": todo_id, "day": day},
    ).first()

    if existing_log is not None:
        db.execute(
            text("DELETE FROM daily_todo_logs WHERE id = :lid"),
            {"lid": existing_log[0]},
        )
        completed = False
    else:
        db.execute(
            text(
                """
                INSERT INTO daily_todo_logs (user_id, todo_id, completed_date)
                VALUES (:uid, :tid, :day)
                ON CONFLICT (todo_id, completed_date) DO NOTHING
                """
            ),
            {"uid": current_user.id, "tid": todo_id, "day": day},
        )
        completed = True

    db.commit()
    return {"id": todo_id, "date": day.isoformat(), "completed": completed}


@router.patch("/{todo_id}")
def update_todo(
    todo_id: int,
    payload: TodoUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    existing = db.execute(
        text("SELECT * FROM daily_todos WHERE id = :id AND user_id = :uid"),
        {"id": todo_id, "uid": current_user.id},
    ).mappings().first()
    if existing is None:
        raise HTTPException(status_code=404, detail="Tugas tidak ditemukan")

    data = payload.model_dump(exclude_unset=True)
    next_diff: DifficultyKind = data.get("difficulty", existing["difficulty"])
    next_due: date | None = data.get("due_date", existing["due_date"])
    next_manual: bool = data.get("quadrant_manual", existing["quadrant_manual"])

    if "quadrant" in data and data["quadrant"] is not None:
        next_quadrant = data["quadrant"]
        next_manual = True if "quadrant_manual" not in data else bool(data["quadrant_manual"])
    elif not next_manual:
        next_quadrant = classify_quadrant(next_diff, next_due, _today_jkt())
    else:
        next_quadrant = existing["quadrant"]

    row = db.execute(
        text(
            """
            UPDATE daily_todos
            SET title = :title,
                note = :note,
                difficulty = :difficulty,
                due_date = :due_date,
                quadrant = :quadrant,
                quadrant_manual = :quadrant_manual,
                is_recurring = :is_recurring
            WHERE id = :id AND user_id = :uid
            RETURNING *
            """
        ),
        {
            "id": todo_id,
            "uid": current_user.id,
            "title": (data.get("title", existing["title"]) or "").strip(),
            "note": (data.get("note", existing["note"]) or "").strip(),
            "difficulty": next_diff,
            "due_date": next_due,
            "quadrant": next_quadrant,
            "quadrant_manual": next_manual,
            "is_recurring": data.get("is_recurring", existing["is_recurring"]),
        },
    ).mappings().one()
    db.commit()
    return _ser(row)


@router.delete("/{todo_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_todo(
    todo_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    res = db.execute(
        text("DELETE FROM daily_todos WHERE id = :id AND user_id = :uid"),
        {"id": todo_id, "uid": current_user.id},
    )
    db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Tugas tidak ditemukan")
