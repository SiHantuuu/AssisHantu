import re
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.money import Transaction
from app.models.productivity import JobApplication
from app.models.system import User

router = APIRouter(prefix="/uploads", tags=["uploads"], dependencies=[Depends(get_current_user)])

_SAFE_SEGMENT_RE = re.compile(r"^[A-Za-z0-9._-]+$")
_MEDIA_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


@router.get("/{file_path:path}")
def get_private_upload(
    file_path: str,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> FileResponse:
    """Serve uploaded receipt/screenshot files only to their authenticated owner."""
    parts = [p for p in file_path.strip("/").split("/") if p]
    if not parts or len(parts) > 2 or any(".." in p or not _SAFE_SEGMENT_RE.fullmatch(p) for p in parts):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Path file tidak valid")

    if len(parts) == 2:
        user_folder, filename = parts
        if user_folder != f"u{current_user.id}":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses file ditolak")
    else:
        # Backward compatibility for legacy root uploads: verify user owns a record pointing to this filename
        filename = parts[0]
        legacy_candidates = (f"/uploads/{filename}", f"/api/v1/uploads/{filename}")
        owns_tx = db.scalar(
            select(Transaction.id).where(
                Transaction.user_id == current_user.id,
                Transaction.receipt_image_url.in_(legacy_candidates),
            )
        )
        owns_job = (
            owns_tx
            or db.scalar(
                select(JobApplication.id).where(
                    JobApplication.user_id == current_user.id,
                    JobApplication.screenshot_url.in_(legacy_candidates),
                )
            )
        )
        if not owns_job:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses file ditolak")

    settings = get_settings()
    base_dir = Path(settings.UPLOAD_DIR).resolve()
    target = (base_dir / Path(*parts)).resolve()
    if not target.is_relative_to(base_dir) or not target.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File tidak ditemukan")

    media_type = _MEDIA_TYPES.get(target.suffix.lower(), "application/octet-stream")
    return FileResponse(
        path=target,
        media_type=media_type,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, max-age=3600",
            "Content-Disposition": f'inline; filename="{filename}"',
        },
    )
