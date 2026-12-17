"""Shop owner endpoints. Every query is scoped by the shop_id from the session."""
import io
import uuid
from datetime import timedelta

from urllib.parse import quote

import qrcode
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from .. import config, security
from ..db import get_db
from ..models import Order, PairingCode, Payment, Shop, ShopPaymentAccount, User, now
from ..services import orders as svc
from ..services import payments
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
    return {"name": s.name, "slug": s.slug, "status": s.status, "bw_rate": s.bw_rate, "color_rate": s.color_rate,
            "auto_print_max_pages": s.auto_print_max_pages, "rates_set": s.rates_set,
            "payments": svc.payments_connected(db, s.id), "payments_mode": config.PAYMENTS_MODE,
            "agent_online": svc.agent_online(agent), "printers": agent.printers if agent else {},
            "test_printed": bool(agent and agent.test_printed)}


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
    qrcode.make(f"{config.BASE_URL}/s/{db.get(Shop, user.shop_id).slug}").save(buf)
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


@router.get("/payments/connect")
def payments_connect(user: User = Depends(security.owner), db: Session = Depends(get_db)):
    if config.PAYMENTS_MODE != "oauth":
        payments.fake_connect(db, user.shop_id)
        return RedirectResponse("/admin/payments.html", 303)
    state = security.new_token()
    resp = RedirectResponse(payments.authorize_url(state), 303)
    resp.set_cookie(STATE_COOKIE, security.encrypt(f"{state}|{user.shop_id}"), max_age=600, httponly=True,
                    samesite="lax", secure=config.APP_ENV == "production", path="/admin/payments")
    return resp


@router.get("/payments/callback")
def payments_callback(request: Request, state: str = "", code: str = "", user: User = Depends(security.owner),
                      db: Session = Depends(get_db)):
    try:
        saved, shop_id = security.decrypt(request.cookies.get(STATE_COOKIE, "")).split("|")
    except Exception:
        raise HTTPException(400, "Connection session expired. Try again")
    if not state or saved != state or shop_id != str(user.shop_id):
        raise HTTPException(400, "Connection could not be verified. Try again")
    if not code:
        return RedirectResponse("/admin/payments.html", 303)
    payments.connect(db, user.shop_id, code)
    resp = RedirectResponse("/admin/payments.html", 303)
    resp.delete_cookie(STATE_COOKIE, path="/admin/payments")
    return resp


@router.delete("/payments")
def payments_disconnect(user: User = Depends(security.owner), db: Session = Depends(get_db)):
    acct = db.get(ShopPaymentAccount, user.shop_id)
    if acct:
        acct.status = "revoked"
        db.commit()
    return {"ok": True}


