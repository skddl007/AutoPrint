"""Platform (superadmin) endpoints and the owner's one-time setup link."""
import io
import secrets
import uuid
from datetime import timedelta

import qrcode
import qrcode.image.svg
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .. import config, security
from ..db import get_db
from ..models import Shop, ShopInvite, ShopPaymentAccount, ShopSubscription, User, now
from ..services import orders as svc
from ..services import payments
from ..services import subscriptions as sub_svc

router = APIRouter(prefix="/platform", dependencies=[Depends(security.superadmin)])
setup_router = APIRouter(prefix="/setup")


def new_invite(db: Session, shop_id, phone: str) -> str:
    db.execute(update(ShopInvite).where(ShopInvite.shop_id == shop_id, ShopInvite.used_at.is_(None)).values(revoked_at=now()))
    token = security.new_token()
    db.add(ShopInvite(shop_id=shop_id, owner_phone=phone, token_hash=security.hash_token(token),
                      expires_at=now() + timedelta(hours=72)))
    return f"{config.frontend_url('setup.html')}#{token}"


def get_shop(db, shop_id) -> Shop:
    s = db.get(Shop, shop_id)
    if not s:
        raise HTTPException(404, "Shop not found")
    return s


class ShopIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    phone: str = Field(pattern=r"^[6-9]\d{9}$")
    address: str = Field(default="", max_length=500)


@router.post("/shops")
def add_shop(body: ShopIn, db: Session = Depends(get_db)):
    if db.scalar(select(User.id).where(User.phone == body.phone)) or \
       db.scalar(select(ShopInvite.id).where(ShopInvite.owner_phone == body.phone)):
        raise HTTPException(409, "A shop with this phone number already exists")
    shop = Shop(name=body.name, address=body.address, slug=secrets.token_hex(5))
    db.add(shop)
    db.flush()
    link = new_invite(db, shop.id, body.phone)
    db.commit()
    return {"id": str(shop.id), "slug": shop.slug, "setup_link": link}


def _shop_phone(db: Session, shop_id) -> str:
    return (
        db.scalar(select(User.phone).where(User.shop_id == shop_id, User.role == "owner").limit(1))
        or db.scalar(select(ShopInvite.owner_phone).where(ShopInvite.shop_id == shop_id).limit(1))
        or ""
    )


@router.get("/shops")
def list_shops(db: Session = Depends(get_db)):
    rows = db.scalars(select(Shop).order_by(Shop.created_at.desc())).all()
    invite_phones = dict(db.execute(select(ShopInvite.shop_id, ShopInvite.owner_phone)).all())
    owner_phones = dict(db.execute(select(User.shop_id, User.phone).where(User.role == "owner", User.shop_id.is_not(None))).all())
    return [
        {
            "id": str(s.id),
            "name": s.name,
            "phone": owner_phones.get(s.id) or invite_phones.get(s.id, ""),
            "status": s.status,
            **sub_svc.status_dict(s),
        }
        for s in rows
    ]


@router.get("/shops/{shop_id}")
def shop_detail(shop_id: uuid.UUID, db: Session = Depends(get_db)):
    s = get_shop(db, shop_id)
    agent = svc.active_agent(db, s.id)
    return {
        "id": str(s.id),
        "name": s.name,
        "address": s.address,
        "status": s.status,
        "slug": s.slug,
        "url": config.frontend_url(f"s/{s.slug}"),
        "phone": _shop_phone(db, s.id),
        "owner_set": db.scalar(select(User.id).where(User.shop_id == s.id, User.role == "owner")) is not None,
        "rates_set": s.rates_set,
        "payments": svc.payments_connected(db, s.id),
        "payment_provider": payments.active_provider_for_shop(db.get(ShopPaymentAccount, s.id)),
        "agent_online": svc.agent_online(agent),
        "test_printed": bool(agent and agent.test_printed),
        **sub_svc.status_dict(s),
    }


@router.get("/shops/{shop_id}/qr")
def shop_qr(shop_id: uuid.UUID, format: str = "png", db: Session = Depends(get_db)):
    url = config.frontend_url(f"s/{get_shop(db, shop_id).slug}")
    buf = io.BytesIO()
    if format == "svg":
        qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage).save(buf)
        return Response(buf.getvalue(), media_type="image/svg+xml")
    qrcode.make(url).save(buf)
    return Response(buf.getvalue(), media_type="image/png")


@router.post("/shops/{shop_id}/invite")
def invite(shop_id: uuid.UUID, db: Session = Depends(get_db)):
    s = get_shop(db, shop_id)
    phone = _shop_phone(db, s.id)
    if not phone:
        raise HTTPException(400, "No owner phone number found for this shop")
    link = new_invite(db, s.id, phone)
    db.commit()
    return {"setup_link": link}


class ManualSubIn(BaseModel):
    plan_id: str = Field(pattern="^(monthly|six_month|yearly)$")


@router.post("/shops/{shop_id}/subscription")
def grant_subscription(shop_id: uuid.UUID, body: ManualSubIn, db: Session = Depends(get_db)):
    s = get_shop(db, shop_id)
    plan = sub_svc.get_plan(body.plan_id)
    sub = ShopSubscription(shop_id=s.id, plan_id=body.plan_id, amount=plan["amount"], status="pending")
    db.add(sub)
    db.flush()
    sub_svc.activate_subscription(db, sub, f"manual_{uuid.uuid4().hex[:16]}")
    db.commit()
    return sub_svc.status_dict(s)


@router.get("/subscriptions")
def list_subscriptions(db: Session = Depends(get_db)):
    rows = db.scalars(select(ShopSubscription).where(ShopSubscription.status == "active")
                      .order_by(ShopSubscription.created_at.desc()).limit(100)).all()
    shops = {s.id: s for s in db.scalars(select(Shop)).all()}
    total_revenue = sum(r.amount for r in rows)
    return {
        "total_revenue": total_revenue,
        "count": len(rows),
        "items": [
            {
                "id": str(r.id),
                "shop_id": str(r.shop_id),
                "shop_name": shops[r.shop_id].name if r.shop_id in shops else "Unknown",
                "plan_id": r.plan_id,
                "plan_name": sub_svc.PLANS.get(r.plan_id, {}).get("name", r.plan_id),
                "amount": r.amount,
                "promo_code": r.promo_code,
                "provider": r.provider,
                "payment_id": r.cf_payment_id or r.rzp_payment_id,
                "rzp_payment_id": r.cf_payment_id or r.rzp_payment_id,
                "starts_at": r.starts_at.isoformat() if r.starts_at else None,
                "ends_at": r.ends_at.isoformat() if r.ends_at else None,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
    }


@router.post("/shops/{shop_id}/activate")
def activate(shop_id: uuid.UUID, db: Session = Depends(get_db)):
    s = get_shop(db, shop_id)
    agent = svc.active_agent(db, s.id)
    owner_set = db.scalar(select(User.id).where(User.shop_id == s.id, User.role == "owner"))
    if not (owner_set and s.rates_set and agent and agent.test_printed):
        raise HTTPException(409, "Finish the checklist first: password, rates and a test print")
    s.status = "live"
    db.commit()
    return {"status": s.status}


@router.post("/shops/{shop_id}/suspend")
def suspend(shop_id: uuid.UUID, db: Session = Depends(get_db)):
    s = get_shop(db, shop_id)
    s.status = "suspended"
    db.commit()
    return {"status": s.status}


class AcceptIn(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=200)


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    phone: str = Field(pattern=r"^[6-9]\d{9}$")
    address: str = Field(default="", max_length=500)
    password: str = Field(min_length=8, max_length=200)


@setup_router.post("/register", dependencies=[security.rate_limit("register", 10, 600)])
def register(body: RegisterIn, resp: Response, db: Session = Depends(get_db)):
    if db.scalar(select(User.id).where(User.phone == body.phone)):
        raise HTTPException(409, "An account with this phone number already exists. Please log in.")
    pending_invite = db.scalar(
        select(ShopInvite.id).where(
            ShopInvite.owner_phone == body.phone,
            ShopInvite.used_at.is_(None),
            ShopInvite.revoked_at.is_(None),
            ShopInvite.expires_at > now(),
        )
    )
    if pending_invite:
        raise HTTPException(409, "An active setup link already exists for this phone number.")

    shop = Shop(
        name=body.name.strip(),
        address=body.address.strip() or None,
        slug=secrets.token_hex(5),
        status="live",
        free_prints_limit=10,
        free_prints_used=0,
    )
    db.add(shop)
    db.flush()
    user = User(
        shop_id=shop.id,
        phone=body.phone,
        role="owner",
        password_hash=security.hash_password(body.password),
    )
    db.add(user)
    db.commit()
    security.start_session(resp, user)
    return {"ok": True, "id": str(shop.id), "slug": shop.slug}


@setup_router.post("/accept", dependencies=[security.rate_limit("setup", 15, 600)])
def accept(body: AcceptIn, resp: Response, db: Session = Depends(get_db)):
    inv = db.scalar(select(ShopInvite).where(ShopInvite.token_hash == security.hash_token(body.token)).with_for_update())
    if not inv or inv.used_at or inv.revoked_at:
        raise HTTPException(400, "This setup link is invalid or already used")
    if inv.expires_at <= now():
        raise HTTPException(400, "This setup link has expired")
    # A new link for a shop that already has an owner acts as a password reset.
    user = db.scalar(select(User).where(User.phone == inv.owner_phone))
    if user and (user.role != "owner" or user.shop_id != inv.shop_id):
        raise HTTPException(409, "This phone number is already in use")
    if user:
        user.password_hash = security.hash_password(body.password)
    else:
        user = User(shop_id=inv.shop_id, phone=inv.owner_phone, role="owner", password_hash=security.hash_password(body.password))
        db.add(user)
    inv.used_at = now()
    db.commit()
    security.start_session(resp, user)
    return {"ok": True}
