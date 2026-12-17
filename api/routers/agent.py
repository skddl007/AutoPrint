"""Endpoints called by the Windows print agent."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Agent, Order, PairingCode, Shop, now
from ..security import current_agent, hash_token, new_token, rate_limit
from ..services import orders as svc
from ..services.storage import store

router = APIRouter(prefix="/agent")


class PairIn(BaseModel):
    code: str


@router.post("/pair", dependencies=[rate_limit("pair", 10, 600)])
def pair(body: PairIn, db: Session = Depends(get_db)):
    row = db.scalar(select(PairingCode).where(
        PairingCode.code_hash == hash_token(body.code.replace(" ", "")), PairingCode.used_at.is_(None),
        PairingCode.revoked_at.is_(None), PairingCode.expires_at > now()).with_for_update())
    if not row:
        raise HTTPException(400, "Code is wrong or expired. Generate a new one in the dashboard")
    row.used_at = now()
    # one active agent per shop: pairing a new PC revokes the old one
    db.execute(update(Agent).where(Agent.shop_id == row.shop_id, Agent.revoked_at.is_(None)).values(revoked_at=now()))
    token = new_token()
    db.add(Agent(shop_id=row.shop_id, token_hash=hash_token(token), printers={}))
    db.commit()
    return {"token": token, "shop_name": db.get(Shop, row.shop_id).name}


class HeartbeatIn(BaseModel):
    printers: dict[str, str] = {}
    test_printed: bool = False


@router.post("/heartbeat")
def heartbeat(body: HeartbeatIn, agent: Agent = Depends(current_agent), db: Session = Depends(get_db)):
    agent.printers = {k: v[:200] for k, v in body.printers.items() if k in ("bw", "color") and v}
    agent.test_printed = agent.test_printed or body.test_printed
    db.commit()
    return {"ok": True}


@router.post("/jobs/claim")
def claim(agent: Agent = Depends(current_agent), db: Session = Depends(get_db)):
    order = db.scalar(select(Order).where(
        Order.shop_id == agent.shop_id, Order.status == "QUEUED",
        Order.file_key.is_not(None), Order.file_delete_at > now()
    ).order_by(Order.created_at).limit(1).with_for_update(skip_locked=True))
    if not order:
        return Response(status_code=204)
    svc.move(order, "PRINTING")
    order.claimed_at = now()
    db.commit()
    return {"id": str(order.id), "copies": order.copies, "mode": order.mode}


def claimed(db, agent, job_id) -> Order:
    o = db.scalar(select(Order).where(Order.id == job_id, Order.shop_id == agent.shop_id).with_for_update())
    if not o:
        raise HTTPException(404, "Job not found")
    return o


@router.get("/jobs/{job_id}/file")
def job_file(job_id: uuid.UUID, agent: Agent = Depends(current_agent), db: Session = Depends(get_db)):
    o = claimed(db, agent, job_id)
    if o.status != "PRINTING" or not o.file_key:
        raise HTTPException(409, "Job is not claimed for printing")
    return Response(store.get(o.file_key), media_type="application/pdf", headers={"Cache-Control": "no-store"})


class StatusIn(BaseModel):
    status: str


@router.post("/jobs/{job_id}/status")
def job_status(job_id: uuid.UUID, body: StatusIn, agent: Agent = Depends(current_agent), db: Session = Depends(get_db)):
    if body.status not in ("SENT_TO_PRINTER", "NEEDS_REVIEW"):
        raise HTTPException(400, "Invalid status")
    o = claimed(db, agent, job_id)
    if o.status == body.status:
        return {"ok": True}  # a retry of a report we already saved
    if o.status != "PRINTING":
        raise HTTPException(409, f"Job is already {o.status}")
    svc.move(o, body.status)
    db.commit()
    return {"ok": True}
