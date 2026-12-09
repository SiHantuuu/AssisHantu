from datetime import UTC, datetime
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.productivity import JobApplication
from app.models.system import User
from app.schemas.career import (
    ApplicationStage,
    CareerExcelImportResponse,
    CareerListResponse,
    CareerScreenshotScanResponse,
    CareerSummary,
    JobApplicationCreate,
    JobApplicationResponse,
    JobApplicationUpdate,
)
from app.services.career_import import build_career_excel_template, import_career_excel
from app.services.career_ocr import scan_job_screenshot

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
TERMINAL_STAGES = {"accepted", "rejected", "ghosted"}

router = APIRouter(
    prefix="/career",
    tags=["career"],
    dependencies=[Depends(get_current_user)],
)


def _to_response(app: JobApplication, now_jkt_date=None) -> JobApplicationResponse:
    today = now_jkt_date or datetime.now(JAKARTA_TZ).date()
    created_date = app.created_at.astimezone(JAKARTA_TZ).date()
    activity_date = app.last_activity_at.astimezone(JAKARTA_TZ).date()

    days_created = max(0, (today - created_date).days)
    days_updated = max(0, (today - activity_date).days)

    base = JobApplicationResponse.model_validate(app)
    base.days_since_created = days_created
    base.days_since_updated = days_updated
    return base


@router.get("/applications", response_model=CareerListResponse)
def list_applications(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    q: str | None = None,
    stage: ApplicationStage | None = None,
    has_reached_out: bool | None = Query(default=None),
    needs_followup: bool | None = Query(default=None),
) -> CareerListResponse:
    today = datetime.now(JAKARTA_TZ).date()

    all_apps = list(
        db.scalars(
            select(JobApplication)
            .where(JobApplication.user_id == current_user.id)
            .order_by(JobApplication.last_activity_at.desc(), JobApplication.id.desc())
        ).all()
    )

    all_resp = [_to_response(a, today) for a in all_apps]
    summary = CareerSummary(
        total=len(all_resp),
        reached_out=sum(1 for a in all_resp if a.has_reached_out),
        not_reached_out=sum(1 for a in all_resp if not a.has_reached_out),
        needs_followup_7d=sum(
            1
            for a in all_resp
            if a.application_stage not in TERMINAL_STAGES and a.days_since_updated >= 7
        ),
        interview=sum(1 for a in all_resp if a.application_stage == "interview"),
    )

    filtered = all_resp
    if q and q.strip():
        needle = q.strip().lower()
        filtered = [
            a
            for a in filtered
            if needle in a.company_name.lower()
            or needle in a.role_title.lower()
            or (a.hr_contact and needle in a.hr_contact.lower())
        ]
    if stage is not None:
        filtered = [a for a in filtered if a.application_stage == stage]
    if has_reached_out is not None:
        filtered = [a for a in filtered if a.has_reached_out == has_reached_out]
    if needs_followup:
        filtered = [
            a
            for a in filtered
            if a.application_stage not in TERMINAL_STAGES and a.days_since_updated >= 7
        ]

    return CareerListResponse(items=filtered, summary=summary)


@router.post(
    "/applications",
    response_model=JobApplicationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_application(
    payload: JobApplicationCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> JobApplicationResponse:
    data = payload.model_dump()
    if data["has_reached_out"] and data["reach_out_date"] is None:
        data["reach_out_date"] = datetime.now(JAKARTA_TZ).date()
    if data["application_stage"] == "applied" and data["applied_date"] is None:
        data["applied_date"] = datetime.now(JAKARTA_TZ).date()

    now_utc = datetime.now(UTC)
    app = JobApplication(user_id=current_user.id, **data, last_activity_at=now_utc, last_followup_milestone=0)
    db.add(app)
    db.commit()
    db.refresh(app)
    return _to_response(app)


@router.patch("/applications/{app_id}", response_model=JobApplicationResponse)
def update_application(
    app_id: int,
    payload: JobApplicationUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> JobApplicationResponse:
    app = db.scalar(
        select(JobApplication).where(JobApplication.id == app_id, JobApplication.user_id == current_user.id)
    )
    if app is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Data lamaran tidak ditemukan"
        )

    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(app, k, v)

    today_jkt = datetime.now(JAKARTA_TZ).date()
    if updates.get("has_reached_out") is True and app.reach_out_date is None:
        app.reach_out_date = today_jkt
    if updates.get("application_stage") == "applied" and app.applied_date is None:
        app.applied_date = today_jkt

    # Reset follow-up aging timer on any update
    app.last_activity_at = datetime.now(UTC)
    app.last_followup_milestone = 0

    db.commit()
    db.refresh(app)
    return _to_response(app)


@router.post("/applications/{app_id}/touch", response_model=JobApplicationResponse)
def touch_application(
    app_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> JobApplicationResponse:
    """Record a quick follow-up check and reset the 7/14 day reminder timer."""
    app = db.scalar(
        select(JobApplication).where(JobApplication.id == app_id, JobApplication.user_id == current_user.id)
    )
    if app is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Data lamaran tidak ditemukan"
        )

    app.last_activity_at = datetime.now(UTC)
    app.last_followup_milestone = 0
    db.commit()
    db.refresh(app)
    return _to_response(app)


@router.delete("/applications/{app_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_application(
    app_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    app = db.scalar(
        select(JobApplication).where(JobApplication.id == app_id, JobApplication.user_id == current_user.id)
    )
    if app is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Data lamaran tidak ditemukan"
        )
    db.delete(app)
    db.commit()


@router.post("/scan-screenshot", response_model=CareerScreenshotScanResponse)
async def scan_screenshot(file: UploadFile = File(...)) -> CareerScreenshotScanResponse:
    return await scan_job_screenshot(file)


@router.get("/template-excel")
def download_template_excel() -> Response:
    content = build_career_excel_template()
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="template_import_loker.xlsx"'},
    )


@router.post("/import-excel", response_model=CareerExcelImportResponse)
async def import_excel(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    file: UploadFile = File(...),
    only_selected: bool = Query(default=False),
) -> CareerExcelImportResponse:
    return await import_career_excel(db, current_user.id, file, only_selected=only_selected)
