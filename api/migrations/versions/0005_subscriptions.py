"""add shop free trial prints, subscription fields, and shop_subscriptions table"""
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(
        """
        ALTER TABLE shops
            ADD COLUMN IF NOT EXISTS free_prints_limit INTEGER NOT NULL DEFAULT 10,
            ADD COLUMN IF NOT EXISTS free_prints_used INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS subscription_plan VARCHAR,
            ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMPTZ
        """
    )
    op.execute(
        """
        ALTER TABLE orders
            ADD COLUMN IF NOT EXISTS trial_counted BOOLEAN NOT NULL DEFAULT false
        """
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS shop_subscriptions (
            id UUID PRIMARY KEY,
            shop_id UUID NOT NULL REFERENCES shops(id),
            plan_id VARCHAR NOT NULL CHECK (plan_id IN ('monthly','six_month','yearly')),
            amount INTEGER NOT NULL,
            status VARCHAR NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','failed')),
            rzp_order_id VARCHAR UNIQUE,
            rzp_payment_id VARCHAR UNIQUE,
            starts_at TIMESTAMPTZ,
            ends_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
        """
    )
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_shop_subscriptions_shop_created
            ON shop_subscriptions (shop_id, created_at)
        """
    )


def downgrade():
    op.execute("DROP INDEX IF EXISTS ix_shop_subscriptions_shop_created")
    op.execute("DROP TABLE IF EXISTS shop_subscriptions")
    op.execute("ALTER TABLE orders DROP COLUMN IF EXISTS trial_counted")
    op.execute(
        """
        ALTER TABLE shops
            DROP COLUMN IF EXISTS subscription_expires_at,
            DROP COLUMN IF EXISTS subscription_plan,
            DROP COLUMN IF EXISTS free_prints_used,
            DROP COLUMN IF EXISTS free_prints_limit
        """
    )
