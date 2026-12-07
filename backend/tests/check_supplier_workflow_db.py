"""Rollback-only supplier workflow PostgreSQL integration test."""

import copy
import hashlib
import tempfile

from contextlib import ExitStack
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.database import engine
from app.core.authorization import OrganizationContext

from app.models import (
    Organization,
    OrganizationMember,
    Profile,
    Tender,
    TenderItem,
    Quotation,
    QuotationItem,
    QuotationDocument,
    AIExtraction,
    AuditLog,
    BlockchainAnchor,
    BidCommitment,
)

from app.schemas.tender import TenderCreateRequest
from app.schemas.quotation import QuotationCreateRequest
from app.schemas.quotation_edit import QuotationEditRequest
from app.schemas.ai_extraction import AIExtractionResponse

from app.schemas.quotation_confirmation import (
    QuotationConfirmRequest,
)

from app.services.tender_service import create_draft_tender

from app.services.quotation_service import (
    create_draft_quotation,
    get_quotation,
)

from app.services.document_storage import PrivatePDFStorage

from app.services.document_service import (
    upload_quotation_document,
    list_quotation_documents,
)

from app.services.extraction_service import (
    prepare_extraction,
    finish_extraction,
    list_document_extractions,
)

from app.services.quotation_edit import (
    update_draft_quotation,
)

from app.services.quotation_confirmation import (
    confirm_quotation,
)


def get_demo_context(db, organization_name, role):

    rows = db.execute(
        select(
            Organization,
            OrganizationMember,
            Profile,
        )
        .join(
            OrganizationMember,
            OrganizationMember.organization_id
            == Organization.id,
        )
        .join(
            Profile,
            Profile.id == OrganizationMember.profile_id,
        )
        .where(
            Organization.name == organization_name,
            Organization.organization_type == role,
            Organization.is_active.is_(True),
            OrganizationMember.role == role,
            OrganizationMember.is_active.is_(True),
            Profile.is_active.is_(True),
        )
    ).all()

    assert len(rows) == 1, (
        "Expected exactly one active synthetic "
        f"{role} identity in {organization_name}."
    )

    organization, membership, profile = rows[0]

    return OrganizationContext(
        user_id=profile.id,
        organization_id=organization.id,
        organization_name=organization.name,
        organization_type=role,
        role=role,
    )


def expect_http_error(status, function):

    try:

        function()

    except HTTPException as exc:

        assert exc.status_code == status, (
            f"Expected {status}, received "
            f"{exc.status_code}: {exc.detail}"
        )

    else:

        raise AssertionError(
            f"Expected HTTP {status}."
        )


def run_tests():

    passed = 0

    def verify(label, condition):

        nonlocal passed

        assert condition, label

        passed += 1

        print(f"[PASS {passed:02d}] {label}")

    print("=" * 70)
    print("ROLLBACK-ONLY SUPPLIER WORKFLOW DATABASE TEST")
    print("=" * 70)

    test_tender_id = None
    test_quotation_id = None
    test_document_id = None
    test_extraction_id = None

    pdf_bytes = (
        b"%PDF-1.7\n"
        b"Synthetic storage-only test fixture\n"
        b"%%EOF\n"
    )

    today = datetime.now(
        ZoneInfo("Asia/Colombo")
    ).date()

    with tempfile.TemporaryDirectory() as directory:

        root = Path(directory).resolve()

        storage = PrivatePDFStorage(root)

        with engine.connect() as connection:

            outer_transaction = connection.begin()

            try:

                database_role = connection.execute(
                    text("SELECT current_user")
                ).scalar_one()

                verify(
                    "Restricted database runtime role",
                    database_role == "fairtender_backend",
                )

                with Session(
                    bind=connection,
                    autoflush=False,
                    join_transaction_mode="create_savepoint",
                ) as db:

                    buyer = get_demo_context(
                        db,
                        "FairTender Demo University",
                        "buyer",
                    )

                    supplier = get_demo_context(
                        db,
                        "FairTender Demo Suppliers",
                        "supplier",
                    )

                    verify(
                        "Synthetic buyer and supplier identities",
                        buyer.organization_id
                        != supplier.organization_id,
                    )

                    draft = create_draft_tender(
                        db,
                        buyer,
                        TenderCreateRequest(
                            title="Synthetic supplier workflow test",
                            description=(
                                "Rollback-only integration fixture."
                            ),
                            category="IT Equipment",
                            budget_minor=1000000,
                            submission_deadline=(
                                datetime.now(timezone.utc)
                                + timedelta(days=2)
                            ),
                            items=[
                                {
                                    "product_name": "Test Keyboard",
                                    "quantity": 2,
                                }
                            ],
                        ),
                    )

                    test_tender_id = draft.id

                    verify(
                        "Temporary tender created",
                        draft.status == "draft"
                        and outer_transaction.is_active,
                    )

                    create_request = QuotationCreateRequest(
                        tender_id=test_tender_id
                    )

                    # First prove the real publication
                    # gate rejects an unpublished tender.

                    expect_http_error(
                        404,
                        lambda: create_draft_quotation(
                            db,
                            supplier,
                            create_request,
                        ),
                    )

                    verify(
                        "Real unpublished tender protection",
                        outer_transaction.is_active,
                    )

                    # TEST ONLY:
                    # Substitute only the publication gate.
                    # Do not fabricate blockchain records.
                    # The gate is restricted to this exact
                    # temporary tender and database connection.

                    def isolated_test_gate(
                        session,
                        tender_id,
                    ):

                        assert session is db
                        assert tender_id == test_tender_id
                        assert outer_transaction.is_active

                        tender = session.execute(
                            select(Tender)
                            .where(
                                Tender.id == tender_id,
                                Tender.status == "draft",
                            )
                            .with_for_update()
                            .execution_options(
                                populate_existing=True
                            )
                        ).scalar_one()

                        assert (
                            tender.title
                            == "Synthetic supplier workflow test"
                        )

                        assert (
                            tender.submission_deadline
                            > datetime.now(timezone.utc)
                        )

                        return tender

                    modules = (
                        "quotation_service",
                        "document_service",
                        "extraction_service",
                        "quotation_edit",
                        "quotation_confirmation",
                    )

                    with ExitStack() as stack:

                        for module in modules:

                            stack.enter_context(
                                patch(
                                    f"app.services.{module}"
                                    ".lock_open_tender",
                                    side_effect=isolated_test_gate,
                                )
                            )

                        quotation = create_draft_quotation(
                            db,
                            supplier,
                            create_request,
                        )

                        test_quotation_id = quotation.id

                        verify(
                            "Quotation persisted",
                            quotation.status == "draft"
                            and quotation.confirmed_by is None,
                        )

                        uploaded = upload_quotation_document(
                            db,
                            supplier,
                            quotation.id,
                            quotation.updated_at,
                            filename="synthetic.pdf",
                            content_type="application/pdf",
                            pdf_bytes=pdf_bytes,
                            storage=storage,
                        )

                        test_document_id = uploaded.document.id

                        documents = list_quotation_documents(
                            db,
                            supplier,
                            quotation.id,
                        )

                        stored_pdf = storage.read_verified(
                            quotation_id=quotation.id,
                            document_id=test_document_id,
                            expected_size=len(pdf_bytes),
                            expected_hash=(
                                uploaded.document.document_hash
                            ),
                        )

                        verify(
                            "PDF and metadata persisted",
                            len(documents) == 1
                            and stored_pdf == pdf_bytes
                            and uploaded.document.document_hash
                            == hashlib.sha256(pdf_bytes).hexdigest(),
                        )

                        claim = prepare_extraction(
                            db,
                            supplier,
                            quotation.id,
                            test_document_id,
                            uploaded.quotation_updated_at,
                        )

                        test_extraction_id = claim.extraction_id

                        extraction = db.get(
                            AIExtraction,
                            test_extraction_id,
                        )

                        verify(
                            "AI processing record persisted",
                            extraction.extraction_status
                            == "processing",
                        )

                        # Synthetic response from a test fixture.
                        # No external AI service is invoked.

                        ai_result = AIExtractionResponse(
                            schema_version="1.0",
                            quotation_id=quotation.id,
                            tender_id=test_tender_id,
                            supplier_name="Synthetic Supplier",
                            quotation_reference="TEST-QT-001",
                            quotation_date=today,
                            currency="LKR",
                            items=None,
                            subtotal_minor=None,
                            tax_minor=None,
                            discount_minor=None,
                            total_price_minor=None,
                            delivery_days=None,
                            valid_until=None,
                            payment_terms=None,
                            extraction_confidence=0.8,
                            validation_errors=[],
                            extraction_status="needs_review",
                        )

                        completed = finish_extraction(
                            db,
                            supplier,
                            claim,
                            result=ai_result,
                            processing_time_ms=100,
                        )

                        history = list_document_extractions(
                            db,
                            supplier,
                            quotation.id,
                            test_document_id,
                        )

                        verify(
                            "AI result stored and retrieved",
                            completed.extraction_status
                            == "needs_review"
                            and len(history) == 1
                            and history[0].result == ai_result,
                        )

                        original_result = copy.deepcopy(
                            ai_result.model_dump(mode="json")
                        )

                        edit_request = QuotationEditRequest(
                            expected_updated_at=(
                                uploaded.quotation_updated_at
                            ),
                            supplier_name="Synthetic Supplier",
                            quotation_reference="TEST-QT-001",
                            quotation_date=today,
                            subtotal_minor=500000,
                            tax_minor=90000,
                            discount_minor=10000,
                            total_price_minor=580000,
                            delivery_days=7,
                            valid_until=(
                                today + timedelta(days=30)
                            ),
                            payment_terms="Synthetic test terms",
                            items=[
                                {
                                    "tender_item_id": (
                                        draft.items[0].id
                                    ),
                                    "description": "Test Keyboard",
                                    "quantity": 2,
                                    "unit_price_minor": 250000,
                                    "line_total_minor": 500000,
                                    "specifications": {},
                                    "warranty_months": 12,
                                }
                            ],
                        )

                        edited = update_draft_quotation(
                            db,
                            supplier,
                            quotation.id,
                            edit_request,
                        )

                        verify(
                            "Supplier financial corrections persisted",
                            edited.total_price_minor == 580000
                            and len(edited.items) == 1
                            and edited.updated_at
                            > uploaded.quotation_updated_at,
                        )

                        confirmation = confirm_quotation(
                            db,
                            supplier,
                            quotation.id,
                            QuotationConfirmRequest(
                                expected_updated_at=(
                                    edited.updated_at
                                ),
                                document_id=test_document_id,
                                extraction_id=test_extraction_id,
                                acknowledged=True,
                            ),
                            storage=storage,
                        )

                        db.expire_all()

                        confirmed = get_quotation(
                            db,
                            supplier,
                            quotation.id,
                        )

                        reviewed_extraction = db.get(
                            AIExtraction,
                            test_extraction_id,
                        )

                        verify(
                            "Confirmation and review persisted",
                            confirmation.is_confirmed
                            and confirmed.confirmed_by
                            == supplier.user_id
                            and confirmed.status == "draft"
                            and confirmed.submitted_at is None
                            and reviewed_extraction.review_status
                            == "reviewed"
                            and reviewed_extraction.reviewed_by
                            == supplier.user_id
                            and reviewed_extraction.raw_result
                            == original_result,
                        )

                        audit_events = db.execute(
                            select(AuditLog.event_type)
                            .where(
                                AuditLog.quotation_id
                                == quotation.id
                            )
                        ).scalars().all()

                        required_events = {
                            "QUOTATION_DRAFT_CREATED",
                            "QUOTATION_DOCUMENT_UPLOADED",
                            "AI_EXTRACTION_STARTED",
                            "AI_EXTRACTION_COMPLETED",
                            "QUOTATION_DRAFT_UPDATED",
                            "QUOTATION_CONFIRMED",
                        }

                        verify(
                            "Supplier workflow audit events",
                            required_events <= set(audit_events),
                        )

                        blocked_edit = edit_request.model_copy(
                            update={
                                "expected_updated_at":
                                    confirmed.updated_at
                            }
                        )

                        expect_http_error(
                            409,
                            lambda: update_draft_quotation(
                                db,
                                supplier,
                                quotation.id,
                                blocked_edit,
                            ),
                        )

                        verify(
                            "Confirmed quotation editing rejected",
                            outer_transaction.is_active,
                        )

                    # Ensure the isolated fixture has not
                    # created blockchain evidence.

                    anchor = db.execute(
                        select(BlockchainAnchor.id)
                        .where(
                            BlockchainAnchor.tender_id
                            == test_tender_id
                        )
                    ).first()

                    commitment = db.execute(
                        select(BidCommitment.id)
                        .where(
                            BidCommitment.quotation_id
                            == test_quotation_id
                        )
                    ).first()

                    verify(
                        "No blockchain evidence fabricated",
                        anchor is None
                        and commitment is None
                        and db.get(
                            Tender,
                            test_tender_id,
                        ).status == "draft",
                    )

            finally:

                if outer_transaction.is_active:

                    outer_transaction.rollback()

                    print(
                        "Outer database transaction rolled back."
                    )

                else:

                    raise RuntimeError(
                        "Unexpected outer transaction state."
                    )

        # Independently check the rolled-back records.

        with Session(engine) as db:

            verify(
                "All primary temporary records removed",
                db.get(Tender, test_tender_id) is None
                and db.get(
                    Quotation,
                    test_quotation_id,
                ) is None
                and db.get(
                    QuotationDocument,
                    test_document_id,
                ) is None
                and db.get(
                    AIExtraction,
                    test_extraction_id,
                ) is None,
            )

            remaining_items = db.execute(
                select(QuotationItem.id)
                .where(
                    QuotationItem.quotation_id
                    == test_quotation_id
                )
            ).first()

            remaining_tender_items = db.execute(
                select(TenderItem.id)
                .where(
                    TenderItem.tender_id
                    == test_tender_id
                )
            ).first()

            remaining_audit = db.execute(
                select(AuditLog.id)
                .where(
                    AuditLog.tender_id
                    == test_tender_id
                )
            ).first()

            verify(
                "Temporary items and audit records removed",
                remaining_items is None
                and remaining_tender_items is None
                and remaining_audit is None,
            )

    verify(
        "Temporary document directory removed",
        not root.exists(),
    )

    assert passed == 16

    print()
    print("=" * 70)
    print("SUPPLIER WORKFLOW DATABASE TEST SUMMARY")
    print("=" * 70)

    print("Checks passed:", passed)
    print("Blockchain transactions: 0")
    print("External AI requests: 0")
    print("Temporary records retained: 0")

    print("All rollback-only integration checks passed.")


if __name__ == "__main__":

    run_tests()
