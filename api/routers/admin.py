"""Shop owner endpoints. Every query is scoped by the shop_id from the session."""
import io
import uuid
from datetime import date, timedelta
from typing import Literal

from urllib.parse import quote, urlencode

import qrcode
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from .. import config, security
from ..db import get_db
from ..models import Order, PairingCode, Payment, Shop, ShopPaymentAccount, ShopSubscription, User, now
from ..services import orders as svc
from ..services import payments
from ..services import revenue as rev_svc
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
    security.clear_session(resp)
    return {"ok": True}


@router.get("/setup-status")
def status(user: User = Depends(security.shop_user), db: Session = Depends(get_db)):
    s = db.get(Shop, user.shop_id)
    agent = svc.active_agent(db, s.id)
    acct = db.get(ShopPaymentAccount, s.id)
    connected = payments.is_real_account(acct)
    cf_conn = payments.is_cashfree_connected(acct)
    rzp_conn = payments.is_razorpay_connected(acct)
    active_prov = payments.active_provider_for_shop(acct)
    acct_label = None
    if connected:
        if active_prov == "cashfree":
            acct_label = acct.cf_payout_summary or acct.cf_vendor_id or acct.cf_merchant_id or "Cashfree connected"
        elif active_prov == "razorpay":
            acct_label = acct.rzp_account_id
        else:
            acct_label = acct.cf_payout_summary or acct.rzp_account_id
    return {
        "name": s.name,
        "slug": s.slug,
        "status": s.status,
        "owner_phone": user.phone,
        "bw_rate": s.bw_rate,
        "color_rate": s.color_rate,
        "auto_print_max_pages": s.auto_print_max_pages,
        "rates_set": s.rates_set,
        "payments": connected,
        "payments_mode": config.PAYMENTS_MODE,
        "payment_provider": config.PAYMENT_PROVIDER,
        "active_payment_provider": active_prov,
        "payments_configured": payments.mode_configured(),
        "payments_status": "connected" if connected else ("revoked" if acct and (acct.status == "revoked" or acct.cf_status == "revoked") else "not_connected"),
        "payments_account_id": acct_label,
        "payments_connected_at": (
            acct.cf_connected_at.isoformat() if active_prov == "cashfree" and acct and acct.cf_connected_at
            else (acct.connected_at.isoformat() if connected and acct and acct.connected_at else None)
        ),
        "cf_env": config.CF_ENV,
        "cf_mode": config.CF_MODE,
        "cf_connected": cf_conn,
        "cf_status": "connected" if cf_conn else (acct.cf_status if acct and acct.cf_status == "revoked" else "not_connected"),
        "cf_account_mode": acct.cf_mode if cf_conn and acct else None,
        "cf_payout_summary": acct.cf_payout_summary if cf_conn and acct else None,
        "cf_connected_at": acct.cf_connected_at.isoformat() if cf_conn and acct and acct.cf_connected_at else None,
        "cf_configured": payments.cashfree_mode_configured(),
        "cf_easy_split_configured": bool(config.CF_CLIENT_ID and config.CF_CLIENT_SECRET),
        "cf_saved_modes": payments.cf_saved_modes(acct),
        "cf_shop_keys_summary": payments.cf_shop_keys_summary(acct),
        "cf_redirect_uri": payments.redirect_uri("cashfree"),
        "cf_webhook_url": payments.webhook_url("cashfree"),
        "cf_webhook_configured": bool(
            config.CF_WEBHOOK_SECRET
            or config.CF_MODE == "shop_keys"
            or (cf_conn and acct and acct.cf_mode == "shop_keys")
        ),
        "rzp_connected": rzp_conn,
        "rzp_configured": payments.razorpay_mode_configured(),
        "rzp_account_id": acct.rzp_account_id if rzp_conn and acct else None,
        "oauth_mode": config.RZP_OAUTH_MODE,
        "oauth_redirect_uri": payments.redirect_uri("razorpay"),
        "webhook_url": payments.webhook_url("razorpay"),
        "webhook_configured": bool(config.RZP_WEBHOOK_SECRET),
        "agent_online": svc.agent_online(agent),
        "printers": agent.printers if agent else {},
        "test_printed": bool(agent and agent.test_printed),
        **sub_svc.status_dict(s),
    }


@router.get("/orders")
def list_orders(user: User = Depends(security.shop_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Order).where(Order.shop_id == user.shop_id)
                      .order_by(Order.created_at.desc()).limit(100)).all()
    current = now()
    return [{"id": str(o.id), "status": o.status, "mode": o.mode, "copies": o.copies, "pages": o.pages,
             "amount": o.amount, "paid": o.paid, "file_name": o.file_name,
             "has_file": bool(o.file_key and (not o.file_delete_at or o.file_delete_at > current)),
             "created_at": o.created_at.isoformat()} for o in rows]


@router.get("/revenue")
def revenue_dashboard(
    granularity: Literal["day", "month", "year"] = "day",
    method: Literal["all", "cash", "online", "refunded", "pending_cash"] = "all",
    from_date: date | None = None,
    to_date: date | None = None,
    q: str = Query(default="", max_length=120),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(security.shop_user),
    db: Session = Depends(get_db),
):
    return rev_svc.get_revenue_dashboard(
        db,
        user.shop_id,
        granularity=granularity,
        method=method,
        from_date=from_date,
        to_date=to_date,
        q=q,
        limit=limit,
        offset=offset,
    )


@router.get("/revenue/export")
def revenue_export(
    method: Literal["all", "cash", "online", "refunded", "pending_cash"] = "all",
    from_date: date | None = None,
    to_date: date | None = None,
    q: str = Query(default="", max_length=120),
    user: User = Depends(security.shop_user),
    db: Session = Depends(get_db),
):
    csv_text = rev_svc.export_transactions_csv(
        db,
        user.shop_id,
        method=method,
        from_date=from_date,
        to_date=to_date,
        q=q,
    )
    suffix = f"{from_date or 'all'}_{to_date or 'all'}"
    return Response(
        csv_text,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="revenue-{suffix}.csv"',
            "Cache-Control": "no-store",
        },
    )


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
    q.add_data(config.frontend_url(f"s/{db.get(Shop, user.shop_id).slug}"))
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


# ---- Cashfree & Razorpay connection --------------------------------------
STATE_COOKIE = "rzp_state"
CF_STATE_COOKIE = "cf_state"


def _payment_redirect(target: str, **params) -> RedirectResponse:
    base = config.frontend_url("setup.html" if target == "setup" else "admin/payments.html")
    q = {"step": "3", **params} if target == "setup" else params
    clean = {k: v for k, v in q.items() if v}
    url = f"{base}?{urlencode(clean)}" if clean else base
    resp = RedirectResponse(url, 303)
    resp.delete_cookie(STATE_COOKIE, path="/admin/payments")
    resp.delete_cookie(CF_STATE_COOKIE, path="/admin/payments")
    return resp


@router.get("/payments/connect")
def payments_connect(next: str = "payments", provider: str = "", user: User = Depends(security.owner), db: Session = Depends(get_db)):
    target = "setup" if next == "setup" else "payments"
    if config.PAYMENTS_MODE != "oauth":
        payments.fake_connect(db, user.shop_id)
        return _payment_redirect(target, connected="1")
    chosen = provider or ("cashfree" if config.PAYMENT_PROVIDER == "cashfree" else "razorpay")
    if chosen == "cashfree":
        if config.CF_MODE == "keys":
            payments.cashfree_keys_connect(db, user.shop_id)
            return _payment_redirect(target, connected="1")
        if config.CF_MODE == "partner_oauth":
            if not payments.cashfree_mode_configured():
                return _payment_redirect(target, error="Cashfree Partner OAuth credentials are not configured on the server.")
            state = security.new_token()
            resp = RedirectResponse(payments.cashfree_authorize_url(state), 303)
            resp.set_cookie(CF_STATE_COOKIE, security.encrypt(f"{state}|{user.shop_id}|{target}"), max_age=600, httponly=True,
                            samesite="lax", secure=config.APP_ENV == "production", path="/admin/payments")
            return resp
        return _payment_redirect(target, error="Use the Cashfree form on Payments to enter your payout/API details.")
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


@router.get("/payments/cashfree/callback")
def cashfree_callback(request: Request, state: str = "", code: str = "", error: str = "",
                      error_description: str = "", user: User = Depends(security.owner),
                      db: Session = Depends(get_db)):
    target = "payments"
    try:
        parts = security.decrypt(request.cookies.get(CF_STATE_COOKIE, "")).split("|")
        saved, shop_id = parts[0], parts[1]
        if len(parts) > 2 and parts[2] == "setup":
            target = "setup"
    except Exception:
        return _payment_redirect(target, error="Cashfree connection session expired. Please try again.")
    if not state or saved != state or shop_id != str(user.shop_id):
        return _payment_redirect(target, error="Cashfree connection could not be verified. Please try again.")
    if error:
        return _payment_redirect(target, error=error_description or "Cashfree authorization was cancelled or denied.")
    if not code:
        return _payment_redirect(target, error="Cashfree did not return an authorization code.")
    try:
        payments.cashfree_oauth_connect(db, user.shop_id, code)
    except HTTPException as exc:
        return _payment_redirect(target, error=str(exc.detail))
    return _payment_redirect(target, connected="1")


class CashfreeConnectIn(BaseModel):
    mode: str = ""  # easy_split | shop_keys | keys | partner_merchant
    # Easy Split fields
    payout_type: str = "upi"  # upi | bank
    name: str = ""
    email: str = ""
    phone: str = ""
    account_holder: str = ""
    account_number: str = ""
    ifsc: str = ""
    upi_vpa: str = ""
    pan: str = ""
    # Shop Keys fields
    client_id: str = ""
    client_secret: str = ""
    # Partner Merchant ID
    merchant_id: str = ""


@router.post("/payments/cashfree/connect")
def cashfree_connect(body: CashfreeConnectIn, user: User = Depends(security.owner), db: Session = Depends(get_db)):
    if not payments.provider_enabled("cashfree"):
        raise HTTPException(400, "Cashfree is not enabled on this server")
    if config.PAYMENTS_MODE == "fake":
        payments.fake_connect(db, user.shop_id)
        return {"ok": True}
    raw_mode = (body.mode or "").strip().lower()
    if not raw_mode and config.PAYMENTS_MODE == "keys":
        raw_mode = "keys"
    target_mode = raw_mode or config.CF_MODE
    if target_mode == "shop_keys":
        payments.cashfree_shop_keys_connect(db, user.shop_id, body.client_id, body.client_secret)
        return {"ok": True}
    if target_mode == "keys":
        payments.cashfree_keys_connect(db, user.shop_id)
        return {"ok": True}
    if target_mode == "partner_merchant":
        payments.cashfree_partner_merchant_connect(db, user.shop_id, body.merchant_id)
        return {"ok": True}
    if target_mode == "easy_split":
        shop = db.get(Shop, user.shop_id)
        payments.cashfree_easy_split_connect(
            db,
            user.shop_id,
            name=body.name or (shop.name if shop else "Print Shop"),
            email=body.email,
            phone=body.phone or user.phone,
            payout_type=body.payout_type,
            account_holder=body.account_holder,
            account_number=body.account_number,
            ifsc=body.ifsc,
            upi_vpa=body.upi_vpa,
            pan=body.pan,
        )
        return {"ok": True}
    raise HTTPException(400, "Unsupported Cashfree connection mode")


class CashfreeModeIn(BaseModel):
    mode: str = Field(pattern="^(easy_split|shop_keys|keys|partner_oauth|partner_merchant)$")


@router.post("/payments/cashfree/mode")
def select_cashfree_mode(body: CashfreeModeIn, user: User = Depends(security.owner), db: Session = Depends(get_db)):
    mode = payments.set_cashfree_mode(db, user.shop_id, body.mode)
    return {"ok": True, "cf_mode": mode}


class ProviderIn(BaseModel):
    provider: str = Field(pattern="^(cashfree|razorpay)$")


@router.post("/payments/provider")
def select_payment_provider(body: ProviderIn, user: User = Depends(security.owner), db: Session = Depends(get_db)):
    payments.set_preferred_provider(db, user.shop_id, body.provider)
    return {"ok": True, "provider": body.provider}


@router.delete("/payments")
def payments_disconnect(provider: str = "", user: User = Depends(security.owner), db: Session = Depends(get_db)):
    payments.disconnect_provider(db, user.shop_id, provider or None)
    return {"ok": True}


# ---- Shop Owner Subscription (paid to platform Cashfree / Razorpay) ------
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
    avail = sub_svc.available_subscription_providers()
    return {
        **sub_svc.status_dict(s),
        "plans": list(sub_svc.PLANS.values()),
        "payments_mode": mode,
        "payment_provider": config.PAYMENT_PROVIDER,
        "available_providers": avail,
        "cf_env": config.CF_ENV,
        "payments_configured": mode in ("cashfree", "razorpay"),
        "platform_webhook_url": config.absolute_url("webhooks/platform-razorpay"),
        "platform_cf_webhook_url": config.absolute_url("webhooks/platform-cashfree"),
        "history": [
            {
                "id": str(h.id),
                "plan_id": h.plan_id,
                "plan_name": sub_svc.PLANS.get(h.plan_id, {}).get("name", h.plan_id),
                "amount": h.amount,
                "promo_code": h.promo_code,
                "status": h.status,
                "provider": h.provider,
                "payment_id": h.cf_payment_id or h.rzp_payment_id,
                "rzp_payment_id": h.cf_payment_id or h.rzp_payment_id,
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
    provider: str | None = Field(default=None, pattern="^(cashfree|razorpay)$")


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
    return sub_svc.create_checkout_order(db, s, body.plan_id, user.phone, body.promo_code, body.provider)


class SubVerifyIn(BaseModel):
    provider: str = ""
    order_id: str = ""
    razorpay_order_id: str = ""
    razorpay_payment_id: str = ""
    razorpay_signature: str = ""


@router.post("/subscription/verify")
def verify_subscription_payment(body: SubVerifyIn, user: User = Depends(security.owner), db: Session = Depends(get_db)):
    s = sub_svc.verify_subscription_payment(
        db,
        user.shop_id,
        provider=body.provider,
        order_id=body.order_id or body.razorpay_order_id,
        payment_id=body.razorpay_payment_id,
        signature=body.razorpay_signature,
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
    s = sub_svc.activate_subscription(db, sub, f"pay_sub_fake_{uuid.uuid4().hex[:16]}", provider="fake")
    db.commit()
    return {"ok": True, **sub_svc.status_dict(s)}


