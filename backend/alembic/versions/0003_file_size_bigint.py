"""change scan file_size to bigint

Revision ID: 0003_file_size_bigint
Revises: 0002_add_guest_session_id
Create Date: 2026-06-17
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_file_size_bigint"
down_revision: Union[str, None] = "0002_add_guest_session_id"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column("scans", "file_size", existing_type=sa.Integer(), type_=sa.BigInteger(), existing_nullable=False)


def downgrade() -> None:
    op.alter_column("scans", "file_size", existing_type=sa.BigInteger(), type_=sa.Integer(), existing_nullable=False)
