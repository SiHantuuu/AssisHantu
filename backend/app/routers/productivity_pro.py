from datetime import date, datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.system import User

router = APIRouter(tags=["productivity-pro"], dependencies=[Depends(get_current_user)])


def _ser(val: Any) -> Any:
    if isinstance(val, (date, datetime)):
        return val.isoformat()
    return val


class CalendarTaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    due_date: date | None = None
    priority: Literal["low", "medium", "high"] = "medium"


class CalendarTaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    due_date: date | None = None
    priority: Literal["low", "medium", "high"] | None = None
    is_done: bool | None = None


class PeriodDailyLogUpsert(BaseModel):
    log_date: date
    mood: str | None = Field(default=None, max_length=40)
    energy_level: int | None = Field(default=None, ge=1, le=5)
    symptoms: str = ""
    note: str = ""


@router.get("/calendar/tasks")
def list_calendar_tasks(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    done: bool | None = Query(default=None),
) -> list[dict[str, Any]]:
    sql = """
        SELECT id, title, due_date, priority, is_done, created_at
        FROM calendar_tasks
        WHERE user_id = :uid
    """
    params: dict[str, Any] = {"uid": current_user.id}
    if done is not None:
        sql += " AND is_done = :done"
        params["done"] = done
    sql += " ORDER BY is_done ASC, due_date ASC NULLS LAST, id DESC"
    rows = db.execute(text(sql), params).mappings().all()
    return [{k: _ser(v) for k, v in dict(r).items()} for r in rows]


@router.post("/calendar/tasks", status_code=status.HTTP_201_CREATED)
def create_calendar_task(
    payload: CalendarTaskCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    row = db.execute(
        text(
            """
            INSERT INTO calendar_tasks (user_id, title, due_date, priority)
            VALUES (:uid, :title, :due_date, :priority)
            RETURNING id, title, due_date, priority, is_done, created_at
            """
        ),
        {
            "uid": current_user.id,
            "title": payload.title.strip(),
            "due_date": payload.due_date,
            "priority": payload.priority,
        },
    ).mappings().one()
    db.commit()
    return {k: _ser(v) for k, v in dict(row).items()}


@router.patch("/calendar/tasks/{task_id}")
def update_calendar_task(
    task_id: int,
    payload: CalendarTaskUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tidak ada perubahan")
    set_clauses = ", ".join(f"{k} = :{k}" for k in updates)
    params: dict[str, Any] = {**updates, "tid": task_id, "uid": current_user.id}
    row = db.execute(
        text(
            f"""
            UPDATE calendar_tasks
            SET {set_clauses}
            WHERE id = :tid AND user_id = :uid
            RETURNING id, title, due_date, priority, is_done, created_at
            """
        ),
        params,
    ).mappings().first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tugas tidak ditemukan")
    db.commit()
    return {k: _ser(v) for k, v in dict(row).items()}


@router.delete("/calendar/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_calendar_task(
    task_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    res = db.execute(
        text("DELETE FROM calendar_tasks WHERE id = :tid AND user_id = :uid"),
        {"tid": task_id, "uid": current_user.id},
    )
    if res.rowcount == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tugas tidak ditemukan")
    db.commit()


@router.get("/period/daily-logs")
def list_period_daily_logs(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    limit: int = Query(default=60, ge=1, le=365),
) -> list[dict[str, Any]]:
    rows = db.execute(
        text(
            """
            SELECT id, log_date, mood, energy_level, symptoms, note, created_at
            FROM period_daily_logs
            WHERE user_id = :uid
            ORDER BY log_date DESC
            LIMIT :lim
            """
        ),
        {"uid": current_user.id, "lim": limit},
    ).mappings().all()
    return [{k: _ser(v) for k, v in dict(r).items()} for r in rows]


@router.put("/period/daily-logs")
def upsert_period_daily_log(
    payload: PeriodDailyLogUpsert,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    row = db.execute(
        text(
            """
            INSERT INTO period_daily_logs (user_id, log_date, mood, energy_level, symptoms, note)
            VALUES (:uid, :log_date, :mood, :energy_level, :symptoms, :note)
            ON CONFLICT (user_id, log_date)
            DO UPDATE SET
                mood = EXCLUDED.mood,
                energy_level = EXCLUDED.energy_level,
                symptoms = EXCLUDED.symptoms,
                note = EXCLUDED.note
            RETURNING id, log_date, mood, energy_level, symptoms, note, created_at
            """
        ),
        {
            "uid": current_user.id,
            "log_date": payload.log_date,
            "mood": payload.mood,
            "energy_level": payload.energy_level,
            "symptoms": payload.symptoms,
            "note": payload.note,
        },
    ).mappings().one()
    db.commit()
    return {k: _ser(v) for k, v in dict(row).items()}
