import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, LargeBinary, String, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def now():
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    type_annotation_map = {datetime: DateTime(timezone=True), str: String}


def pk():
    return mapped_column(primary_key=True, default=uuid.uuid4)


class Shop(Base):
    __tablename__ = "shops"
    __table_args__ = (
        CheckConstraint("status IN ('onboarding','live','suspended')"),
        CheckConstraint("bw_rate >= 0"), CheckConstraint("color_rate >= 0"),
        CheckConstraint("free_prints_limit >= 0"), CheckConstraint("free_prints_used >= 0"),
    )
    id: Mapped[uuid.UUID] = pk()
    slug: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    address: Mapped[str | None]
    status: Mapped[str] = mapped_column(default="onboarding")
    bw_rate: Mapped[int] = mapped_column(default=200)
    color_rate: Mapped[int] = mapped_column(default=1000)
    auto_print_max_pages: Mapped[int] = mapped_column(default=50)
    rates_set: Mapped[bool] = mapped_column(default=False)
    free_prints_limit: Mapped[int] = mapped_column(default=10)
    free_prints_used: Mapped[int] = mapped_column(default=0)
    subscription_plan: Mapped[str | None]
    subscription_expires_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(default=now)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint("role IN ('owner','staff','superadmin')"),)
    id: Mapped[uuid.UUID] = pk()
    shop_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("shops.id"))
    phone: Mapped[str] = mapped_column(unique=True)
    password_hash: Mapped[str]
    role: Mapped[str]


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint("mode IN ('bw','color')"),
        CheckConstraint("copies BETWEEN 1 AND 100"), CheckConstraint("pages > 0"),
        Index("ix_orders_shop_status", "shop_id", "status", "created_at"),
        Index("ix_orders_delete", "file_delete_at", postgresql_where=text("file_key IS NOT NULL")),
    )
    id: Mapped[uuid.UUID] = pk()
    shop_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("shops.id"))
    status: Mapped[str]
    mode: Mapped[str]
    copies: Mapped[int]
    pages: Mapped[int]
    rate: Mapped[int]
    amount: Mapped[int]
    file_name: Mapped[str | None]
    file_key: Mapped[str | None]
    file_delete_at: Mapped[datetime | None]
    tracking_token_hash: Mapped[str] = mapped_column(unique=True)
    payment_provider: Mapped[str | None]
    rzp_order_id: Mapped[str | None] = mapped_column(unique=True)
    cf_order_id: Mapped[str | None] = mapped_column(unique=True)
    cf_payment_session_id: Mapped[str | None]
    paid: Mapped[bool] = mapped_column(default=False)
    trial_counted: Mapped[bool] = mapped_column(default=False)
    claimed_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(default=now)


class Payment(Base):
    __tablename__ = "payments"
    id: Mapped[uuid.UUID] = pk()
    order_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("orders.id"))
    provider: Mapped[str] = mapped_column(default="razorpay")
    rzp_payment_id: Mapped[str | None] = mapped_column(unique=True)
    provider_payment_id: Mapped[str | None] = mapped_column(unique=True)
    amount: Mapped[int]
    status: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(default=now)


class Agent(Base):
    __tablename__ = "agents"
    __table_args__ = (
        Index("uq_agents_one_active", "shop_id", unique=True, postgresql_where=text("revoked_at IS NULL")),
    )
    id: Mapped[uuid.UUID] = pk()
    shop_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("shops.id"))
    token_hash: Mapped[str] = mapped_column(unique=True)
    printers: Mapped[dict] = mapped_column(JSONB, default=dict)
    test_printed: Mapped[bool] = mapped_column(default=False)
    last_seen_at: Mapped[datetime | None]
    revoked_at: Mapped[datetime | None]


class PairingCode(Base):
    __tablename__ = "pairing_codes"
    id: Mapped[uuid.UUID] = pk()
    shop_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("shops.id"))
    code_hash: Mapped[str] = mapped_column(index=True)
    expires_at: Mapped[datetime]
    used_at: Mapped[datetime | None]
    revoked_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(default=now)


class ShopInvite(Base):
    __tablename__ = "shop_invites"
    id: Mapped[uuid.UUID] = pk()
    shop_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("shops.id"))
    owner_phone: Mapped[str]
    token_hash: Mapped[str] = mapped_column(unique=True)
    expires_at: Mapped[datetime]
    used_at: Mapped[datetime | None]
    revoked_at: Mapped[datetime | None]


class ShopPaymentAccount(Base):
    __tablename__ = "shop_payment_accounts"
    shop_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("shops.id"), primary_key=True)
    provider: Mapped[str] = mapped_column(default="razorpay")
    rzp_account_id: Mapped[str | None] = mapped_column(unique=True)
    access_token_enc: Mapped[str | None]
    refresh_token_enc: Mapped[str | None]
    public_token: Mapped[str | None]
    token_expires_at: Mapped[datetime | None]
    status: Mapped[str] = mapped_column(default="not_connected")
    connected_at: Mapped[datetime | None] = mapped_column(default=now)
    cf_status: Mapped[str | None]
    cf_mode: Mapped[str | None]
    cf_vendor_id: Mapped[str | None]
    cf_merchant_id: Mapped[str | None]
    cf_client_id_enc: Mapped[str | None]
    cf_client_secret_enc: Mapped[str | None]
    cf_access_token_enc: Mapped[str | None]
    cf_refresh_token_enc: Mapped[str | None]
    cf_token_expires_at: Mapped[datetime | None]
    cf_payout_summary: Mapped[str | None]
    cf_connected_at: Mapped[datetime | None]


class ShopSubscription(Base):
    __tablename__ = "shop_subscriptions"
    __table_args__ = (
        CheckConstraint("plan_id IN ('monthly','six_month','yearly')"),
        CheckConstraint("status IN ('pending','active','failed')"),
        Index("ix_shop_subscriptions_shop_created", "shop_id", "created_at"),
    )
    id: Mapped[uuid.UUID] = pk()
    shop_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("shops.id"))
    plan_id: Mapped[str]
    amount: Mapped[int]
    promo_code: Mapped[str | None]
    status: Mapped[str] = mapped_column(default="pending")
    provider: Mapped[str] = mapped_column(default="razorpay")
    rzp_order_id: Mapped[str | None] = mapped_column(unique=True)
    rzp_payment_id: Mapped[str | None] = mapped_column(unique=True)
    cf_order_id: Mapped[str | None] = mapped_column(unique=True)
    cf_payment_id: Mapped[str | None] = mapped_column(unique=True)
    cf_payment_session_id: Mapped[str | None]
    starts_at: Mapped[datetime | None]
    ends_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(default=now)


class StoredFile(Base):
    __tablename__ = "stored_files"
    key: Mapped[str] = mapped_column(primary_key=True)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(default=now)


