"""Rollback-only supplier workflow PostgreSQL integration test."""

import copy
import os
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
    BlockchainOperation,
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



from app.core.commitments import (
    COMMITMENT_VERSION,
    commitment,
    canonical,
    sha256,
    new_salt,
    verify_commitment,
)

from app.services.bid_prepare import (
    prepare_bid,
    BID_PAYLOAD_VERSION,
)

from app.services.rule_payload import (
    build_draft_rule_payload,
    PAYLOAD_VERSION,
)



from app.integrations.cardano.schemas import AnchorReceipt

from app.services.bid_execution import (
    claim_bid,
    record_bid_transaction,
    finalize_bid,
)

from app.services.bid_submission import get_submission_status

from contextlib import contextmanager

from app.services.frozen_prepare import prepare_frozen_set
from app.services.closure_service import get_closure_status
from app.services.frozen_execution import (
    read_frozen_execution, claim_frozen, record_frozen_transaction, finalize_frozen,
)
from app.services.bid_expiry import EXPIRY_CODE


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



@contextmanager
def simulated_deadline(db, tender_id):

    tender = db.get(Tender, tender_id)

    after = (
        tender.submission_deadline
        + timedelta(seconds=1)
    )

    class ClosureClock(datetime):

        @classmethod
        def now(cls, tz=None):

            if tz is None:
                return after.replace(tzinfo=None)

            return after.astimezone(tz)

    with ExitStack() as stack:

        for module in (
            "tender_closure",
            "frozen_prepare",
            "frozen_execution",
            "closure_service",
            "evaluation_service",
            "demo_lifecycle",
            "escrow_service",
            "midnight_service",
            "bid_submission",
        ):

            stack.enter_context(
                patch(
                    f"app.services.{module}.datetime",
                    ClosureClock,
                )
            )

        stack.enter_context(
            patch.dict(
                os.environ,
                {
                    "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION":
                        PAYLOAD_VERSION,

                    "FAIRTENDER_APPROVED_BID_PAYLOAD_VERSION":
                        BID_PAYLOAD_VERSION,
                },
            )
        )

        yield


def prepare_after_deadline(
    db, buyer, tender_id, rule_version
):

    with simulated_deadline(db, tender_id):

        return prepare_frozen_set(
            db,
            buyer,
            tender_id,
            rule_version,
        )


def run_tests(expire_only=False):

    passed = 0

    def verify(label, condition):

        nonlocal passed

        assert condition, label

        passed += 1

        print(f"[PASS {passed:02d}] {label}")

    print("=" * 70)
    print("ROLLBACK-ONLY BID EXECUTION DATABASE TEST")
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

                    assert outer_transaction.is_active

                    test_tender = db.get(Tender, test_tender_id)

                    rule_payload = build_draft_rule_payload(
                        db,
                        test_tender,
                    )

                    rule_salt = new_salt()

                    rule_digest = commitment(
                        "rule",
                        rule_payload,
                        rule_salt,
                    )

                    test_tender.rule_commitment = rule_digest
                    test_tender.status = "published"

                    now = datetime.now(timezone.utc)

                    test_tender.published_at = now

                    rule_anchor = BlockchainAnchor(
                        tender_id=test_tender.id,
                        quotation_id=None,
                        kind="rule",
                        commitment=rule_digest,
                        private_salt=rule_salt,
                        payload=rule_payload,
                        encoding_version=COMMITMENT_VERSION,
                        network="preprod",
                        status="confirmed",
                        confirmations=2,
                        cardano_tx_id="a" * 64,
                        confirmed_at=now,
                        block_height=100,
                        explorer_url=(
                            "https://preprod.cardanoscan.io/transaction/"
                            + "a" * 64
                        ),
                    )

                    db.add(rule_anchor)
                    db.flush()

                    db.add(
                        BlockchainOperation(
                            tender_id=test_tender.id,
                            anchor_id=rule_anchor.id,
                            operation_type="anchor",
                            idempotency_key=f"anchor:rule:{rule_digest}",
                            request_digest=sha256(
                                canonical({
                                    "kind": "rule",
                                    "digest": rule_digest,
                                }).encode("utf-8")
                            ),
                            state="COMPLETED",
                            attempt_count=1,
                            last_attempt_at=now,
                            completed_at=now,
                            cardano_tx_id="a" * 64,
                            reported_tx_id="a" * 64,
                        )
                    )

                    db.flush()
                    db.commit()

                    assert outer_transaction.is_active

                    verify(
                        "Isolated synthetic publication fixture created",
                        test_tender.status == "published",
                    )

                    modules = ()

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

                    with patch.dict(
                        os.environ,
                        {
                            "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION":
                                PAYLOAD_VERSION,

                            "FAIRTENDER_APPROVED_BID_PAYLOAD_VERSION":
                                BID_PAYLOAD_VERSION,
                        },
                    ):

                        prepared = prepare_bid(
                            db,
                            supplier,
                            test_quotation_id,
                            confirmed.updated_at,
                            storage=storage,
                        )

                        db.expire_all()

                        record = db.execute(
                            select(BidCommitment).where(
                                BidCommitment.quotation_id
                                == test_quotation_id
                            )
                        ).scalar_one()

                        bid_anchor = db.get(
                            BlockchainAnchor,
                            prepared.anchor_id,
                        )

                        operation = db.get(
                            BlockchainOperation,
                            prepared.operation_id,
                        )

                        current = db.get(
                            Quotation,
                            test_quotation_id,
                        )

                        verify(
                            "Private bid commitment persisted",
                            record.commitment_hash == prepared.commitment
                            and verify_commitment(
                                "bid",
                                record.payload,
                                record.private_salt,
                                record.commitment_hash,
                            ),
                        )

                        verify(
                            "Confirmed quotation evidence bound",
                            record.payload["total_price_minor"] == 580000
                            and record.payload["rule_commitment"]
                            == rule_digest
                            and record.payload["confirmation"]["document_id"]
                            == str(test_document_id)
                            and record.payload["confirmation"]["document_hash"]
                            == hashlib.sha256(pdf_bytes).hexdigest(),
                        )

                        verify(
                            "Submission sequence reserved",
                            prepared.submission_sequence == 1
                            and record.payload["submission_sequence"] == 1,
                        )

                        verify(
                            "Pending bid anchor persisted",
                            bid_anchor.kind == "bid"
                            and bid_anchor.status == "pending"
                            and bid_anchor.commitment == prepared.commitment
                            and bid_anchor.cardano_tx_id is None
                            and bid_anchor.confirmations == 0,
                        )

                        verify(
                            "Untouched blockchain operation persisted",
                            operation.state == "PENDING"
                            and operation.attempt_count == 0
                            and operation.cardano_tx_id is None
                            and operation.reported_tx_id is None,
                        )

                        verify(
                            "Quotation remains unaccepted",
                            current.status == "draft"
                            and current.submitted_at is None
                            and current.submission_sequence is None,
                        )

                        expect_http_error(
                            409,
                            lambda: prepare_bid(
                                db,
                                supplier,
                                test_quotation_id,
                                confirmed.updated_at,
                                storage=storage,
                            ),
                        )

                        verify(
                            "Duplicate bid preparation rejected",
                            outer_transaction.is_active,
                        )

                    if not expire_only:

                        with patch.dict(
                            os.environ,
                            {
                                "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION":
                                    PAYLOAD_VERSION,
                                "FAIRTENDER_APPROVED_BID_PAYLOAD_VERSION":
                                    BID_PAYLOAD_VERSION,
                            },
                        ):

                            assert outer_transaction.is_active

                            verify(
                                "Prepared bid API status is PENDING",
                                get_submission_status(
                                    db, supplier, prepared.quotation_id
                                ).submission_state == "PENDING",
                            )

                            claim_bid(
                                db, supplier, prepared, storage=storage
                            )

                            operation = db.get(
                                BlockchainOperation,
                                prepared.operation_id,
                            )

                            verify(
                                "Bid execution intent claimed",
                                operation.state == "RECONCILIATION_REQUIRED"
                                and operation.attempt_count == 1
                                and operation.last_attempt_at is not None,
                            )

                            expect_http_error(
                                409,
                                lambda: claim_bid(
                                    db, supplier, prepared, storage=storage
                                ),
                            )

                            verify(
                                "Duplicate execution claim rejected",
                                outer_transaction.is_active,
                            )

                            verify(
                                "Claimed bid API status requires reconciliation",
                                get_submission_status(
                                    db, supplier, prepared.quotation_id
                                ).submission_state
                                == "RECONCILIATION_REQUIRED",
                            )

                            expect_http_error(
                                409,
                                lambda: prepare_after_deadline(
                                    db,
                                    buyer,
                                    test_tender_id,
                                    1,
                                ),
                            )

                            verify(
                                "Uncertain bid blocks tender closure",
                                db.get(
                                    BlockchainOperation,
                                    prepared.operation_id,
                                ).state == "RECONCILIATION_REQUIRED"
                                and db.get(
                                    Tender,
                                    test_tender_id,
                                ).status == "published",
                            )

                            tx_id = "b" * 64

                            record_bid_transaction(
                                db,
                                supplier,
                                prepared,
                                tx_id,
                                storage=storage,
                            )

                            operation = db.get(
                                BlockchainOperation,
                                prepared.operation_id,
                            )

                            verify(
                                "Reported bid transaction persisted",
                                operation.reported_tx_id == tx_id
                                and operation.cardano_tx_id is None
                                and operation.state == "RECONCILIATION_REQUIRED",
                            )

                            # TEST ONLY: synthetic independently verified receipt.
                            # Never use synthetic receipts on a real tender.

                            receipt = AnchorReceipt(
                                status="CONFIRMED",
                                network="preprod",
                                cardano_tx_id=tx_id,
                                kind="bid",
                                commitment=prepared.commitment,
                                confirmations=2,
                                block_height=101,
                                explorer=(
                                    "https://preprod.cardanoscan.io/transaction/"
                                    + tx_id
                                ),
                            )

                            mismatched = receipt.model_copy(
                                update={"commitment": "c" * 64}
                            )

                            expect_http_error(
                                409,
                                lambda: finalize_bid(
                                    db,
                                    supplier,
                                    prepared,
                                    mismatched,
                                    storage=storage,
                                ),
                            )

                            verify(
                                "Mismatched receipt cannot accept quotation",
                                db.get(
                                    Quotation, prepared.quotation_id
                                ).status == "draft",
                            )

                            result = finalize_bid(
                                db,
                                supplier,
                                prepared,
                                receipt,
                                storage=storage,
                            )

                            db.expire_all()

                            current = db.get(
                                Quotation,
                                prepared.quotation_id,
                            )

                            operation = db.get(
                                BlockchainOperation,
                                prepared.operation_id,
                            )

                            anchor = db.get(
                                BlockchainAnchor,
                                prepared.anchor_id,
                            )

                            record = db.execute(
                                select(BidCommitment).where(
                                    BidCommitment.quotation_id
                                    == prepared.quotation_id
                                )
                            ).scalar_one()

                            requested = datetime.fromisoformat(
                                record.payload["submission_requested_at"]
                                .replace("Z", "+00:00")
                            )

                            verify(
                                "Verified anchor and bid accepted atomically",
                                result["status"] == "accepted"
                                and current.status == "accepted"
                                and current.submission_sequence == 1
                                and current.submitted_at == requested
                                and anchor.status == "confirmed"
                                and anchor.cardano_tx_id == tx_id
                                and operation.state == "COMPLETED"
                                and operation.cardano_tx_id == tx_id,
                            )

                            assert outer_transaction.is_active

                        api_status = get_submission_status(
                            db, supplier, prepared.quotation_id
                        )

                        verify(
                            "Accepted bid API status includes verified evidence",
                            api_status.submission_state == "ACCEPTED"
                            and api_status.cardano_tx_id == tx_id
                            and api_status.submission_sequence == 1
                            and api_status.confirmations == 2,
                        )

                    with simulated_deadline(db, test_tender_id):
                        ready_status = get_closure_status(db, buyer, test_tender_id)
                        verify(
                            "Read-only closure status ready without expiration",
                            ready_status.closure_state == "READY"
                            and ready_status.accepted_bid_count == (0 if expire_only else 1)
                            and db.get(BlockchainOperation, prepared.operation_id).state
                            == ("PENDING" if expire_only else "COMPLETED"),
                        )

                    frozen = prepare_after_deadline(
                        db,
                        buyer,
                        test_tender_id,
                        1,
                    )

                    db.expire_all()

                    tender = db.get(Tender, test_tender_id)

                    record = db.execute(
                        select(BidCommitment).where(
                            BidCommitment.quotation_id
                            == test_quotation_id
                        )
                    ).scalar_one()

                    if expire_only:

                        expired_quote = db.get(
                            Quotation,
                            test_quotation_id,
                        )

                        expired_anchor = db.get(
                            BlockchainAnchor,
                            prepared.anchor_id,
                        )

                        expired_operation = db.get(
                            BlockchainOperation,
                            prepared.operation_id,
                        )

                        verify(
                            "Untouched reservation terminally expired",
                            expired_quote.status == "cancelled"
                            and expired_anchor.status == "failed"
                            and expired_operation.state == "FAILED"
                            and expired_operation.error_code == EXPIRY_CODE
                            and expired_operation.attempt_count == 0
                            and expired_operation.reported_tx_id is None,
                        )

                        verify(
                            "Expired commitment evidence retained",
                            record.commitment_hash == prepared.commitment
                            and verify_commitment(
                                "bid",
                                record.payload,
                                record.private_salt,
                                record.commitment_hash,
                            ),
                        )

                        verify(
                            "Zero-bid tender safely closed",
                            frozen.state == "NO_BIDS"
                            and frozen.bid_count == 0
                            and frozen.commitment is None
                            and tender.status == "closed"
                            and tender.closed_at is not None
                            and tender.frozen_bid_set is None,
                        )

                        frozen_anchor = db.execute(
                            select(BlockchainAnchor.id).where(
                                BlockchainAnchor.tender_id
                                == test_tender_id,
                                BlockchainAnchor.kind == "frozen",
                            )
                        ).first()

                        verify(
                            "Zero-bid closure creates no frozen anchor",
                            frozen_anchor is None,
                        )

                        with simulated_deadline(db, test_tender_id):

                            expired_status = get_submission_status(
                                db,
                                supplier,
                                test_quotation_id,
                            )

                        verify(
                            "Supplier sees terminal EXPIRED status",
                            expired_status.submission_state == "EXPIRED"
                            and expired_status.bid_commitment
                            == prepared.commitment,
                        )

                    else:

                        frozen_anchor = db.get(
                            BlockchainAnchor,
                            frozen.anchor_id,
                        )

                        frozen_operation = db.get(
                            BlockchainOperation,
                            frozen.operation_id,
                        )

                        verify(
                            "Frozen payload contains the complete accepted set",
                            frozen.bid_count == 1
                            and frozen_anchor.payload == {
                                "tender_id": str(test_tender_id),
                                "bids": [
                                    {
                                        "bid_id": str(test_quotation_id),
                                        "bid_commitment": prepared.commitment,
                                    }
                                ],
                            },
                        )

                        verify(
                            "Frozen commitment persisted correctly",
                            frozen_anchor.commitment == frozen.commitment
                            and verify_commitment(
                                "frozen",
                                frozen_anchor.payload,
                                frozen_anchor.private_salt,
                                frozen_anchor.commitment,
                            ),
                        )

                        verify(
                            "Frozen operation awaits execution",
                            frozen.state == "PENDING"
                            and frozen_anchor.status == "pending"
                            and frozen_operation.state == "PENDING"
                            and frozen_operation.attempt_count == 0
                            and tender.status == "published"
                            and tender.closed_at is None,
                        )

                        expect_http_error(
                            409,
                            lambda: prepare_after_deadline(
                                db,
                                buyer,
                                test_tender_id,
                                1,
                            ),
                        )

                        verify(
                            "Duplicate frozen preparation rejected",
                            outer_transaction.is_active,
                        )

                        with simulated_deadline(db, test_tender_id):

                            status = get_closure_status(db, buyer, test_tender_id)
                            verify(
                                "Pending closure status exposes commitment only",
                                status.closure_state == "PENDING"
                                and status.frozen_bid_set == frozen.commitment
                                and status.cardano_tx_id is None,
                            )
                            loaded, transaction_id = read_frozen_execution(
                                db, buyer, test_tender_id, 1
                            )
                            verify(
                                "Frozen execution preparation loaded",
                                loaded == frozen and transaction_id is None,
                            )
                            claimed = claim_frozen(db, buyer, test_tender_id, 1)
                            operation = db.get(BlockchainOperation, claimed.operation_id)
                            verify(
                                "Frozen execution claim persisted",
                                operation.state == "RECONCILIATION_REQUIRED"
                                and operation.attempt_count == 1,
                            )
                            expect_http_error(409, lambda: claim_frozen(db, buyer, test_tender_id, 1))
                            verify("Duplicate frozen execution rejected", outer_transaction.is_active)
                            frozen_tx = "e" * 64
                            record_frozen_transaction(db, buyer, claimed, frozen_tx)
                            operation = db.get(BlockchainOperation, claimed.operation_id)
                            verify(
                                "Frozen reported transaction persisted",
                                operation.reported_tx_id == frozen_tx and operation.cardano_tx_id is None,
                            )
                            frozen_receipt = AnchorReceipt(
                                status="CONFIRMED", network="preprod", cardano_tx_id=frozen_tx,
                                kind="frozen", commitment=claimed.commitment, confirmations=2,
                                block_height=102,
                                explorer="https://preprod.cardanoscan.io/transaction/" + frozen_tx,
                            )
                            expect_http_error(409, lambda: finalize_frozen(
                                db, buyer, claimed,
                                frozen_receipt.model_copy(update={"commitment": "f" * 64}),
                            ))
                            verify(
                                "Mismatched frozen receipt cannot close tender",
                                db.get(Tender, test_tender_id).status == "published",
                            )
                            result = finalize_frozen(db, buyer, claimed, frozen_receipt)
                            db.expire_all()
                            closed = db.get(Tender, test_tender_id)
                            anchor = db.get(BlockchainAnchor, claimed.anchor_id)
                            operation = db.get(BlockchainOperation, claimed.operation_id)
                            verify(
                                "Verified frozen anchor closes tender atomically",
                                result["closure_state"] == "CLOSED"
                                and closed.status == "closed"
                                and closed.closed_at is not None
                                and closed.frozen_bid_set == claimed.commitment
                                and anchor.status == "confirmed"
                                and anchor.cardano_tx_id == frozen_tx
                                and operation.state == "COMPLETED"
                                and operation.cardano_tx_id == frozen_tx,
                            )

                    with simulated_deadline(db, test_tender_id):
                        status = get_closure_status(db, buyer, test_tender_id)
                        verify(
                            "Terminal closure status matches persisted evidence",
                            status.closure_state == ("NO_BIDS" if expire_only else "CLOSED")
                            and status.accepted_bid_count == (0 if expire_only else 1)
                            and status.cardano_tx_id == (None if expire_only else frozen_tx),
                        )

                    with simulated_deadline(db, test_tender_id):
                        import runpy
                        scenario = runpy.run_path(
                            str(Path(__file__).with_name("lifecycle_db_scenario.py"))
                        )["run_lifecycle_checks"]
                        scenario(db, buyer, supplier, test_tender_id, test_quotation_id,
                                 frozen, expire_only, verify, expect_http_error)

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

            remaining_anchor = db.execute(
                select(BlockchainAnchor.id).where(
                    BlockchainAnchor.tender_id == test_tender_id
                )
            ).first()

            remaining_operation = db.execute(
                select(BlockchainOperation.id).where(
                    BlockchainOperation.tender_id == test_tender_id
                )
            ).first()

            remaining_commitment = db.execute(
                select(BidCommitment.id).where(
                    BidCommitment.quotation_id == test_quotation_id
                )
            ).first()

            verify(
                "All synthetic blockchain records rolled back",
                remaining_anchor is None
                and remaining_operation is None
                and remaining_commitment is None,
            )

    verify(
        "Temporary document directory removed",
        not root.exists(),
    )

    assert passed == (33 if expire_only else 63)

    print()
    print("=" * 70)
    print("BID EXECUTION DATABASE TEST SUMMARY")
    print("=" * 70)

    print("Checks passed:", passed)
    print("Blockchain transactions: 0")
    print("External AI requests: 0")
    print("Temporary records retained: 0")

    print("All rollback-only integration checks passed.")


if __name__ == "__main__":

    print("SCENARIO A: ACCEPTED BID AND FROZEN SET")
    run_tests(expire_only=False)

    print()
    print("SCENARIO B: EXPIRED UNCLAIMED RESERVATION")
    run_tests(expire_only=True)
