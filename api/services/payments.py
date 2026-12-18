"""Razorpay: OAuth connect, per-shop orders, verification, refunds, and webhook signatures."""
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


def oauth_configured() -> bool:
    return bool(config.RZP_CLIENT_ID and config.RZP_CLIENT_SECRET)


def mode_configured() -> bool:
    if config.PAYMENTS_MODE == "oauth":
        return oauth_configured()
    if config.PAYMENTS_MODE == "keys":
        return bool(config.RZP_KEY_ID and config.RZP_KEY_SECRET)
    return True


def is_real_account(acct: ShopPaymentAccount | None) -> bool:
    if not acct or acct.status != "connected":
        return False
    if config.PAYMENTS_MODE == "oauth":
        return not acct.rzp_account_id.startswith(("acc_fake_", "acc_keys_")) and acct.public_token not in ("", "none")
    if config.PAYMENTS_MODE == "keys":
        return not acct.rzp_account_id.startswith("acc_fake_")
    return True


def verify_signature(body: bytes, signature: str, secret: str) -> bool:
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected.encode(), signature.encode())


def redirect_uri() -> str:
    return config.absolute_url("admin/payments/callback")


def webhook_url() -> str:
    return config.absolute_url("webhooks/razorpay")


def authorize_url(state: str) -> str:
    return f"{AUTH}/authorize?" + urlencode({
        "client_id": config.RZP_CLIENT_ID, "response_type": "code",
        "redirect_uri": redirect_uri(), "scope": "read_write", "state": state})


def _extract_error(r: httpx.Response) -> str | None:
    if not r.headers.get("content-type", "").startswith("application/json"):
        return None
    body = r.json()
    err = body.get("error")
    if isinstance(err, dict):
        return err.get("description") or err.get("reason") or err.get("code")
    return body.get("error_description") or (err if isinstance(err, str) else None)


def _token_call(payload: dict) -> dict:
    r = httpx.post(f"{AUTH}/token", json={
        "client_id": config.RZP_CLIENT_ID, "client_secret": config.RZP_CLIENT_SECRET, **payload}, timeout=20)
    if r.status_code >= 400:
        desc = _extract_error(r)
        raise HTTPException(502, desc or "Razorpay did not accept the connection. Please connect again")
    return r.json()


def _store(acct: ShopPaymentAccount, data: dict):
    acct.access_token_enc = encrypt(data["access_token"])
    acct.refresh_token_enc = encrypt(data["refresh_token"])
    acct.public_token = data["public_token"]
    acct.token_expires_at = now() + timedelta(seconds=int(data.get("expires_in") or 3600))


def connect(db: Session, shop_id, code: str):
    data = _token_call({"grant_type": "authorization_code", "code": code,
                        "redirect_uri": redirect_uri(), "mode": config.RZP_OAUTH_MODE})
    account_id = data.get("razorpay_account_id")
    if not account_id or not data.get("public_token"):
        raise HTTPException(502, "Razorpay returned an incomplete authorization response. Please try again")
    other = db.scalar(select(ShopPaymentAccount).where(
        ShopPaymentAccount.rzp_account_id == account_id, ShopPaymentAccount.shop_id != shop_id))
    if other:
        raise HTTPException(409, "This Razorpay account is already connected to another shop")
    acct = db.get(ShopPaymentAccount, shop_id) or ShopPaymentAccount(shop_id=shop_id)
    acct.rzp_account_id, acct.status, acct.connected_at = account_id, "connected", now()
    _store(acct, data)
    db.add(acct)
    db.commit()


def fake_connect(db: Session, shop_id):
    acct = db.get(ShopPaymentAccount, shop_id) or ShopPaymentAccount(shop_id=shop_id)
    acct.rzp_account_id, acct.status, acct.connected_at = f"acc_{config.PAYMENTS_MODE}_{shop_id}", "connected", now()
    _store(acct, {"access_token": "none", "refresh_token": "none", "public_token": "none"})
    db.add(acct)
    db.commit()


def _refresh(db: Session, shop_id) -> ShopPaymentAccount:
    # Row lock: refresh tokens are single use, so two requests must not refresh at once.
    acct = db.scalar(select(ShopPaymentAccount).where(ShopPaymentAccount.shop_id == shop_id)
                     .with_for_update().execution_options(populate_existing=True))
    if not is_real_account(acct):
        raise HTTPException(409, "Razorpay account is not connected for this shop")
    if acct.token_expires_at <= now() + timedelta(minutes=2):
        try:
            _store(acct, _token_call({"grant_type": "refresh_token", "refresh_token": decrypt(acct.refresh_token_enc)}))
        except HTTPException:
            acct.status = "revoked"
            db.commit()
            raise HTTPException(502, "Razorpay authorization expired or was revoked. Please reconnect in Payments")
    db.commit()
    return acct


def _request(db: Session, shop_id, method: str, path: str, payload: dict | None = None, headers=None) -> dict:
    if config.PAYMENTS_MODE == "keys":
        kwargs = {"auth": (config.RZP_KEY_ID, config.RZP_KEY_SECRET), "headers": headers or {}}
    else:
        acct = _refresh(db, shop_id)
        kwargs = {"headers": {"Authorization": f"Bearer {decrypt(acct.access_token_enc)}", **(headers or {})}}
    if payload is not None:
        kwargs["json"] = payload
    r = httpx.request(method, f"{API}{path}", timeout=20, **kwargs)
    if r.status_code >= 400:
        raise HTTPException(502, _extract_error(r) or "Razorpay request failed")
    return r.json()


def create_order(db: Session, order) -> dict:
    """Create the Razorpay order and return what the browser needs for Checkout."""
    if config.PAYMENTS_MODE == "fake":
        order.rzp_order_id = order.rzp_order_id or f"order_fake_{uuid.uuid4().hex}"
        return {"mode": "fake", "order_id": order.rzp_order_id, "amount": order.amount}
    if not order.rzp_order_id:
        data = _request(db, order.shop_id, "POST", "/orders", {"amount": order.amount, "currency": "INR",
                        "receipt": str(order.id), "payment_capture": 1})
        order.rzp_order_id = data["id"]
    key = config.RZP_KEY_ID if config.PAYMENTS_MODE == "keys" else db.get(ShopPaymentAccount, order.shop_id).public_token
    return {"mode": "razorpay", "key": key, "order_id": order.rzp_order_id, "amount": order.amount}


def verify_order_payment(db: Session, order, rzp_order_id: str, rzp_payment_id: str, rzp_signature: str) -> bool:
    """Confirm a Razorpay Checkout payment is captured for this order."""
    if not order.rzp_order_id or rzp_order_id != order.rzp_order_id:
        raise HTTPException(400, "Payment order ID does not match this order")
    if config.PAYMENTS_MODE == "keys":
        signed = f"{rzp_order_id}|{rzp_payment_id}".encode()
        if not verify_signature(signed, rzp_signature, config.RZP_KEY_SECRET):
            raise HTTPException(400, "Invalid payment signature")
        return True
    if config.PAYMENTS_MODE == "oauth":
        res = _request(db, order.shop_id, "GET", f"/orders/{order.rzp_order_id}/payments")
        items = res.get("items") or []
        for item in items:
            if (item.get("id") == rzp_payment_id
                    and item.get("order_id") == order.rzp_order_id
                    and item.get("amount") == order.amount
                    and item.get("currency") == "INR"
                    and (item.get("status") == "captured" or item.get("captured") is True)):
                return True
        return False
    raise HTTPException(404)


def refund(db: Session, order, payment):
    if config.PAYMENTS_MODE == "fake":
        return
    _request(db, order.shop_id, "POST", f"/payments/{payment.rzp_payment_id}/refund", {"amount": payment.amount},
             headers={"X-Refund-Idempotency": f"refund-{order.id}"})


