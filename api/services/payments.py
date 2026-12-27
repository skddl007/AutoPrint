"""Dual Payment Gateway integration: Cashfree (default) + Razorpay."""
import base64
import hashlib
import hmac
import re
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

RZP_API = "https://api.razorpay.com/v1"
RZP_AUTH = "https://auth.razorpay.com"


def cf_pg_base() -> str:
    return "https://api.cashfree.com/pg" if config.CF_ENV == "production" else "https://sandbox.cashfree.com/pg"


def cf_partner_base() -> str:
    return "https://api.cashfree.com/partners" if config.CF_ENV == "production" else "https://api-sandbox.cashfree.com/partners"


def provider_enabled(provider: str) -> bool:
    return config.PAYMENT_PROVIDER in (provider, "both")


# ---- Signature verification ----------------------------------------------
def verify_signature(body: bytes, signature: str, secret: str) -> bool:
    """Verify Razorpay HMAC-SHA256 hex signature."""
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected.encode(), signature.encode())


def verify_cashfree_webhook_signature(body: bytes, timestamp: str, signature: str, secret: str) -> bool:
    """Verify Cashfree webhook HMAC-SHA256 Base64 signature over timestamp + raw body."""
    if not secret or not signature or not timestamp:
        return False
    signed = timestamp.encode("utf-8") + body
    digest = hmac.new(secret.encode("utf-8"), signed, hashlib.sha256).digest()
    expected = base64.b64encode(digest).decode("utf-8")
    return hmac.compare_digest(expected.encode("utf-8"), signature.encode("utf-8"))


# ---- Configuration & connection checks -----------------------------------
def oauth_configured() -> bool:
    return bool(config.RZP_CLIENT_ID and config.RZP_CLIENT_SECRET)


def cashfree_mode_configured() -> bool:
    if config.PAYMENTS_MODE == "fake":
        return True
    if config.PAYMENTS_MODE == "keys":
        return bool(config.CF_CLIENT_ID and config.CF_CLIENT_SECRET)
    if config.CF_MODE in ("keys", "easy_split"):
        return bool(config.CF_CLIENT_ID and config.CF_CLIENT_SECRET)
    if config.CF_MODE == "shop_keys":
        return True
    if config.CF_MODE == "partner_oauth":
        return bool(config.CF_PARTNER_API_KEY and config.CF_PARTNER_CLIENT_ID and config.CF_PARTNER_CLIENT_SECRET)
    if config.CF_MODE == "partner_merchant":
        return bool(config.CF_PARTNER_API_KEY)
    return False


def razorpay_mode_configured() -> bool:
    if config.PAYMENTS_MODE == "oauth":
        return oauth_configured()
    if config.PAYMENTS_MODE == "keys":
        return bool(config.RZP_KEY_ID and config.RZP_KEY_SECRET)
    return True


def mode_configured() -> bool:
    if config.PAYMENTS_MODE == "fake":
        return True
    if config.PAYMENT_PROVIDER == "cashfree":
        return cashfree_mode_configured()
    if config.PAYMENT_PROVIDER == "razorpay":
        return razorpay_mode_configured()
    return cashfree_mode_configured() or razorpay_mode_configured()


def is_razorpay_connected(acct: ShopPaymentAccount | None) -> bool:
    if not acct or acct.status != "connected":
        return False
    if config.PAYMENTS_MODE == "oauth":
        return (
            bool(acct.rzp_account_id)
            and not acct.rzp_account_id.startswith(("acc_fake_", "acc_keys_"))
            and (acct.public_token or "") not in ("", "none")
        )
    if config.PAYMENTS_MODE == "keys":
        return bool(acct.rzp_account_id) and not acct.rzp_account_id.startswith("acc_fake_")
    return True


def is_cashfree_connected(acct: ShopPaymentAccount | None) -> bool:
    if not acct or acct.cf_status != "connected":
        return False
    if config.PAYMENTS_MODE == "fake":
        return True
    mode = acct.cf_mode or config.CF_MODE
    if mode == "fake":
        return False
    if mode == "easy_split":
        return bool(acct.cf_vendor_id and config.CF_CLIENT_ID and config.CF_CLIENT_SECRET)
    if mode == "shop_keys":
        return bool(acct.cf_client_id_enc and acct.cf_client_secret_enc)
    if mode == "keys":
        return bool(config.CF_CLIENT_ID and config.CF_CLIENT_SECRET)
    if mode == "partner_oauth":
        return bool(acct.cf_access_token_enc and acct.cf_refresh_token_enc)
    if mode == "partner_merchant":
        return bool(acct.cf_merchant_id and config.CF_PARTNER_API_KEY)
    return False


def active_provider_for_shop(acct: ShopPaymentAccount | None) -> str | None:
    """Resolve which payment provider will process a shop's next online order."""
    if config.PAYMENTS_MODE == "fake":
        if acct and (acct.status == "connected" or acct.cf_status == "connected"):
            return "fake"
        return None
    cf_ok = provider_enabled("cashfree") and is_cashfree_connected(acct)
    rzp_ok = provider_enabled("razorpay") and is_razorpay_connected(acct)
    if config.PAYMENT_PROVIDER == "cashfree":
        return "cashfree" if cf_ok else None
    if config.PAYMENT_PROVIDER == "razorpay":
        return "razorpay" if rzp_ok else None
    # both: prefer shop's chosen provider, defaulting to Cashfree first
    if acct and acct.provider == "razorpay" and rzp_ok:
        return "razorpay"
    if cf_ok:
        return "cashfree"
    if rzp_ok:
        return "razorpay"
    return None


def is_real_account(acct: ShopPaymentAccount | None) -> bool:
    return active_provider_for_shop(acct) is not None


# ---- URLs ----------------------------------------------------------------
def redirect_uri(provider: str = "razorpay") -> str:
    if provider == "cashfree":
        return config.absolute_url("admin/payments/cashfree/callback")
    return config.absolute_url("admin/payments/callback")


def webhook_url(provider: str = "razorpay") -> str:
    if provider == "cashfree":
        return config.absolute_url("webhooks/cashfree")
    return config.absolute_url("webhooks/razorpay")


def authorize_url(state: str) -> str:
    return f"{RZP_AUTH}/authorize?" + urlencode({
        "client_id": config.RZP_CLIENT_ID,
        "response_type": "code",
        "redirect_uri": redirect_uri("razorpay"),
        "scope": "read_write",
        "state": state,
    })


# ---- HTTP helpers --------------------------------------------------------
def _extract_error(r: httpx.Response) -> str | None:
    if not r.headers.get("content-type", "").startswith("application/json"):
        return None
    body = r.json()
    err = body.get("error")
    if isinstance(err, dict):
        return err.get("description") or err.get("reason") or err.get("code")
    return body.get("message") or body.get("error_description") or (err if isinstance(err, str) else None)


def cf_request(
    method: str,
    path: str,
    payload: dict | None = None,
    *,
    client_id: str | None = None,
    client_secret: str | None = None,
    headers: dict | None = None,
    base_url: str | None = None,
) -> dict:
    req_headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "x-api-version": config.CF_API_VERSION,
        **(headers or {}),
    }
    if client_id and client_secret:
        req_headers["x-client-id"] = client_id
        req_headers["x-client-secret"] = client_secret
    url = f"{base_url or cf_pg_base()}{path}"
    kwargs = {"headers": req_headers, "timeout": 20}
    if payload is not None:
        kwargs["json"] = payload
    r = httpx.request(method, url, **kwargs)
    if r.status_code >= 400:
        raise HTTPException(502, _extract_error(r) or f"Cashfree request failed ({r.status_code})")
    return r.json() if r.content else {}


# ---- Razorpay OAuth & Requests -------------------------------------------
def _token_call(payload: dict) -> dict:
    r = httpx.post(
        f"{RZP_AUTH}/token",
        json={"client_id": config.RZP_CLIENT_ID, "client_secret": config.RZP_CLIENT_SECRET, **payload},
        timeout=20,
    )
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
    data = _token_call({
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": redirect_uri("razorpay"),
        "mode": config.RZP_OAUTH_MODE,
    })
    account_id = data.get("razorpay_account_id")
    if not account_id or not data.get("public_token"):
        raise HTTPException(502, "Razorpay returned an incomplete authorization response. Please try again")
    other = db.scalar(
        select(ShopPaymentAccount).where(
            ShopPaymentAccount.rzp_account_id == account_id,
            ShopPaymentAccount.shop_id != shop_id,
        )
    )
    if other:
        raise HTTPException(409, "This Razorpay account is already connected to another shop")
    acct = db.get(ShopPaymentAccount, shop_id) or ShopPaymentAccount(shop_id=shop_id)
    acct.rzp_account_id, acct.status, acct.connected_at = account_id, "connected", now()
    if config.PAYMENT_PROVIDER == "razorpay" or not is_cashfree_connected(acct):
        acct.provider = "razorpay"
    _store(acct, data)
    db.add(acct)
    db.commit()


def fake_connect(db: Session, shop_id):
    acct = db.get(ShopPaymentAccount, shop_id) or ShopPaymentAccount(shop_id=shop_id)
    if config.PAYMENT_PROVIDER in ("cashfree", "both"):
        acct.cf_status = "connected"
        acct.cf_mode = "keys" if config.PAYMENTS_MODE == "keys" else "fake"
        acct.cf_payout_summary = "Platform Cashfree account" if config.PAYMENTS_MODE == "keys" else "Simulated (Dev)"
        acct.cf_connected_at = now()
        acct.provider = "cashfree"
    if config.PAYMENT_PROVIDER in ("razorpay", "both") and config.PAYMENTS_MODE != "oauth":
        acct.rzp_account_id = f"acc_{config.PAYMENTS_MODE}_{shop_id}"
        acct.status = "connected"
        acct.connected_at = now()
        _store(acct, {"access_token": "none", "refresh_token": "none", "public_token": "none"})
        if config.PAYMENT_PROVIDER == "razorpay":
            acct.provider = "razorpay"
    db.add(acct)
    db.commit()


def _refresh(db: Session, shop_id) -> ShopPaymentAccount:
    # Row lock: refresh tokens are single use, so two requests must not refresh at once.
    acct = db.scalar(
        select(ShopPaymentAccount)
        .where(ShopPaymentAccount.shop_id == shop_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if not is_razorpay_connected(acct):
        raise HTTPException(409, "Razorpay account is not connected for this shop")
    if not acct.token_expires_at or acct.token_expires_at <= now() + timedelta(minutes=2):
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
    r = httpx.request(method, f"{RZP_API}{path}", timeout=20, **kwargs)
    if r.status_code >= 400:
        raise HTTPException(502, _extract_error(r) or "Razorpay request failed")
    return r.json()


# ---- Cashfree shop connection & token management -------------------------
def cashfree_keys_connect(db: Session, shop_id):
    if not (config.CF_CLIENT_ID and config.CF_CLIENT_SECRET):
        raise HTTPException(503, "CF_CLIENT_ID and CF_CLIENT_SECRET are not configured on the server")
    acct = db.get(ShopPaymentAccount, shop_id) or ShopPaymentAccount(shop_id=shop_id)
    acct.cf_status = "connected"
    acct.cf_mode = "keys"
    acct.cf_payout_summary = "Platform Cashfree account"
    acct.cf_connected_at = now()
    acct.provider = "cashfree"
    db.add(acct)
    db.commit()


def _mask_cf_client_id(cid: str) -> str:
    return f"App ID: {cid[:6]}…{cid[-4:]}" if len(cid) > 10 else f"App ID: {cid}"


def cf_shop_keys_summary(acct: ShopPaymentAccount | None) -> str | None:
    if not acct or not acct.cf_client_id_enc or not acct.cf_client_secret_enc:
        return None
    try:
        return _mask_cf_client_id(decrypt(acct.cf_client_id_enc))
    except Exception:
        return None


def cf_saved_modes(acct: ShopPaymentAccount | None) -> list[str]:
    if config.PAYMENTS_MODE == "fake":
        return []
    modes: list[str] = []
    if acct and acct.cf_vendor_id and config.CF_CLIENT_ID and config.CF_CLIENT_SECRET:
        modes.append("easy_split")
    if acct and acct.cf_client_id_enc and acct.cf_client_secret_enc:
        modes.append("shop_keys")
    if (config.PAYMENTS_MODE == "keys" or config.CF_MODE == "keys") and config.CF_CLIENT_ID and config.CF_CLIENT_SECRET:
        modes.append("keys")
    if acct and acct.cf_access_token_enc and acct.cf_refresh_token_enc:
        modes.append("partner_oauth")
    if acct and acct.cf_merchant_id and config.CF_PARTNER_API_KEY:
        modes.append("partner_merchant")
    return modes


def cashfree_shop_keys_connect(db: Session, shop_id, client_id: str, client_secret: str):
    cid = client_id.strip()
    csec = client_secret.strip()
    if not cid or not csec:
        raise HTTPException(400, "Cashfree App ID and Secret Key are required")
    # Probe Cashfree PG to confirm credentials are valid for the active CF_ENV
    r = httpx.get(
        f"{cf_pg_base()}/orders/probe_invalid_order_check",
        headers={
            "x-api-version": config.CF_API_VERSION,
            "x-client-id": cid,
            "x-client-secret": csec,
            "Accept": "application/json",
        },
        timeout=15,
    )
    if r.status_code in (401, 403):
        raise HTTPException(400, f"Invalid Cashfree App ID or Secret Key for {config.CF_ENV} mode")
    if r.status_code >= 500:
        raise HTTPException(502, "Could not validate credentials with Cashfree right now. Please try again")

    masked = _mask_cf_client_id(cid)
    acct = db.get(ShopPaymentAccount, shop_id) or ShopPaymentAccount(shop_id=shop_id)
    acct.cf_status = "connected"
    acct.cf_mode = "shop_keys"
    acct.cf_client_id_enc = encrypt(cid)
    acct.cf_client_secret_enc = encrypt(csec)
    acct.cf_payout_summary = masked
    acct.cf_connected_at = now()
    acct.provider = "cashfree"
    db.add(acct)
    db.commit()


def cashfree_easy_split_connect(
    db: Session,
    shop_id,
    *,
    name: str,
    email: str,
    phone: str,
    payout_type: str,
    account_holder: str = "",
    account_number: str = "",
    ifsc: str = "",
    upi_vpa: str = "",
    pan: str = "",
):
    if not (config.CF_CLIENT_ID and config.CF_CLIENT_SECRET):
        raise HTTPException(503, "Platform Cashfree credentials (CF_CLIENT_ID and CF_CLIENT_SECRET) are not configured")
    clean_name = name.strip()[:100]
    if not clean_name:
        raise HTTPException(400, "Account / business name is required")
    clean_phone = re.sub(r"\D", "", phone)[-10:]
    if len(clean_phone) != 10:
        raise HTTPException(400, "Enter a valid 10-digit mobile number")
    if not email or "@" not in email:
        raise HTTPException(400, "Enter a valid email address")
    pan_clean = pan.strip().upper()
    if pan_clean and not re.match(r"^[A-Z]{5}[0-9]{4}[A-Z]$", pan_clean):
        raise HTTPException(400, "Enter a valid 10-character PAN (e.g. ABCDE1234F)")

    vendor_id = f"shop_{shop_id.hex[:24]}"
    payload: dict = {
        "vendor_id": vendor_id,
        "status": "ACTIVE",
        "name": clean_name,
        "email": email.strip(),
        "phone": clean_phone,
        "verify_account": True,
        "dashboard_access": False,
        "schedule_option": 1,
    }
    if payout_type == "upi":
        vpa = upi_vpa.strip()
        if "@" not in vpa:
            raise HTTPException(400, "Enter a valid UPI ID (e.g. name@okaxis)")
        payload["upi"] = {"vpa": vpa, "account_holder": (account_holder or clean_name).strip()[:100]}
        summary = f"UPI: {vpa}"
    elif payout_type == "bank":
        acc = re.sub(r"\s+", "", account_number)
        ifsc_clean = ifsc.strip().upper()
        holder = (account_holder or clean_name).strip()
        if not acc.isdigit() or len(acc) < 6:
            raise HTTPException(400, "Enter a valid bank account number")
        if not re.match(r"^[A-Z]{4}0[A-Z0-9]{6}$", ifsc_clean):
            raise HTTPException(400, "Enter a valid 11-character IFSC code")
        payload["bank"] = {
            "account_number": acc,
            "account_holder": holder[:100],
            "ifsc": ifsc_clean,
        }
        summary = f"Bank ••••{acc[-4:]} ({ifsc_clean})"
    else:
        raise HTTPException(400, "Payout type must be bank or upi")

    # Cashfree Easy Split API (2025-01-01) requires kyc_details with account_type and business_type.
    kyc_details: dict = {
        "account_type": "INDIVIDUAL",
        "business_type": "Retail and Shopping",
    }
    if pan_clean:
        kyc_details["pan"] = pan_clean
    payload["kyc_details"] = kyc_details

    req_headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "x-api-version": config.CF_API_VERSION,
        "x-client-id": config.CF_CLIENT_ID,
        "x-client-secret": config.CF_CLIENT_SECRET,
    }
    r = httpx.post(f"{cf_pg_base()}/easy-split/vendors", json=payload, headers=req_headers, timeout=20)
    if r.status_code == 409:
        patch_payload = {k: v for k, v in payload.items() if k != "vendor_id"}
        r = httpx.patch(f"{cf_pg_base()}/easy-split/vendors/{vendor_id}", json=patch_payload, headers=req_headers, timeout=20)
    if r.status_code >= 400:
        err_msg = _extract_error(r) or "Cashfree could not register payout details"
        if "easy split" in err_msg.lower():
            raise HTTPException(
                502,
                "Cashfree Easy Split is not enabled on the platform Cashfree merchant account yet. "
                "Enable Easy Split in your Cashfree Merchant Dashboard, or connect using Own Cashfree Account (API Keys) below.",
            )
        raise HTTPException(502, err_msg)

    acct = db.get(ShopPaymentAccount, shop_id) or ShopPaymentAccount(shop_id=shop_id)
    acct.cf_status = "connected"
    acct.cf_mode = "easy_split"
    acct.cf_vendor_id = vendor_id
    acct.cf_payout_summary = summary
    acct.cf_connected_at = now()
    acct.provider = "cashfree"
    db.add(acct)
    db.commit()


def cashfree_partner_merchant_connect(db: Session, shop_id, merchant_id: str):
    mid = merchant_id.strip()
    if not mid:
        raise HTTPException(400, "Cashfree Merchant ID is required")
    if not config.CF_PARTNER_API_KEY:
        raise HTTPException(503, "CF_PARTNER_API_KEY is not configured on the server")
    acct = db.get(ShopPaymentAccount, shop_id) or ShopPaymentAccount(shop_id=shop_id)
    acct.cf_status = "connected"
    acct.cf_mode = "partner_merchant"
    acct.cf_merchant_id = mid
    acct.cf_payout_summary = f"Merchant ID: {mid}"
    acct.cf_connected_at = now()
    acct.provider = "cashfree"
    db.add(acct)
    db.commit()


def cashfree_authorize_url(state: str) -> str:
    if not (config.CF_PARTNER_API_KEY and config.CF_PARTNER_CLIENT_ID):
        raise HTTPException(503, "Cashfree Partner OAuth credentials are not configured on the server")
    r = httpx.post(
        f"{cf_partner_base()}/oauth/authorize",
        headers={
            "x-api-version": config.CF_PARTNER_OAUTH_API_VERSION,
            "x-partner-apikey": config.CF_PARTNER_API_KEY,
            "oauth-client-id": config.CF_PARTNER_CLIENT_ID,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        json={
            "response_type": "code",
            "scope": "read_write",
            "redirect_uri": redirect_uri("cashfree"),
            "state": state,
        },
        timeout=20,
    )
    if r.status_code >= 400:
        raise HTTPException(502, _extract_error(r) or "Cashfree could not generate authorization link")
    data = r.json()
    link = data.get("auth_link") or data.get("authorization_url") or data.get("url")
    if not link:
        raise HTTPException(502, "Cashfree did not return an authorization URL")
    return link


def _cf_partner_token_call(payload: dict) -> dict:
    r = httpx.post(
        f"{cf_partner_base()}/oauth/token",
        headers={
            "x-api-version": config.CF_PARTNER_OAUTH_API_VERSION,
            "x-partner-apikey": config.CF_PARTNER_API_KEY,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        json={
            "client_id": config.CF_PARTNER_CLIENT_ID,
            "client_secret": config.CF_PARTNER_CLIENT_SECRET,
            **payload,
        },
        timeout=20,
    )
    if r.status_code >= 400:
        raise HTTPException(502, _extract_error(r) or "Cashfree did not accept the authorization code")
    return r.json()


def _store_cf_oauth(acct: ShopPaymentAccount, data: dict):
    acct.cf_access_token_enc = encrypt(data["access_token"])
    if data.get("refresh_token"):
        acct.cf_refresh_token_enc = encrypt(data["refresh_token"])
    acct.cf_token_expires_at = now() + timedelta(seconds=int(data.get("expires_in") or 3600))


def cashfree_oauth_connect(db: Session, shop_id, code: str):
    data = _cf_partner_token_call({
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": redirect_uri("cashfree"),
    })
    if not data.get("access_token"):
        raise HTTPException(502, "Cashfree returned an incomplete OAuth response")
    mid = str(data.get("merchant_id") or "")
    if mid:
        other = db.scalar(
            select(ShopPaymentAccount).where(
                ShopPaymentAccount.cf_merchant_id == mid,
                ShopPaymentAccount.shop_id != shop_id,
            )
        )
        if other:
            raise HTTPException(409, "This Cashfree account is already connected to another shop")
    acct = db.get(ShopPaymentAccount, shop_id) or ShopPaymentAccount(shop_id=shop_id)
    acct.cf_status = "connected"
    acct.cf_mode = "partner_oauth"
    acct.cf_merchant_id = mid or acct.cf_merchant_id
    acct.cf_payout_summary = f"Cashfree Merchant {mid}" if mid else "Cashfree OAuth Connected"
    acct.cf_connected_at = now()
    acct.provider = "cashfree"
    _store_cf_oauth(acct, data)
    db.add(acct)
    db.commit()


def _cf_refresh(db: Session, shop_id) -> ShopPaymentAccount:
    acct = db.scalar(
        select(ShopPaymentAccount)
        .where(ShopPaymentAccount.shop_id == shop_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if not is_cashfree_connected(acct):
        raise HTTPException(409, "Cashfree is not connected for this shop")
    if (acct.cf_mode or config.CF_MODE) == "partner_oauth":
        if not acct.cf_token_expires_at or acct.cf_token_expires_at <= now() + timedelta(minutes=2):
            try:
                _store_cf_oauth(acct, _cf_partner_token_call({
                    "grant_type": "refresh_token",
                    "refresh_token": decrypt(acct.cf_refresh_token_enc),
                }))
            except HTTPException:
                acct.cf_status = "revoked"
                db.commit()
                raise HTTPException(502, "Cashfree authorization expired or was revoked. Please reconnect in Payments")
        db.commit()
    return acct


def _cf_shop_request(db: Session, shop_id, method: str, path: str, payload: dict | None = None) -> dict:
    acct = _cf_refresh(db, shop_id)
    mode = acct.cf_mode or config.CF_MODE
    if mode == "shop_keys":
        return cf_request(
            method,
            path,
            payload,
            client_id=decrypt(acct.cf_client_id_enc),
            client_secret=decrypt(acct.cf_client_secret_enc),
        )
    if mode == "partner_oauth":
        return cf_request(
            method,
            path,
            payload,
            headers={"Authorization": f"Bearer {decrypt(acct.cf_access_token_enc)}"},
        )
    if mode == "partner_merchant":
        return cf_request(
            method,
            path,
            payload,
            headers={
                "x-partner-apikey": config.CF_PARTNER_API_KEY,
                "x-partner-merchantid": acct.cf_merchant_id,
            },
        )
    # keys or easy_split use platform Cashfree keys
    return cf_request(
        method,
        path,
        payload,
        client_id=config.CF_CLIENT_ID,
        client_secret=config.CF_CLIENT_SECRET,
    )


def set_cashfree_mode(db: Session, shop_id, mode: str) -> str:
    if not provider_enabled("cashfree"):
        raise HTTPException(400, "Cashfree is not enabled on this server")
    if config.PAYMENTS_MODE == "fake":
        raise HTTPException(409, "Cannot switch Cashfree modes in fake payments mode")
    target = mode.strip().lower()
    if target not in ("easy_split", "shop_keys", "keys", "partner_oauth", "partner_merchant"):
        raise HTTPException(400, "Unsupported Cashfree mode")

    acct = db.get(ShopPaymentAccount, shop_id)
    if target == "easy_split":
        if not (config.CF_CLIENT_ID and config.CF_CLIENT_SECRET):
            raise HTTPException(503, "Platform Cashfree credentials are not configured for Easy Split")
        if not acct or not acct.cf_vendor_id:
            raise HTTPException(409, "Save your Easy Split payout details first")
        summary = f"Easy Split ({acct.cf_vendor_id})"
        try:
            vendor = cf_request(
                "GET",
                f"/easy-split/vendors/{acct.cf_vendor_id}",
                client_id=config.CF_CLIENT_ID,
                client_secret=config.CF_CLIENT_SECRET,
            )
            upi = vendor.get("upi") or {}
            bank = vendor.get("bank") or {}
            if upi.get("vpa"):
                summary = f"UPI: {upi['vpa']}"
            elif bank.get("account_number"):
                acc_num = str(bank["account_number"])
                ifsc_code = str(bank.get("ifsc") or "")
                summary = f"Bank ••••{acc_num[-4:]}" + (f" ({ifsc_code})" if ifsc_code else "")
        except Exception:
            pass
    elif target == "shop_keys":
        if not acct or not acct.cf_client_id_enc or not acct.cf_client_secret_enc:
            raise HTTPException(409, "Save your own Cashfree API keys first")
        summary = _mask_cf_client_id(decrypt(acct.cf_client_id_enc))
    elif target == "keys":
        if not (config.PAYMENTS_MODE == "keys" or config.CF_MODE == "keys") or not (
            config.CF_CLIENT_ID and config.CF_CLIENT_SECRET
        ):
            raise HTTPException(409, "Platform Cashfree keys mode is not enabled on this server")
        acct = acct or ShopPaymentAccount(shop_id=shop_id)
        summary = "Platform Cashfree account"
    elif target == "partner_oauth":
        if not acct or not acct.cf_access_token_enc or not acct.cf_refresh_token_enc:
            raise HTTPException(409, "Authorize Cashfree Partner OAuth first")
        summary = f"Cashfree Merchant {acct.cf_merchant_id}" if acct.cf_merchant_id else "Cashfree OAuth Connected"
    else:  # partner_merchant
        if not config.CF_PARTNER_API_KEY:
            raise HTTPException(503, "CF_PARTNER_API_KEY is not configured on the server")
        if not acct or not acct.cf_merchant_id:
            raise HTTPException(409, "Link your Cashfree Merchant ID first")
        summary = f"Merchant ID: {acct.cf_merchant_id}"

    acct.cf_mode = target
    acct.cf_status = "connected"
    acct.cf_payout_summary = summary
    acct.cf_connected_at = acct.cf_connected_at or now()
    acct.provider = "cashfree"
    db.add(acct)
    db.commit()
    return target


def set_preferred_provider(db: Session, shop_id, provider: str):
    if provider not in ("cashfree", "razorpay"):
        raise HTTPException(400, "Unknown payment provider")
    acct = db.get(ShopPaymentAccount, shop_id)
    if not acct:
        raise HTTPException(404, "No payment account connected")
    if provider == "cashfree" and not is_cashfree_connected(acct):
        raise HTTPException(409, "Connect Cashfree first")
    if provider == "razorpay" and not is_razorpay_connected(acct):
        raise HTTPException(409, "Connect Razorpay first")
    acct.provider = provider
    db.commit()


def disconnect_provider(db: Session, shop_id, provider: str | None = None):
    acct = db.get(ShopPaymentAccount, shop_id)
    if not acct:
        return
    if provider in (None, "cashfree") and acct.cf_status:
        acct.cf_status = "revoked"
    if provider in (None, "razorpay") and acct.status == "connected":
        acct.status = "revoked"
    if is_cashfree_connected(acct):
        acct.provider = "cashfree"
    elif is_razorpay_connected(acct):
        acct.provider = "razorpay"
    db.commit()


# ---- Order creation, verification & refunds ------------------------------
def _cf_order_meta(return_url: str, notify_path: str) -> dict:
    meta = {"return_url": return_url}
    if config.BASE_URL.startswith("https://"):
        meta["notify_url"] = config.absolute_url(notify_path)
    return meta


def create_order(db: Session, order) -> dict:
    """Create a gateway order (Cashfree, Razorpay, or fake) and return browser checkout data."""
    acct = db.get(ShopPaymentAccount, order.shop_id)
    provider = active_provider_for_shop(acct)
    if not provider:
        raise HTTPException(409, "Online payment is not connected for this shop")

    if provider == "fake":
        order.payment_provider = "fake"
        order.rzp_order_id = order.rzp_order_id or f"order_fake_{uuid.uuid4().hex}"
        return {"mode": "fake", "provider": "fake", "order_id": order.rzp_order_id, "amount": order.amount}

    if provider == "cashfree":
        order.payment_provider = "cashfree"
        # Reuse existing ACTIVE Cashfree order if already created for this print order
        if order.cf_order_id and order.cf_payment_session_id:
            try:
                existing = _cf_shop_request(db, order.shop_id, "GET", f"/orders/{order.cf_order_id}")
                if existing.get("order_status") == "ACTIVE" and round(float(existing.get("order_amount") or 0) * 100) == order.amount:
                    return {
                        "mode": "cashfree",
                        "provider": "cashfree",
                        "order_id": order.cf_order_id,
                        "payment_session_id": existing.get("payment_session_id") or order.cf_payment_session_id,
                        "cf_env": config.CF_ENV,
                        "amount": order.amount,
                    }
            except HTTPException:
                pass

        cf_order_id = f"prt_{order.id.hex[:20]}" if not order.cf_order_id else f"prt_{order.id.hex[:16]}_{uuid.uuid4().hex[:6]}"
        payload: dict = {
            "order_id": cf_order_id,
            "order_amount": round(order.amount / 100, 2),
            "order_currency": "INR",
            "customer_details": {
                "customer_id": f"cust_{order.id.hex[:20]}",
                "customer_phone": config.CF_DEFAULT_CUSTOMER_PHONE,
            },
            "order_meta": _cf_order_meta(
                config.frontend_url("track.html") + "?cf_order_id={order_id}",
                "webhooks/cashfree",
            ),
            "order_tags": {
                "kind": "print_order",
                "shop_id": str(order.shop_id),
            },
        }
        mode = (acct.cf_mode or config.CF_MODE) if acct else config.CF_MODE
        if mode == "easy_split" and acct and acct.cf_vendor_id:
            split_pct = round(max(0.0, min(100.0, 100.0 - config.CF_PLATFORM_FEE_PCT)), 2)
            payload["order_splits"] = [{"vendor_id": acct.cf_vendor_id, "percentage": split_pct}]

        data = _cf_shop_request(db, order.shop_id, "POST", "/orders", payload)
        session_id = data.get("payment_session_id")
        if not session_id:
            raise HTTPException(502, "Cashfree did not return a payment session ID")
        order.cf_order_id = data.get("order_id") or cf_order_id
        order.cf_payment_session_id = session_id
        return {
            "mode": "cashfree",
            "provider": "cashfree",
            "order_id": order.cf_order_id,
            "payment_session_id": order.cf_payment_session_id,
            "cf_env": config.CF_ENV,
            "amount": order.amount,
        }

    # Razorpay
    order.payment_provider = "razorpay"
    if not order.rzp_order_id:
        data = _request(
            db,
            order.shop_id,
            "POST",
            "/orders",
            {"amount": order.amount, "currency": "INR", "receipt": str(order.id), "payment_capture": 1},
        )
        order.rzp_order_id = data["id"]
    key = config.RZP_KEY_ID if config.PAYMENTS_MODE == "keys" else db.get(ShopPaymentAccount, order.shop_id).public_token
    return {"mode": "razorpay", "provider": "razorpay", "key": key, "order_id": order.rzp_order_id, "amount": order.amount}


def _find_successful_cf_payment(items: list | dict, expected_paise: int) -> dict | None:
    if isinstance(items, dict):
        items = items.get("items") or items.get("payments") or []
    for item in items or []:
        if item.get("payment_status") != "SUCCESS":
            continue
        if item.get("payment_currency", "INR") != "INR":
            continue
        amt = item.get("order_amount") if item.get("order_amount") is not None else item.get("payment_amount")
        if amt is None or round(float(amt) * 100) != expected_paise:
            continue
        return item
    return None


def verify_order_payment(
    db: Session,
    order,
    *,
    provider: str = "",
    order_id: str = "",
    payment_id: str = "",
    signature: str = "",
) -> tuple[bool, str]:
    """Server-side verification for Cashfree or Razorpay Checkout payment. Returns (captured, payment_id)."""
    resolved = provider or order.payment_provider or ("cashfree" if order.cf_order_id and not order.rzp_order_id else "razorpay")

    if resolved == "cashfree":
        if not order.cf_order_id or (order_id and order_id != order.cf_order_id):
            raise HTTPException(400, "Cashfree order ID does not match this order")
        items = _cf_shop_request(db, order.shop_id, "GET", f"/orders/{order.cf_order_id}/payments")
        hit = _find_successful_cf_payment(items, order.amount)
        if not hit:
            return False, ""
        return True, str(hit.get("cf_payment_id") or "")

    # Razorpay
    if not order.rzp_order_id or order_id != order.rzp_order_id:
        raise HTTPException(400, "Payment order ID does not match this order")
    if config.PAYMENTS_MODE == "keys":
        signed = f"{order_id}|{payment_id}".encode()
        if not verify_signature(signed, signature, config.RZP_KEY_SECRET):
            raise HTTPException(400, "Invalid payment signature")
        return True, payment_id
    if config.PAYMENTS_MODE == "oauth":
        res = _request(db, order.shop_id, "GET", f"/orders/{order.rzp_order_id}/payments")
        for item in res.get("items") or []:
            if (
                item.get("id") == payment_id
                and item.get("order_id") == order.rzp_order_id
                and item.get("amount") == order.amount
                and item.get("currency") == "INR"
                and (item.get("status") == "captured" or item.get("captured") is True)
            ):
                return True, payment_id
        return False, ""
    raise HTTPException(404)


def refund(db: Session, order, payment):
    if config.PAYMENTS_MODE == "fake" or payment.provider == "fake":
        return
    if payment.provider == "cashfree" or (order.payment_provider == "cashfree" and order.cf_order_id):
        _cf_shop_request(
            db,
            order.shop_id,
            "POST",
            f"/orders/{order.cf_order_id}/refunds",
            {
                "refund_amount": round(payment.amount / 100, 2),
                "refund_id": f"ref_{order.id.hex[:24]}",
                "refund_note": "Shop owner refund",
                "refund_speed": "STANDARD",
            },
        )
        return
    rzp_pid = payment.rzp_payment_id or payment.provider_payment_id
    _request(
        db,
        order.shop_id,
        "POST",
        f"/payments/{rzp_pid}/refund",
        {"amount": payment.amount},
        headers={"X-Refund-Idempotency": f"refund-{order.id}"},
    )
