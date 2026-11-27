import json
import secrets
import uuid
from decimal import Decimal

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_applicant, get_current_user
from app.core.config import settings
from app.core.constants import ROLE_APPLICANT, STAFF_ROLES
from app.db.session import get_db
from app.models import Applicant, Application, Payment, User
from app.schemas.application import PaymentOut
from app.services import pdf, workflow
from app.services.audit import log_action
from app.services.notify import notify
from app.services.payments import (
    checkout_signature_valid,
    create_gateway_order,
    mark_paid,
    mock_sign,
    webhook_signature_valid,
)

from .applicant import get_application

router = APIRouter(prefix="/payments", tags=["Payments"])


class OrderIn(BaseModel):
    purpose: str = Field(pattern=r"^(application_fee|admission_fee)$")


class OrderOut(BaseModel):
    payment_id: uuid.UUID
    order_id: str
    amount: Decimal
    currency: str
    provider: str
    key_id: str | None
    applicant_name: str
    email: str
    mobile: str | None
    description: str


class VerifyIn(BaseModel):
    order_id: str = Field(max_length=80)
    payment_id: str = Field(max_length=80)
    signature: str = Field(max_length=200)


class MockCompleteIn(BaseModel):
    success: bool = True


def _apply_success(db: Session, payment: Payment, background: BackgroundTasks | None) -> None:
    """Update the application after a verified payment (runs once per payment)."""
    app = db.get(Application, payment.application_id)
    if app is None:
        return
    user = app.applicant.user
    if payment.purpose == "application_fee":
        workflow.record(db, app, "payment", app.payment_status, "paid", None, f"Receipt {payment.receipt_number}")
        app.payment_status = "paid"
        app.current_step = max(app.current_step, 9)
    else:
        workflow.record(db, app, "admission_fee", app.admission_fee_status, "paid", None, f"Receipt {payment.receipt_number}")
        app.admission_fee_status = "paid"
    notify(
        db,
        user,
        "Payment successful",
        f"We received INR {payment.amount:,.2f} towards the {payment.purpose.replace('_', ' ')}. "
        f"Receipt number: {payment.receipt_number}.",
        "/applicant/payments",
        background,
    )


@router.post("/orders", response_model=OrderOut, status_code=201)
def create_order(data: OrderIn, db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = get_application(db, applicant)
    if app.program is None:
        raise HTTPException(status_code=400, detail="Select a programme before paying")
    if data.purpose == "application_fee":
        workflow.ensure_editable(app)
        if app.payment_status == "paid":
            raise HTTPException(status_code=409, detail="The application fee has already been paid")
        amount = workflow.application_fee_for(app)
        description = f"Application fee - {app.program.name}"
    else:
        d = app.decision
        if d is None or not d.is_published or d.decision not in {"selected", "provisionally_selected"}:
            raise HTTPException(status_code=400, detail="Admission fee can be paid only after you receive an admission offer")
        if app.admission_fee_status == "paid":
            raise HTTPException(status_code=409, detail="The admission fee has already been paid")
        amount = Decimal(app.program.admission_fee)
        description = f"Admission fee - {app.program.name}"
    # Reuse an open order for the same purpose instead of creating duplicates
    existing = db.scalar(
        select(Payment).where(
            Payment.application_id == app.id,
            Payment.purpose == data.purpose,
            Payment.status == "created",
            Payment.amount == amount,
        )
    )
    if existing is None:
        order_id = create_gateway_order(amount, f"{data.purpose[:3]}-{app.id.hex[:12]}")
        existing = Payment(
            application_id=app.id,
            purpose=data.purpose,
            amount=amount,
            provider=settings.PAYMENT_PROVIDER,
            order_id=order_id,
        )
        db.add(existing)
        db.commit()
        db.refresh(existing)
    user = applicant.user
    return OrderOut(
        payment_id=existing.id,
        order_id=existing.order_id,
        amount=existing.amount,
        currency=existing.currency,
        provider=existing.provider,
        key_id=settings.RAZORPAY_KEY_ID or None if settings.PAYMENT_PROVIDER == "razorpay" else None,
        applicant_name=user.full_name,
        email=user.email,
        mobile=user.mobile,
        description=description,
    )


@router.post("/verify", response_model=PaymentOut)
def verify_payment(
    data: VerifyIn,
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    applicant: Applicant = Depends(get_current_applicant),
):
    payment = db.scalar(select(Payment).where(Payment.order_id == data.order_id).with_for_update())
    app = get_application(db, applicant)
    if payment is None or payment.application_id != app.id:
        raise HTTPException(status_code=404, detail="Payment order not found")
    if not checkout_signature_valid(data.order_id, data.payment_id, data.signature):
        payment.status = "failed"
        payment.failure_reason = "Signature verification failed"
        log_action(db, applicant.user, "payment.signature_failed", "payment", payment.id, request=request)
        db.commit()
        raise HTTPException(status_code=400, detail="Payment verification failed")
    if mark_paid(db, payment, data.payment_id, {"source": "checkout"}):
        _apply_success(db, payment, background)
    db.commit()
    db.refresh(payment)
    return payment


@router.post("/{payment_id}/mock-complete", response_model=PaymentOut)
def mock_complete(
    payment_id: uuid.UUID,
    data: MockCompleteIn,
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    applicant: Applicant = Depends(get_current_applicant),
):
    """Sandbox checkout used when PAYMENT_PROVIDER=mock. It runs the same signature verification path."""
    if settings.PAYMENT_PROVIDER != "mock":
        raise HTTPException(status_code=404, detail="Not available")
    payment = db.get(Payment, payment_id)
    app = get_application(db, applicant)
    if payment is None or payment.application_id != app.id:
        raise HTTPException(status_code=404, detail="Payment order not found")
    if not data.success:
        if payment.status != "paid":
            payment.status = "failed"
            payment.failure_reason = "Cancelled by user in sandbox checkout"
            db.commit()
        db.refresh(payment)
        return payment
    gateway_payment_id = f"pay_mock_{secrets.token_hex(8)}"
    signature = mock_sign(payment.order_id, gateway_payment_id)
    return verify_payment(
        VerifyIn(order_id=payment.order_id, payment_id=gateway_payment_id, signature=signature),
        request,
        background,
        db,
        applicant,
    )


@router.post("/webhook")
async def payment_webhook(
    request: Request,
    db: Session = Depends(get_db),
    x_razorpay_signature: str | None = Header(default=None),
):
    raw = await request.body()
    if not x_razorpay_signature or not webhook_signature_valid(raw, x_razorpay_signature):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")
    try:
        event = json.loads(raw)
        entity = event["payload"]["payment"]["entity"]
        order_id, gateway_payment_id = entity["order_id"], entity["id"]
    except (ValueError, KeyError, TypeError):
        return {"status": "ignored"}
    payment = db.scalar(select(Payment).where(Payment.order_id == order_id).with_for_update())
    if payment is None:
        return {"status": "unknown_order"}
    if event.get("event") in {"payment.captured", "order.paid"}:
        if mark_paid(db, payment, gateway_payment_id, {"source": "webhook", "event": event.get("event")}):
            _apply_success(db, payment, None)
    elif event.get("event") == "payment.failed" and payment.status != "paid":
        payment.status = "failed"
        payment.failure_reason = entity.get("error_description")
    db.commit()
    return {"status": "ok"}


@router.get("", response_model=list[PaymentOut])
def my_payments(db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = get_application(db, applicant)
    return db.scalars(select(Payment).where(Payment.application_id == app.id).order_by(Payment.created_at.desc())).all()


@router.get("/{payment_id}/receipt")
def receipt(payment_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    payment = db.get(Payment, payment_id)
    if payment is None or payment.status != "paid":
        raise HTTPException(status_code=404, detail="Receipt not available")
    app = db.get(Application, payment.application_id)
    if app is None:
        raise HTTPException(status_code=404, detail="Receipt not available")
    if user.role_name == ROLE_APPLICANT:
        if app.applicant.user_id != user.id:
            raise HTTPException(status_code=404, detail="Receipt not available")
    elif user.role_name not in STAFF_ROLES:
        raise HTTPException(status_code=403, detail="You do not have permission for this action")
    return Response(
        pdf.payment_receipt(payment, app),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="receipt-{payment.receipt_number}.pdf"'},
    )
