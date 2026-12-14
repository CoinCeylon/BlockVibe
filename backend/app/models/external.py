
from sqlalchemy import Column, Table, Uuid

from app.core.database import Base


# Reference the existing Supabase Auth table.
# This table is managed by Supabase, not FairTender.

auth_users = Table(
    "users",
    Base.metadata,
    Column("id", Uuid(as_uuid=True), primary_key=True),
    schema="auth",
    info={"external": True},
)
