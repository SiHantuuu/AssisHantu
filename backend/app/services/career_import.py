import zipfile
from datetime import UTC, datetime
from io import BytesIO
from zoneinfo import ZoneInfo

import openpyxl
from fastapi import HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.url_safety import read_upload_bounded, validate_safe_external_href
from app.models.productivity import JobApplication
from app.schemas.career import CareerExcelImportResponse

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
MAX_EXCEL_BYTES = 15 * 1024 * 1024
MAX_EXCEL_UNCOMPRESSED_BYTES = 50 * 1024 * 1024
MAX_EXCEL_ZIP_ENTRIES = 200
MAX_EXCEL_ROWS_PER_SHEET = 5000
MAX_EXCEL_COLS = 50

SKIP_SHEET_KEYWORDS = ("PILIHAN_FAVORIT", "STATUS_PORTAL")


def _norm(val: object) -> str:
    if val is None:
        return ""
    return str(val).strip()


def _is_selected(val: object) -> bool:
    s = _norm(val).lower()
    return s in {"1", "true", "yes", "ya", "v", "x", "✓", "☑"}


def _map_stage(raw: str) -> str | None:
    s = raw.strip().lower()
    if not s:
        return None
    if "belum" in s or "wishlist" in s:
        return "wishlist"
    if "sudah" in s or "applied" in s or "lamar" in s:
        return "applied"
    if "screen" in s or "admin" in s:
        return "screening"
    if "test" in s or "psikotes" in s or "coding" in s:
        return "test"
    if "interview" in s or "wawancara" in s:
        return "interview"
    if "offer" in s:
        return "offering"
    if "terima" in s or "accept" in s:
        return "accepted"
    if "tolak" in s or "reject" in s:
        return "rejected"
    if "ghost" in s:
        return "ghosted"
    return None


def _detect_work_mode(*texts: str) -> str | None:
    joined = " ".join(texts).lower()
    if "remote" in joined:
        return "remote"
    if "hybrid" in joined:
        return "hybrid"
    if "onsite" in joined or "on-site" in joined or "wfo" in joined:
        return "onsite"
    return None


def _find_col(headers: list[str], *keywords: str) -> int | None:
    for idx, h in enumerate(headers):
        hl = h.lower()
        if any(kw in hl for kw in keywords):
            return idx
    return None


async def import_career_excel(
    db: Session,
    user_id: int,
    file: UploadFile,
    only_selected: bool = False,
) -> CareerExcelImportResponse:
    if not file.filename or not file.filename.lower().endswith((".xlsx", ".xlsm")):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File harus berformat Excel (.xlsx)",
        )

    raw = await read_upload_bounded(file, max_bytes=MAX_EXCEL_BYTES)

    # Guard against ZIP bombs before invoking openpyxl
    try:
        with zipfile.ZipFile(BytesIO(raw)) as zf:
            infos = zf.infolist()
            if len(infos) > MAX_EXCEL_ZIP_ENTRIES:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Struktur arsip Excel terlalu kompleks",
                )
            total_uncompressed = sum(info.file_size for info in infos)
            if total_uncompressed > MAX_EXCEL_UNCOMPRESSED_BYTES:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Ukuran data Excel setelah dekompresi melebihi batas aman (50 MB)",
                )
    except HTTPException:
        raise
    except zipfile.BadZipFile as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File bukan arsip Excel (.xlsx) yang valid",
        ) from exc

    try:
        wb = openpyxl.load_workbook(BytesIO(raw), data_only=True)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Gagal membaca isi file Excel. Pastikan format .xlsx tidak rusak.",
        ) from exc

    existing_apps = db.scalars(select(JobApplication).where(JobApplication.user_id == user_id)).all()
    existing_map: dict[tuple[str, str], JobApplication] = {
        (a.company_name.strip().lower(), a.role_title.strip().lower()): a
        for a in existing_apps
    }

    imported = 0
    updated = 0
    skipped = 0
    sheets_processed: list[str] = []
    seen_in_workbook: set[tuple[str, str]] = set()

    for sheet_name in wb.sheetnames:
        upper_name = sheet_name.upper()
        if any(k in upper_name for k in SKIP_SHEET_KEYWORDS):
            continue

        ws = wb[sheet_name]
        header_row_idx: int | None = None
        headers: list[str] = []

        max_row = min(ws.max_row, MAX_EXCEL_ROWS_PER_SHEET)
        max_col = min(ws.max_column, MAX_EXCEL_COLS)
        for r_idx in range(1, min(15, max_row + 1)):
            row_vals = [_norm(ws.cell(r_idx, c).value) for c in range(1, max_col + 1)]
            if _find_col(row_vals, "perusahaan", "company") is not None and _find_col(
                row_vals, "judul posisi", "posisi", "role"
            ) is not None:
                header_row_idx = r_idx
                headers = row_vals
                break

        if header_row_idx is None:
            continue

        sheets_processed.append(sheet_name)
        col_select = _find_col(headers, "pilih")
        col_company = _find_col(headers, "perusahaan", "company")
        col_role = _find_col(headers, "judul posisi", "posisi", "role")
        col_portal = _find_col(headers, "portal", "sumber", "source")
        col_loc = _find_col(headers, "lokasi", "location")
        col_work_type = _find_col(headers, "tipe kerja", "tipe & level", "work mode")
        col_status = _find_col(headers, "status lamaran", "status")
        col_link = _find_col(headers, "link lamar", "link linkedin", "link")
        col_fit = _find_col(headers, "kecocokan")
        col_cv = _find_col(headers, "cv pdf")
        col_prep = _find_col(headers, "harus disiapkan", "persiapan")
        col_skill = _find_col(headers, "skill cocok")
        col_note = _find_col(headers, "catatan pribadi", "catatan")

        assert col_company is not None and col_role is not None

        for r_idx in range(header_row_idx + 1, max_row + 1):
            company = _norm(ws.cell(r_idx, col_company + 1).value)
            role = _norm(ws.cell(r_idx, col_role + 1).value)
            if not company or not role:
                continue

            if only_selected and col_select is not None:
                if not _is_selected(ws.cell(r_idx, col_select + 1).value):
                    skipped += 1
                    continue

            key = (company.lower(), role.lower())
            if key in seen_in_workbook:
                continue
            seen_in_workbook.add(key)

            portal = _norm(ws.cell(r_idx, col_portal + 1).value) if col_portal is not None else ""
            if not portal and col_link is not None and "linkedin" in headers[col_link].lower():
                portal = "LinkedIn"

            location = _norm(ws.cell(r_idx, col_loc + 1).value) if col_loc is not None else ""
            work_type_txt = (
                _norm(ws.cell(r_idx, col_work_type + 1).value) if col_work_type is not None else ""
            )
            work_mode = _detect_work_mode(work_type_txt, location)

            job_url: str | None = None
            if col_link is not None:
                link_cell = ws.cell(r_idx, col_link + 1)
                raw_link: str | None = None
                if link_cell.hyperlink and link_cell.hyperlink.target:
                    raw_link = link_cell.hyperlink.target.strip()
                else:
                    val_str = _norm(link_cell.value)
                    if val_str.startswith(("http://", "https://")):
                        raw_link = val_str
                if raw_link:
                    try:
                        job_url = validate_safe_external_href(raw_link)
                    except ValueError:
                        job_url = None

            raw_status = _norm(ws.cell(r_idx, col_status + 1).value) if col_status is not None else ""
            mapped_stage = _map_stage(raw_status) or "wishlist"

            note_parts: list[str] = []
            if col_fit is not None and _norm(ws.cell(r_idx, col_fit + 1).value):
                note_parts.append(f"Kecocokan: {_norm(ws.cell(r_idx, col_fit + 1).value)}")
            if col_cv is not None and _norm(ws.cell(r_idx, col_cv + 1).value):
                note_parts.append(f"CV: {_norm(ws.cell(r_idx, col_cv + 1).value)}")
            if col_skill is not None and _norm(ws.cell(r_idx, col_skill + 1).value):
                note_parts.append(f"Skill: {_norm(ws.cell(r_idx, col_skill + 1).value)}")
            if col_prep is not None and _norm(ws.cell(r_idx, col_prep + 1).value):
                note_parts.append(f"Persiapan:\n{_norm(ws.cell(r_idx, col_prep + 1).value)}")
            if col_note is not None and _norm(ws.cell(r_idx, col_note + 1).value):
                note_parts.append(f"Catatan: {_norm(ws.cell(r_idx, col_note + 1).value)}")
            combined_notes = "\n".join(note_parts)

            existing = existing_map.get(key)
            if existing is not None:
                changed = False
                if location and existing.location != location:
                    existing.location = location[:150]
                    changed = True
                if work_mode and existing.work_mode != work_mode:
                    existing.work_mode = work_mode
                    changed = True
                if portal and existing.source != portal:
                    existing.source = portal[:80]
                    changed = True
                if job_url and existing.job_url != job_url:
                    existing.job_url = job_url
                    changed = True
                if combined_notes and not existing.notes:
                    existing.notes = combined_notes
                    changed = True
                if mapped_stage != "wishlist" and existing.application_stage == "wishlist":
                    existing.application_stage = mapped_stage
                    if mapped_stage == "applied" and existing.applied_date is None:
                        existing.applied_date = datetime.now(JAKARTA_TZ).date()
                    changed = True

                if changed:
                    existing.last_activity_at = datetime.now(UTC)
                    existing.last_followup_milestone = 0
                    updated += 1
                else:
                    skipped += 1
            else:
                new_app = JobApplication(
                    user_id=user_id,
                    company_name=company[:150],
                    role_title=role[:150],
                    application_stage=mapped_stage,
                    work_mode=work_mode,
                    location=location[:150] if location else None,
                    source=portal[:80] if portal else None,
                    job_url=job_url,
                    applied_date=datetime.now(JAKARTA_TZ).date()
                    if mapped_stage == "applied"
                    else None,
                    notes=combined_notes,
                    last_activity_at=datetime.now(UTC),
                    last_followup_milestone=0,
                )
                db.add(new_app)
                existing_map[key] = new_app
                imported += 1

    db.commit()
    return CareerExcelImportResponse(
        imported_count=imported,
        updated_count=updated,
        skipped_count=skipped,
        sheets_processed=sheets_processed,
    )


def build_career_excel_template() -> bytes:
    """Generate a ready-to-fill .xlsx template for Career Tracker Excel import."""
    wb = openpyxl.Workbook()
    ws = wb.active
    assert ws is not None
    ws.title = "Daftar_Lowongan"

    headers = [
        "Pilih",
        "Perusahaan",
        "Judul Posisi",
        "Portal",
        "Lokasi",
        "Tipe Kerja",
        "Status Lamaran",
        "Link Lamar",
        "Kecocokan",
        "Skill Cocok",
        "Catatan Pribadi",
    ]
    ws.append(headers)
    ws.append(
        [
            "ya",
            "PT Contoh Teknologi Indonesia",
            "Backend Engineer",
            "LinkedIn",
            "Jakarta Selatan",
            "Hybrid",
            "Wishlist",
            "https://linkedin.com/jobs/view/123456",
            "85%",
            "Python, FastAPI, PostgreSQL",
            "Kirim CV versi terbaru",
        ]
    )
    ws.append(
        [
            "ya",
            "PT Maju Bersama",
            "Frontend Developer",
            "JobStreet",
            "Remote",
            "Remote",
            "Sudah Lamar",
            "https://jobstreet.co.id/job/987654",
            "90%",
            "React, TypeScript, Tailwind",
            "Follow up HR minggu depan",
        ]
    )

    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()
