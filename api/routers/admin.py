"""Shop owner endpoints. Every query is scoped by the shop_id from the session."""
import io
import uuid
from datetime import timedelta

from urllib.parse import quote, urlencode

import qrcode
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from .. import config, security
from ..db import get_db
from ..models import Order, PairingCode, Payment, Shop, ShopPaymentAccount, ShopSubscription, User, now
from ..services import orders as svc
from ..services import payments
from ..services import subscriptions as sub_svc
from ..services.storage import store

router = APIRouter(prefix="/admin")


class LoginIn(BaseModel):
    phone: str
    password: str


@router.post("/login", dependencies=[security.rate_limit("login", 10, 300)])
def login(body: LoginIn, resp: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.phone == body.phone))
    if not user or not security.check_password(body.password, user.password_hash):
        raise HTTPException(401, "Wrong phone number or password")
    security.start_session(resp, user)
    return {"role": user.role}


@router.post("/logout")
def logout(resp: Response):
    resp.delete_cookie(security.COOKIE, path="/")
    return {"ok": True}


@router.get("/setup-status")
def status(user: User = Depends(security.shop_user), db: Session = Depends(get_db)):
    s = db.get(Shop, user.shop_id)
    agent = svc.active_agent(db, s.id)
    acct = db.get(ShopPaymentAccount, s.id)
    connected = payments.is_real_account(acct)
    return {"name": s.name, "slug": s.slug, "status": s.status, "bw_rate": s.bw_rate, "color_rate": s.color_rate,
            "auto_print_max_pages": s.auto_print_max_pages, "rates_set": s.rates_set,
            "payments": connected, "payments_mode": config.PAYMENTS_MODE,
            "payments_configured": payments.mode_configured(),
            "payments_status": "connected" if connected else (acct.status if acct and acct.status == "revoked" else "not_connected"),
            "payments_account_id": acct.rzp_account_id if connected else None,
            "payments_connected_at": acct.connected_at.isoformat() if connected and acct.connected_at else None,
            "oauth_mode": config.RZP_OAUTH_MODE,
            "oauth_redirect_uri": payments.redirect_uri(),
            "webhook_url": payments.webhook_url(),
            "webhook_configured": bool(config.RZP_WEBHOOK_SECRET),
            "agent_online": svc.agent_online(agent), "printers": agent.printers if agent else {},
            "test_printed": bool(agent and agent.test_printed),
            **sub_svc.status_dict(s)}


@router.get("/orders")
def list_orders(user: User = Depends(security.shop_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Order).where(Order.shop_id == user.shop_id)
                      .order_by(Order.created_at.desc()).limit(100)).all()
    current = now()
    return [{"id": str(o.id), "status": o.status, "mode": o.mode, "copies": o.copies, "pages": o.pages,
             "amount": o.amount, "paid": o.paid, "file_name": o.file_name,
             "has_file": bool(o.file_key and (not o.file_delete_at or o.file_delete_at > current)),
             "created_at": o.created_at.isoformat()} for o in rows]


def own_order(db, user, order_id, lock=False) -> Order:
    q = select(Order).where(Order.id == order_id, Order.shop_id == user.shop_id)
    order = db.scalar(q.with_for_update() if lock else q)
    if not order:
        raise HTTPException(404, "Order not found")
    return order


@router.get("/orders/{order_id}/file")
def order_file(order_id: uuid.UUID, user: User = Depends(security.shop_user), db: Session = Depends(get_db)):
    o = own_order(db, user, order_id)
    if not o.file_key or (o.file_delete_at and o.file_delete_at <= now()):
        raise HTTPException(410, "This file has been deleted")
    try:
        data = store.get(o.file_key)
    except FileNotFoundError:
        raise HTTPException(410, "This file has been deleted")
    headers = {"Cache-Control": "no-store"}
    if o.file_name:
        safe_ascii = "".join(ch if 32 <= ord(ch) < 127 and ch not in '"\\;' else "_" for ch in o.file_name)
        headers["Content-Disposition"] = f'inline; filename="{safe_ascii}"; filename*=UTF-8\'\'{quote(o.file_name)}'
    else:
        headers["Content-Disposition"] = "inline"
    return Response(data, media_type="application/pdf", headers=headers)


ALLOWED = {
    "approve": {"NEEDS_APPROVAL"},
    "reprint": {"NEEDS_REVIEW", "SENT_TO_PRINTER", "COLLECTED"},
    "ready": {"NEEDS_REVIEW"},
    "collected": {"SENT_TO_PRINTER"},
    "cancel": {"NEEDS_APPROVAL", "NEEDS_REVIEW"},
    "refund": {"NEEDS_APPROVAL", "NEEDS_REVIEW", "SENT_TO_PRINTER", "QUEUED"},
}


@router.post("/orders/{order_id}/{action}")
def order_action(order_id: uuid.UUID, action: str, user: User = Depends(security.shop_user), db: Session = Depends(get_db)):
    if action not in ALLOWED:
        raise HTTPException(404, "Unknown action")
    o = own_order(db, user, order_id, lock=True)
    if o.status not in ALLOWED[action]:
        raise HTTPException(409, f"Can't {action} an order that is {o.status.replace('_', ' ').lower()}")
    if action in ("approve", "reprint") and (not o.file_key or (o.file_delete_at and o.file_delete_at <= now())):
        raise HTTPException(410, "The file was deleted. The customer must upload it again")
    if action == "approve":
        shop = db.scalar(select(Shop).where(Shop.id == user.shop_id).with_for_update())
        if not o.paid and not sub_svc.can_accept_prints(shop):
            raise HTTPException(403, "Your 10 free trial prints are used up. Subscribe to a plan to continue printing.")
        if not o.paid:
            sub_svc.consume_trial_if_needed(db, o)
    if action == "reprint":
        shop = db.scalar(select(Shop).where(Shop.id == user.shop_id).with_for_update())
        if not sub_svc.can_accept_prints(shop) and not o.trial_counted:
            raise HTTPException(403, "Your free trial has ended. Subscribe to a plan to print.")
    if action == "cancel" and o.paid:
        raise HTTPException(409, "This order is paid. Use Refund")
    if action == "refund":
        if user.role != "owner":
            raise HTTPException(403, "Only the owner can refund")
        payment = db.scalar(select(Payment).where(Payment.order_id == o.id, Payment.status == "captured"))
        if not payment:
            raise HTTPException(409, "There is no online payment to refund")
        payments.refund(db, o, payment)
        o = own_order(db, user, order_id, lock=True)
        payment.status = "refunded"
    svc.move(o, {"approve": "QUEUED", "reprint": "QUEUED", "ready": "SENT_TO_PRINTER", "collected": "COLLECTED",
                 "cancel": "CANCELLED", "refund": "REFUNDED"}[action])
    db.commit()
    return {"status": o.status}


class PricingIn(BaseModel):
    bw_rate: int = Field(ge=0, le=100000)
    color_rate: int = Field(ge=0, le=100000)
    auto_print_max_pages: int = Field(default=50, ge=1, le=50000)


@router.put("/pricing")
def pricing(body: PricingIn, user: User = Depends(security.owner), db: Session = Depends(get_db)):
    s = db.get(Shop, user.shop_id)
    s.bw_rate, s.color_rate, s.auto_print_max_pages, s.rates_set = body.bw_rate, body.color_rate, body.auto_print_max_pages, True
    db.commit()
    return {"ok": True}


@router.get("/qr")
def qr(user: User = Depends(security.shop_user), db: Session = Depends(get_db)):
    buf = io.BytesIO()
    q = qrcode.QRCode(box_size=10, border=1)
    q.add_data(config.absolute_url(f"s/{db.get(Shop, user.shop_id).slug}"))
    q.make(fit=True)
    q.make_image(fill_color="black", back_color="white").save(buf)
    return Response(buf.getvalue(), media_type="image/png")


@router.post("/agents/pairing-code")
def pairing_code(user: User = Depends(security.owner), db: Session = Depends(get_db)):
    db.execute(select(Shop.id).where(Shop.id == user.shop_id).with_for_update())
    recent = db.scalar(select(func.count()).select_from(PairingCode).where(
        PairingCode.shop_id == user.shop_id, PairingCode.created_at > now() - timedelta(hours=1)))
    if recent >= 5:
        raise HTTPException(429, "Limit reached: 5 codes per hour. Try again later")
    db.execute(update(PairingCode).where(PairingCode.shop_id == user.shop_id, PairingCode.used_at.is_(None),
                                         PairingCode.revoked_at.is_(None)).values(revoked_at=now()))
    import secrets
    while True:
        code = f"{secrets.randbelow(10**8):08d}"
        clash = db.scalar(select(PairingCode.id).where(PairingCode.code_hash == security.hash_token(code),
                          PairingCode.used_at.is_(None), PairingCode.revoked_at.is_(None), PairingCode.expires_at > now()))
        if not clash:
            break
    row = PairingCode(shop_id=user.shop_id, code_hash=security.hash_token(code), expires_at=now() + timedelta(minutes=10))
    db.add(row)
    db.commit()
    return {"code": code, "expires_at": row.expires_at.isoformat()}


# ---- Razorpay connection -------------------------------------------------
STATE_COOKIE = "rzp_state"


def _payment_redirect(target: str, **params) -> RedirectResponse:
    base = "/setup.html" if target == "setup" else "/admin/payments.html"
    q = {"step": "3", **params} if target == "setup" else params
    clean = {k: v for k, v in q.items() if v}
    url = f"{base}?{urlencode(clean)}" if clean else base
    resp = RedirectResponse(url, 303)
    resp.delete_cookie(STATE_COOKIE, path="/admin/payments")
    return resp


@router.get("/payments/connect")
def payments_connect(next: str = "payments", user: User = Depends(security.owner), db: Session = Depends(get_db)):
    target = "setup" if next == "setup" else "payments"
    if config.PAYMENTS_MODE != "oauth":
        payments.fake_connect(db, user.shop_id)
        return _payment_redirect(target, connected="1")
    if not payments.oauth_configured():
        return _payment_redirect(target, error="Razorpay OAuth app credentials (RZP_CLIENT_ID and RZP_CLIENT_SECRET) are not configured on the server.")
    state = security.new_token()
    resp = RedirectResponse(payments.authorize_url(state), 303)
    resp.set_cookie(STATE_COOKIE, security.encrypt(f"{state}|{user.shop_id}|{target}"), max_age=600, httponly=True,
                    samesite="lax", secure=config.APP_ENV == "production", path="/admin/payments")
    return resp


@router.get("/payments/callback")
def payments_callback(request: Request, state: str = "", code: str = "", error: str = "",
                      error_description: str = "", user: User = Depends(security.owner),
                      db: Session = Depends(get_db)):
    target = "payments"
    try:
        parts = security.decrypt(request.cookies.get(STATE_COOKIE, "")).split("|")
        saved, shop_id = parts[0], parts[1]
        if len(parts) > 2 and parts[2] == "setup":
            target = "setup"
    except Exception:
        return _payment_redirect(target, error="Connection session expired. Please try authorizing again.")
    if not state or saved != state or shop_id != str(user.shop_id):
        return _payment_redirect(target, error="Connection could not be verified. Please try again.")
    if error:
        return _payment_redirect(target, error=error_description or "Razorpay authorization was cancelled or denied.")
    if not code:
        return _payment_redirect(target, error="Razorpay did not return an authorization code. Please try again.")
    try:
        payments.connect(db, user.shop_id, code)
    except HTTPException as exc:
        return _payment_redirect(target, error=str(exc.detail))
    return _payment_redirect(target, connected="1")


@router.delete("/payments")
def payments_disconnect(user: User = Depends(security.owner), db: Session = Depends(get_db)):
    acct = db.get(ShopPaymentAccount, user.shop_id)
    if acct:
        acct.status = "revoked"
        db.commit()
    return {"ok": True}


# ---- Shop Owner Subscription (paid to platform owner's Razorpay) --------
@router.get("/subscription")
def subscription_status(user: User = Depends(security.shop_user), db: Session = Depends(get_db)):
    s = db.get(Shop, user.shop_id)
    history = db.scalars(
        select(ShopSubscription)
        .where(ShopSubscription.shop_id == s.id, ShopSubscription.status == "active")
        .order_by(ShopSubscription.created_at.desc())
        .limit(20)
    ).all()
    mode = sub_svc.subscription_payments_mode()
    return {
        **sub_svc.status_dict(s),
        "plans": list(sub_svc.PLANS.values()),
        "payments_mode": mode,
        "payments_configured": mode == "razorpay",
        "platform_webhook_url": config.absolute_url("webhooks/platform-razorpay"),
        "history": [
            {
                "id": str(h.id),
                "plan_id": h.plan_id,
                "plan_name": sub_svc.PLANS.get(h.plan_id, {}).get("name", h.plan_id),
                "amount": h.amount,
                "promo_code": h.promo_code,
                "status": h.status,
                "rzp_payment_id": h.rzp_payment_id,
                "starts_at": h.starts_at.isoformat() if h.starts_at else None,
                "ends_at": h.ends_at.isoformat() if h.ends_at else None,
                "created_at": h.created_at.isoformat(),
            }
            for h in history
        ],
    }


class SubOrderIn(BaseModel):
    plan_id: str = Field(pattern="^(monthly|six_month|yearly)$")
    promo_code: str | None = Field(default=None, max_length=40)


@router.post("/subscription/promo")
def validate_subscription_promo(body: SubOrderIn, user: User = Depends(security.shop_user)):
    if not (body.promo_code or "").strip():
        raise HTTPException(400, "Enter a promo code")
    final_amount, code, discount = sub_svc.apply_promo(body.plan_id, body.promo_code)
    return {
        "ok": True,
        "plan_id": body.plan_id,
        "promo_code": code,
        "discount": discount,
        "final_amount": final_amount,
    }


@router.post("/subscription/order")
def create_subscription_order(body: SubOrderIn, user: User = Depends(security.owner), db: Session = Depends(get_db)):
    s = db.get(Shop, user.shop_id)
    return sub_svc.create_checkout_order(db, s, body.plan_id, user.phone, body.promo_code)


class SubVerifyIn(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str = ""


@router.post("/subscription/verify")
def verify_subscription_payment(body: SubVerifyIn, user: User = Depends(security.owner), db: Session = Depends(get_db)):
    s = sub_svc.verify_subscription_payment(
        db,
        user.shop_id,
        body.razorpay_order_id,
        body.razorpay_payment_id,
        body.razorpay_signature,
    )
    return {"ok": True, **sub_svc.status_dict(s)}


class SubFakeIn(BaseModel):
    order_id: str


@router.post("/subscription/fake-pay")
def fake_subscription_pay(body: SubFakeIn, user: User = Depends(security.owner), db: Session = Depends(get_db)):
    if sub_svc.subscription_payments_mode() != "fake" or config.APP_ENV == "production":
        raise HTTPException(404)
    sub = db.scalar(
        select(ShopSubscription)
        .where(ShopSubscription.rzp_order_id == body.order_id, ShopSubscription.shop_id == user.shop_id)
        .with_for_update()
    )
    if not sub or sub.status == "active":
        raise HTTPException(409, "This subscription order can't be paid")
    s = sub_svc.activate_subscription(db, sub, f"pay_sub_fake_{uuid.uuid4().hex[:16]}")
    db.commit()
    return {"ok": True, **sub_svc.status_dict(s)}


