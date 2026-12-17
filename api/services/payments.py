"""Razorpay: OAuth connect, per-shop orders and refunds, webhook signatures."""
import hashlib
import hmac
import uuid
from datetime import timedelta
from urllib.parse import urlencode

import httpx
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..models import ShopPaymentAccount, now
from ..security import decrypt, encrypt

API = "https://api.razorpay.com/v1"
AUTH = "https://auth.razorpay.com"


def verify_signature(body: bytes, signature: str, secret: str) -> bool:
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected.encode(), signature.encode())


def redirect_uri() -> str:
    return f"{config.BASE_URL}/admin/payments/callback"


def authorize_url(state: str) -> str:
    return f"{AUTH}/authorize?" + urlencode({
        "client_id": config.RZP_CLIENT_ID, "response_type": "code",
        "redirect_uri": redirect_uri(), "scope": "read_write", "state": state})


def _token_call(payload: dict) -> dict:
    r = httpx.post(f"{AUTH}/token", json={
        "client_id": config.RZP_CLIENT_ID, "client_secret": config.RZP_CLIENT_SECRET, **payload}, timeout=20)
    if r.status_code >= 400:
        raise HTTPException(502, "Razorpay did not accept the connection. Please connect again")
    return r.json()


def _store(acct: ShopPaymentAccount, data: dict):
    acct.access_token_enc = encrypt(data["access_token"])
    acct.refresh_token_enc = encrypt(data["refresh_token"])
    acct.public_token = data["public_token"]
    acct.token_expires_at = now() + timedelta(seconds=int(data.get("expires_in") or 3600))


def connect(db: Session, shop_id, code: str):
    data = _token_call({"grant_type": "authorization_code", "code": code,
                        "redirect_uri": redirect_uri(), "mode": config.RZP_OAUTH_MODE})
    account_id = data["razorpay_account_id"]
    other = db.scalar(select(ShopPaymentAccount).where(
        ShopPaymentAccount.rzp_account_id == account_id, ShopPaymentAccount.shop_id != shop_id))
    if other:
        raise HTTPException(409, "This Razorpay account is already connected to another shop")
    acct = db.get(ShopPaymentAccount, shop_id) or ShopPaymentAccount(shop_id=shop_id)
    acct.rzp_account_id, acct.status = account_id, "connected"
    _store(acct, data)
    db.add(acct)
    db.commit()


def fake_connect(db: Session, shop_id):
    acct = db.get(ShopPaymentAccount, shop_id) or ShopPaymentAccount(shop_id=shop_id)
    acct.rzp_account_id, acct.status = f"acc_{config.PAYMENTS_MODE}_{shop_id}", "connected"
    _store(acct, {"access_token": "none", "refresh_token": "none", "public_token": "none"})
    db.add(acct)
    db.commit()


def _refresh(db: Session, shop_id) -> ShopPaymentAccount:
    # Row lock: refresh tokens are single use, so two requests must not refresh at once.
    acct = db.scalar(select(ShopPaymentAccount).where(ShopPaymentAccount.shop_id == shop_id)
                     .with_for_update().execution_options(populate_existing=True))
    if acct.token_expires_at <= now() + timedelta(minutes=2):
        _store(acct, _token_call({"grant_type": "refresh_token", "refresh_token": decrypt(acct.refresh_token_enc)}))
    db.commit()
    return acct


def _call(db: Session, shop_id, path: str, payload: dict, headers=None) -> dict:
    if config.PAYMENTS_MODE == "keys":
        kwargs = {"auth": (config.RZP_KEY_ID, config.RZP_KEY_SECRET), "headers": headers or {}}
    else:
        acct = _refresh(db, shop_id)
        kwargs = {"headers": {"Authorization": f"Bearer {decrypt(acct.access_token_enc)}", **(headers or {})}}
    r = httpx.post(f"{API}{path}", json=payload, timeout=20, **kwargs)
    if r.status_code >= 400:
        desc = (r.json().get("error") or {}).get("description") if r.headers.get("content-type", "").startswith("application/json") else None
        raise HTTPException(502, desc or "Razorpay request failed")
    return r.json()


def create_order(db: Session, order) -> dict:
    """Create the Razorpay order and return what the browser needs for Checkout."""
    if config.PAYMENTS_MODE == "fake":
        order.rzp_order_id = order.rzp_order_id or f"order_fake_{uuid.uuid4().hex}"
        return {"mode": "fake", "order_id": order.rzp_order_id, "amount": order.amount}
    if not order.rzp_order_id:
        data = _call(db, order.shop_id, "/orders", {"amount": order.amount, "currency": "INR",
                     "receipt": str(order.id), "payment_capture": 1})
        order.rzp_order_id = data["id"]
    key = config.RZP_KEY_ID if config.PAYMENTS_MODE == "keys" else db.get(ShopPaymentAccount, order.shop_id).public_token
    return {"mode": "razorpay", "key": key, "order_id": order.rzp_order_id, "amount": order.amount}


def refund(db: Session, order, payment):
    if config.PAYMENTS_MODE == "fake":
        return
    _call(db, order.shop_id, f"/payments/{payment.rzp_payment_id}/refund", {"amount": payment.amount},
          headers={"X-Refund-Idempotency": f"refund-{order.id}"})


