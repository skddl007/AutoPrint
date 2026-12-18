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
from ..models import Shop, ShopInvite, User, now
from ..services import orders as svc

router = APIRouter(prefix="/platform", dependencies=[Depends(security.superadmin)])
setup_router = APIRouter(prefix="/setup")


def new_invite(db: Session, shop_id, phone: str) -> str:
    db.execute(update(ShopInvite).where(ShopInvite.shop_id == shop_id, ShopInvite.used_at.is_(None)).values(revoked_at=now()))
    token = security.new_token()
    db.add(ShopInvite(shop_id=shop_id, owner_phone=phone, token_hash=security.hash_token(token),
                      expires_at=now() + timedelta(hours=72)))
    return f"{config.absolute_url('setup.html')}#{token}"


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


@router.get("/shops")
def list_shops(db: Session = Depends(get_db)):
    rows = db.scalars(select(Shop).order_by(Shop.created_at.desc())).all()
    phones = dict(db.execute(select(ShopInvite.shop_id, ShopInvite.owner_phone)).all())
    return [{"id": str(s.id), "name": s.name, "phone": phones.get(s.id, ""), "status": s.status} for s in rows]


@router.get("/shops/{shop_id}")
def shop_detail(shop_id: uuid.UUID, db: Session = Depends(get_db)):
    s = get_shop(db, shop_id)
    agent = svc.active_agent(db, s.id)
    return {"id": str(s.id), "name": s.name, "address": s.address, "status": s.status, "slug": s.slug,
            "url": config.absolute_url(f"s/{s.slug}"),
            "phone": db.scalar(select(ShopInvite.owner_phone).where(ShopInvite.shop_id == s.id).limit(1)),
            "owner_set": db.scalar(select(User.id).where(User.shop_id == s.id, User.role == "owner")) is not None,
            "rates_set": s.rates_set, "payments": svc.payments_connected(db, s.id),
            "agent_online": svc.agent_online(agent), "test_printed": bool(agent and agent.test_printed)}


@router.get("/shops/{shop_id}/qr")
def shop_qr(shop_id: uuid.UUID, format: str = "png", db: Session = Depends(get_db)):
    url = config.absolute_url(f"s/{get_shop(db, shop_id).slug}")
    buf = io.BytesIO()
    if format == "svg":
        qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage).save(buf)
        return Response(buf.getvalue(), media_type="image/svg+xml")
    qrcode.make(url).save(buf)
    return Response(buf.getvalue(), media_type="image/png")


@router.post("/shops/{shop_id}/invite")
def invite(shop_id: uuid.UUID, db: Session = Depends(get_db)):
    s = get_shop(db, shop_id)
    phone = db.scalar(select(ShopInvite.owner_phone).where(ShopInvite.shop_id == s.id).limit(1))
    link = new_invite(db, s.id, phone)
    db.commit()
    return {"setup_link": link}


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
