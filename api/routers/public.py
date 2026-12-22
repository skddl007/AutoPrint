"""Customer-facing endpoints. No login."""
import uuid

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..db import get_db
from ..models import Order, Payment, Shop, ShopPaymentAccount
from ..security import hash_token, new_token, rate_limit
from ..services import orders as svc
from ..services import payments, pdf
from ..services import subscriptions as sub_svc
from ..services.storage import store

router = APIRouter(prefix="/public")


def live_shop(db, slug):
    shop = db.scalar(select(Shop).where(Shop.slug == slug))
    if not shop:
        raise HTTPException(404, "Shop not found")
    return shop


def online_ok(db, shop_id):
    return svc.payments_connected(db, shop_id) and svc.agent_online(svc.active_agent(db, shop_id))


@router.get("/shops/{slug}")
def get_shop(slug: str, db: Session = Depends(get_db)):
    s = live_shop(db, slug)
    acct = db.get(ShopPaymentAccount, s.id)
    return {
        "name": s.name,
        "address": s.address,
        "bw_rate": s.bw_rate,
        "color_rate": s.color_rate,
        "accepting": svc.accepting(db, s),
        "subscription_expired": s.status == "live" and not sub_svc.can_accept_prints(s),
        "online_payment": online_ok(db, s.id),
        "payment_provider": payments.active_provider_for_shop(acct),
    }


@router.post("/shops/{slug}/orders", dependencies=[rate_limit("upload", 20, 600)])
def create_order(slug: str, file: UploadFile = File(...), copies: int = Form(..., ge=1, le=100),
                 mode: str = Form(..., pattern="^(bw|color)$"), db: Session = Depends(get_db)):
    shop = live_shop(db, slug)
    if not svc.accepting(db, shop):
        if shop.status == "live" and not sub_svc.can_accept_prints(shop):
            raise HTTPException(403, "This shop's subscription is inactive. PDF uploads and printing are paused.")
        raise HTTPException(403, "This shop is not accepting orders right now")
    data, pages = pdf.normalise(file.file.read(config.MAX_FILE_MB * 1024 * 1024 + 1))
    raw_name = (file.filename or "").replace("\\", "/").split("/")[-1]
    clean_name = "".join(ch for ch in raw_name if ch.isprintable()).strip()[:200] or None
    rate = shop.color_rate if mode == "color" else shop.bw_rate
    token = new_token()
    order = Order(shop_id=shop.id, status="PENDING_PAYMENT", mode=mode, copies=copies, pages=pages,
                  rate=rate, amount=pages * copies * rate, file_name=clean_name, tracking_token_hash=hash_token(token))
    order.file_key = store.put(data)
    svc.move(order, "PENDING_PAYMENT")
    try:
        db.add(order)
        db.commit()
    except Exception:
        store.delete(order.file_key)
        raise
    return {"token": token, "pages": pages, "amount": order.amount}


def by_token(db: Session, token: str, lock=False) -> Order:
    q = select(Order).where(Order.tracking_token_hash == hash_token(token))
    order = db.scalar(q.with_for_update() if lock else q)
    if not order:
        raise HTTPException(404, "Order not found")
    return order


class PayIn(BaseModel):
    method: str


@router.post("/orders/pay")
def pay(body: PayIn, x_tracking_token: str = Header(...), db: Session = Depends(get_db)):
    order = by_token(db, x_tracking_token, lock=True)
    if order.status != "PENDING_PAYMENT":
        raise HTTPException(409, "This order can no longer be paid")
    shop = db.get(Shop, order.shop_id)
    if not shop or not svc.accepting(db, shop):
        raise HTTPException(403, "This shop is not accepting print orders right now")
    if body.method == "cash":
        if order.rzp_order_id or order.cf_order_id:
            raise HTTPException(409, "An online payment was already started for this order")
        svc.move(order, "NEEDS_APPROVAL")
        db.commit()
        return {"mode": "cash"}
    if body.method != "online":
        raise HTTPException(400, "Unknown payment method")
    if not online_ok(db, order.shop_id):
        raise HTTPException(409, "Online payment is unavailable at this shop right now")
    if order.amount < 100:
        raise HTTPException(400, "Online payments start at ₹1. Please pay cash at the counter")
    order_id = order.id
    checkout = payments.create_order(db, order)
    refreshed = db.get(Order, order_id)
    shop = db.get(Shop, refreshed.shop_id)
    checkout["shop_name"] = shop.name if shop else "ScantoAutoPrint"
    db.commit()
    return checkout


class VerifyIn(BaseModel):
    provider: str = ""
    order_id: str = ""
    razorpay_order_id: str = ""
    razorpay_payment_id: str = ""
    razorpay_signature: str = ""


@router.post("/orders/verify")
def verify_payment(body: VerifyIn, x_tracking_token: str = Header(...), db: Session = Depends(get_db)):
    order = by_token(db, x_tracking_token, lock=True)
    if order.paid:
        return {"ok": True, "status": order.status}
    if order.status not in ("PENDING_PAYMENT", "EXPIRED"):
        raise HTTPException(409, "This order can no longer be paid")
    order_id = order.id
    gateway_order_id = body.order_id or body.razorpay_order_id
    captured, resolved_pid = payments.verify_order_payment(
        db,
        order,
        provider=body.provider,
        order_id=gateway_order_id,
        payment_id=body.razorpay_payment_id,
        signature=body.razorpay_signature,
    )
    if not captured:
        return {"ok": False, "pending": True}
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order.paid:
        return {"ok": True, "status": order.status}
    resolved_provider = body.provider or order.payment_provider or ("cashfree" if order.cf_order_id and not order.rzp_order_id else "razorpay")
    dup = db.scalar(
        select(Payment.id).where(
            (Payment.provider_payment_id == resolved_pid) | (Payment.rzp_payment_id == resolved_pid)
        )
    )
    if not dup:
        db.add(
            Payment(
                order_id=order.id,
                provider=resolved_provider,
                provider_payment_id=resolved_pid,
                rzp_payment_id=resolved_pid if resolved_provider == "razorpay" else None,
                amount=order.amount,
                status="captured",
            )
        )
    svc.after_payment(db, order, db.get(Shop, order.shop_id).auto_print_max_pages)
    db.commit()
    return {"ok": True, "status": order.status}


@router.post("/orders/fake-pay")
def fake_pay(x_tracking_token: str = Header(...), db: Session = Depends(get_db)):
    if config.PAYMENTS_MODE != "fake" or config.APP_ENV == "production":
        raise HTTPException(404)
    order = by_token(db, x_tracking_token, lock=True)
    if order.status != "PENDING_PAYMENT" or not (order.rzp_order_id or order.cf_order_id):
        raise HTTPException(409, "This order can't be paid")
    pid = f"pay_fake_{uuid.uuid4().hex}"
    db.add(Payment(order_id=order.id, provider="fake", provider_payment_id=pid, rzp_payment_id=pid, amount=order.amount, status="captured"))
    svc.after_payment(db, order, db.get(Shop, order.shop_id).auto_print_max_pages)
    db.commit()
    return {"ok": True}


@router.get("/orders/track")
def track(x_tracking_token: str = Header(...), db: Session = Depends(get_db)):
    o = by_token(db, x_tracking_token)
    return {"status": o.status, "pages": o.pages, "copies": o.copies, "mode": o.mode, "amount": o.amount, "paid": o.paid}
