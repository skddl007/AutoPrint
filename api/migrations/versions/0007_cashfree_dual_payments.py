"""add dual Cashfree + Razorpay payment columns"""
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(
        """
        ALTER TABLE orders
            ADD COLUMN IF NOT EXISTS payment_provider VARCHAR,
            ADD COLUMN IF NOT EXISTS cf_order_id VARCHAR UNIQUE,
            ADD COLUMN IF NOT EXISTS cf_payment_session_id VARCHAR
        """
    )
    op.execute(
        """
        ALTER TABLE payments
            ADD COLUMN IF NOT EXISTS provider VARCHAR NOT NULL DEFAULT 'razorpay',
            ADD COLUMN IF NOT EXISTS provider_payment_id VARCHAR UNIQUE
        """
    )
    op.execute(
        """
        ALTER TABLE payments
            ALTER COLUMN rzp_payment_id DROP NOT NULL
        """
    )
    op.execute(
        """
        UPDATE payments
           SET provider_payment_id = rzp_payment_id
         WHERE provider_payment_id IS NULL AND rzp_payment_id IS NOT NULL
        """
    )
    op.execute(
        """
        ALTER TABLE shop_payment_accounts
            ADD COLUMN IF NOT EXISTS provider VARCHAR NOT NULL DEFAULT 'razorpay',
            ADD COLUMN IF NOT EXISTS cf_status VARCHAR,
            ADD COLUMN IF NOT EXISTS cf_mode VARCHAR,
            ADD COLUMN IF NOT EXISTS cf_vendor_id VARCHAR,
            ADD COLUMN IF NOT EXISTS cf_merchant_id VARCHAR,
            ADD COLUMN IF NOT EXISTS cf_client_id_enc VARCHAR,
            ADD COLUMN IF NOT EXISTS cf_client_secret_enc VARCHAR,
            ADD COLUMN IF NOT EXISTS cf_access_token_enc VARCHAR,
            ADD COLUMN IF NOT EXISTS cf_refresh_token_enc VARCHAR,
            ADD COLUMN IF NOT EXISTS cf_token_expires_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS cf_payout_summary VARCHAR,
            ADD COLUMN IF NOT EXISTS cf_connected_at TIMESTAMPTZ
        """
    )
    op.execute(
        """
        ALTER TABLE shop_payment_accounts
            ALTER COLUMN rzp_account_id DROP NOT NULL,
            ALTER COLUMN access_token_enc DROP NOT NULL,
            ALTER COLUMN refresh_token_enc DROP NOT NULL,
            ALTER COLUMN public_token DROP NOT NULL,
            ALTER COLUMN token_expires_at DROP NOT NULL,
            ALTER COLUMN connected_at DROP NOT NULL
        """
    )
    op.execute(
        """
        ALTER TABLE shop_subscriptions
            ADD COLUMN IF NOT EXISTS provider VARCHAR NOT NULL DEFAULT 'razorpay',
            ADD COLUMN IF NOT EXISTS cf_order_id VARCHAR UNIQUE,
            ADD COLUMN IF NOT EXISTS cf_payment_id VARCHAR UNIQUE,
            ADD COLUMN IF NOT EXISTS cf_payment_session_id VARCHAR
        """
    )


def downgrade():
    op.execute(
        """
        ALTER TABLE shop_subscriptions
            DROP COLUMN IF EXISTS cf_payment_session_id,
            DROP COLUMN IF EXISTS cf_payment_id,
            DROP COLUMN IF EXISTS cf_order_id,
            DROP COLUMN IF EXISTS provider
        """
    )
    op.execute(
        """
        ALTER TABLE shop_payment_accounts
            DROP COLUMN IF EXISTS cf_connected_at,
            DROP COLUMN IF EXISTS cf_payout_summary,
            DROP COLUMN IF EXISTS cf_token_expires_at,
            DROP COLUMN IF EXISTS cf_refresh_token_enc,
            DROP COLUMN IF EXISTS cf_access_token_enc,
            DROP COLUMN IF EXISTS cf_client_secret_enc,
            DROP COLUMN IF EXISTS cf_client_id_enc,
            DROP COLUMN IF EXISTS cf_merchant_id,
            DROP COLUMN IF EXISTS cf_vendor_id,
            DROP COLUMN IF EXISTS cf_mode,
            DROP COLUMN IF EXISTS cf_status,
            DROP COLUMN IF EXISTS provider
        """
    )
    op.execute(
        """
        ALTER TABLE payments
            DROP COLUMN IF EXISTS provider_payment_id,
            DROP COLUMN IF EXISTS provider
        """
    )
    op.execute(
        """
        ALTER TABLE orders
            DROP COLUMN IF EXISTS cf_payment_session_id,
            DROP COLUMN IF EXISTS cf_order_id,
            DROP COLUMN IF EXISTS payment_provider
        """
    )
