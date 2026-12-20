from datetime import UTC, datetime
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.productivity import JobApplication, JobListing
from app.models.system import AppSetting, User
from app.routers.push_settings import DEFAULT_FEATURE_FLAGS, DEFAULT_NOTIFICATION_PREFS
from app.services.push import send_push_to_user
from app.schemas.career import (
    ApplicationStage,
    CareerExcelImportResponse,
    CareerListResponse,
    CareerScreenshotScanResponse,
    CareerSummary,
    JobApplicationCreate,
    JobApplicationResponse,
    JobApplicationUpdate,
    JobListingCreate,
    JobListingListResponse,
    JobListingResponse,
    JobListingStatus,
    JobListingSummary,
    JobListingUpdate,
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


STAGE_LABELS: dict[str, str] = {
    "wishlist": "Wishlist",
    "applied": "Sudah Lamar",
    "screening": "Screening",
    "test": "Tes / Asesmen",
    "interview": "Interview",
    "offering": "Offering",
    "accepted": "Diterima",
    "rejected": "Ditolak",
    "ghosted": "Ghosted",
}
FOLLOWUP_STAGES = {"screening", "test", "interview", "offering", "accepted", "rejected"}
TELEGRAM_PHOTO_KEYWORDS = ("photo", "foto", "image", "gambar", "screenshot", "ocr")


def _get_user_career_notif_config(db: Session, user_id: int) -> tuple[bool, dict[str, object]]:
    flags_row = db.get(AppSetting, (user_id, "feature_flags"))
    saved_flags = flags_row.value if flags_row and isinstance(flags_row.value, dict) else {}
    flags = {**DEFAULT_FEATURE_FLAGS, **{k: bool(v) for k, v in saved_flags.items()}}
    enabled = bool(flags.get("workspace", True) and flags.get("career_tracker", True))

    prefs_row = db.get(AppSetting, (user_id, "notification_prefs"))
    saved_prefs = prefs_row.value if prefs_row and isinstance(prefs_row.value, dict) else {}
    prefs = {**DEFAULT_NOTIFICATION_PREFS, **saved_prefs}
    return enabled, prefs


def _is_telegram_photo(source: str | None, notes: str | None = None) -> bool:
    src = (source or "").strip().lower()
    if "telegram" not in src:
        return False
    if any(kw in src for kw in TELEGRAM_PHOTO_KEYWORDS):
        return True
    # Also match explicit "telegram ss" token or photo marker in notes
    if src in {"telegram_photo", "telegram-photo", "telegram ss", "telegram_ss"}:
        return True
    note_low = (notes or "").lower()
    if any(marker in note_low for marker in ("[telegram photo]", "foto telegram", "screenshot telegram")):
        return True
    return False


def _try_send_push(
    db: Session,
    user_id: int,
    *,
    title: str,
    body: str,
    url: str,
    tag: str,
    actions: list[dict[str, str]],
    action_urls: dict[str, str],
) -> None:
    try:
        send_push_to_user(
            db,
            user_id,
            title=title,
            body=body,
            url=url,
            tag=tag,
            actions=actions,
            action_urls=action_urls,
        )
    except Exception:
        # Never block job creation/update if push delivery fails
        pass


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

    career_enabled, prefs = _get_user_career_notif_config(db, current_user.id)
    if (
        career_enabled
        and prefs.get("career_email_update_enabled", True)
        and app.application_stage in FOLLOWUP_STAGES
        and not (
            prefs.get("career_exclude_telegram_photo", True)
            and _is_telegram_photo(app.source, app.notes)
        )
    ):
        stage_lbl = STAGE_LABELS.get(app.application_stage, app.application_stage)
        _try_send_push(
            db,
            current_user.id,
            title=f"Loker Lanjutan ({stage_lbl}): {app.company_name}",
            body=f"Posisi {app.role_title} masuk tahap {stage_lbl}. Ketuk untuk cek detail.",
            url="/workspace?tab=career",
            tag=f"career-app-{app.id}",
            actions=[
                {"action": "open_tracker", "title": "Cek Detail"},
                {"action": "open_calendar", "title": "Cek Kalender"},
            ],
            action_urls={
                "open_tracker": "/workspace?tab=career",
                "open_calendar": "/calendar",
            },
        )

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

    prev_stage = app.application_stage
    prev_interview = app.next_interview_at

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

    stage_changed = app.application_stage != prev_stage and app.application_stage in FOLLOWUP_STAGES
    interview_added = app.next_interview_at is not None and app.next_interview_at != prev_interview
    if stage_changed or interview_added:
        career_enabled, prefs = _get_user_career_notif_config(db, current_user.id)
        if career_enabled and prefs.get("career_email_update_enabled", True):
            stage_lbl = STAGE_LABELS.get(app.application_stage, app.application_stage)
            if interview_added and app.next_interview_at is not None:
                iv_str = app.next_interview_at.astimezone(JAKARTA_TZ).strftime("%d/%m %H:%M WIB")
                body = f"{app.role_title} ({stage_lbl}). Jadwal interview: {iv_str}."
            else:
                body = f"{app.role_title} diperbarui ke tahap {stage_lbl}."
            _try_send_push(
                db,
                current_user.id,
                title=f"Update Lamaran ({stage_lbl}): {app.company_name}",
                body=body,
                url="/workspace?tab=career",
                tag=f"career-update-{app.id}",
                actions=[
                    {"action": "open_tracker", "title": "Cek Detail"},
                    {"action": "open_calendar", "title": "Cek Kalender"},
                ],
                action_urls={
                    "open_tracker": "/workspace?tab=career",
                    "open_calendar": "/calendar",
                },
            )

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


def _ensure_tracker_for_listing(db: Session, listing: JobListing) -> JobApplication:
    """Create or reuse the linked JobApplication when a JobListing is marked as applied."""
    if listing.application_id is not None:
        existing = db.scalar(
            select(JobApplication).where(
                JobApplication.id == listing.application_id,
                JobApplication.user_id == listing.user_id,
            )
        )
        if existing is not None:
            return existing

    # Deduplicate by (user_id, company_name, role_title)
    same_job = db.scalar(
        select(JobApplication).where(
            JobApplication.user_id == listing.user_id,
            JobApplication.company_name.ilike(listing.company_name.strip()),
            JobApplication.role_title.ilike(listing.role_title.strip()),
        )
    )
    if same_job is not None:
        listing.application_id = same_job.id
        listing.status = "applied"
        return same_job

    now_utc = datetime.now(UTC)
    today_jkt = datetime.now(JAKARTA_TZ).date()
    app = JobApplication(
        user_id=listing.user_id,
        company_name=listing.company_name,
        role_title=listing.role_title,
        application_stage="applied",
        work_mode=listing.work_mode,
        location=listing.location,
        salary_min=listing.salary_min,
        salary_max=listing.salary_max,
        source=listing.source,
        job_url=listing.job_url,
        applied_date=today_jkt,
        deadline_date=listing.deadline_date,
        notes=listing.notes,
        last_activity_at=now_utc,
        last_followup_milestone=0,
    )
    db.add(app)
    db.flush()
    listing.status = "applied"
    listing.application_id = app.id
    return app


def _sync_listing_fields_to_tracker(db: Session, listing: JobListing, updates: dict[str, object]) -> None:
    if listing.application_id is None:
        return
    sync_fields = (
        "company_name",
        "role_title",
        "work_mode",
        "location",
        "salary_min",
        "salary_max",
        "source",
        "job_url",
        "deadline_date",
        "notes",
    )
    changed_fields = [f for f in sync_fields if f in updates]
    if not changed_fields:
        return
    app = db.scalar(
        select(JobApplication).where(
            JobApplication.id == listing.application_id,
            JobApplication.user_id == listing.user_id,
        )
    )
    if app is None:
        return
    for f in changed_fields:
        setattr(app, f, updates[f])
    app.last_activity_at = datetime.now(UTC)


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
    linked_listings = db.scalars(
        select(JobListing).where(
            JobListing.user_id == current_user.id,
            JobListing.application_id == app.id,
        )
    ).all()
    for l in linked_listings:
        l.application_id = None
        if l.status == "applied":
            l.status = "saved"
    db.delete(app)
    db.commit()


@router.post("/scan-screenshot", response_model=CareerScreenshotScanResponse)
async def scan_screenshot(
    current_user: Annotated[User, Depends(get_current_user)],
    file: UploadFile = File(...),
) -> CareerScreenshotScanResponse:
    return await scan_job_screenshot(file, current_user.id)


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


# --- Job Listings (n8n Job Inbox) ---
@router.get("/job-listings", response_model=JobListingListResponse)
def list_job_listings(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    q: str | None = None,
    status_filter: JobListingStatus | None = Query(default=None, alias="status"),
    source: str | None = None,
) -> JobListingListResponse:
    all_rows = list(
        db.scalars(
            select(JobListing)
            .where(JobListing.user_id == current_user.id)
            .order_by(JobListing.created_at.desc(), JobListing.id.desc())
        ).all()
    )
    summary = JobListingSummary(
        total=len(all_rows),
        new=sum(1 for r in all_rows if r.status == "new"),
        saved=sum(1 for r in all_rows if r.status == "saved"),
        applied=sum(1 for r in all_rows if r.status == "applied"),
        dismissed=sum(1 for r in all_rows if r.status == "dismissed"),
    )

    filtered = all_rows
    if status_filter is not None:
        filtered = [r for r in filtered if r.status == status_filter]
    if source and source.strip():
        src_l = source.strip().lower()
        filtered = [r for r in filtered if r.source and src_l in r.source.lower()]
    if q and q.strip():
        needle = q.strip().lower()
        filtered = [
            r
            for r in filtered
            if needle in r.company_name.lower()
            or needle in r.role_title.lower()
            or (r.notes and needle in r.notes.lower())
        ]

    return JobListingListResponse(
        items=[JobListingResponse.model_validate(r) for r in filtered],
        summary=summary,
    )


@router.post("/job-listings", response_model=JobListingResponse, status_code=status.HTTP_201_CREATED)
def create_job_listing(
    payload: JobListingCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    notify: bool = Query(default=True),
) -> JobListing:
    listing = JobListing(user_id=current_user.id, **payload.model_dump())
    db.add(listing)
    db.flush()
    if listing.status == "applied":
        _ensure_tracker_for_listing(db, listing)
    db.commit()
    db.refresh(listing)

    if notify:
        career_enabled, prefs = _get_user_career_notif_config(db, current_user.id)
        exclude_tg_photo = bool(prefs.get("career_exclude_telegram_photo", True))
        if (
            career_enabled
            and prefs.get("career_job_listing_enabled", True)
            and not (exclude_tg_photo and _is_telegram_photo(listing.source, listing.notes))
        ):
            meta_parts: list[str] = [listing.company_name]
            if listing.location:
                meta_parts.append(listing.location)
            if listing.source:
                meta_parts.append(f"via {listing.source}")
            body = f"{' · '.join(meta_parts)}. Ketuk untuk cek detail atau pindahkan ke Tracker."
            _try_send_push(
                db,
                current_user.id,
                title=f"Loker Baru: {listing.role_title}",
                body=body,
                url="/workspace?tab=listings",
                tag=f"job-listing-{listing.id}",
                actions=[
                    {"action": "open_listings", "title": "Lihat Loker"},
                    {"action": "open_tracker", "title": "Buka Tracker"},
                ],
                action_urls={
                    "open_listings": "/workspace?tab=listings",
                    "open_tracker": "/workspace?tab=career",
                },
            )

    return listing


@router.patch("/job-listings/{listing_id}", response_model=JobListingResponse)
def update_job_listing(
    listing_id: int,
    payload: JobListingUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> JobListing:
    listing = db.scalar(
        select(JobListing).where(JobListing.id == listing_id, JobListing.user_id == current_user.id)
    )
    if listing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Lowongan tidak ditemukan"
        )
    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(listing, k, v)
    if listing.status == "applied":
        _ensure_tracker_for_listing(db, listing)
    _sync_listing_fields_to_tracker(db, listing, updates)
    db.commit()
    db.refresh(listing)
    return listing


@router.post("/job-listings/{listing_id}/move-to-tracker", response_model=JobApplicationResponse)
def move_listing_to_tracker(
    listing_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> JobApplicationResponse:
    listing = db.scalar(
        select(JobListing).where(JobListing.id == listing_id, JobListing.user_id == current_user.id)
    )
    if listing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Lowongan tidak ditemukan"
        )

    app = _ensure_tracker_for_listing(db, listing)
    db.commit()
    db.refresh(app)
    return _to_response(app)


@router.delete("/job-listings/{listing_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_job_listing(
    listing_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    listing = db.scalar(
        select(JobListing).where(JobListing.id == listing_id, JobListing.user_id == current_user.id)
    )
    if listing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Lowongan tidak ditemukan"
        )
    db.delete(listing)
    db.commit()
