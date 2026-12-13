import asyncio
import base64
import json
import re
from decimal import Decimal
from io import BytesIO
from typing import Any

import httpx
from PIL import Image

from app.core.config import get_settings

_ocr_engine: Any = None


def _get_ocr_engine() -> Any:
    global _ocr_engine
    if _ocr_engine is None:
        from rapidocr_onnxruntime import RapidOCR

        _ocr_engine = RapidOCR()
    return _ocr_engine


def _run_ocr_sync(image_bytes: bytes) -> str:
    try:
        img = Image.open(BytesIO(image_bytes)).convert("RGB")
        engine = _get_ocr_engine()
        result, _ = engine(img)
        if not result:
            return ""
        lines = [str(item[1]).strip() for item in result if len(item) >= 2 and str(item[1]).strip()]
        return "\n".join(lines)
    except Exception:
        return ""


async def extract_text_from_image(image_bytes: bytes) -> str:
    """Run local Python RapidOCR in a worker thread to extract raw text from an image."""
    return await asyncio.to_thread(_run_ocr_sync, image_bytes)


async def extract_json_with_gemini_vision(
    image_bytes: bytes, mime_type: str, schema_instruction: str
) -> dict[str, Any] | None:
    """Send image directly to Gemini Vision (primary when AI_VISION_API_KEY is configured)."""
    settings = get_settings()
    if not settings.AI_VISION_API_KEY:
        return None
    b64 = base64.b64encode(image_bytes).decode("ascii")
    async with httpx.AsyncClient(timeout=30.0) as client:
        for model_name in ("gemini-3.5-flash-lite", "gemini-2.5-flash"):
            try:
                resp = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={settings.AI_VISION_API_KEY}",
                    json={
                        "contents": [
                            {
                                "parts": [
                                    {"text": schema_instruction},
                                    {"inline_data": {"mime_type": mime_type, "data": b64}},
                                ]
                            }
                        ],
                        "generationConfig": {"responseMimeType": "application/json"},
                    },
                )
                resp.raise_for_status()
                text_out = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text_out)
                if isinstance(parsed, dict):
                    parsed["_ocr_engine"] = f"Gemini AI ({model_name})"
                    return parsed
            except Exception:
                continue
    return None


async def structure_ocr_text_with_llm(ocr_text: str, schema_instruction: str) -> dict[str, Any] | None:
    """Send ONLY extracted OCR text (zero image tokens) to Gemini/OpenAI for JSON structuring."""
    settings = get_settings()
    if not settings.AI_VISION_API_KEY or not ocr_text.strip():
        return None

    prompt = f"{schema_instruction}\n\nOCR_TEXT:\n{ocr_text[:4000]}"
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            if settings.AI_VISION_PROVIDER == "openai":
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.AI_VISION_API_KEY}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [{"role": "user", "content": prompt}],
                        "response_format": {"type": "json_object"},
                    },
                )
                resp.raise_for_status()
                text_out = resp.json()["choices"][0]["message"]["content"]
            else:
                resp = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={settings.AI_VISION_API_KEY}",
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"responseMimeType": "application/json"},
                    },
                )
                resp.raise_for_status()
                text_out = resp.json()["candidates"][0]["content"]["parts"][0]["text"]

        parsed = json.loads(text_out)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


def _clean_idr_number(raw: str) -> Decimal | None:
    digits = re.sub(r"[^\d]", "", raw)
    if not digits:
        return None
    try:
        return Decimal(digits)
    except Exception:
        return None


def parse_receipt_text_heuristic(ocr_text: str) -> dict[str, Any]:
    """Offline Python heuristic parser for receipts when LLM API key is absent."""
    lines = [ln.strip() for ln in ocr_text.splitlines() if ln.strip()]
    merchant = lines[0][:100] if lines else ""

    date_match = re.search(r"(\d{4}[-/]\d{2}[-/]\d{2}|\d{2}[-/]\d{2}[-/]\d{2,4})", ocr_text)
    date_str = date_match.group(1).replace("/", "-") if date_match else ""

    total = Decimal("0")
    for ln in reversed(lines):
        if re.search(r"\b(total|grand\s*total|jumlah|bayar|tagihan)\b", ln, re.IGNORECASE):
            m = re.search(r"(?:rp\.?\s*)?([\d.,]{4,})", ln, re.IGNORECASE)
            if m:
                val = _clean_idr_number(m.group(1))
                if val and val > 0:
                    total = val
                    break

    if total == 0:
        nums = [
            _clean_idr_number(m.group(1))
            for m in re.finditer(r"(?:rp\.?\s*)([\d.,]{4,})", ocr_text, re.IGNORECASE)
        ]
        valid = [n for n in nums if n is not None]
        if valid:
            total = max(valid)

    return {
        "merchant": merchant,
        "date": date_str,
        "total": total,
        "tax_and_fee": Decimal("0"),
        "items": [],
    }


def parse_job_text_heuristic(ocr_text: str) -> dict[str, Any]:
    """Offline Python heuristic parser for job screenshots when LLM API key is absent."""
    lines = [ln.strip() for ln in ocr_text.splitlines() if ln.strip()]
    company = lines[0][:140] if len(lines) >= 1 else ""
    role = lines[1][:140] if len(lines) >= 2 else ""

    lower_all = ocr_text.lower()
    work_mode = (
        "remote"
        if "remote" in lower_all
        else "hybrid"
        if "hybrid" in lower_all
        else "onsite"
        if ("onsite" in lower_all or "on-site" in lower_all or "wfo" in lower_all)
        else None
    )

    email_match = re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", ocr_text)
    hr_contact = email_match.group(0) if email_match else ""

    location = ""
    for city in ("Jakarta", "Bandung", "Surabaya", "Yogyakarta", "Tangerang", "Bekasi", "Bali", "Indonesia"):
        if city.lower() in lower_all:
            location = city
            break

    source = ""
    for src in ("LinkedIn", "Glints", "JobStreet", "Kalibrr", "Instagram"):
        if src.lower() in lower_all:
            source = src
            break

    return {
        "company_name": company,
        "role_title": role,
        "work_mode": work_mode,
        "location": location,
        "hr_contact": hr_contact,
        "source": source,
        "deadline_date": "",
        "notes": ocr_text[:800],
    }
