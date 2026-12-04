
"""Rollback-only PostgreSQL publication integration test."""

from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.database import engine
from app.core.authorization import OrganizationContext
from app.core.commitments import verify_commitment

from app.models import (
    Tender,
    Organization,
    OrganizationMember,
    Profile,
    BlockchainAnchor,
    BlockchainOperation,
    AuditLog,
)

from app.schemas.tender import (
    TenderCreateRequest,
    TenderUpdateRequest,
)

from app.services.tender_service import (
    create_draft_tender,
    update_draft_tender,
)

from app.services.publication_service import (
    get_publication_status,
)

from app.services.publication_prepare import (
    prepare_rule_anchor,
)

from app.services.publication_execution import (
    claim_rule_anchor,
)

from app.services.publication_finalize import (
    finalize_tender_publication,
)


REFERENCE_TENDER_ID = UUID(
    "88690db3-29af-46a0-a518-478c3241b44e"
)


def synthetic_payload(db, tender):

    # TEST ONLY. Never use this builder for actual publication.

    return {
        "tender_id": str(tender.id),
        "synthetic_only": True,
        "rule_version": tender.rule_version,
        "budget_minor": tender.budget_minor,
    }


def expect_conflict(function):

    try:

        function()

    except HTTPException as exc:

        assert exc.status_code == 409

    else:

        raise AssertionError(
            "Expected HTTP 409 conflict."
        )


def run_tests():

    passed = 0
    test_tender_id = None

    def verify(label, condition):

        nonlocal passed

        assert condition, label

        passed += 1

        print(f"[PASS {passed:02d}] {label}")

    print("=" * 60)
    print("ROLLBACK-ONLY PUBLICATION DATABASE TEST")
    print("=" * 60)

    with engine.connect() as connection:

        outer_transaction = connection.begin()

        try:

            database_role = connection.execute(
                text("SELECT current_user")
            ).scalar_one()

            verify(
                "Restricted backend database role",
                database_role == "fairtender_backend",
            )

            with Session(
                bind=connection,
                autoflush=False,
                join_transaction_mode="create_savepoint",
            ) as db:

                # Obtain an existing synthetic buyer identity.
                # The reference tender is read only.

                reference = db.get(
                    Tender,
                    REFERENCE_TENDER_ID,
                )

                assert reference is not None
                assert reference.created_by is not None

                organization = db.get(
                    Organization,
                    reference.buyer_organization_id,
                )

                profile = db.get(
                    Profile,
                    reference.created_by,
                )

                membership = db.execute(
                    select(OrganizationMember)
                    .where(
                        OrganizationMember.organization_id
                        == reference.buyer_organization_id,

                        OrganizationMember.profile_id
                        == reference.created_by,
                    )
                ).scalar_one_or_none()

                assert organization is not None
                assert profile is not None
                assert membership is not None

                verify(
                    "Verified synthetic buyer context",
                    (
                        organization.name
                        == "FairTender Demo University"

                        and organization.organization_type
                        == "buyer"

                        and organization.is_active

                        and profile.is_active

                        and membership.is_active

                        and membership.role == "buyer"
                    ),
                )

                context = OrganizationContext(
                    user_id=profile.id,

                    organization_id=organization.id,

                    organization_name=organization.name,

                    organization_type="buyer",

                    role="buyer",
                )

                # Create a new temporary tender.

                request = TenderCreateRequest(
                    title="Synthetic publication database test",

                    description=(
                        "Rollback-only integration fixture."
                    ),

                    category="IT Equipment",

                    budget_minor=500000,

                    submission_deadline=(
                        datetime.now(timezone.utc)
                        + timedelta(days=2)
                    ),

                    items=[
                        {
                            "product_name": "Test Keyboard",
                            "quantity": 1,
                        }
                    ],
                )

                draft = create_draft_tender(
                    db,
                    context,
                    request,
                )

                test_tender_id = draft.id

                verify(
                    "Temporary draft created",
                    (
                        draft.status == "draft"

                        and draft.id != REFERENCE_TENDER_ID

                        and outer_transaction.is_active
                    ),
                )

                initial_status = get_publication_status(
                    db,
                    context,
                    test_tender_id,
                )

                verify(
                    "Initial publication state",
                    initial_status.publication_state
                    == "NOT_STARTED",
                )

                # Prepare the commitment.

                prepared = prepare_rule_anchor(
                    db,
                    context,
                    test_tender_id,
                    draft.rule_version,
                    build_rule_payload=synthetic_payload,
                )

                verify(
                    "Preparation retained outer transaction",
                    outer_transaction.is_active,
                )

                tender = db.get(
                    Tender,
                    test_tender_id,
                )

                anchor = db.get(
                    BlockchainAnchor,
                    prepared.anchor_id,
                )

                operation = db.get(
                    BlockchainOperation,
                    prepared.operation_id,
                )

                verify(
                    "Matching pending records stored",
                    (
                        tender.status == "draft"

                        and tender.rule_commitment
                        == prepared.commitment

                        and anchor.commitment
                        == prepared.commitment

                        and anchor.status == "pending"

                        and operation.state == "PENDING"

                        and operation.anchor_id == anchor.id
                    ),
                )

                verify(
                    "Stored commitment integrity",
                    verify_commitment(
                        "rule",
                        anchor.payload,
                        anchor.private_salt,
                        anchor.commitment,
                    ),
                )

                status = get_publication_status(
                    db,
                    context,
                    test_tender_id,
                )

                verify(
                    "Pending publication status",
                    status.publication_state == "PENDING",
                )

                # Duplicate preparation must be rejected.

                expect_conflict(
                    lambda: prepare_rule_anchor(
                        db,
                        context,
                        test_tender_id,
                        draft.rule_version,
                        build_rule_payload=synthetic_payload,
                    )
                )

                verify(
                    "Duplicate preparation rejected",
                    outer_transaction.is_active,
                )

                # Committed rules must not be editable.

                expect_conflict(
                    lambda: update_draft_tender(
                        db,
                        context,
                        test_tender_id,
                        TenderUpdateRequest(
                            expected_rule_version=(
                                draft.rule_version
                            ),
                            title="Unauthorized rule change",
                        ),
                    )
                )

                verify(
                    "Committed tender editing rejected",
                    outer_transaction.is_active,
                )

                # Claim the prepared blockchain operation.

                claim = claim_rule_anchor(
                    db,
                    context,
                    test_tender_id,
                    prepared.operation_id,
                )

                operation = db.get(
                    BlockchainOperation,
                    prepared.operation_id,
                )

                verify(
                    "Execution intent persisted",
                    (
                        claim.attempt_count == 1

                        and operation.attempt_count == 1

                        and operation.state
                        == "RECONCILIATION_REQUIRED"

                        and operation.last_attempt_at
                        is not None
                    ),
                )

                expect_conflict(
                    lambda: claim_rule_anchor(
                        db,
                        context,
                        test_tender_id,
                        prepared.operation_id,
                    )
                )

                verify(
                    "Duplicate execution rejected",
                    outer_transaction.is_active,
                )

                # No confirmed anchor exists.
                # Publication must therefore fail.

                expect_conflict(
                    lambda: finalize_tender_publication(
                        db,
                        context,
                        test_tender_id,
                        draft.rule_version,
                        build_rule_payload=synthetic_payload,
                    )
                )

                verify(
                    "Publication without confirmation rejected",
                    outer_transaction.is_active,
                )

                status = get_publication_status(
                    db,
                    context,
                    test_tender_id,
                )

                verify(
                    "Tender remains unpublished",
                    (
                        status.tender_status == "draft"

                        and status.published_at is None

                        and status.cardano_tx_id is None

                        and status.confirmations == 0

                        and status.publication_state
                        == "RECONCILIATION_REQUIRED"
                    ),
                )

                audit_events = db.execute(
                    select(AuditLog.event_type)
                    .where(
                        AuditLog.tender_id == test_tender_id
                    )
                ).scalars().all()

                verify(
                    "Preparation and execution audit records",
                    (
                        "TENDER_DRAFT_CREATED"
                        in audit_events

                        and "TENDER_RULE_ANCHOR_PREPARED"
                        in audit_events

                        and
                        "TENDER_RULE_ANCHOR_EXECUTION_CLAIMED"
                        in audit_events

                        and "TENDER_PUBLISHED"
                        not in audit_events
                    ),
                )

        finally:

            if outer_transaction.is_active:

                outer_transaction.rollback()

                print()
                print("Outer database transaction rolled back.")

            else:

                raise RuntimeError(
                    "Unexpected outer transaction state."
                )

    # Verify that no temporary records remain.

    with Session(engine) as db:

        remaining_tender = db.get(
            Tender,
            test_tender_id,
        )

        remaining_anchor = db.execute(
            select(BlockchainAnchor.id)
            .where(
                BlockchainAnchor.tender_id
                == test_tender_id
            )
        ).first()

        remaining_operation = db.execute(
            select(BlockchainOperation.id)
            .where(
                BlockchainOperation.tender_id
                == test_tender_id
            )
        ).first()

        remaining_audit = db.execute(
            select(AuditLog.id)
            .where(
                AuditLog.tender_id == test_tender_id
            )
        ).first()

        verify(
            "Temporary records removed by rollback",
            (
                remaining_tender is None

                and remaining_anchor is None

                and remaining_operation is None

                and remaining_audit is None
            ),
        )

    assert passed == 16

    print()
    print("=" * 60)
    print("PUBLICATION DATABASE TEST SUMMARY")
    print("=" * 60)

    print("Tests passed:", passed)
    print("Tests failed: 0")
    print("Blockchain transactions: 0")
    print("Temporary records retained: 0")

    print(
        "All rollback-only publication database checks passed."
    )


if __name__ == "__main__":

    run_tests()
