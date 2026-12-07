"""Supplier confirmation and complete quotation validation tests."""

import copy
import unittest

from dataclasses import replace
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from pydantic import ValidationError

from app.core.authorization import OrganizationContext

from app.models import AuditLog

from app.schemas.ai_extraction import AIExtractionResponse

from app.schemas.quotation_confirmation import (
    QuotationConfirmRequest,
)

from app.services.document_storage import (
    DocumentStorageError,
    STORAGE_BUCKET,
    build_storage_key,
)

from app.services.quotation_validation import (
    validate_complete_quotation,
)

from app.services.quotation_confirmation import (
    confirm_quotation,
)


MODULE = "app.services.quotation_confirmation"


class QuotationConfirmationTests(unittest.TestCase):

    def setUp(self):

        self.now = datetime.now(timezone.utc)

        self.today = self.now.astimezone(
            ZoneInfo("Asia/Colombo")
        ).date()

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Supplier",
            "supplier",
            "supplier",
        )

        self.tender = SimpleNamespace(
            id=uuid4(),
            submission_deadline=self.now + timedelta(days=1),
        )

        self.quotation = SimpleNamespace(
            id=uuid4(),
            tender_id=self.tender.id,
            supplier_organization_id=self.context.organization_id,
            schema_version="1.0",
            status="draft",
            confirmed_by=None,
            submitted_at=None,
            submission_sequence=None,
            updated_at=self.now,
            supplier_name="Synthetic Supplier",
            quotation_reference="QT-001",
            currency="LKR",
            quotation_date=self.today,
            valid_until=self.today + timedelta(days=30),
            delivery_days=7,
            subtotal_minor=500000,
            tax_minor=90000,
            discount_minor=10000,
            total_price_minor=580000,
        )

        self.tender_item_id = uuid4()

        self.item = SimpleNamespace(
            position=1,
            tender_item_id=self.tender_item_id,
            description="Test equipment",
            quantity=2,
            unit_price_minor=250000,
            line_total_minor=500000,
            specifications={"memory_gb": 16},
            warranty_months=12,
        )

        self.document = SimpleNamespace(
            id=uuid4(),
            storage_bucket=STORAGE_BUCKET,
            content_type="application/pdf",
            document_hash="a" * 64,
            file_size_bytes=100,
        )

        self.document.storage_path = build_storage_key(
            self.quotation.id,
            self.document.id,
        )

        result = AIExtractionResponse(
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

        self.extraction = SimpleNamespace(
            id=uuid4(),
            schema_version="1.0",
            extraction_status="needs_review",
            review_status="pending",
            reviewed_by=None,
            reviewed_at=None,
            completed_at=self.now,
            error_code=None,
            raw_result=result.model_dump(mode="json"),
        )

        self.request = QuotationConfirmRequest(
            expected_updated_at=self.now,
            document_id=self.document.id,
            extraction_id=self.extraction.id,
            acknowledged=True,
        )

        self.db = Mock()

        def scalar(value):

            query = Mock()
            query.scalar_one_or_none.return_value = value
            return query

        def scalars(values):

            query = Mock()
            query.scalars.return_value.all.return_value = values
            return query

        self.ownership_query = scalar(self.tender.id)
        self.quotation_query = scalar(self.quotation)
        self.commitment_query = scalar(None)
        self.document_query = scalar(self.document)
        self.extraction_query = scalar(self.extraction)

        self.db.execute.side_effect = [
            self.ownership_query,
            self.quotation_query,
            self.commitment_query,
            self.document_query,
            self.extraction_query,
            scalars([self.item]),
            scalars([self.tender_item_id]),
        ]

        self.storage = Mock()

        patcher = patch(
            f"{MODULE}.lock_open_tender",
            return_value=self.tender,
        )

        self.lock = patcher.start()

        self.addCleanup(patcher.stop)

    def validate(self):

        validate_complete_quotation(
            self.quotation,
            [self.item],
            {self.tender_item_id},
            today=self.today,
        )

    def invoke(self, context=None, request=None):

        return confirm_quotation(
            self.db,
            context or self.context,
            self.quotation.id,
            request or self.request,
            storage=self.storage,
        )

    def rejected(self, status, **kwargs):

        with self.assertRaises(HTTPException) as caught:

            self.invoke(**kwargs)

        self.assertEqual(caught.exception.status_code, status)

        self.db.commit.assert_not_called()

        self.db.rollback.assert_called_once()

        self.assertIsNone(self.quotation.confirmed_by)

    def test_valid_financial_data(self):

        self.validate()

    def test_missing_financial_fields(self):

        self.quotation.tax_minor = None

        self.rejected(422)

    def test_line_total_mismatch(self):

        self.item.line_total_minor = 1

        self.rejected(422)

    def test_subtotal_mismatch(self):

        self.quotation.subtotal_minor = 1

        self.rejected(422)

    def test_final_total_mismatch(self):

        self.quotation.total_price_minor = 1

        self.rejected(422)

    def test_expired_quotation(self):

        self.quotation.valid_until = (
            self.today - timedelta(days=1)
        )

        self.rejected(422)

    def test_foreign_tender_item(self):

        self.item.tender_item_id = uuid4()

        self.rejected(422)

    def test_unsafe_integer(self):

        self.item.unit_price_minor = 9007199254740992

        self.rejected(422)

    def test_successful_confirmation(self):

        original = copy.deepcopy(
            self.extraction.raw_result
        )

        response = self.invoke()

        self.assertTrue(response.is_confirmed)

        self.assertEqual(
            self.quotation.confirmed_by,
            self.context.user_id,
        )

        self.assertEqual(
            self.extraction.review_status,
            "reviewed",
        )

        self.assertEqual(
            self.extraction.reviewed_by,
            self.context.user_id,
        )

        self.assertEqual(
            self.extraction.raw_result,
            original,
        )

        self.assertEqual(self.quotation.status, "draft")

        self.assertIsNone(self.quotation.submitted_at)

        self.assertIsNone(self.quotation.submission_sequence)

        self.assertGreater(
            self.quotation.updated_at,
            self.now,
        )

        self.storage.read_verified.assert_called_once()

        audit, = [
            call.args[0]
            for call in self.db.add.call_args_list
            if isinstance(call.args[0], AuditLog)
        ]

        self.assertEqual(
            audit.event_type,
            "QUOTATION_CONFIRMED",
        )

        self.assertEqual(
            audit.event_details["document_id"],
            str(self.document.id),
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

        self.ownership_query.scalar_one_or_none.return_value = None

        self.rejected(404)

    def test_stale_revision(self):

        request = self.request.model_copy(
            update={
                "expected_updated_at":
                    self.now - timedelta(seconds=1)
            }
        )

        self.rejected(409, request=request)

    def test_already_confirmed(self):

        self.quotation.confirmed_by = self.context.user_id

        with self.assertRaises(HTTPException) as caught:

            self.invoke()

        self.assertEqual(caught.exception.status_code, 409)

        self.db.commit.assert_not_called()

    def test_existing_commitment(self):

        self.commitment_query.scalar_one_or_none.return_value = uuid4()

        self.rejected(409)

    def test_foreign_document(self):

        self.document_query.scalar_one_or_none.return_value = None

        self.rejected(404)

    def test_foreign_extraction(self):

        self.extraction_query.scalar_one_or_none.return_value = None

        self.rejected(404)

    def test_processing_extraction(self):

        self.extraction.extraction_status = "processing"

        self.rejected(409)

    def test_tampered_extraction_identity(self):

        self.extraction.raw_result["quotation_id"] = str(uuid4())

        self.rejected(409)

    def test_document_integrity_failure(self):

        self.storage.read_verified.side_effect = (
            DocumentStorageError(
                "DOCUMENT_INTEGRITY_FAILED"
            )
        )

        self.rejected(503)

    def test_commit_failure_rolls_back(self):

        self.db.commit.side_effect = RuntimeError(
            "Synthetic commit failure"
        )

        with self.assertRaises(RuntimeError):

            self.invoke()

        self.db.rollback.assert_called_once()

    def test_acknowledgement_required(self):

        with self.assertRaises(ValidationError):

            QuotationConfirmRequest(
                expected_updated_at=self.now,
                document_id=self.document.id,
                extraction_id=self.extraction.id,
                acknowledged=False,
            )

    def test_client_status_injection(self):

        data = self.request.model_dump()

        data["status"] = "accepted"

        with self.assertRaises(ValidationError):

            QuotationConfirmRequest.model_validate(data)


if __name__ == "__main__":

    unittest.main(verbosity=2)
