"""Payment gateway webhooks (Cashfree + Razorpay). Nothing is trusted until verified."""
import json

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..db import get_db
from ..models import Order, Payment, Shop, ShopPaymentAccount, ShopSubscription
from ..security import decrypt
from ..services import orders as svc
from ..services import subscriptions as sub_svc
from ..services.payments import verify_cashfree_webhook_signature, verify_signature

router = APIRouter(prefix="/webhooks")


async def verified(request: Request, secret: str) -> dict:
    body = await request.body()
    if not verify_signature(body, request.headers.get("x-razorpay-signature", ""), secret):
        raise HTTPException(400, "Invalid signature")
    return json.loads(body)


async def shop_event(request: Request) -> dict:
    return await verified(request, config.RZP_WEBHOOK_SECRET)


async def platform_event(request: Request) -> dict:
    return await verified(request, config.PLATFORM_RZP_WEBHOOK_SECRET)


def _handle_subscription_paid(db: Session, ro: dict, rp: dict):
    sub = db.scalar(select(ShopSubscription).where(ShopSubscription.rzp_order_id == ro["id"]).with_for_update())
    if not sub:
        return
    if ro.get("amount_paid") != sub.amount or ro.get("currency") != "INR":
        raise HTTPException(400, "Amount does not match this subscription")
    if sub.status == "active":
        return
    sub_svc.activate_subscription(db, sub, rp["id"], provider="razorpay")
    db.commit()


@router.post("/razorpay")
def razorpay(event: dict = Depends(shop_event), db: Session = Depends(get_db)):
    account_id = event.get("account_id")
    kind = event.get("event")
    if kind == "account.app.authorization_revoked":
        acct = db.scalar(select(ShopPaymentAccount).where(ShopPaymentAccount.rzp_account_id == account_id))
        if acct:
            acct.status = "revoked"
            db.commit()
        return {"ok": True}
    if kind != "order.paid":
        return {"ok": True}
    ro = event["payload"]["order"]["entity"]
    rp = event["payload"]["payment"]["entity"]
    notes = ro.get("notes") or {}
    if isinstance(notes, dict) and notes.get("kind") == "shop_subscription":
        _handle_subscription_paid(db, ro, rp)
        return {"ok": True}
    order = db.scalar(select(Order).where(Order.rzp_order_id == ro["id"]).with_for_update())
    if not order:
        return {"ok": True}
    if config.PAYMENTS_MODE == "oauth":
        acct = db.get(ShopPaymentAccount, order.shop_id)
        if not acct or acct.rzp_account_id != account_id:
            raise HTTPException(400, "Account does not match this order")
    if ro.get("amount_paid") != order.amount or ro.get("currency") != "INR":
        raise HTTPException(400, "Amount does not match this order")
    if db.scalar(select(Payment.id).where((Payment.rzp_payment_id == rp["id"]) | (Payment.provider_payment_id == rp["id"]))):
        return {"ok": True}  # duplicate delivery
    if order.paid or order.status not in ("PENDING_PAYMENT", "EXPIRED"):
        return {"ok": True}
    db.add(
        Payment(
            order_id=order.id,
            provider="razorpay",
            provider_payment_id=rp["id"],
            rzp_payment_id=rp["id"],
            amount=order.amount,
            status="captured",
        )
    )
    svc.after_payment(db, order, db.get(Shop, order.shop_id).auto_print_max_pages)
    db.commit()
    return {"ok": True}


@router.post("/platform-razorpay")
def platform_razorpay(event: dict = Depends(platform_event), db: Session = Depends(get_db)):
    if event.get("event") != "order.paid":
        return {"ok": True}
    ro = event["payload"]["order"]["entity"]
    rp = event["payload"]["payment"]["entity"]
    _handle_subscription_paid(db, ro, rp)
    return {"ok": True}


# ---- Cashfree webhooks ---------------------------------------------------
def _cf_order_id_from_raw(raw_body: bytes) -> str:
    try:
        payload = json.loads(raw_body)
    except Exception:
        return ""
    data = payload.get("data") or {}
    return str(
        (data.get("order") or {}).get("order_id")
        or (data.get("refund") or {}).get("order_id")
        or ""
    )


def _cf_shop_webhook_secret(db: Session, cf_order_id: str) -> str:
    if cf_order_id:
        order = db.scalar(select(Order).where(Order.cf_order_id == cf_order_id))
        if order:
            acct = db.get(ShopPaymentAccount, order.shop_id)
            if acct and acct.cf_mode == "shop_keys" and acct.cf_client_secret_enc:
                return decrypt(acct.cf_client_secret_enc)
            if acct and acct.cf_mode in ("partner_oauth", "partner_merchant") and config.CF_PARTNER_API_KEY:
                return config.CF_WEBHOOK_SECRET or config.CF_PARTNER_API_KEY
    return config.CF_WEBHOOK_SECRET


def _handle_cf_subscription_paid(db: Session, data: dict):
    cf_order = data.get("order") or {}
    cf_payment = data.get("payment") or {}
    order_id = str(cf_order.get("order_id") or "")
    if not order_id:
        return
    sub = db.scalar(select(ShopSubscription).where(ShopSubscription.cf_order_id == order_id).with_for_update())
    if not sub:
        return
    amt = cf_order.get("order_amount") if cf_order.get("order_amount") is not None else cf_payment.get("payment_amount")
    if amt is None or round(float(amt) * 100) != sub.amount or cf_order.get("order_currency", "INR") != "INR":
        raise HTTPException(400, "Amount does not match this subscription")
    if sub.status == "active":
        return
    sub_svc.activate_subscription(db, sub, str(cf_payment.get("cf_payment_id") or ""), provider="cashfree")
    db.commit()


@router.post("/cashfree")
async def cashfree(request: Request, db: Session = Depends(get_db)):
    raw_body = await request.body()
    ts = request.headers.get("x-webhook-timestamp", "")
    sig = request.headers.get("x-webhook-signature", "")
    cf_order_id_hint = _cf_order_id_from_raw(raw_body)
    secret = _cf_shop_webhook_secret(db, cf_order_id_hint)
    if not verify_cashfree_webhook_signature(raw_body, ts, sig, secret):
        raise HTTPException(400, "Invalid Cashfree webhook signature")

    event = json.loads(raw_body)
    kind = event.get("type", "")
    data = event.get("data") or {}

    if kind == "REFUND_STATUS_WEBHOOK":
        refund = data.get("refund") or {}
        if refund.get("refund_status") == "SUCCESS" and refund.get("order_id"):
            order = db.scalar(select(Order).where(Order.cf_order_id == str(refund["order_id"])).with_for_update())
            if order:
                payment = db.scalar(select(Payment).where(Payment.order_id == order.id, Payment.status == "captured"))
                if payment:
                    payment.status = "refunded"
                    db.commit()
        return {"ok": True}

    if kind != "PAYMENT_SUCCESS_WEBHOOK":
        return {"ok": True}

    cf_order = data.get("order") or {}
    cf_payment = data.get("payment") or {}
    if cf_payment.get("payment_status") != "SUCCESS":
        return {"ok": True}

    tags = cf_order.get("order_tags") or {}
    order_id = str(cf_order.get("order_id") or "")
    if (isinstance(tags, dict) and tags.get("kind") == "shop_subscription") or order_id.startswith("sub_"):
        _handle_cf_subscription_paid(db, data)
        return {"ok": True}

    order = db.scalar(select(Order).where(Order.cf_order_id == order_id).with_for_update())
    if not order:
        return {"ok": True}

    amt = cf_order.get("order_amount") if cf_order.get("order_amount") is not None else cf_payment.get("payment_amount")
    if amt is None or round(float(amt) * 100) != order.amount or cf_order.get("order_currency", "INR") != "INR":
        raise HTTPException(400, "Amount does not match this order")

    cf_pid = str(cf_payment.get("cf_payment_id") or "")
    if not cf_pid:
        raise HTTPException(400, "Missing cf_payment_id")
    if db.scalar(select(Payment.id).where(Payment.provider_payment_id == cf_pid)):
        return {"ok": True}  # duplicate delivery
    if order.paid or order.status not in ("PENDING_PAYMENT", "EXPIRED"):
        return {"ok": True}

    db.add(
        Payment(
            order_id=order.id,
            provider="cashfree",
            provider_payment_id=cf_pid,
            amount=order.amount,
            status="captured",
        )
    )
    svc.after_payment(db, order, db.get(Shop, order.shop_id).auto_print_max_pages)
    db.commit()
    return {"ok": True}


@router.post("/platform-cashfree")
async def platform_cashfree(request: Request, db: Session = Depends(get_db)):
    raw_body = await request.body()
    ts = request.headers.get("x-webhook-timestamp", "")
    sig = request.headers.get("x-webhook-signature", "")
    if not verify_cashfree_webhook_signature(raw_body, ts, sig, config.PLATFORM_CF_WEBHOOK_SECRET):
        raise HTTPException(400, "Invalid Cashfree webhook signature")

    event = json.loads(raw_body)
    if event.get("type") != "PAYMENT_SUCCESS_WEBHOOK":
        return {"ok": True}
    data = event.get("data") or {}
    if (data.get("payment") or {}).get("payment_status") != "SUCCESS":
        return {"ok": True}
    _handle_cf_subscription_paid(db, data)
    return {"ok": True}
