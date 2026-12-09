import base64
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
        "Extract this receipt into strict JSON only: "
        '{"merchant": "string", "date": "YYYY-MM-DD", "total": 0, "tax_and_fee": 0, '
        '"items": [{"name": "string", "price": 0}]}. Use numeric values without currency symbols.'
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

    items = [
        ReceiptScanItem(name=str(i.get("name", "")), price=Decimal(str(i.get("price", 0))))
        for i in parsed.get("items", [])
        if isinstance(i, dict)
    ]
    return ReceiptScanResponse(
        merchant=str(parsed.get("merchant", "")),
        date=str(parsed.get("date", "")),
        total=Decimal(str(parsed.get("total", 0))),
        tax_and_fee=Decimal(str(parsed.get("tax_and_fee", 0))),
        items=items,
        receipt_image_url=receipt_url,
        ocr_status="success",
    )
