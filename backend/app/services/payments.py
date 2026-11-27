"""Payment gateway integration.

Two providers share one flow:
  * mock      built in sandbox for development and demos
  * razorpay  real gateway (use test keys for the Razorpay sandbox)

Payment success is decided only on the server: by verifying the gateway signature
(checkout callback) or the webhook signature. The frontend can never mark a payment paid.
"""

import secrets
from datetime import datetime, timezone
from decimal import Decimal

import httpx
from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hmac_sha256, safe_compare
from app.models import Payment


def create_gateway_order(amount: Decimal, receipt: str) -> str:
    if settings.PAYMENT_PROVIDER == "razorpay":
        if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
            raise HTTPException(status_code=500, detail="Payment gateway is not configured")
        try:
            resp = httpx.post(
                "https://api.razorpay.com/v1/orders",
                auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET),
                json={"amount": int(amount * 100), "currency": "INR", "receipt": receipt[:40]},
                timeout=20,
            )
            resp.raise_for_status()
        except httpx.HTTPError:
            raise HTTPException(status_code=502, detail="Could not reach the payment gateway. Please retry.") from None
        return resp.json()["id"]
    return f"order_mock_{secrets.token_hex(10)}"


def checkout_signature_valid(order_id: str, payment_id: str, signature: str) -> bool:
    expected = hmac_sha256(settings.payment_secret, f"{order_id}|{payment_id}")
    return safe_compare(expected, signature)


def webhook_signature_valid(raw_body: bytes, signature: str) -> bool:
    secret = settings.RAZORPAY_WEBHOOK_SECRET or settings.payment_secret
    expected = hmac_sha256(secret, raw_body.decode())
    return safe_compare(expected, signature)


def mock_sign(order_id: str, payment_id: str) -> str:
    return hmac_sha256(settings.MOCK_PAYMENT_SECRET, f"{order_id}|{payment_id}")


def next_receipt_number(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    count = db.scalar(select(func.count()).select_from(Payment).where(Payment.receipt_number.is_not(None))) or 0
    while True:
        count += 1
        candidate = f"RCPT{year}{count:06d}"
        if not db.scalar(select(Payment.id).where(Payment.receipt_number == candidate)):
            return candidate


def mark_paid(db: Session, payment: Payment, payment_id: str, payload: dict | None = None) -> bool:
    """Mark a payment paid. Idempotent: returns False when it was already paid."""
    if payment.status == "paid":
        return False
    payment.status = "paid"
    payment.provider_payment_id = payment_id
    payment.paid_at = datetime.now(timezone.utc)
    payment.receipt_number = next_receipt_number(db)
    payment.gateway_payload = payload
    return True
