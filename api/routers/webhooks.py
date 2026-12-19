"""Razorpay webhooks. Nothing here is trusted until the signature is verified."""
import json

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..db import get_db
from ..models import Order, Payment, Shop, ShopPaymentAccount, ShopSubscription
from ..services import orders as svc
from ..services import subscriptions as sub_svc
from ..services.payments import verify_signature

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
    sub_svc.activate_subscription(db, sub, rp["id"])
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
    if db.scalar(select(Payment.id).where(Payment.rzp_payment_id == rp["id"])):
        return {"ok": True}  # duplicate delivery
    if order.paid or order.status not in ("PENDING_PAYMENT", "EXPIRED"):
        return {"ok": True}
    db.add(Payment(order_id=order.id, rzp_payment_id=rp["id"], amount=order.amount, status="captured"))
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


