
"""Configure restricted backend database role.

Revision ID: c73e0a42d915
Revises: b62d9f31c804
"""

from typing import Sequence, Union

from alembic import op


revision: str = "c73e0a42d915"

down_revision: Union[
    str, Sequence[str], None
] = "b62d9f31c804"

branch_labels: Union[
    str, Sequence[str], None
] = None

depends_on: Union[
    str, Sequence[str], None
] = None


BACKEND_ROLE = "fairtender_backend"


STANDARD_TABLES = (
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
    "evaluations",
    "evaluation_results",
    "contracts",
    "deliveries",
    "delivery_inspections",
    "verification_proofs",
    "blockchain_anchors",
    "blockchain_operations",
    "escrow_transactions",
)


APPEND_ONLY_TABLES = (
    "bid_commitments",
    "audit_logs",
)


def upgrade() -> None:
    """Create and configure a restricted backend role."""

    # Create the role without login credentials.
    # Login will be enabled separately.

    op.execute(
        "CREATE ROLE fairtender_backend "
        "NOLOGIN "
        "NOSUPERUSER "
        "NOCREATEDB "
        "NOCREATEROLE "
        "NOINHERIT "
        "NOREPLICATION "
        "NOBYPASSRLS"
    )

    op.execute(
        "GRANT CONNECT ON DATABASE postgres "
        "TO fairtender_backend"
    )

    op.execute(
        "GRANT USAGE ON SCHEMA public "
        "TO fairtender_backend"
    )

    # Standard application tables.

    for table_name in STANDARD_TABLES:

        qualified_table = f'public."{table_name}"'

        op.execute(
            f"GRANT SELECT, INSERT, UPDATE "
            f"ON TABLE {qualified_table} "
            f"TO {BACKEND_ROLE}"
        )

        op.execute(
            f"CREATE POLICY fairtender_backend_select "
            f"ON {qualified_table} "
            f"FOR SELECT TO {BACKEND_ROLE} "
            "USING (true)"
        )

        op.execute(
            f"CREATE POLICY fairtender_backend_insert "
            f"ON {qualified_table} "
            f"FOR INSERT TO {BACKEND_ROLE} "
            "WITH CHECK (true)"
        )

        op.execute(
            f"CREATE POLICY fairtender_backend_update "
            f"ON {qualified_table} "
            f"FOR UPDATE TO {BACKEND_ROLE} "
            "USING (true) WITH CHECK (true)"
        )

    # Audit logs and bid commitments.
    # Reading and insertion only.

    for table_name in APPEND_ONLY_TABLES:

        qualified_table = f'public."{table_name}"'

        op.execute(
            f"GRANT SELECT, INSERT "
            f"ON TABLE {qualified_table} "
            f"TO {BACKEND_ROLE}"
        )

        op.execute(
            f"CREATE POLICY fairtender_backend_select "
            f"ON {qualified_table} "
            f"FOR SELECT TO {BACKEND_ROLE} "
            "USING (true)"
        )

        op.execute(
            f"CREATE POLICY fairtender_backend_insert "
            f"ON {qualified_table} "
            f"FOR INSERT TO {BACKEND_ROLE} "
            "WITH CHECK (true)"
        )

    # The runtime role must not manage migrations.

    op.execute(
        "REVOKE ALL PRIVILEGES "
        "ON TABLE public.alembic_version "
        "FROM fairtender_backend"
    )


def downgrade() -> None:
    """Prevent accidental permission changes."""

    raise RuntimeError(
        "Automatic role downgrade is disabled. "
        "An explicitly reviewed migration is required."
    )
