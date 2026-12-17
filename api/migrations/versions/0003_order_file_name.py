"""add order file_name"""
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS file_name VARCHAR")


def downgrade():
    op.execute("ALTER TABLE orders DROP COLUMN IF EXISTS file_name")
