"""Shop owner free trial (10 free prints) and platform subscription billing."""
import uuid
from datetime import datetime, timedelta

import httpx
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..models import Order, Shop, ShopSubscription, now
from .payments import _extract_error, verify_signature

API = "https://api.razorpay.com/v1"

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


def subscription_payments_mode() -> str:
    if config.PLATFORM_RZP_KEY_ID and config.PLATFORM_RZP_KEY_SECRET:
        return "razorpay"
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
        shop.free_prints_used += 1
        order.trial_counted = True


def _platform_request(method: str, path: str, payload: dict | None = None) -> dict:
    if not (config.PLATFORM_RZP_KEY_ID and config.PLATFORM_RZP_KEY_SECRET):
        raise HTTPException(503, "Platform Razorpay credentials are not configured")
    kwargs = {"auth": (config.PLATFORM_RZP_KEY_ID, config.PLATFORM_RZP_KEY_SECRET)}
    if payload is not None:
        kwargs["json"] = payload
    r = httpx.request(method, f"{API}{path}", timeout=20, **kwargs)
    if r.status_code >= 400:
        raise HTTPException(502, _extract_error(r) or "Razorpay request failed")
    return r.json()


def create_checkout_order(db: Session, shop: Shop, plan_id: str, owner_phone: str, promo_code: str | None = None) -> dict:
    plan = get_plan(plan_id)
    final_amount, applied_code, discount = apply_promo(plan_id, promo_code)
    mode = subscription_payments_mode()
    if mode == "unconfigured":
        raise HTTPException(503, "Platform Razorpay keys are not configured on the server")

    sub = ShopSubscription(
        shop_id=shop.id,
        plan_id=plan_id,
        amount=final_amount,
        promo_code=applied_code,
        status="pending",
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

    notes = {
        "kind": "shop_subscription",
        "subscription_id": str(sub.id),
        "shop_id": str(shop.id),
        "plan_id": plan_id,
    }
    if applied_code:
        notes["promo_code"] = applied_code

    data = _platform_request(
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


def activate_subscription(db: Session, sub: ShopSubscription, payment_id: str) -> Shop:
    shop = db.scalar(select(Shop).where(Shop.id == sub.shop_id).with_for_update())
    if not shop:
        raise HTTPException(404, "Shop not found")
    if sub.status == "active":
        return shop
    plan = get_plan(sub.plan_id)
    current = now()
    base = shop.subscription_expires_at if (shop.subscription_expires_at and shop.subscription_expires_at > current) else current
    ends_at = base + timedelta(days=plan["duration_days"])

    sub.status = "active"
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
    rzp_order_id: str,
    rzp_payment_id: str,
    rzp_signature: str,
) -> Shop:
    sub = db.scalar(
        select(ShopSubscription)
        .where(ShopSubscription.rzp_order_id == rzp_order_id, ShopSubscription.shop_id == shop_id)
        .with_for_update()
    )
    if not sub:
        raise HTTPException(404, "Subscription order not found")
    if sub.status == "active":
        return db.get(Shop, shop_id)

    if subscription_payments_mode() != "razorpay":
        raise HTTPException(400, "Razorpay subscription verification is not active")

    signed = f"{rzp_order_id}|{rzp_payment_id}".encode()
    if not verify_signature(signed, rzp_signature, config.PLATFORM_RZP_KEY_SECRET):
        raise HTTPException(400, "Invalid subscription payment signature")

    # Confirm captured status directly from Razorpay using the platform owner's keys
    payment = _platform_request("GET", f"/payments/{rzp_payment_id}")
    if (
        payment.get("order_id") != rzp_order_id
        or payment.get("amount") != sub.amount
        or payment.get("currency") != "INR"
        or (payment.get("status") != "captured" and payment.get("captured") is not True)
    ):
        raise HTTPException(409, "Payment is not captured yet. Please wait a moment and refresh")

    shop = activate_subscription(db, sub, rzp_payment_id)
    db.commit()
    return shop
