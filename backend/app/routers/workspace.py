from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.productivity import Idea, Note
from app.models.system import User
from app.schemas.workspace import (
    IdeaCreate,
    IdeaPriority,
    IdeaResponse,
    IdeaStatus,
    IdeaUpdate,
    NoteCreate,
    NoteResponse,
    NoteUpdate,
)

router = APIRouter(tags=["workspace"], dependencies=[Depends(get_current_user)])


# --- Notes ---
@router.get("/notes", response_model=list[NoteResponse])
def list_notes(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    q: str | None = None,
    tag: str | None = None,
    archived: bool = False,
) -> list[Note]:
    stmt = select(Note).where(Note.user_id == current_user.id, Note.is_archived == archived)
    if tag:
        stmt = stmt.where(Note.tags.any(tag))
    if q and q.strip():
        query_text = q.strip()
        ts_vec = func.to_tsvector(
            "simple", func.coalesce(Note.title, "") + " " + func.coalesce(Note.content, "")
        )
        ts_query = func.plainto_tsquery("simple", query_text)
        like_pat = f"%{query_text}%"
        stmt = stmt.where(
            or_(
                ts_vec.op("@@")(ts_query),
                Note.title.ilike(like_pat),
                Note.content.ilike(like_pat),
            )
        )
    stmt = stmt.order_by(Note.is_pinned.desc(), Note.updated_at.desc())
    return list(db.scalars(stmt).all())


@router.post("/notes", response_model=NoteResponse, status_code=status.HTTP_201_CREATED)
def create_note(
    payload: NoteCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Note:
    note = Note(user_id=current_user.id, **payload.model_dump())
    db.add(note)
    db.commit()
    db.refresh(note)
    return note


@router.patch("/notes/{note_id}", response_model=NoteResponse)
def update_note(
    note_id: int,
    payload: NoteUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Note:
    note = db.scalar(select(Note).where(Note.id == note_id, Note.user_id == current_user.id))
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Catatan tidak ditemukan")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(note, k, v)
    db.commit()
    db.refresh(note)
    return note


@router.delete("/notes/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(
    note_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    note = db.scalar(select(Note).where(Note.id == note_id, Note.user_id == current_user.id))
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Catatan tidak ditemukan")
    db.delete(note)
    db.commit()


# --- Idea Vault ---
@router.get("/ideas", response_model=list[IdeaResponse])
def list_ideas(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    status_filter: IdeaStatus | None = Query(default=None, alias="status"),
    priority: IdeaPriority | None = None,
    tag: str | None = None,
) -> list[Idea]:
    stmt = select(Idea).where(Idea.user_id == current_user.id).order_by(Idea.updated_at.desc(), Idea.id.desc())
    if status_filter:
        stmt = stmt.where(Idea.status == status_filter)
    if priority:
        stmt = stmt.where(Idea.priority == priority)
    if tag:
        stmt = stmt.where(Idea.tags.any(tag))
    return list(db.scalars(stmt).all())


@router.post("/ideas", response_model=IdeaResponse, status_code=status.HTTP_201_CREATED)
def create_idea(
    payload: IdeaCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Idea:
    idea = Idea(user_id=current_user.id, **payload.model_dump())
    db.add(idea)
    db.commit()
    db.refresh(idea)
    return idea


@router.patch("/ideas/{idea_id}", response_model=IdeaResponse)
def update_idea(
    idea_id: int,
    payload: IdeaUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Idea:
    idea = db.scalar(select(Idea).where(Idea.id == idea_id, Idea.user_id == current_user.id))
    if idea is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ide tidak ditemukan")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(idea, k, v)
    db.commit()
    db.refresh(idea)
    return idea


@router.delete("/ideas/{idea_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_idea(
    idea_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    idea = db.scalar(select(Idea).where(Idea.id == idea_id, Idea.user_id == current_user.id))
    if idea is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ide tidak ditemukan")
    db.delete(idea)
    db.commit()
