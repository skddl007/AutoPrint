"""remove subscriptions and referrals"""
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("DROP TABLE IF EXISTS referrals")
    op.execute("DROP TABLE IF EXISTS subscriptions")
    op.execute("ALTER TABLE shops DROP COLUMN IF EXISTS referred_by")
    op.execute("ALTER TABLE shops DROP COLUMN IF EXISTS referral_code")


def downgrade():
    raise NotImplementedError("This migration can't be undone")
