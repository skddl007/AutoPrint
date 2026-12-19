"""add promo_code column to shop_subscriptions"""
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("ALTER TABLE shop_subscriptions ADD COLUMN IF NOT EXISTS promo_code VARCHAR")


def downgrade():
    op.execute("ALTER TABLE shop_subscriptions DROP COLUMN IF EXISTS promo_code")
