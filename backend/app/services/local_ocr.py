import asyncio
import base64
import json
import logging
import re
from decimal import Decimal
from io import BytesIO
from typing import Any

import httpx
from PIL import Image

from app.core.config import get_settings

logger = logging.getLogger(__name__)
_ocr_engine: Any = None


def _extract_json_object(text_out: str) -> dict[str, Any] | None:
    cleaned = text_out.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        m = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if m:
            try:
                parsed = json.loads(m.group(0))
                return parsed if isinstance(parsed, dict) else None
            except Exception:
                return None
        return None


def _get_ocr_engine() -> Any:
    global _ocr_engine
    if _ocr_engine is None:
        from rapidocr_onnxruntime import RapidOCR

        _ocr_engine = RapidOCR()
    return _ocr_engine


def _reconstruct_rows_from_ocr(result: list[Any]) -> str:
    """Group OCR bounding boxes on the same horizontal row and sort left-to-right."""
    boxes: list[tuple[float, float, float, str]] = []
    heights: list[float] = []
    for item in result:
        if len(item) < 2:
            continue
        text = str(item[1]).strip()
        if not text:
            continue
        pts = item[0]
        if isinstance(pts, (list, tuple)) and len(pts) >= 4:
            ys = [float(p[1]) for p in pts]
            xs = [float(p[0]) for p in pts]
            y_center = (min(ys) + max(ys)) / 2.0
            x_left = min(xs)
            h = max(1.0, max(ys) - min(ys))
            heights.append(h)
            boxes.append((y_center, x_left, h, text))
        else:
            boxes.append((float(len(boxes) * 20), 0.0, 16.0, text))

    if not boxes:
        return ""

    boxes.sort(key=lambda b: (b[0], b[1]))
    med_h = sorted(heights)[len(heights) // 2] if heights else 14.0
    row_tol = max(4.0, med_h * 0.45)

    rows: list[list[tuple[float, float, float, str]]] = []
    for b in boxes:
        if not rows:
            rows.append([b])
            continue
        row_y = sum(item[0] for item in rows[-1]) / len(rows[-1])
        if abs(b[0] - row_y) <= row_tol:
            rows[-1].append(b)
        else:
            rows.append([b])

    lines: list[str] = []
    for row in rows:
        row.sort(key=lambda b: b[1])
        lines.append("  ".join(b[3] for b in row))
    return "\n".join(lines)


def _run_ocr_sync(image_bytes: bytes) -> str:
    try:
        img = Image.open(BytesIO(image_bytes)).convert("RGB")
        engine = _get_ocr_engine()
        result, _ = engine(img)
        if not result:
            return ""
        return _reconstruct_rows_from_ocr(result)
    except Exception as exc:
        logger.exception("RapidOCR gagal memproses gambar: %s", exc)
        return ""


async def extract_text_from_image(image_bytes: bytes) -> str:
    """Run local Python RapidOCR in a worker thread to extract raw text from an image."""
    return await asyncio.to_thread(_run_ocr_sync, image_bytes)


GEMINI_VISION_MODELS = ("gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash")


async def extract_json_with_gemini_vision(
    image_bytes: bytes, mime_type: str, schema_instruction: str
) -> dict[str, Any] | None:
    """Send image directly to configured Vision AI (Gemini or OpenAI) when AI_VISION_API_KEY is set."""
    settings = get_settings()
    if not settings.AI_VISION_API_KEY:
        return None
    b64 = base64.b64encode(image_bytes).decode("ascii")

    async with httpx.AsyncClient(timeout=30.0) as client:
        if settings.AI_VISION_PROVIDER == "openai":
            try:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.AI_VISION_API_KEY}"},
                    json={
                        "model": "gpt-4o-mini",
                        "temperature": 0.1,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {
                                "role": "user",
                                "content": [
                                    {"type": "text", "text": schema_instruction},
                                    {
                                        "type": "image_url",
                                        "image_url": {"url": f"data:{mime_type};base64,{b64}"},
                                    },
                                ],
                            }
                        ],
                    },
                )
                resp.raise_for_status()
                text_out = resp.json()["choices"][0]["message"]["content"]
                parsed = _extract_json_object(text_out)
                if parsed is not None:
                    parsed["_ocr_engine"] = "OpenAI Vision (gpt-4o-mini)"
                    return parsed
            except Exception as exc:
                status_code = getattr(getattr(exc, "response", None), "status_code", None)
                logger.warning("OpenAI Vision gagal (%s, status=%s)", type(exc).__name__, status_code)
            return None

        for model_name in GEMINI_VISION_MODELS:
            try:
                resp = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent",
                    headers={"x-goog-api-key": settings.AI_VISION_API_KEY},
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
                parsed = _extract_json_object(text_out)
                if parsed is not None:
                    parsed["_ocr_engine"] = f"Gemini Vision ({model_name})"
                    return parsed
            except Exception as exc:
                status_code = getattr(getattr(exc, "response", None), "status_code", None)
                logger.warning(
                    "Gemini Vision (%s) gagal (%s, status=%s)",
                    model_name,
                    type(exc).__name__,
                    status_code,
                )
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
                            f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent",
                            headers={"x-goog-api-key": settings.AI_VISION_API_KEY},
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


def _parse_receipt_amount(raw: str) -> Decimal | None:
    """Parse both IDR thousand-dot integers ('25.000', '1.500.000') and decimal prices ('54.50', '9,00')."""
    s = raw.strip()
    if not s:
        return None
    s = re.sub(r"^(?:rp\.?|idr|chf|eur|usd|sgd|myr|\$)\s*", "", s, flags=re.IGNORECASE).strip()
    if not s:
        return None
    # Thousand-grouped IDR format: 25.000 or 1.500.000 or 25,000
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+(?:,\d{2})?", s):
        s = s.split(",")[0].replace(".", "")
        return Decimal(s)
    if re.fullmatch(r"\d{1,3}(?:,\d{3})+(?:\.\d{2})?", s):
        s = s.split(".")[0].replace(",", "")
        return Decimal(s)
    # Decimal format (e.g. 54.50, 9.00, 18,50)
    if re.fullmatch(r"\d{1,7}[.,]\d{2}", s):
        return Decimal(s.replace(",", "."))
    # Plain integer
    digits = re.sub(r"[^\d]", "", s)
    if not digits:
        return None
    try:
        return Decimal(digits)
    except Exception:
        return None


_NON_ITEM_LINE_RE = re.compile(
    r"\b(total|tota1|fotxl|subtotal|sub\s*total|grand\s*total|jumlah|tunai|cash|kembali|change|kembalian|"
    r"ppn|pb1|tax|pajak|service|charge|mwst|nwst|vat|incl\.?|inkl\.?|inol\.?|diskon|discount|hemat|voucher|"
    r"qris|debit|kredit|gopay|ovo|dana|entspricht|euro|eur\b|bediente|bezsante|"
    r"terima\s*kasih|thank\s*you|jl\.|jalan|tel\.?|telp|fax\.?|npwp|rech\.?\s*nr|feoh\.?\s*nr|tisch|"
    r"e-?mail|e-?na|www\.|http|kasir|cashier|struk|receipt|tanggal|waktu|bar\b|familie)\b",
    re.IGNORECASE,
)

_METADATA_LINE_RE = re.compile(
    r"\b(tel\.?|telp|fax\.?|mwst\.?\s*nr|npwp|rech\.?\s*nr|feoh\.?\s*nr|tisch|e-?mail|e-?na|@|www\.|uid|iban|entspricht|n\.:)\b",
    re.IGNORECASE,
)

_AMOUNT_TOKEN_RE = re.compile(
    r"(?:(?:rp\.?|idr|chf|eur|usd|\$)\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{1,6}[.,]\d{2}|\d{4,7})(?!\d)",
    re.IGNORECASE,
)


def _normalize_date_str(raw_date: str) -> str:
    clean = raw_date.strip().replace("/", "-").replace(".", "-")
    parts = clean.split("-")
    if len(parts) == 3:
        if len(parts[0]) == 4:
            y, m, d = parts[0], parts[1].zfill(2), parts[2].zfill(2)
        else:
            y = f"20{parts[2]}" if len(parts[2]) == 2 else parts[2]
            m, d = parts[1].zfill(2), parts[0].zfill(2)
        if y.isdigit() and m.isdigit() and d.isdigit():
            yi, mi, di = int(y), int(m), int(d)
            if 2000 <= yi <= 2100 and 1 <= mi <= 12 and 1 <= di <= 31:
                return f"{yi:04d}-{mi:02d}-{di:02d}"
    return ""


def parse_receipt_text_heuristic(ocr_text: str) -> dict[str, Any]:
    """Offline Python heuristic parser for Indonesian & international receipts when LLM API key is absent."""
    lines = [ln.strip() for ln in ocr_text.splitlines() if ln.strip()]
    merchant_parts: list[str] = []
    for ln in lines[:4]:
        if len(ln) >= 3 and not re.match(r"^[\d\W]+$", ln) and not _METADATA_LINE_RE.search(ln):
            if (
                not re.search(r"\b(struk|receipt|jl\.|bar)\b", ln, re.I)
                and not re.search(r"\d{2}[./-]\d{2}[./-]\d{2,4}", ln)
                and not _AMOUNT_TOKEN_RE.search(ln)
            ):
                merchant_parts.append(ln)
                if len(merchant_parts) >= 2:
                    break
            elif merchant_parts:
                break
    merchant = " ".join(merchant_parts)[:100] if merchant_parts else (lines[0][:100] if lines else "")

    date_match = re.search(r"(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})", ocr_text)
    date_str = _normalize_date_str(date_match.group(1)) if date_match else ""

    total = Decimal("0")
    total_line_idx = len(lines)
    subtotal = Decimal("0")
    tax_and_fee = Decimal("0")
    discount = Decimal("0")

    for idx_ln, ln in enumerate(lines):
        if _METADATA_LINE_RE.search(ln):
            continue
        valid_nums = [
            n
            for m in _AMOUNT_TOKEN_RE.finditer(ln)
            if (n := _parse_receipt_amount(m.group(1))) is not None and n > 0
        ]
        if not valid_nums:
            continue
        last_num = valid_nums[-1]
        if re.search(r"\b(sub\s*total|subtotal)\b", ln, re.IGNORECASE):
            subtotal = last_num
        elif re.search(r"\b(ppn|pb1|tax|pajak|service|biaya\s*layanan|mwst|nwst|vat|incl\.?|inol\.?)\b", ln, re.IGNORECASE):
            tax_and_fee += last_num
        elif re.search(r"\b(diskon|discount|potongan|voucher|hemat)\b", ln, re.IGNORECASE):
            discount += last_num
        elif re.search(r"\b(grand\s*total|total\s*bayar|total\s*belanja|total|tota1|fotxl|jumlah|tagihan|summe)\b", ln, re.IGNORECASE):
            if not re.search(r"\b(item|qty)\b", ln, re.IGNORECASE):
                total = max(total, last_num)
                total_line_idx = min(total_line_idx, idx_ln)

    items: list[dict[str, Any]] = []
    pending_name = ""
    for ln in lines[1:total_line_idx]:
        if _NON_ITEM_LINE_RE.search(ln) or _METADATA_LINE_RE.search(ln):
            pending_name = ""
            continue
        if re.search(r"\d{2}[./-]\d{2}[./-]\d{2,4}", ln):
            continue

        # Pattern A: "2 x 15.000  30.000" right below item name
        qty_price_match = re.match(
            r"^(\d{1,3})\s*[xX@]\s*(?:rp\.?\s*)?([\d.,]{3,})(?:\s+(?:rp\.?\s*)?([\d.,]{3,}))?$",
            ln,
            re.IGNORECASE,
        )
        if qty_price_match and pending_name:
            qty = max(1, int(qty_price_match.group(1)))
            unit_p = _parse_receipt_amount(qty_price_match.group(2)) or Decimal("0")
            line_p = (
                _parse_receipt_amount(qty_price_match.group(3))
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

        # Pattern B: Leading qty like "2xLatte Macchiato  a 4.50 CHF 9.00" or OCR "2iLatte Macchtats 4.50F 9.00"
        lead_qty = re.match(r"^(\d{1,2})\s*[xXiIl]\s*([A-Za-zÀ-ÿ].+)$", ln)
        if lead_qty:
            qty = max(1, int(lead_qty.group(1)))
            rest = lead_qty.group(2)
            nums = [
                (m.start(), n)
                for m in _AMOUNT_TOKEN_RE.finditer(rest)
                if (n := _parse_receipt_amount(m.group(1))) is not None and n > 0
            ]
            if nums:
                first_num_pos = nums[0][0]
                name_part = re.sub(r"[\s@àa]+$", "", rest[:first_num_pos]).strip(" -:")
                line_p = nums[-1][1]
                unit_p = nums[0][1] if len(nums) >= 2 else (line_p / Decimal(qty))
                if name_part and (total == 0 or line_p <= total):
                    items.append(
                        {
                            "name": name_part[:120],
                            "qty": qty,
                            "unit_price": unit_p,
                            "price": line_p,
                        }
                    )
                    pending_name = ""
                    continue

        # Pattern C: Any line with a product name followed by 1+ amounts (e.g. "Nasi Goreng 2 x 25.000 50.000" or "Es Teh 8.000")
        nums_in_ln = [
            (m.start(), n)
            for m in _AMOUNT_TOKEN_RE.finditer(ln)
            if (n := _parse_receipt_amount(m.group(1))) is not None and n > 0
        ]
        if nums_in_ln:
            first_pos = nums_in_ln[0][0]
            raw_prefix = ln[:first_pos].strip(" -:")
            raw_prefix = re.sub(r"\s+(?:chf|eur|usd|idr|rp\.?|dhf|ohf|à|a)$", "", raw_prefix, flags=re.I).strip()
            line_p = nums_in_ln[-1][1]
            if len(raw_prefix) >= 2 and re.search(r"[A-Za-zÀ-ÿ]{2,}", raw_prefix) and (total == 0 or line_p <= total):
                qty = 1
                unit_p = nums_in_ln[0][1] if len(nums_in_ln) >= 2 else line_p
                qty_trail = re.search(r"\s+(\d{1,2})\s*[xX@]$", raw_prefix)
                if qty_trail:
                    qty = max(1, int(qty_trail.group(1)))
                    raw_prefix = raw_prefix[: qty_trail.start()].strip()
                items.append(
                    {
                        "name": raw_prefix[:120],
                        "qty": qty,
                        "unit_price": unit_p,
                        "price": line_p,
                    }
                )
                pending_name = ""
                continue

        if re.search(r"[A-Za-zÀ-ÿ]{3,}", ln) and not re.search(r"\d{2}[./-]\d{2}", ln):
            pending_name = ln

    items_sum = sum((Decimal(str(it["price"])) for it in items), Decimal("0"))
    if subtotal == 0 and items_sum > 0:
        subtotal = items_sum
    if total == 0:
        if subtotal > 0:
            total = max(Decimal("0"), subtotal + tax_and_fee - discount)
        else:
            candidates: list[Decimal] = []
            for ln in lines:
                if _METADATA_LINE_RE.search(ln):
                    continue
                for m in _AMOUNT_TOKEN_RE.finditer(ln):
                    val = _parse_receipt_amount(m.group(1))
                    if val is not None and Decimal("0") < val < Decimal("1000000000"):
                        candidates.append(val)
            if candidates:
                total = max(candidates)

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
