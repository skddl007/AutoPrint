"""Shop owner free trial (10 free prints) and platform subscription billing (Cashfree + Razorpay)."""
import re
import uuid
from datetime import datetime, timedelta

import httpx
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..models import Order, Shop, ShopSubscription, now
from .payments import (
    _extract_error,
    _find_successful_cf_payment,
    cf_pg_base,
    cf_request,
    verify_signature,
)

RZP_API = "https://api.razorpay.com/v1"

PLANS = {
    "monthly": {
        "id": "monthly",
        "name": "Monthly Plan",
        "duration_label": "1 Month",
        "duration_days": 30,
        "amount": 9900,
        "description": "Unlimited orders & prints for 30 days",
    },
    "six_month": {
        "id": "six_month",
        "name": "6 Months Plan",
        "duration_label": "6 Months",
        "duration_days": 180,
        "amount": 54900,
        "description": "Unlimited orders & prints for 180 days (Save ₹45)",
    },
    "yearly": {
        "id": "yearly",
        "name": "1 Year Plan",
        "duration_label": "1 Year",
        "duration_days": 365,
        "amount": 99900,
        "description": "Best value — Unlimited orders & prints for 365 days (Save ₹189)",
    },
}

PROMO_CODES = {
    "MONTH50": {
        "code": "MONTH50",
        "plan_id": "monthly",
        "discount": 5000,
        "label": "₹50 off on Monthly Plan",
    },
    "YEAR200": {
        "code": "YEAR200",
        "plan_id": "yearly",
        "discount": 20000,
        "label": "₹200 off on 1 Year Plan",
    },
}


def get_plan(plan_id: str) -> dict:
    plan = PLANS.get(plan_id)
    if not plan:
        raise HTTPException(400, "Unknown subscription plan")
    return plan


def apply_promo(plan_id: str, promo_code: str | None) -> tuple[int, str | None, int]:
    """Validate an optional promo code for a plan. Returns (final_amount, normalized_code, discount)."""
    plan = get_plan(plan_id)
    code = (promo_code or "").strip().upper()
    if not code:
        return plan["amount"], None, 0
    rule = PROMO_CODES.get(code)
    if not rule:
        raise HTTPException(400, "Invalid promo code")
    if rule["plan_id"] != plan_id:
        target_name = PLANS[rule["plan_id"]]["name"]
        raise HTTPException(400, f"Promo code {code} is valid only on the {target_name}")
    discount = min(plan["amount"], rule["discount"])
    return plan["amount"] - discount, code, discount


def _cf_sub_ok() -> bool:
    return bool(config.PLATFORM_CF_CLIENT_ID and config.PLATFORM_CF_CLIENT_SECRET)


def _rzp_sub_ok() -> bool:
    return bool(config.PLATFORM_RZP_KEY_ID and config.PLATFORM_RZP_KEY_SECRET)


def available_subscription_providers() -> list[str]:
    out = []
    if config.PAYMENT_PROVIDER in ("cashfree", "both") and _cf_sub_ok():
        out.append("cashfree")
    if config.PAYMENT_PROVIDER in ("razorpay", "both") and _rzp_sub_ok():
        out.append("razorpay")
    return out


def subscription_payments_mode(preferred_provider: str | None = None) -> str:
    if config.PAYMENTS_MODE == "fake" and config.APP_ENV != "production":
        return "fake"
    avail = available_subscription_providers()
    if preferred_provider and preferred_provider in avail:
        return preferred_provider
    if avail:
        return avail[0]
    if config.APP_ENV != "production":
        return "fake"
    return "unconfigured"


def has_active_subscription(shop: Shop, at: datetime | None = None) -> bool:
    t = at or now()
    return bool(shop.subscription_expires_at and shop.subscription_expires_at > t)


def trial_remaining(shop: Shop) -> int:
    return max(0, (shop.free_prints_limit or 0) - (shop.free_prints_used or 0))


def can_accept_prints(shop: Shop, at: datetime | None = None) -> bool:
    return has_active_subscription(shop, at) or trial_remaining(shop) > 0


def status_dict(shop: Shop) -> dict:
    current = now()
    active = has_active_subscription(shop, current)
    remaining = trial_remaining(shop)
    plan_info = PLANS.get(shop.subscription_plan or "")
    return {
        "free_prints_limit": shop.free_prints_limit,
        "free_prints_used": shop.free_prints_used,
        "free_prints_remaining": remaining,
        "subscription_active": active,
        "subscription_plan": shop.subscription_plan if active else None,
        "subscription_plan_name": plan_info["name"] if active and plan_info else None,
        "subscription_expires_at": shop.subscription_expires_at.isoformat() if shop.subscription_expires_at else None,
        "can_accept_prints": active or remaining > 0,
    }


def consume_trial_if_needed(db: Session, order: Order) -> None:
    """Record 1 free trial print when an order is paid/approved without a paid subscription."""
    if order.trial_counted:
        return
    shop = db.scalar(select(Shop).where(Shop.id == order.shop_id).with_for_update())
    if not shop:
        return
    if not has_active_subscription(shop):
        shop.free_prints_used = (shop.free_prints_used or 0) + 1
        order.trial_counted = True


def _platform_rzp_request(method: str, path: str, payload: dict | None = None) -> dict:
    if not _rzp_sub_ok():
        raise HTTPException(503, "Platform Razorpay credentials are not configured")
    kwargs = {"auth": (config.PLATFORM_RZP_KEY_ID, config.PLATFORM_RZP_KEY_SECRET)}
    if payload is not None:
        kwargs["json"] = payload
    r = httpx.request(method, f"{RZP_API}{path}", timeout=20, **kwargs)
    if r.status_code >= 400:
        raise HTTPException(502, _extract_error(r) or "Razorpay request failed")
    return r.json()


def _platform_cf_request(method: str, path: str, payload: dict | None = None) -> dict:
    if not _cf_sub_ok():
        raise HTTPException(503, "Platform Cashfree credentials are not configured")
    return cf_request(
        method,
        path,
        payload,
        client_id=config.PLATFORM_CF_CLIENT_ID,
        client_secret=config.PLATFORM_CF_CLIENT_SECRET,
        base_url=cf_pg_base(),
    )


def create_checkout_order(
    db: Session,
    shop: Shop,
    plan_id: str,
    owner_phone: str,
    promo_code: str | None = None,
    preferred_provider: str | None = None,
) -> dict:
    plan = get_plan(plan_id)
    final_amount, applied_code, discount = apply_promo(plan_id, promo_code)
    mode = subscription_payments_mode(preferred_provider)
    if mode == "unconfigured":
        raise HTTPException(503, "Platform payment keys are not configured on the server")

    sub = ShopSubscription(
        shop_id=shop.id,
        plan_id=plan_id,
        amount=final_amount,
        promo_code=applied_code,
        status="pending",
        provider=mode,
    )
    db.add(sub)
    db.flush()

    desc = f"{plan['name']} ({plan['duration_label']}) — {shop.name}"
    if applied_code:
        desc += f" · Promo {applied_code}"

    if mode == "fake":
        sub.rzp_order_id = f"order_sub_fake_{uuid.uuid4().hex}"
        db.commit()
        return {
            "mode": "fake",
            "provider": "fake",
            "order_id": sub.rzp_order_id,
            "amount": sub.amount,
            "discount": discount,
            "promo_code": applied_code,
            "subscription_id": str(sub.id),
            "plan_id": plan_id,
            "plan_name": plan["name"],
            "shop_name": "ScantoAutoPrint Platform",
            "description": desc,
        }

    if mode == "cashfree":
        clean_phone = re.sub(r"\D", "", owner_phone or "")[-10:]
        if len(clean_phone) != 10:
            clean_phone = config.CF_DEFAULT_CUSTOMER_PHONE
        cf_order_id = f"sub_{sub.id.hex[:24]}"
        order_meta = {
            "return_url": config.frontend_url("admin/subscription.html") + "?cf_order_id={order_id}",
        }
        if config.BASE_URL.startswith("https://"):
            order_meta["notify_url"] = config.absolute_url("webhooks/platform-cashfree")

        data = _platform_cf_request(
            "POST",
            "/orders",
            {
                "order_id": cf_order_id,
                "order_amount": round(sub.amount / 100, 2),
                "order_currency": "INR",
                "customer_details": {
                    "customer_id": f"shop_{shop.id.hex[:20]}",
                    "customer_phone": clean_phone,
                    "customer_name": shop.name[:100],
                },
                "order_meta": order_meta,
                "order_note": desc[:250],
                "order_tags": {
                    "kind": "shop_subscription",
                    "subscription_id": str(sub.id),
                    "shop_id": str(shop.id),
                    "plan_id": plan_id,
                },
            },
        )
        session_id = data.get("payment_session_id")
        if not session_id:
            raise HTTPException(502, "Cashfree did not return a payment session ID")
        sub.cf_order_id = data.get("order_id") or cf_order_id
        sub.cf_payment_session_id = session_id
        db.commit()
        return {
            "mode": "cashfree",
            "provider": "cashfree",
            "order_id": sub.cf_order_id,
            "payment_session_id": sub.cf_payment_session_id,
            "cf_env": config.CF_ENV,
            "amount": sub.amount,
            "discount": discount,
            "promo_code": applied_code,
            "subscription_id": str(sub.id),
            "plan_id": plan_id,
            "plan_name": plan["name"],
            "shop_name": "ScantoAutoPrint Platform",
            "description": desc,
        }

    # Razorpay subscription checkout
    notes = {
        "kind": "shop_subscription",
        "subscription_id": str(sub.id),
        "shop_id": str(shop.id),
        "plan_id": plan_id,
    }
    if applied_code:
        notes["promo_code"] = applied_code

    data = _platform_rzp_request(
        "POST",
        "/orders",
        {
            "amount": sub.amount,
            "currency": "INR",
            "receipt": f"sub_{str(sub.id)[:28]}",
            "payment_capture": 1,
            "notes": notes,
        },
    )
    sub.rzp_order_id = data["id"]
    db.commit()
    return {
        "mode": "razorpay",
        "provider": "razorpay",
        "key": config.PLATFORM_RZP_KEY_ID,
        "order_id": sub.rzp_order_id,
        "amount": sub.amount,
        "discount": discount,
        "promo_code": applied_code,
        "subscription_id": str(sub.id),
        "plan_id": plan_id,
        "plan_name": plan["name"],
        "shop_name": "ScantoAutoPrint Platform",
        "description": desc,
        "prefill": {"contact": owner_phone},
    }


def activate_subscription(db: Session, sub: ShopSubscription, payment_id: str, provider: str | None = None) -> Shop:
    shop = db.scalar(select(Shop).where(Shop.id == sub.shop_id).with_for_update())
    if not shop:
        raise HTTPException(404, "Shop not found")
    if sub.status == "active":
        return shop
    plan = get_plan(sub.plan_id)
    current = now()
    base = shop.subscription_expires_at if (shop.subscription_expires_at and shop.subscription_expires_at > current) else current
    ends_at = base + timedelta(days=plan["duration_days"])

    resolved_provider = provider or sub.provider or "razorpay"
    sub.status = "active"
    sub.provider = resolved_provider
    if resolved_provider == "cashfree":
        sub.cf_payment_id = payment_id
    else:
        sub.rzp_payment_id = payment_id
    sub.starts_at = current
    sub.ends_at = ends_at

    shop.subscription_plan = sub.plan_id
    shop.subscription_expires_at = ends_at
    if shop.status == "onboarding":
        shop.status = "live"
    return shop


def verify_subscription_payment(
    db: Session,
    shop_id,
    *,
    provider: str = "",
    order_id: str = "",
    payment_id: str = "",
    signature: str = "",
) -> Shop:
    if provider == "cashfree" or (order_id.startswith("sub_") and not payment_id):
        sub = db.scalar(
            select(ShopSubscription)
            .where(ShopSubscription.cf_order_id == order_id, ShopSubscription.shop_id == shop_id)
            .with_for_update()
        )
        if not sub:
            raise HTTPException(404, "Subscription order not found")
        if sub.status == "active":
            return db.get(Shop, shop_id)
        if not _cf_sub_ok():
            raise HTTPException(400, "Cashfree subscription verification is not configured")
        items = _platform_cf_request("GET", f"/orders/{order_id}/payments")
        hit = _find_successful_cf_payment(items, sub.amount)
        if not hit:
            raise HTTPException(409, "Payment is not completed yet. Please wait a moment and refresh")
        shop = activate_subscription(db, sub, str(hit["cf_payment_id"]), provider="cashfree")
        db.commit()
        return shop

    sub = db.scalar(
        select(ShopSubscription)
        .where(ShopSubscription.rzp_order_id == order_id, ShopSubscription.shop_id == shop_id)
        .with_for_update()
    )
    if not sub:
        raise HTTPException(404, "Subscription order not found")
    if sub.status == "active":
        return db.get(Shop, shop_id)

    if not _rzp_sub_ok():
        raise HTTPException(400, "Razorpay subscription verification is not active")

    signed = f"{order_id}|{payment_id}".encode()
    if not verify_signature(signed, signature, config.PLATFORM_RZP_KEY_SECRET):
        raise HTTPException(400, "Invalid subscription payment signature")

    payment = _platform_rzp_request("GET", f"/payments/{payment_id}")
    if (
        payment.get("order_id") != order_id
        or payment.get("amount") != sub.amount
        or payment.get("currency") != "INR"
        or (payment.get("status") != "captured" and payment.get("captured") is not True)
    ):
        raise HTTPException(409, "Payment is not captured yet. Please wait a moment and refresh")

    shop = activate_subscription(db, sub, payment_id, provider="razorpay")
    db.commit()
    return shop
