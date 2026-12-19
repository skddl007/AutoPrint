"""Order state changes and shop availability. Every transition goes through here."""
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..models import Agent, Order, ShopPaymentAccount, now
from . import payments
from . import subscriptions as sub_svc


def move(order: Order, status: str):
    order.status = status
    if order.file_key:
        order.file_delete_at = now() + timedelta(minutes=config.FILE_TTL_MIN)


def after_payment(db: Session, order: Order, max_pages: int):
    """Decide where a freshly paid order goes and consume 1 free trial print if on trial."""
    order.paid = True
    sub_svc.consume_trial_if_needed(db, order)
    if not order.file_key or (order.file_delete_at and order.file_delete_at <= now()):
        order.status = "NEEDS_REVIEW"  # paid after the file expired: owner refunds
    elif order.pages * order.copies > max_pages:
        move(order, "NEEDS_APPROVAL")
    else:
        move(order, "QUEUED")


def active_agent(db: Session, shop_id):
    return db.scalar(select(Agent).where(Agent.shop_id == shop_id, Agent.revoked_at.is_(None)))


def agent_online(agent) -> bool:
    return bool(agent and agent.last_seen_at and agent.printers
                and now() - agent.last_seen_at < timedelta(seconds=config.AGENT_OFFLINE_SEC))


def payments_connected(db: Session, shop_id) -> bool:
    return payments.is_real_account(db.get(ShopPaymentAccount, shop_id))


def accepting(db: Session, shop) -> bool:
    return shop.status == "live" and sub_svc.can_accept_prints(shop)
