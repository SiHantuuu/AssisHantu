import random
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.system import User

router = APIRouter(
    prefix="/relationship",
    tags=["relationship"],
    dependencies=[Depends(get_current_user)],
)


def _serialize(row: Any) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in dict(row).items():
        if isinstance(v, (datetime, date)):
            out[k] = v.isoformat()
        elif isinstance(v, Decimal):
            out[k] = str(v)
        else:
            out[k] = v
    return out


NoteKind = Literal["do", "dont", "love_map", "agreement", "reflection", "wishlist"]
RecurrenceKind = Literal["yearly", "monthly", "none"]
WeddingStatus = Literal["Belum", "Survei", "DP", "Lunas"]


class NoteCreate(BaseModel):
    kind: NoteKind
    label: str = Field(default="", max_length=120)
    content: str = Field(min_length=1, max_length=2000)
    category: str = Field(default="", max_length=60)
    is_starred: bool = False
    is_private: bool = True


class NoteUpdate(BaseModel):
    label: str | None = Field(default=None, max_length=120)
    content: str | None = Field(default=None, min_length=1, max_length=2000)
    category: str | None = Field(default=None, max_length=60)
    is_starred: bool | None = None
    is_private: bool | None = None


class DateCreate(BaseModel):
    title: str = Field(min_length=1, max_length=140)
    event_date: date
    recurrence: RecurrenceKind = "yearly"
    remind_days_before: int = Field(default=7, ge=0, le=90)
    note: str = Field(default="", max_length=500)


class DateIdeaCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    est_cost: Decimal = Field(default=Decimal("0"), ge=0)
    note: str = Field(default="", max_length=500)


class DateIdeaUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    est_cost: Decimal | None = Field(default=None, ge=0)
    done: bool | None = None
    rating: int | None = Field(default=None, ge=1, le=5)
    note: str | None = Field(default=None, max_length=500)


class WeddingBudgetCreate(BaseModel):
    category: str = Field(min_length=1, max_length=80)
    item_name: str = Field(default="", max_length=140)
    estimate: Decimal = Field(default=Decimal("0"), ge=0)
    actual: Decimal = Field(default=Decimal("0"), ge=0)
    paid: Decimal = Field(default=Decimal("0"), ge=0)
    payer: str = Field(default="Berdua", max_length=40)
    due_date: date | None = None
    status: WeddingStatus = "Belum"
    note: str = Field(default="", max_length=500)


class WeddingBudgetUpdate(BaseModel):
    category: str | None = Field(default=None, min_length=1, max_length=80)
    item_name: str | None = Field(default=None, max_length=140)
    estimate: Decimal | None = Field(default=None, ge=0)
    actual: Decimal | None = Field(default=None, ge=0)
    paid: Decimal | None = Field(default=None, ge=0)
    payer: str | None = Field(default=None, max_length=40)
    due_date: date | None = None
    status: WeddingStatus | None = None
    note: str | None = Field(default=None, max_length=500)


class WeddingTaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    phase: str = Field(default="6 Bulan", max_length=40)
    due_date: date | None = None


class WeddingTaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    phase: str | None = Field(default=None, max_length=40)
    due_date: date | None = None
    done: bool | None = None


DEFAULT_WEDDING_ITEMS = [
    ("Lamaran & Seserahan", "Seserahan & dekor lamaran", 5000000),
    ("Mahar", "Mahar & kotak mahar", 3000000),
    ("Gedung & Venue", "Sewa gedung akad & resepsi", 25000000),
    ("Katering", "Paket katering tamu", 35000000),
    ("Dekorasi", "Dekorasi pelaminan & ruangan", 12000000),
    ("MUA & Busana", "Rias pengantin & busana", 8000000),
    ("Dokumentasi", "Foto & video acara", 7000000),
    ("Undangan & Souvenir", "Undangan digital/cetak & souvenir", 4000000),
    ("Cincin Nikah", "Sepasang cincin nikah", 6000000),
    ("KUA / Catatan Sipil", "Administrasi resmi", 1000000),
]

DEFAULT_WEDDING_TASKS = [
    ("Tentukan tanggal pernikahan & perkiraan tamu", "12 Bulan"),
    ("Susun anggaran total & target tabungan", "12 Bulan"),
    ("Booking gedung/venue & cek katering", "6 Bulan"),
    ("Pilih dekorasi, MUA, busana, dan dokumentasi", "6 Bulan"),
    ("Siapkan dokumen KUA / Catatan Sipil", "3 Bulan"),
    ("Finalisasi daftar tamu & mulai sebar undangan", "3 Bulan"),
    ("Fitting terakhir & susun rundown acara", "1 Bulan"),
    ("Konfirmasi pelunasan vendor & gladi resik", "1 Minggu"),
]


# --- Notes (Do, Don't, Love Map, Agreement, Reflection, Wishlist) ---
@router.get("/notes")
def list_notes(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    kind: NoteKind | None = Query(default=None),
) -> list[dict[str, Any]]:
    if kind:
        rows = db.execute(
            text(
                """
                SELECT * FROM relationship_notes
                WHERE owner_id = :uid AND kind = :kind
                ORDER BY is_starred DESC, id DESC
                """
            ),
            {"uid": current_user.id, "kind": kind},
        ).mappings().all()
    else:
        rows = db.execute(
            text(
                """
                SELECT * FROM relationship_notes
                WHERE owner_id = :uid
                ORDER BY is_starred DESC, id DESC
                """
            ),
            {"uid": current_user.id},
        ).mappings().all()
    return [_serialize(r) for r in rows]


@router.post("/notes", status_code=status.HTTP_201_CREATED)
def create_note(
    payload: NoteCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    row = db.execute(
        text(
            """
            INSERT INTO relationship_notes (owner_id, kind, label, content, category, is_starred, is_private)
            VALUES (:uid, :kind, :label, :content, :category, :is_starred, :is_private)
            RETURNING *
            """
        ),
        {
            "uid": current_user.id,
            "kind": payload.kind,
            "label": payload.label.strip(),
            "content": payload.content.strip(),
            "category": payload.category.strip(),
            "is_starred": payload.is_starred,
            "is_private": True if payload.kind in ("reflection", "wishlist") else payload.is_private,
        },
    ).mappings().one()
    db.commit()
    return _serialize(row)


@router.patch("/notes/{note_id}")
def update_note(
    note_id: int,
    payload: NoteUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    existing = db.execute(
        text("SELECT * FROM relationship_notes WHERE id = :id AND owner_id = :uid"),
        {"id": note_id, "uid": current_user.id},
    ).mappings().first()
    if existing is None:
        raise HTTPException(status_code=404, detail="Catatan tidak ditemukan")

    data = payload.model_dump(exclude_unset=True)
    if existing["kind"] in ("reflection", "wishlist"):
        data["is_private"] = True

    row = db.execute(
        text(
            """
            UPDATE relationship_notes
            SET label = :label,
                content = :content,
                category = :category,
                is_starred = :is_starred,
                is_private = :is_private,
                updated_at = NOW()
            WHERE id = :id AND owner_id = :uid
            RETURNING *
            """
        ),
        {
            "id": note_id,
            "uid": current_user.id,
            "label": data.get("label", existing["label"]),
            "content": data.get("content", existing["content"]),
            "category": data.get("category", existing["category"]),
            "is_starred": data.get("is_starred", existing["is_starred"]),
            "is_private": data.get("is_private", existing["is_private"]),
        },
    ).mappings().one()
    db.commit()
    return _serialize(row)


@router.delete("/notes/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(
    note_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    res = db.execute(
        text("DELETE FROM relationship_notes WHERE id = :id AND owner_id = :uid"),
        {"id": note_id, "uid": current_user.id},
    )
    db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Catatan tidak ditemukan")


# --- Special Dates ---
@router.get("/dates")
def list_dates(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[dict[str, Any]]:
    rows = db.execute(
        text("SELECT * FROM relationship_dates WHERE owner_id = :uid ORDER BY event_date ASC, id DESC"),
        {"uid": current_user.id},
    ).mappings().all()
    return [_serialize(r) for r in rows]


@router.post("/dates", status_code=status.HTTP_201_CREATED)
def create_date(
    payload: DateCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    row = db.execute(
        text(
            """
            INSERT INTO relationship_dates (owner_id, title, event_date, recurrence, remind_days_before, note)
            VALUES (:uid, :title, :event_date, :recurrence, :remind_days_before, :note)
            RETURNING *
            """
        ),
        {
            "uid": current_user.id,
            "title": payload.title.strip(),
            "event_date": payload.event_date,
            "recurrence": payload.recurrence,
            "remind_days_before": payload.remind_days_before,
            "note": payload.note.strip(),
        },
    ).mappings().one()
    db.commit()
    return _serialize(row)


@router.delete("/dates/{date_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_date(
    date_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    res = db.execute(
        text("DELETE FROM relationship_dates WHERE id = :id AND owner_id = :uid"),
        {"id": date_id, "uid": current_user.id},
    )
    db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Tanggal tidak ditemukan")


# --- Date Ideas ---
@router.get("/date-ideas")
def list_date_ideas(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[dict[str, Any]]:
    rows = db.execute(
        text(
            """
            SELECT * FROM relationship_date_ideas
            WHERE owner_id = :uid
            ORDER BY (done_at IS NOT NULL) ASC, id DESC
            """
        ),
        {"uid": current_user.id},
    ).mappings().all()
    return [_serialize(r) for r in rows]


@router.post("/date-ideas", status_code=status.HTTP_201_CREATED)
def create_date_idea(
    payload: DateIdeaCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    row = db.execute(
        text(
            """
            INSERT INTO relationship_date_ideas (owner_id, title, est_cost, note)
            VALUES (:uid, :title, :est_cost, :note)
            RETURNING *
            """
        ),
        {
            "uid": current_user.id,
            "title": payload.title.strip(),
            "est_cost": payload.est_cost,
            "note": payload.note.strip(),
        },
    ).mappings().one()
    db.commit()
    return _serialize(row)


@router.post("/date-ideas/random")
def random_date_idea(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    rows = db.execute(
        text(
            """
            SELECT * FROM relationship_date_ideas
            WHERE owner_id = :uid AND done_at IS NULL
            """
        ),
        {"uid": current_user.id},
    ).mappings().all()
    if not rows:
        raise HTTPException(status_code=404, detail="Belum ada ide kencan yang belum dilakukan")
    return _serialize(random.choice(rows))


@router.patch("/date-ideas/{idea_id}")
def update_date_idea(
    idea_id: int,
    payload: DateIdeaUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    existing = db.execute(
        text("SELECT * FROM relationship_date_ideas WHERE id = :id AND owner_id = :uid"),
        {"id": idea_id, "uid": current_user.id},
    ).mappings().first()
    if existing is None:
        raise HTTPException(status_code=404, detail="Ide kencan tidak ditemukan")

    data = payload.model_dump(exclude_unset=True)
    done_at = existing["done_at"]
    if "done" in data:
        done_at = datetime.utcnow() if data["done"] else None

    row = db.execute(
        text(
            """
            UPDATE relationship_date_ideas
            SET title = :title,
                est_cost = :est_cost,
                done_at = :done_at,
                rating = :rating,
                note = :note
            WHERE id = :id AND owner_id = :uid
            RETURNING *
            """
        ),
        {
            "id": idea_id,
            "uid": current_user.id,
            "title": data.get("title", existing["title"]),
            "est_cost": data.get("est_cost", existing["est_cost"]),
            "done_at": done_at,
            "rating": data.get("rating", existing["rating"]),
            "note": data.get("note", existing["note"]),
        },
    ).mappings().one()
    db.commit()
    return _serialize(row)


@router.delete("/date-ideas/{idea_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_date_idea(
    idea_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    res = db.execute(
        text("DELETE FROM relationship_date_ideas WHERE id = :id AND owner_id = :uid"),
        {"id": idea_id, "uid": current_user.id},
    )
    db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Ide kencan tidak ditemukan")


# --- Wedding Budget ---
@router.get("/wedding/budget")
def list_wedding_budget(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    rows = db.execute(
        text("SELECT * FROM wedding_budget_items WHERE owner_id = :uid ORDER BY id ASC"),
        {"uid": current_user.id},
    ).mappings().all()
    items = [_serialize(r) for r in rows]
    total_estimate = sum((Decimal(str(r["estimate"])) for r in rows), Decimal("0"))
    total_actual = sum((Decimal(str(r["actual"])) for r in rows), Decimal("0"))
    total_paid = sum((Decimal(str(r["paid"])) for r in rows), Decimal("0"))
    return {
        "total_estimate": str(total_estimate),
        "total_actual": str(total_actual),
        "total_paid": str(total_paid),
        "remaining": str(max(Decimal("0"), (total_actual if total_actual > 0 else total_estimate) - total_paid)),
        "items": items,
    }


@router.post("/wedding/budget/seed-defaults")
def seed_wedding_defaults(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, int]:
    cnt = db.execute(
        text("SELECT COUNT(*) FROM wedding_budget_items WHERE owner_id = :uid"),
        {"uid": current_user.id},
    ).scalar_one()
    added = 0
    if cnt == 0:
        for cat, item_name, est in DEFAULT_WEDDING_ITEMS:
            db.execute(
                text(
                    """
                    INSERT INTO wedding_budget_items (owner_id, category, item_name, estimate, payer, status)
                    VALUES (:uid, :cat, :item_name, :est, 'Berdua', 'Belum')
                    """
                ),
                {"uid": current_user.id, "cat": cat, "item_name": item_name, "est": est},
            )
            added += 1
        db.commit()
    return {"added": added}


@router.post("/wedding/budget", status_code=status.HTTP_201_CREATED)
def create_wedding_budget(
    payload: WeddingBudgetCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    row = db.execute(
        text(
            """
            INSERT INTO wedding_budget_items (owner_id, category, item_name, estimate, actual, paid, payer, due_date, status, note)
            VALUES (:uid, :category, :item_name, :estimate, :actual, :paid, :payer, :due_date, :status, :note)
            RETURNING *
            """
        ),
        {
            "uid": current_user.id,
            "category": payload.category.strip(),
            "item_name": payload.item_name.strip(),
            "estimate": payload.estimate,
            "actual": payload.actual,
            "paid": payload.paid,
            "payer": payload.payer.strip() or "Berdua",
            "due_date": payload.due_date,
            "status": payload.status,
            "note": payload.note.strip(),
        },
    ).mappings().one()
    db.commit()
    return _serialize(row)


@router.patch("/wedding/budget/{item_id}")
def update_wedding_budget(
    item_id: int,
    payload: WeddingBudgetUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    existing = db.execute(
        text("SELECT * FROM wedding_budget_items WHERE id = :id AND owner_id = :uid"),
        {"id": item_id, "uid": current_user.id},
    ).mappings().first()
    if existing is None:
        raise HTTPException(status_code=404, detail="Pos anggaran tidak ditemukan")

    data = payload.model_dump(exclude_unset=True)
    row = db.execute(
        text(
            """
            UPDATE wedding_budget_items
            SET category = :category,
                item_name = :item_name,
                estimate = :estimate,
                actual = :actual,
                paid = :paid,
                payer = :payer,
                due_date = :due_date,
                status = :status,
                note = :note
            WHERE id = :id AND owner_id = :uid
            RETURNING *
            """
        ),
        {
            "id": item_id,
            "uid": current_user.id,
            "category": data.get("category", existing["category"]),
            "item_name": data.get("item_name", existing["item_name"]),
            "estimate": data.get("estimate", existing["estimate"]),
            "actual": data.get("actual", existing["actual"]),
            "paid": data.get("paid", existing["paid"]),
            "payer": data.get("payer", existing["payer"]),
            "due_date": data.get("due_date", existing["due_date"]),
            "status": data.get("status", existing["status"]),
            "note": data.get("note", existing["note"]),
        },
    ).mappings().one()
    db.commit()
    return _serialize(row)


@router.delete("/wedding/budget/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_wedding_budget(
    item_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    res = db.execute(
        text("DELETE FROM wedding_budget_items WHERE id = :id AND owner_id = :uid"),
        {"id": item_id, "uid": current_user.id},
    )
    db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Pos anggaran tidak ditemukan")


# --- Wedding Tasks ---
@router.get("/wedding/tasks")
def list_wedding_tasks(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[dict[str, Any]]:
    rows = db.execute(
        text(
            """
            SELECT * FROM wedding_tasks
            WHERE owner_id = :uid
            ORDER BY (done_at IS NOT NULL) ASC, id ASC
            """
        ),
        {"uid": current_user.id},
    ).mappings().all()
    return [_serialize(r) for r in rows]


@router.post("/wedding/tasks/seed-defaults")
def seed_wedding_tasks(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, int]:
    cnt = db.execute(
        text("SELECT COUNT(*) FROM wedding_tasks WHERE owner_id = :uid"),
        {"uid": current_user.id},
    ).scalar_one()
    added = 0
    if cnt == 0:
        for title, phase in DEFAULT_WEDDING_TASKS:
            db.execute(
                text(
                    """
                    INSERT INTO wedding_tasks (owner_id, title, phase)
                    VALUES (:uid, :title, :phase)
                    """
                ),
                {"uid": current_user.id, "title": title, "phase": phase},
            )
            added += 1
        db.commit()
    return {"added": added}


@router.post("/wedding/tasks", status_code=status.HTTP_201_CREATED)
def create_wedding_task(
    payload: WeddingTaskCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    row = db.execute(
        text(
            """
            INSERT INTO wedding_tasks (owner_id, title, phase, due_date)
            VALUES (:uid, :title, :phase, :due_date)
            RETURNING *
            """
        ),
        {
            "uid": current_user.id,
            "title": payload.title.strip(),
            "phase": payload.phase.strip() or "6 Bulan",
            "due_date": payload.due_date,
        },
    ).mappings().one()
    db.commit()
    return _serialize(row)


@router.patch("/wedding/tasks/{task_id}")
def update_wedding_task(
    task_id: int,
    payload: WeddingTaskUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    existing = db.execute(
        text("SELECT * FROM wedding_tasks WHERE id = :id AND owner_id = :uid"),
        {"id": task_id, "uid": current_user.id},
    ).mappings().first()
    if existing is None:
        raise HTTPException(status_code=404, detail="Checklist tidak ditemukan")

    data = payload.model_dump(exclude_unset=True)
    done_at = existing["done_at"]
    if "done" in data:
        done_at = datetime.utcnow() if data["done"] else None

    row = db.execute(
        text(
            """
            UPDATE wedding_tasks
            SET title = :title,
                phase = :phase,
                due_date = :due_date,
                done_at = :done_at
            WHERE id = :id AND owner_id = :uid
            RETURNING *
            """
        ),
        {
            "id": task_id,
            "uid": current_user.id,
            "title": data.get("title", existing["title"]),
            "phase": data.get("phase", existing["phase"]),
            "due_date": data.get("due_date", existing["due_date"]),
            "done_at": done_at,
        },
    ).mappings().one()
    db.commit()
    return _serialize(row)


@router.delete("/wedding/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_wedding_task(
    task_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    res = db.execute(
        text("DELETE FROM wedding_tasks WHERE id = :id AND owner_id = :uid"),
        {"id": task_id, "uid": current_user.id},
    )
    db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Checklist tidak ditemukan")
