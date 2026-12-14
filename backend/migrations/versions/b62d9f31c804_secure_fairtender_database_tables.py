
"""Secure FairTender database tables.

Revision ID: b62d9f31c804
Revises: a3583ee415bb
"""

from typing import Sequence, Union

from alembic import op


revision: str = "b62d9f31c804"

down_revision: Union[
    str, Sequence[str], None
] = "a3583ee415bb"

branch_labels: Union[
    str, Sequence[str], None
] = None

depends_on: Union[
    str, Sequence[str], None
] = None


APPLICATION_TABLES = (
    "organizations",
    "profiles",
    "organization_members",
    "supplier_credentials",
    "wallet_addresses",
    "tenders",
    "tender_items",
    "tender_criteria",
    "quotations",
    "quotation_items",
    "quotation_documents",
    "ai_extractions",
    "bid_commitments",
    "evaluations",
    "evaluation_results",
    "contracts",
    "deliveries",
    "delivery_inspections",
    "verification_proofs",
    "blockchain_anchors",
    "blockchain_operations",
    "escrow_transactions",
    "audit_logs",
)


def upgrade() -> None:
    """Enable default-deny database protection."""

    protected_tables = (
        *APPLICATION_TABLES,
        "alembic_version",
    )

    for table_name in protected_tables:

        qualified_table = f'public."{table_name}"'

        op.execute(
            f"ALTER TABLE {qualified_table} "
            "ENABLE ROW LEVEL SECURITY"
        )

        op.execute(
            f"REVOKE ALL PRIVILEGES ON TABLE "
            f"{qualified_table} "
            "FROM PUBLIC, anon, authenticated, service_role"
        )


def downgrade() -> None:
    """Prevent accidental removal of security protections."""

    raise RuntimeError(
        "Automatic security downgrade is disabled. "
        "An explicitly reviewed migration is required."
    )
