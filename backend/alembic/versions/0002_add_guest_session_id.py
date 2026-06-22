"""add guest session ownership to scans

Revision ID: 0002_add_guest_session_id
Revises: 0001_initial_schema
Create Date: 2026-06-04
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_add_guest_session_id"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("scans", sa.Column("guest_session_id", sa.String(length=64), nullable=True))
    op.create_index(op.f("ix_scans_guest_session_id"), "scans", ["guest_session_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_scans_guest_session_id"), table_name="scans")
    op.drop_column("scans", "guest_session_id")
