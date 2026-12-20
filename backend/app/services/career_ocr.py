from decimal import Decimal

from fastapi import UploadFile

from app.core.config import get_settings
from app.core.url_safety import read_and_sanitize_image_upload, save_user_upload
from app.schemas.career import CareerScreenshotScanResponse
from app.services.local_ocr import (
    extract_json_with_gemini_vision,
    extract_text_from_image,
    parse_job_text_heuristic,
    structure_ocr_text_with_llm,
)

MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024


async def scan_job_screenshot(file: UploadFile, user_id: int) -> CareerScreenshotScanResponse:
    settings = get_settings()
    raw, ext, clean_mime = await read_and_sanitize_image_upload(file, max_bytes=MAX_SCREENSHOT_BYTES)
    screenshot_url = save_user_upload(settings.UPLOAD_DIR, user_id, "job_", raw, ext)

    prompt = (
        "Extract this job posting into strict JSON only: "
        '{"company_name": "string", "role_title": "string", '
        '"work_mode": "onsite" | "hybrid" | "remote" | null, '
        '"location": "string", "salary_min": number | null, "salary_max": number | null, '
        '"source": "string", "hr_contact": "string", "deadline_date": "YYYY-MM-DD or empty", '
        '"notes": "short summary of key requirements"}. '
        "Use null or empty string if a field is not visible."
    )
    parsed = await extract_json_with_gemini_vision(raw, clean_mime, prompt)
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
