"""Live AI extraction with rollback-only PostgreSQL persistence."""

import os
import runpy
import tempfile

from contextlib import ExitStack
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.database import engine

from app.models import (
    Tender,
    Quotation,
    QuotationDocument,
    AIExtraction,
    AuditLog,
    BlockchainAnchor,
)

from app.schemas.tender import TenderCreateRequest
from app.schemas.quotation import QuotationCreateRequest

from app.services.tender_service import create_draft_tender

from app.services.quotation_service import (
    create_draft_quotation,
    get_quotation,
)

from app.services.document_storage import PrivatePDFStorage

from app.services.document_service import (
    upload_quotation_document,
)

from app.services.extraction_service import (
    prepare_extraction,
    finish_extraction,
    list_document_extractions,
)

from app.services.ai_client import AIClient


TEST_DIR = Path(__file__).resolve().parent

FIXTURES = TEST_DIR / "fixtures" / "ai_handoff"

helpers = runpy.run_path(
    str(TEST_DIR / "check_supplier_workflow_db.py")
)

get_demo_context = helpers["get_demo_context"]


def run_tests():

    client = AIClient(
        base_url="http://127.0.0.1:8001",
        token=os.environ["FAIRTENDER_AI_TOKEN"],
        timeout_seconds=120.0,
    )

    cases = (
        (
            "supplier_a.pdf",
            "extracted",
            750000000,
            None,
        ),
        (
            "qt_012_scanned.pdf",
            "extracted",
            890400000,
            None,
        ),
        (
            "qt_017_incorrect_total.pdf",
            "needs_review",
            767600000,
            "TOTAL_MISMATCH",
        ),
    )

    passed = 0
    document_ids = []
    extraction_ids = []

    with tempfile.TemporaryDirectory() as directory:

        root = Path(directory).resolve()
        storage = PrivatePDFStorage(root)

        with engine.connect() as connection:

            outer = connection.begin()

            try:

                role = connection.execute(
                    text("SELECT current_user")
                ).scalar_one()

                assert role == "fairtender_backend"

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

                    draft = create_draft_tender(
                        db,
                        buyer,
                        TenderCreateRequest(
                            title="Synthetic live AI persistence test",
                            description="Rollback-only AI integration.",
                            category="IT Equipment",
                            budget_minor=1000000000,
                            submission_deadline=(
                                datetime.now(timezone.utc)
                                + timedelta(days=2)
                            ),
                            items=[
                                {
                                    "product_name": "Test equipment",
                                    "quantity": 1,
                                }
                            ],
                        ),
                    )

                    tender_id = draft.id

                    def isolated_gate(session, requested_id):

                        assert session is db
                        assert requested_id == tender_id
                        assert outer.is_active

                        tender = session.execute(
                            select(Tender)
                            .where(
                                Tender.id == tender_id,
                                Tender.status == "draft",
                            )
                            .with_for_update()
                        ).scalar_one()

                        assert (
                            tender.title
                            == "Synthetic live AI persistence test"
                        )

                        return tender

                    with ExitStack() as stack:

                        for module in (
                            "quotation_service",
                            "document_service",
                            "extraction_service",
                        ):

                            stack.enter_context(
                                patch(
                                    f"app.services.{module}"
                                    ".lock_open_tender",
                                    side_effect=isolated_gate,
                                )
                            )

                        quotation = create_draft_quotation(
                            db,
                            supplier,
                            QuotationCreateRequest(
                                tender_id=tender_id
                            ),
                        )

                        quotation_id = quotation.id
                        revision = quotation.updated_at

                        for filename, expected, total, code in cases:

                            pdf_bytes = (
                                FIXTURES / filename
                            ).read_bytes()

                            uploaded = upload_quotation_document(
                                db,
                                supplier,
                                quotation_id,
                                revision,
                                filename=filename,
                                content_type="application/pdf",
                                pdf_bytes=pdf_bytes,
                                storage=storage,
                            )

                            document_id = uploaded.document.id
                            document_ids.append(document_id)

                            revision = (
                                uploaded.quotation_updated_at
                            )

                            claim = prepare_extraction(
                                db,
                                supplier,
                                quotation_id,
                                document_id,
                                revision,
                            )

                            extraction_ids.append(
                                claim.extraction_id
                            )

                            verified_pdf = storage.read_verified(
                                quotation_id=quotation_id,
                                document_id=document_id,
                                expected_size=claim.file_size_bytes,
                                expected_hash=claim.document_hash,
                            )

                            from time import perf_counter

                            started = perf_counter()

                            result = client.extract(
                                pdf_bytes=verified_pdf,
                                quotation_id=quotation_id,
                                tender_id=tender_id,
                            )

                            elapsed_ms = int(
                                (perf_counter() - started) * 1000
                            )

                            assert (
                                result.extraction_status == expected
                            )

                            assert result.total_price_minor == total

                            if code is not None:

                                assert code in {
                                    error.code
                                    for error in result.validation_errors
                                }

                            completed = finish_extraction(
                                db,
                                supplier,
                                claim,
                                result=result,
                                processing_time_ms=elapsed_ms,
                            )

                            db.expire_all()

                            history = list_document_extractions(
                                db,
                                supplier,
                                quotation_id,
                                document_id,
                            )

                            assert len(history) == 1
                            assert history[0].result == result

                            assert (
                                completed.extraction_status
                                == expected
                            )

                            record = db.get(
                                AIExtraction,
                                claim.extraction_id,
                            )

                            assert record.raw_result == (
                                result.model_dump(mode="json")
                            )

                            assert record.review_status == "pending"

                            current = get_quotation(
                                db,
                                supplier,
                                quotation_id,
                            )

                            assert current.status == "draft"
                            assert current.confirmed_by is None
                            assert current.total_price_minor is None

                            passed += 1

                            print(
                                f"[PASS {passed:02d}]",
                                filename,
                                expected,
                                f"{elapsed_ms} ms",
                            )

                    anchor = db.execute(
                        select(BlockchainAnchor.id)
                        .where(
                            BlockchainAnchor.tender_id == tender_id
                        )
                    ).first()

                    assert anchor is None
                    assert outer.is_active

            finally:

                if not outer.is_active:
                    raise RuntimeError(
                        "Unexpected transaction state."
                    )

                outer.rollback()

        with Session(engine) as db:

            assert db.get(Tender, tender_id) is None
            assert db.get(Quotation, quotation_id) is None

            for document_id in document_ids:

                assert db.get(
                    QuotationDocument,
                    document_id,
                ) is None

            for extraction_id in extraction_ids:

                assert db.get(
                    AIExtraction,
                    extraction_id,
                ) is None

            audit = db.execute(
                select(AuditLog.id)
                .where(AuditLog.tender_id == tender_id)
            ).first()

            assert audit is None

        passed += 1

        print(
            f"[PASS {passed:02d}]",
            "Temporary database records rolled back",
        )

    assert not root.exists()

    passed += 1

    print(
        f"[PASS {passed:02d}]",
        "Temporary private files removed",
    )

    assert passed == 5

    print()
    print("LIVE AI PERSISTENCE SUMMARY")
    print("Checks passed:", passed)
    print("Real AI extraction requests: 3")
    print("Blockchain transactions: 0")
    print("Temporary records retained: 0")


if __name__ == "__main__":
    run_tests()
