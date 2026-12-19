import base64
import calendar
import json
import math
import uuid
from datetime import UTC, date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx
from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.money import (
    Debt,
    MoneyCategory,
    SavingGoal,
    SplitBill,
    SplitBillItem,
    Subscription,
    Transaction,
    Wallet,
)
from app.schemas.money_advanced import (
    DebtPayRequest,
    ReceiptScanItem,
    ReceiptScanResponse,
    SavingGoalContribute,
    SmartPlanRequest,
    SmartPlanResponse,
    SplitBillCreate,
    SubscriptionPayRequest,
)
from app.services.local_ocr import (
    extract_json_with_gemini_vision,
    extract_text_from_image,
    parse_receipt_text_heuristic,
    structure_ocr_text_with_llm,
)

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
ALLOWED_MIME = {"image/jpeg", "image/png", "image/webp"}
MAX_RECEIPT_BYTES = 10 * 1024 * 1024


def _round2(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def monthly_equivalent(amount: Decimal, cycle: str) -> Decimal:
    if cycle == "weekly":
        return _round2(amount * Decimal("4.33"))
    if cycle == "yearly":
        return _round2(amount / Decimal("12"))
    return _round2(amount)


def advance_subscription_date(d: date, cycle: str) -> date:
    if cycle == "weekly":
        return d + timedelta(days=7)
    if cycle == "yearly":
        last_day = calendar.monthrange(d.year + 1, d.month)[1]
        return date(d.year + 1, d.month, min(d.day, last_day))
    next_month = 1 if d.month == 12 else d.month + 1
    next_year = d.year + 1 if d.month == 12 else d.year
    last_day = calendar.monthrange(next_year, next_month)[1]
    return date(next_year, next_month, min(d.day, last_day))


def pay_subscription(
    db: Session, user_id: int, sub_id: int, payload: SubscriptionPayRequest
) -> Subscription:
    sub = db.scalar(select(Subscription).where(Subscription.id == sub_id, Subscription.user_id == user_id))
    if sub is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Langganan tidak ditemukan")

    wallet = db.scalar(select(Wallet).where(Wallet.id == payload.wallet_id, Wallet.user_id == user_id))
    if wallet is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")

    pay_amt = _round2(payload.amount if payload.amount is not None else sub.amount)
    cat_id = sub.category_id
    if cat_id is None:
        cat = db.scalar(
            select(MoneyCategory).where(
                MoneyCategory.user_id == user_id,
                MoneyCategory.name == "Langganan",
                MoneyCategory.type == "expense",
            )
        )
        cat_id = cat.id if cat else None

    db.add(
        Transaction(
            user_id=user_id,
            type="expense",
            amount=pay_amt,
            wallet_id=wallet.id,
            category_id=cat_id,
            note=payload.note or f"Bayar Langganan: {sub.name}",
        )
    )
    if sub.wallet_id is None:
        sub.wallet_id = wallet.id
    if payload.advance_billing_date:
        sub.next_billing_date = advance_subscription_date(sub.next_billing_date, sub.billing_cycle)

    db.commit()
    db.refresh(sub)
    return sub


def create_split_bill(db: Session, user_id: int, payload: SplitBillCreate) -> SplitBill:
    subtotal = sum((item.price for item in payload.items), Decimal("0.00"))
    total_amount = _round2(subtotal + payload.tax_and_fee)
    if total_amount <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Total split bill harus lebih dari 0",
        )

    tx_id: int | None = None
    if payload.paid_by_wallet_id is not None:
        wallet = db.scalar(select(Wallet).where(Wallet.id == payload.paid_by_wallet_id, Wallet.user_id == user_id))
        if wallet is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")
        tx = Transaction(
            user_id=user_id,
            type="expense",
            amount=total_amount,
            wallet_id=wallet.id,
            note=f"Split Bill: {payload.title}",
        )
        db.add(tx)
        db.flush()
        tx_id = tx.id

    sb = SplitBill(
        user_id=user_id,
        title=payload.title,
        total_amount=total_amount,
        tax_and_fee=payload.tax_and_fee,
        paid_by_wallet_id=payload.paid_by_wallet_id,
        transaction_id=tx_id,
        bill_date=payload.bill_date or datetime.now(JAKARTA_TZ).date(),
    )
    db.add(sb)
    db.flush()

    person_sums: dict[str, Decimal] = {}
    for item in payload.items:
        db.add(
            SplitBillItem(
                split_bill_id=sb.id,
                item_name=item.item_name,
                price=item.price,
                assigned_to=item.assigned_to.strip(),
            )
        )
        person = item.assigned_to.strip()
        person_sums[person] = person_sums.get(person, Decimal("0.00")) + item.price

    num_people = max(1, len(person_sums))
    for person, item_sum in person_sums.items():
        if person.lower() == "me":
            continue
        if subtotal > 0:
            ratio = item_sum / subtotal
        else:
            ratio = Decimal("1") / Decimal(num_people)
        person_total = _round2(item_sum + (payload.tax_and_fee * ratio))
        if person_total > 0:
            db.add(
                Debt(
                    user_id=user_id,
                    type="receivable",
                    person_name=person,
                    amount=person_total,
                    split_bill_id=sb.id,
                    note=f"Split Bill: {payload.title}",
                )
            )

    db.commit()
    db.refresh(sb)
    return sb


def delete_split_bill(db: Session, user_id: int, sb_id: int) -> None:
    sb = db.scalar(select(SplitBill).where(SplitBill.id == sb_id, SplitBill.user_id == user_id))
    if sb is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Split bill tidak ditemukan"
        )
    if sb.transaction_id is not None:
        tx = db.scalar(select(Transaction).where(Transaction.id == sb.transaction_id, Transaction.user_id == user_id))
        if tx is not None:
            db.delete(tx)
    db.delete(sb)
    db.commit()


def pay_debt(db: Session, user_id: int, debt_id: int, payload: DebtPayRequest) -> Debt:
    debt = db.scalar(select(Debt).where(Debt.id == debt_id, Debt.user_id == user_id))
    if debt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Catatan tidak ditemukan")

    wallet = db.scalar(select(Wallet).where(Wallet.id == payload.wallet_id, Wallet.user_id == user_id))
    if wallet is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")

    remaining = debt.amount - debt.paid_amount
    if remaining <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Utang/piutang sudah lunas")

    pay_amt = min(payload.amount, remaining)
    debt.paid_amount = _round2(debt.paid_amount + pay_amt)
    if debt.paid_amount >= debt.amount:
        debt.status = "paid"
    else:
        debt.status = "partial"

    tx_type = "income" if debt.type == "receivable" else "expense"
    cat_name = "Pelunasan Piutang" if debt.type == "receivable" else "Bayar Utang"
    cat = db.scalar(
        select(MoneyCategory).where(
            MoneyCategory.user_id == user_id,
            MoneyCategory.name == cat_name,
            MoneyCategory.type == tx_type,
        )
    )
    db.add(
        Transaction(
            user_id=user_id,
            type=tx_type,
            amount=pay_amt,
            wallet_id=wallet.id,
            category_id=cat.id if cat else None,
            note=payload.note or f"{cat_name}: {debt.person_name}",
        )
    )

    db.commit()
    db.refresh(debt)
    return debt


def contribute_saving_goal(
    db: Session, user_id: int, goal_id: int, payload: SavingGoalContribute
) -> SavingGoal:
    goal = db.scalar(select(SavingGoal).where(SavingGoal.id == goal_id, SavingGoal.user_id == user_id))
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target tidak ditemukan")

    goal.current_amount = _round2(goal.current_amount + payload.amount)
    if goal.current_amount >= goal.target_amount:
        goal.status = "achieved"

    if payload.wallet_id is not None:
        wallet = db.scalar(select(Wallet).where(Wallet.id == payload.wallet_id, Wallet.user_id == user_id))
        if wallet is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")
        db.add(
            Transaction(
                user_id=user_id,
                type="expense",
                amount=payload.amount,
                wallet_id=wallet.id,
                note=f"Setoran Saving Goal: {goal.name}",
            )
        )

    db.commit()
    db.refresh(goal)
    return goal


def compute_smart_plan(db: Session, user_id: int, payload: SmartPlanRequest) -> SmartPlanResponse:
    today = datetime.now(JAKARTA_TZ).date()
    remaining = max(Decimal("0.00"), _round2(payload.target_amount - payload.current_amount))
    days_left = (payload.deadline - today).days
    months_left = max(1, math.ceil(days_left / 30)) if days_left > 0 else 1
    required_monthly = _round2(remaining / Decimal(months_left))

    three_months_ago = datetime.now(UTC) - timedelta(days=90)
    total_inc = db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            Transaction.user_id == user_id,
            Transaction.type == "income",
            Transaction.transaction_date >= three_months_ago,
        )
    ) or Decimal("0")
    total_exp = db.scalar(
        select(func.coalesce(func.sum(Transaction.amount + Transaction.admin_fee), 0)).where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transaction_date >= three_months_ago,
        )
    ) or Decimal("0")

    avg_monthly_income = _round2(Decimal(total_inc) / Decimal("3"))
    avg_monthly_expense = _round2(Decimal(total_exp) / Decimal("3"))

    subs = db.scalars(
        select(Subscription).where(Subscription.user_id == user_id, Subscription.is_active.is_(True))
    ).all()
    monthly_subs = sum(
        (monthly_equivalent(s.amount, s.billing_cycle) for s in subs),
        Decimal("0.00"),
    )

    surplus = max(Decimal("0.00"), _round2(avg_monthly_income - avg_monthly_expense))

    if surplus > 0 and required_monthly <= _round2(surplus * Decimal("0.7")):
        feasibility = "feasible"
        summary = "Target realistis dan sesuai kapasitas surplus bulanan Anda."
    elif surplus > 0 and required_monthly <= surplus:
        feasibility = "tight"
        summary = "Target masih mungkin tercapai, tetapi membutuhkan penghematan ketat."
    else:
        feasibility = "unrealistic"
        summary = "Kebutuhan bulanan melebihi surplus rata-rata. Pertimbangkan perpanjang deadline."

    recommended_monthly = _round2(surplus * Decimal("0.6")) if surplus > 0 else Decimal("0.00")
    suggested_months: int | None = None
    suggested_deadline: date | None = None
    if recommended_monthly > 0 and remaining > 0:
        suggested_months = math.ceil(float(remaining / recommended_monthly))
        suggested_deadline = today + timedelta(days=suggested_months * 30)

    return SmartPlanResponse(
        remaining_amount=remaining,
        months_left=months_left,
        required_monthly=required_monthly,
        avg_monthly_income=avg_monthly_income,
        avg_monthly_expense=avg_monthly_expense,
        monthly_subscriptions=monthly_subs,
        estimated_monthly_surplus=surplus,
        feasibility=feasibility,
        recommended_monthly_saving=recommended_monthly,
        suggested_months=suggested_months,
        suggested_deadline=suggested_deadline,
        summary=summary,
    )


async def scan_receipt_image(file: UploadFile) -> ReceiptScanResponse:
    settings = get_settings()
    if file.content_type not in ALLOWED_MIME:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Format gambar harus JPEG, PNG, atau WebP",
        )

    raw = await file.read()
    if len(raw) > MAX_RECEIPT_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ukuran file maksimal 10 MB",
        )

    ext = ".jpg" if file.content_type == "image/jpeg" else ".png" if file.content_type == "image/png" else ".webp"
    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{ext}"
    (upload_dir / filename).write_bytes(raw)
    receipt_url = f"/uploads/{filename}"

    prompt = (
        "You are an expert Indonesian retail & restaurant receipt parser. "
        "First carefully read and understand the entire receipt image/text: identify the store/merchant name, "
        "transaction date, every purchased line item (do NOT include subtotal/tax/cash/change rows inside items), "
        "quantity per item, unit price, line total price, subtotal, discount/voucher, tax & service charge (PPN/PB1/Service), "
        "and final total paid in Rupiah (IDR, integer numeric values without dots or currency symbols). "
        "Also classify category_hint into one of: 'Makanan & Minuman', 'Belanja', 'Transportasi', "
        "'Tagihan & Utilitas', 'Kesehatan', 'Hiburan', 'Pendidikan', or 'Lainnya'. "
        "Return strict JSON matching this exact schema: "
        '{"merchant": "string", "date": "YYYY-MM-DD", "category_hint": "string", "payment_method": "string", '
        '"subtotal": 0, "discount": 0, "tax_and_fee": 0, "total": 0, '
        '"items": [{"name": "string", "qty": 1, "unit_price": 0, "price": 0}]}'
    )
    parsed = await extract_json_with_gemini_vision(raw, file.content_type or "image/jpeg", prompt)
    if parsed is None:
        ocr_text = await extract_text_from_image(raw)
        if not ocr_text.strip():
            return ReceiptScanResponse(
                receipt_image_url=receipt_url,
                ocr_status="failed",
                message="Teks tidak terbaca dari gambar. Silakan isi data struk secara manual.",
            )
        parsed = await structure_ocr_text_with_llm(ocr_text, prompt)
        if parsed is None:
            parsed = parse_receipt_text_heuristic(ocr_text)

    def _safe_dec(val: object) -> Decimal:
        if val is None or val == "":
            return Decimal("0")
        if isinstance(val, Decimal):
            return val
        if isinstance(val, (int, float)):
            return Decimal(str(val))
        try:
            cleaned = str(val).strip()
            # Keep decimal values like "54.50" while stripping thousand-dot formatting like "25.000"
            if cleaned.count(".") == 1 and len(cleaned.split(".")[1]) == 2 and cleaned.replace(".", "").isdigit():
                return Decimal(cleaned)
            if cleaned.endswith(",00"):
                cleaned = cleaned[:-3]
            digits = "".join(ch for ch in cleaned if ch.isdigit() or ch == "-")
            return Decimal(digits) if digits and digits != "-" else Decimal("0")
        except Exception:
            return Decimal("0")

    items: list[ReceiptScanItem] = []
    for raw_item in parsed.get("items", []):
        if not isinstance(raw_item, dict):
            continue
        item_name = str(raw_item.get("name") or "").strip()
        if not item_name:
            continue
        try:
            qty = max(1, int(float(str(raw_item.get("qty") or 1))))
        except Exception:
            qty = 1
        unit_p = _safe_dec(raw_item.get("unit_price"))
        line_p = _safe_dec(raw_item.get("price"))
        if line_p <= 0 and unit_p > 0:
            line_p = unit_p * Decimal(qty)
        if unit_p <= 0 and line_p > 0:
            unit_p = _round2(line_p / Decimal(qty))
        items.append(
            ReceiptScanItem(
                name=item_name[:150],
                qty=qty,
                unit_price=unit_p if unit_p > 0 else None,
                price=max(Decimal("0"), line_p),
            )
        )

    items_sum = sum((it.price for it in items), Decimal("0"))
    subtotal = _safe_dec(parsed.get("subtotal")) or items_sum
    discount = abs(_safe_dec(parsed.get("discount")))
    tax_and_fee = max(Decimal("0"), _safe_dec(parsed.get("tax_and_fee")))
    total = _safe_dec(parsed.get("total"))
    if total <= 0 and subtotal > 0:
        total = max(Decimal("0"), subtotal + tax_and_fee - discount)

    return ReceiptScanResponse(
        merchant=str(parsed.get("merchant") or "").strip(),
        date=str(parsed.get("date") or "").strip(),
        subtotal=subtotal,
        discount=discount,
        total=total,
        tax_and_fee=tax_and_fee,
        category_hint=str(parsed.get("category_hint") or "").strip() or None,
        payment_method=str(parsed.get("payment_method") or "").strip() or None,
        engine_used=str(parsed.get("_ocr_engine") or "").strip() or None,
        items=items,
        receipt_image_url=receipt_url,
        ocr_status="success",
    )
