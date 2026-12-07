"""AI extraction reservation, persistence and orchestration tests."""

import unittest

from contextlib import contextmanager
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext

from app.models import (
    AIExtraction,
    AuditLog,
    Quotation,
    QuotationDocument,
    Tender,
)

from app.schemas.ai_extraction import AIExtractionResponse

from app.services.ai_client import AIServiceError

from app.services.document_storage import (
    DocumentStorageError,
    STORAGE_BUCKET,
    build_storage_key,
)

from app.services.extraction_service import (
    ExtractionClaim,
    prepare_extraction,
    finish_extraction,
    run_document_extraction,
)


MODULE = "app.services.extraction_service"


class ExtractionServiceTests(unittest.TestCase):

    def setUp(self):

        self.now = datetime.now(timezone.utc)

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Supplier",
            "supplier",
            "supplier",
        )

        self.tender = Tender(
            id=uuid4(),
            status="published",
            submission_deadline=self.now + timedelta(days=1),
        )

        self.quotation = Quotation(
            id=uuid4(),
            tender_id=self.tender.id,
            supplier_organization_id=self.context.organization_id,
            status="draft",
            confirmed_by=None,
            submitted_at=None,
            submission_sequence=None,
            updated_at=self.now,
        )

        self.document = QuotationDocument(
            id=uuid4(),
            quotation_id=self.quotation.id,
            storage_bucket=STORAGE_BUCKET,
            content_type="application/pdf",
            document_hash="a" * 64,
            file_size_bytes=100,
        )

        self.document.storage_path = build_storage_key(
            self.quotation.id,
            self.document.id,
        )

        self.claim = ExtractionClaim(
            extraction_id=uuid4(),
            document_id=self.document.id,
            quotation_id=self.quotation.id,
            tender_id=self.tender.id,
            document_hash=self.document.document_hash,
            file_size_bytes=self.document.file_size_bytes,
        )

        self.extraction = AIExtraction(
            id=self.claim.extraction_id,
            document_id=self.document.id,
            schema_version="1.0",
            extraction_status="processing",
            review_status="pending",
        )

        self.result = AIExtractionResponse(
            schema_version="1.0",
            quotation_id=self.quotation.id,
            tender_id=self.tender.id,
            supplier_name="Synthetic Supplier",
            quotation_reference=None,
            quotation_date=None,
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

        self.db = Mock(spec=Session)

        self.tender_query = Mock()
        self.tender_query.scalar_one_or_none.return_value = (
            self.tender.id
        )

        self.quotation_query = Mock()
        self.quotation_query.scalar_one_or_none.return_value = (
            self.quotation
        )

        self.commitment_query = Mock()
        self.commitment_query.scalar_one_or_none.return_value = None

        self.document_query = Mock()
        self.document_query.scalar_one_or_none.return_value = (
            self.document
        )

        self.attempt_query = Mock()
        self.attempt_query.scalars.return_value.all.return_value = []

        self.db.execute.side_effect = [
            self.tender_query,
            self.quotation_query,
            self.commitment_query,
            self.document_query,
            self.attempt_query,
        ]

        patcher = patch(
            f"{MODULE}.lock_open_tender",
            return_value=self.tender,
        )

        self.lock_tender = patcher.start()
        self.addCleanup(patcher.stop)

    def prepare(self, **changes):

        arguments = {
            "db": self.db,
            "context": self.context,
            "quotation_id": self.quotation.id,
            "document_id": self.document.id,
            "expected_updated_at": self.now,
        }

        return prepare_extraction(
            **{**arguments, **changes}
        )

    def rejected(self, status, **changes):

        with self.assertRaises(HTTPException) as caught:
            self.prepare(**changes)

        self.assertEqual(
            caught.exception.status_code,
            status,
        )

        self.db.commit.assert_not_called()
        self.db.rollback.assert_called_once()

    def finish(self, result, error_code=None):

        query = Mock()
        query.scalar_one_or_none.return_value = self.extraction

        self.db.execute.side_effect = None
        self.db.execute.return_value = query

        return finish_extraction(
            self.db,
            self.context,
            self.claim,
            result=result,
            processing_time_ms=150,
            error_code=error_code,
        )

    def test_prepare_success(self):

        claim = self.prepare()

        records = [
            call.args[0]
            for call in self.db.add.call_args_list
        ]

        extraction, = [
            row for row in records
            if isinstance(row, AIExtraction)
        ]

        audit, = [
            row for row in records
            if isinstance(row, AuditLog)
        ]

        self.assertEqual(claim.extraction_id, extraction.id)
        self.assertEqual(extraction.extraction_status, "processing")
        self.assertEqual(extraction.review_status, "pending")
        self.assertEqual(audit.event_type, "AI_EXTRACTION_STARTED")

        self.assertEqual(
            self.quotation.updated_at,
            self.now,
        )

        self.db.commit.assert_called_once()

    def test_buyer_rejected(self):

        self.rejected(
            403,
            context=replace(
                self.context,
                role="buyer",
                organization_type="buyer",
            ),
        )

        self.db.execute.assert_not_called()

    def test_foreign_quotation(self):

        self.tender_query.scalar_one_or_none.return_value = None

        self.rejected(404)

    def test_stale_revision(self):

        self.rejected(
            409,
            expected_updated_at=self.now - timedelta(seconds=1),
        )

    def test_committed_quotation(self):

        self.commitment_query.scalar_one_or_none.return_value = uuid4()

        self.rejected(409)

    def test_foreign_document(self):

        self.document_query.scalar_one_or_none.return_value = None

        self.rejected(404)

    def test_invalid_storage_reference(self):

        self.document.storage_path = "../outside.pdf"

        self.rejected(409)

    def test_duplicate_extraction(self):

        self.attempt_query.scalars.return_value.all.return_value = [
            "processing"
        ]

        self.rejected(409)

    def test_completed_extraction_rejected(self):

        self.attempt_query.scalars.return_value.all.return_value = [
            "needs_review"
        ]

        self.rejected(409)

    def test_retry_after_failure(self):

        self.attempt_query.scalars.return_value.all.return_value = [
            "failed"
        ]

        self.prepare()

        self.db.commit.assert_called_once()

    def test_attempt_limit(self):

        self.attempt_query.scalars.return_value.all.return_value = [
            "failed", "failed", "failed"
        ]

        self.rejected(409)

    def test_finish_success(self):

        response = self.finish(self.result)

        self.assertEqual(
            response.extraction_status,
            "needs_review",
        )

        self.assertEqual(
            self.extraction.raw_result,
            self.result.model_dump(mode="json"),
        )

        self.assertEqual(
            self.extraction.review_status,
            "pending",
        )

        self.assertEqual(
            self.quotation.status,
            "draft",
        )

        self.assertIsNone(self.quotation.confirmed_by)

        self.db.commit.assert_called_once()

    def test_finish_identifier_mismatch(self):

        result = self.result.model_copy(
            update={"quotation_id": uuid4()}
        )

        with self.assertRaises(ValueError):
            self.finish(result)

        self.db.commit.assert_not_called()
        self.db.rollback.assert_called_once()

    def test_finish_transport_failure(self):

        response = self.finish(
            None,
            error_code="AI_TRANSPORT_FAILED",
        )

        self.assertEqual(response.extraction_status, "failed")
        self.assertIsNone(response.result)
        self.assertIsNone(self.extraction.raw_result)

        self.db.commit.assert_called_once()

    def test_finish_ai_domain_failure(self):

        result = self.result.model_copy(
            update={"extraction_status": "failed"}
        )

        response = self.finish(result)

        self.assertEqual(response.extraction_status, "failed")
        self.assertEqual(response.error_code, "AI_EXTRACTION_FAILED")
        self.assertIsNotNone(self.extraction.raw_result)

    def test_duplicate_finish_rejected(self):

        self.extraction.extraction_status = "extracted"

        with self.assertRaises(HTTPException) as caught:
            self.finish(self.result)

        self.assertEqual(caught.exception.status_code, 409)

        self.db.commit.assert_not_called()


    def run_orchestration(self, failure=None):

        events = []
        active_sessions = 0

        @contextmanager
        def session():

            nonlocal active_sessions

            active_sessions += 1
            events.append("open")

            try:
                yield Mock()
            finally:
                active_sessions -= 1
                events.append("close")

        def prepare(*args, **kwargs):

            self.assertEqual(active_sessions, 1)
            events.append("prepare")

            return self.claim

        def read(**kwargs):

            self.assertEqual(active_sessions, 0)
            events.append("read")

            if failure == "storage":
                raise DocumentStorageError(
                    "DOCUMENT_INTEGRITY_FAILED"
                )

            return b"%PDF-1.7\nSynthetic fixture"

        def extract(**kwargs):

            self.assertEqual(active_sessions, 0)
            events.append("extract")

            if failure == "ai":
                raise AIServiceError("AI_TIMEOUT")

            return self.result

        def finish(*args, **kwargs):

            self.assertEqual(active_sessions, 1)
            events.append("finish")

            return kwargs

        storage = Mock()
        storage.read_verified.side_effect = read

        client = Mock()
        client.extract.side_effect = extract

        with (
            patch(f"{MODULE}.SessionLocal", side_effect=session),
            patch(f"{MODULE}.prepare_extraction", side_effect=prepare),
            patch(f"{MODULE}.finish_extraction", side_effect=finish),
        ):

            response = run_document_extraction(
                self.context,
                self.quotation.id,
                self.document.id,
                self.now,
                storage=storage,
                ai_client=client,
            )

        self.assertEqual(active_sessions, 0)

        return response, events, client

    def test_orchestration_session_isolation(self):

        response, events, client = self.run_orchestration()

        self.assertEqual(
            events,
            [
                "open", "prepare", "close",
                "read", "extract",
                "open", "finish", "close",
            ],
        )

        self.assertEqual(response["result"], self.result)
        self.assertIsNone(response["error_code"])

        client.extract.assert_called_once()

    def test_orchestration_storage_failure(self):

        response, events, client = self.run_orchestration(
            failure="storage"
        )

        self.assertEqual(
            response["error_code"],
            "DOCUMENT_STORAGE_FAILED",
        )

        self.assertIsNone(response["result"])

        client.extract.assert_not_called()

    def test_orchestration_ai_failure(self):

        response, events, client = self.run_orchestration(
            failure="ai"
        )

        self.assertEqual(
            response["error_code"],
            "AI_TRANSPORT_FAILED",
        )

        self.assertIsNone(response["result"])

        client.extract.assert_called_once()


if __name__ == "__main__":
    unittest.main(verbosity=2)
