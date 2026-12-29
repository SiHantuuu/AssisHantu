from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.system import User

router = APIRouter(
    prefix="/shared-spaces",
    tags=["shared-spaces"],
    dependencies=[Depends(get_current_user)],
)


def _ser(val: Any) -> Any:
    if isinstance(val, datetime):
        return val.isoformat()
    return val


class SharedSpaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = ""


class SharedSpaceInvite(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    role: Literal["editor", "viewer"] = "editor"


@router.get("")
def list_shared_spaces(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[dict[str, Any]]:
    rows = db.execute(
        text(
            """
            SELECT s.id, s.owner_id, s.name, s.description, s.created_at, m.role
            FROM shared_spaces s
            JOIN shared_space_members m ON m.space_id = s.id
            WHERE m.user_id = :uid
            ORDER BY s.created_at DESC
            """
        ),
        {"uid": current_user.id},
    ).mappings().all()
    out: list[dict[str, Any]] = []
    for r in rows:
        members = db.execute(
            text(
                """
                SELECT u.id, u.username, u.email, u.display_name, m.role
                FROM shared_space_members m
                JOIN users u ON u.id = m.user_id
                WHERE m.space_id = :sid
                ORDER BY m.role ASC, u.username ASC
                """
            ),
            {"sid": r["id"]},
        ).mappings().all()
        item = {k: _ser(v) for k, v in dict(r).items()}
        item["members"] = [dict(mem) for mem in members]
        out.append(item)
    return out


@router.post("", status_code=status.HTTP_201_CREATED)
def create_shared_space(
    payload: SharedSpaceCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    row = db.execute(
        text(
            """
            INSERT INTO shared_spaces (owner_id, name, description)
            VALUES (:uid, :name, :desc)
            RETURNING id, owner_id, name, description, created_at
            """
        ),
        {"uid": current_user.id, "name": payload.name.strip(), "desc": payload.description.strip()},
    ).mappings().one()
    db.execute(
        text(
            """
            INSERT INTO shared_space_members (space_id, user_id, role)
            VALUES (:sid, :uid, 'owner')
            ON CONFLICT (space_id, user_id) DO NOTHING
            """
        ),
        {"sid": row["id"], "uid": current_user.id},
    )
    db.commit()
    item = {k: _ser(v) for k, v in dict(row).items()}
    item["role"] = "owner"
    item["members"] = [
        {
            "id": current_user.id,
            "username": current_user.username,
            "email": current_user.email,
            "display_name": current_user.display_name,
            "role": "owner",
        }
    ]
    return item


@router.post("/{space_id}/invite")
def invite_member(
    space_id: int,
    payload: SharedSpaceInvite,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    owner_check = db.execute(
        text("SELECT id FROM shared_spaces WHERE id = :sid AND owner_id = :uid"),
        {"sid": space_id, "uid": current_user.id},
    ).first()
    if owner_check is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hanya pemilik ruang bersama yang dapat mengundang anggota",
        )
    target_email = payload.email.strip().lower()
    target_user = db.scalar(select(User).where(User.email == target_email))
    if target_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email belum terdaftar di server ini",
        )
    db.execute(
        text(
            """
            INSERT INTO shared_space_members (space_id, user_id, role)
            VALUES (:sid, :uid, :role)
            ON CONFLICT (space_id, user_id) DO UPDATE SET role = EXCLUDED.role
            """
        ),
        {"sid": space_id, "uid": target_user.id, "role": payload.role},
    )
    db.commit()
    return {
        "status": "invited",
        "email": target_user.email,
        "username": target_user.username,
        "role": payload.role,
    }


@router.delete("/{space_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_shared_space(
    space_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    res = db.execute(
        text("DELETE FROM shared_spaces WHERE id = :sid AND owner_id = :uid"),
        {"sid": space_id, "uid": current_user.id},
    )
    if res.rowcount == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ruang bersama tidak ditemukan atau bukan milik Anda",
        )
    db.commit()
