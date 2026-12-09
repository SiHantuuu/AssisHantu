import uuid
from decimal import Decimal
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings
from app.schemas.career import CareerScreenshotScanResponse
from app.services.local_ocr import (
    extract_json_with_gemini_vision,
    extract_text_from_image,
    parse_job_text_heuristic,
    structure_ocr_text_with_llm,
)

ALLOWED_MIME = {"image/jpeg", "image/png", "image/webp"}
MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024


async def scan_job_screenshot(file: UploadFile) -> CareerScreenshotScanResponse:
    settings = get_settings()
    if file.content_type not in ALLOWED_MIME:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Format gambar harus JPEG, PNG, atau WebP",
        )

    raw = await file.read()
    if len(raw) > MAX_SCREENSHOT_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ukuran file maksimal 10 MB",
        )

    ext = (
        ".jpg"
        if file.content_type == "image/jpeg"
        else ".png"
        if file.content_type == "image/png"
        else ".webp"
    )
    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    filename = f"job_{uuid.uuid4().hex}{ext}"
    (upload_dir / filename).write_bytes(raw)
    screenshot_url = f"/uploads/{filename}"

    prompt = (
        "Extract this job posting into strict JSON only: "
        '{"company_name": "string", "role_title": "string", '
        '"work_mode": "onsite" | "hybrid" | "remote" | null, '
        '"location": "string", "salary_min": number | null, "salary_max": number | null, '
        '"source": "string", "hr_contact": "string", "deadline_date": "YYYY-MM-DD or empty", '
        '"notes": "short summary of key requirements"}. '
        "Use null or empty string if a field is not visible."
    )
    parsed = await extract_json_with_gemini_vision(raw, file.content_type or "image/jpeg", prompt)
    if parsed is None:
        ocr_text = await extract_text_from_image(raw)
        if not ocr_text.strip():
            return CareerScreenshotScanResponse(
                screenshot_url=screenshot_url,
                ocr_status="failed",
                message="Teks tidak terbaca dari screenshot. Silakan isi detail lowongan secara manual.",
            )
        parsed = await structure_ocr_text_with_llm(ocr_text, prompt)
        if parsed is None:
            parsed = parse_job_text_heuristic(ocr_text)

    raw_mode = parsed.get("work_mode")
    work_mode = raw_mode if raw_mode in ("onsite", "hybrid", "remote") else None

    def _to_dec(val: object) -> Decimal | None:
        if val in (None, "", 0):
            return None
        try:
            return Decimal(str(val))
        except Exception:
            return None

    return CareerScreenshotScanResponse(
        company_name=str(parsed.get("company_name") or ""),
        role_title=str(parsed.get("role_title") or ""),
        work_mode=work_mode,
        location=str(parsed.get("location") or ""),
        salary_min=_to_dec(parsed.get("salary_min")),
        salary_max=_to_dec(parsed.get("salary_max")),
        source=str(parsed.get("source") or ""),
        hr_contact=str(parsed.get("hr_contact") or ""),
        deadline_date=str(parsed.get("deadline_date") or ""),
        notes=str(parsed.get("notes") or ""),
        screenshot_url=screenshot_url,
        ocr_status="success",
    )
