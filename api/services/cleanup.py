"""Deletes due files and flags stuck jobs. Runs every CLEANUP_EVERY_SEC inside the app."""
import asyncio
import logging
from datetime import timedelta

from sqlalchemy import select

from .. import config
from ..db import SessionLocal
from ..models import Order, now
from .orders import move
from .storage import store

log = logging.getLogger("cleanup")


def run_once():
    with SessionLocal() as db:
        stuck = db.scalars(select(Order).where(
            Order.status == "PRINTING",
            Order.claimed_at < now() - timedelta(minutes=config.STUCK_PRINT_MIN)).with_for_update(skip_locked=True)).all()
        for o in stuck:
            move(o, "NEEDS_REVIEW")
        db.commit()

        due = db.scalars(select(Order).where(
            Order.file_key.is_not(None), Order.file_delete_at <= now(), Order.status != "PRINTING"
        ).with_for_update(skip_locked=True)).all()
        for o in due:
            try:
                store.delete(o.file_key)
            except Exception:
                log.exception("delete failed for order %s, will retry", o.id)
                continue
            o.file_key, o.file_delete_at = None, None
            if o.status == "PENDING_PAYMENT":
                o.status = "EXPIRED"
            elif o.status in ("QUEUED", "NEEDS_APPROVAL"):
                o.status = "NEEDS_REVIEW" if o.paid else "EXPIRED"
        db.commit()
    store.sweep()


async def loop():
    while True:
        try:
            await asyncio.to_thread(run_once)
        except Exception:
            log.exception("cleanup run failed")
        await asyncio.sleep(config.CLEANUP_EVERY_SEC)
