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


GEMINI_VISION_MODELS = ("gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash")


async def extract_json_with_gemini_vision(
    image_bytes: bytes, mime_type: str, schema_instruction: str
) -> dict[str, Any] | None:
    """Send image directly to Gemini Vision (primary when AI_VISION_API_KEY is configured)."""
    settings = get_settings()
    if not settings.AI_VISION_API_KEY:
        return None
    b64 = base64.b64encode(image_bytes).decode("ascii")
    async with httpx.AsyncClient(timeout=30.0) as client:
        for model_name in GEMINI_VISION_MODELS:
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
                        "generationConfig": {
                            "responseMimeType": "application/json",
                            "temperature": 0.1,
                        },
                    },
                )
                resp.raise_for_status()
                text_out = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text_out)
                if isinstance(parsed, dict):
                    parsed["_ocr_engine"] = f"Gemini Vision ({model_name})"
                    return parsed
            except Exception:
                continue
    return None


async def structure_ocr_text_with_llm(ocr_text: str, schema_instruction: str) -> dict[str, Any] | None:
    """Send ONLY extracted OCR text (zero image tokens) to Gemini/OpenAI for JSON structuring."""
    settings = get_settings()
    if not settings.AI_VISION_API_KEY or not ocr_text.strip():
        return None

    prompt = f"{schema_instruction}\n\nOCR_TEXT:\n{ocr_text[:6000]}"
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            if settings.AI_VISION_PROVIDER == "openai":
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.AI_VISION_API_KEY}"},
                    json={
                        "model": "gpt-4o-mini",
                        "temperature": 0.1,
                        "messages": [{"role": "user", "content": prompt}],
                        "response_format": {"type": "json_object"},
                    },
                )
                resp.raise_for_status()
                text_out = resp.json()["choices"][0]["message"]["content"]
                parsed = json.loads(text_out)
                if isinstance(parsed, dict):
                    parsed["_ocr_engine"] = "OpenAI (gpt-4o-mini)"
                    return parsed
            else:
                for model_name in GEMINI_VISION_MODELS:
                    try:
                        resp = await client.post(
                            f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={settings.AI_VISION_API_KEY}",
                            json={
                                "contents": [{"parts": [{"text": prompt}]}],
                                "generationConfig": {
                                    "responseMimeType": "application/json",
                                    "temperature": 0.1,
                                },
                            },
                        )
                        resp.raise_for_status()
                        text_out = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                        parsed = json.loads(text_out)
                        if isinstance(parsed, dict):
                            parsed["_ocr_engine"] = f"Gemini LLM ({model_name})"
                            return parsed
                    except Exception:
                        continue
        return None
    except Exception:
        return None


def _clean_idr_number(raw: str) -> Decimal | None:
    cleaned = raw.strip()
    # Strip trailing ",00" or ".00" cents on Indonesian receipts (e.g. "25.000,00" or "25,000.00")
    cleaned = re.sub(r"[.,]00\b", "", cleaned)
    digits = re.sub(r"[^\d]", "", cleaned)
    if not digits:
        return None
    try:
        return Decimal(digits)
    except Exception:
        return None


_SKIP_ITEM_RE = re.compile(
    r"\b(total|subtotal|sub\s*total|grand\s*total|jumlah|tunai|cash|kembali|change|kembalian|"
    r"ppn|pb1|tax|pajak|service|charge|diskon|discount|hemat|voucher|qris|debit|kredit|gopay|ovo|dana|"
    r"terima\s*kasih|thank\s*you|jl\.|jalan|telp|npwp|kasir|cashier|struk|receipt|tanggal|waktu)\b",
    re.IGNORECASE,
)


def _normalize_date_str(raw_date: str) -> str:
    clean = raw_date.strip().replace("/", "-")
    parts = clean.split("-")
    if len(parts) == 3:
        if len(parts[0]) == 4:
            return f"{parts[0]}-{parts[1].zfill(2)}-{parts[2].zfill(2)}"
        year = f"20{parts[2]}" if len(parts[2]) == 2 else parts[2]
        return f"{year}-{parts[1].zfill(2)}-{parts[0].zfill(2)}"
    return clean


def parse_receipt_text_heuristic(ocr_text: str) -> dict[str, Any]:
    """Offline Python heuristic parser for receipts when LLM API key is absent."""
    lines = [ln.strip() for ln in ocr_text.splitlines() if ln.strip()]
    merchant = ""
    for ln in lines[:5]:
        if len(ln) >= 3 and not re.match(r"^[\d\W]+$", ln) and not re.search(r"\b(struk|telp|npwp|jl\.)\b", ln, re.I):
            merchant = ln[:100]
            break
    if not merchant and lines:
        merchant = lines[0][:100]

    date_match = re.search(r"(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})", ocr_text)
    date_str = _normalize_date_str(date_match.group(1)) if date_match else ""

    total = Decimal("0")
    subtotal = Decimal("0")
    tax_and_fee = Decimal("0")
    discount = Decimal("0")

    for ln in lines:
        nums_in_line = [
            _clean_idr_number(m.group(1))
            for m in re.finditer(r"(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{4,})", ln, re.IGNORECASE)
        ]
        valid_nums = [n for n in nums_in_line if n is not None and n > 0]
        if not valid_nums:
            continue
        last_num = valid_nums[-1]
        if re.search(r"\b(sub\s*total|subtotal)\b", ln, re.IGNORECASE):
            subtotal = last_num
        elif re.search(r"\b(ppn|pb1|tax|pajak|service|biaya\s*layanan)\b", ln, re.IGNORECASE):
            tax_and_fee += last_num
        elif re.search(r"\b(diskon|discount|potongan|voucher|hemat)\b", ln, re.IGNORECASE):
            discount += last_num
        elif re.search(r"\b(grand\s*total|total\s*bayar|total\s*belanja|total|jumlah|tagihan)\b", ln, re.IGNORECASE):
            if not re.search(r"\b(item|qty)\b", ln, re.IGNORECASE):
                total = max(total, last_num)

    items: list[dict[str, Any]] = []
    pending_name = ""
    for ln in lines[1:]:
        if _SKIP_ITEM_RE.search(ln):
            pending_name = ""
            continue

        # Pattern A: "2 x 15.000  30.000" or "2x 15000 30000" (often right below item name)
        qty_price_match = re.match(
            r"^(\d{1,3})\s*[xX@]\s*(?:rp\.?\s*)?([\d.,]{3,})(?:\s+(?:rp\.?\s*)?([\d.,]{3,}))?$",
            ln,
            re.IGNORECASE,
        )
        if qty_price_match and pending_name:
            qty = max(1, int(qty_price_match.group(1)))
            unit_p = _clean_idr_number(qty_price_match.group(2)) or Decimal("0")
            line_p = (
                _clean_idr_number(qty_price_match.group(3))
                if qty_price_match.group(3)
                else None
            ) or (unit_p * Decimal(qty))
            if line_p > 0:
                items.append(
                    {
                        "name": pending_name[:120],
                        "qty": qty,
                        "unit_price": unit_p,
                        "price": line_p,
                    }
                )
            pending_name = ""
            continue

        # Pattern B: "Nasi Goreng Spesial 2 x 25.000 50.000" or "Es Teh Manis 8.000"
        inline_match = re.match(
            r"^([A-Za-z][A-Za-z0-9\s/&().,'-]{1,70}?)\s+(?:(\d{1,2})\s*[xX@]\s*(?:rp\.?\s*)?([\d.,]{3,})\s+)?(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{4,7})$",
            ln,
            re.IGNORECASE,
        )
        if inline_match:
            name_part = inline_match.group(1).strip(" -:")
            qty = int(inline_match.group(2)) if inline_match.group(2) else 1
            unit_p = _clean_idr_number(inline_match.group(3)) if inline_match.group(3) else None
            line_p = _clean_idr_number(inline_match.group(4))
            if name_part and line_p and line_p > 0 and (total == 0 or line_p <= total):
                items.append(
                    {
                        "name": name_part[:120],
                        "qty": max(1, qty),
                        "unit_price": unit_p if unit_p else (line_p / Decimal(max(1, qty))),
                        "price": line_p,
                    }
                )
                pending_name = ""
                continue

        # Candidate standalone item name followed by qty x price on next line
        if re.search(r"[A-Za-z]{3,}", ln) and not re.search(r"\d{2}[/-]\d{2}", ln):
            pending_name = ln

    items_sum = sum((Decimal(str(it["price"])) for it in items), Decimal("0"))
    if subtotal == 0 and items_sum > 0:
        subtotal = items_sum
    if total == 0:
        if subtotal > 0:
            total = max(Decimal("0"), subtotal + tax_and_fee - discount)
        else:
            nums = [
                _clean_idr_number(m.group(1))
                for m in re.finditer(r"(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,})", ocr_text, re.IGNORECASE)
            ]
            valid = [n for n in nums if n is not None and n < Decimal("1000000000")]
            if valid:
                total = max(valid)

    return {
        "merchant": merchant,
        "date": date_str,
        "subtotal": subtotal,
        "discount": discount,
        "total": total,
        "tax_and_fee": tax_and_fee,
        "items": items,
        "_ocr_engine": "RapidOCR Heuristic",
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
