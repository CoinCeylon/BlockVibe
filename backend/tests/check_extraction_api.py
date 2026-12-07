"""AI extraction HTTP and retrieval tests."""

import os
import unittest

from datetime import datetime, timezone
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.api.extractions import router

from app.core.authorization import (
    OrganizationContext,
    require_supplier,
)

from app.core.database import get_db

from app.models import AIExtraction

from app.schemas.ai_extraction import AIExtractionResponse

from app.schemas.extraction import ExtractionAttemptResponse

from app.services.document_storage import DocumentStorageError

from app.services.extraction_service import (
    list_document_extractions,
)


MODULE = "app.api.extractions"


class ExtractionAPITests(unittest.TestCase):

    def setUp(self):

        self.now = datetime.now(timezone.utc)

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Supplier",
            "supplier",
            "supplier",
        )

        self.quotation_id = uuid4()
        self.document_id = uuid4()
        self.extraction_id = uuid4()

        self.path = (
            f"/api/v1/quotations/{self.quotation_id}"
            f"/documents/{self.document_id}"
        )

        self.result = ExtractionAttemptResponse(
            extraction_id=self.extraction_id,
            document_id=self.document_id,
            quotation_id=self.quotation_id,
            extraction_status="failed",
            review_status="pending",
            result=None,
            processing_time_ms=100,
            error_code="AI_TRANSPORT_FAILED",
            completed_at=self.now,
        )

        self.db = Mock()

        self.app = FastAPI()
        self.app.include_router(router)

        self.app.dependency_overrides[get_db] = (
            lambda: self.db
        )

        self.app.dependency_overrides[require_supplier] = (
            lambda: self.context
        )

        self.client = TestClient(self.app)
        self.addCleanup(self.client.close)

        self.env = patch.dict(
            os.environ,
            {
                "FAIRTENDER_AI_TOKEN": "a" * 43,
                "AI_SERVICE_URL": "http://127.0.0.1:8001",
            },
        )

        self.env.start()
        self.addCleanup(self.env.stop)

        self.ai = self.start_patch(
            "AIClient",
            return_value=Mock(),
        )

        self.storage = self.start_patch(
            "PrivatePDFStorage.from_env",
            return_value=Mock(),
        )

        self.run = self.start_patch(
            "run_document_extraction",
            return_value=self.result,
        )

        self.history = self.start_patch(
            "list_document_extractions",
            return_value=[self.result],
        )

    def start_patch(self, name, **kwargs):

        patcher = patch(
            f"{MODULE}.{name}",
            **kwargs,
        )

        value = patcher.start()
        self.addCleanup(patcher.stop)

        return value

    def post(self, body=None):

        if body is None:

            body = {
                "expected_updated_at": self.now.isoformat()
            }

        return self.client.post(
            self.path + "/extract",
            json=body,
        )

    def test_extraction_request(self):

        def execute(**kwargs):

            self.db.close.assert_called_once()

            self.assertEqual(
                kwargs["quotation_id"],
                self.quotation_id,
            )

            self.assertEqual(
                kwargs["document_id"],
                self.document_id,
            )

            self.assertEqual(
                kwargs["expected_updated_at"],
                self.now,
            )

            self.assertEqual(
                kwargs["context"],
                self.context,
            )

            return self.result

        self.run.side_effect = execute

        response = self.post()

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.json()["extraction_status"],
            "failed",
        )

        self.assertEqual(
            response.headers["Cache-Control"],
            "no-store",
        )

        self.run.assert_called_once()

    def test_invalid_revision(self):

        response = self.post({
            "expected_updated_at": "invalid"
        })

        self.assertEqual(response.status_code, 422)
        self.run.assert_not_called()

    def test_missing_revision(self):

        response = self.post({})

        self.assertEqual(response.status_code, 422)
        self.run.assert_not_called()

    def test_client_result_injection(self):

        response = self.post({
            "expected_updated_at": self.now.isoformat(),
            "extraction_status": "extracted",
        })

        self.assertEqual(response.status_code, 422)
        self.run.assert_not_called()

    def test_unauthorized_request(self):

        def denied():

            raise HTTPException(403, "Access denied.")

        self.app.dependency_overrides[
            require_supplier
        ] = denied

        response = self.post()

        self.assertEqual(response.status_code, 403)
        self.run.assert_not_called()

    def test_missing_ai_configuration(self):

        # Use the real configuration constructor.

        from app.services.ai_client import AIClient

        with (
            patch(f"{MODULE}.AIClient", AIClient),
            patch.dict(
                os.environ,
                {"FAIRTENDER_AI_TOKEN": ""},
            ),
        ):

            response = self.post()

        self.assertEqual(response.status_code, 503)
        self.run.assert_not_called()

    def test_storage_unavailable(self):

        self.storage.side_effect = DocumentStorageError(
            "STORAGE_NOT_CONFIGURED"
        )

        response = self.post()

        self.assertEqual(response.status_code, 503)
        self.run.assert_not_called()

    def test_extraction_conflict(self):

        self.run.side_effect = HTTPException(
            409,
            "An extraction already exists.",
        )

        response = self.post()

        self.assertEqual(response.status_code, 409)

        self.assertEqual(
            response.headers["Cache-Control"],
            "no-store",
        )

    def test_extraction_history(self):

        response = self.client.get(
            self.path + "/extractions"
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.json()[0]["extraction_id"],
            str(self.extraction_id),
        )

        self.assertEqual(
            response.headers["Cache-Control"],
            "no-store",
        )

        self.history.assert_called_once_with(
            db=self.db,
            context=self.context,
            quotation_id=self.quotation_id,
            document_id=self.document_id,
        )


class ExtractionRetrievalTests(unittest.TestCase):

    def setUp(self):

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Supplier",
            "supplier",
            "supplier",
        )

        self.quotation_id = uuid4()
        self.document_id = uuid4()
        self.tender_id = uuid4()

        self.result = AIExtractionResponse(
            schema_version="1.0",
            quotation_id=self.quotation_id,
            tender_id=self.tender_id,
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

        self.record = AIExtraction(
            id=uuid4(),
            document_id=self.document_id,
            schema_version="1.0",
            extraction_status="needs_review",
            review_status="pending",
            raw_result=self.result.model_dump(mode="json"),
            processing_time_ms=100,
            error_code=None,
            completed_at=datetime.now(timezone.utc),
        )

        self.db = Mock()

        self.ownership = Mock()

        self.ownership.scalar_one_or_none.return_value = (
            self.document_id
        )

        self.records = Mock()

        self.records.all.return_value = [
            (self.record, self.tender_id)
        ]

        self.db.execute.side_effect = [
            self.ownership,
            self.records,
        ]

    def invoke(self):

        return list_document_extractions(
            self.db,
            self.context,
            self.quotation_id,
            self.document_id,
        )

    def test_owned_result_retrieval(self):

        result, = self.invoke()

        self.assertEqual(result.result, self.result)

        self.assertEqual(
            result.extraction_status,
            "needs_review",
        )

        self.db.commit.assert_not_called()

    def test_foreign_document_rejected(self):

        self.ownership.scalar_one_or_none.return_value = None

        with self.assertRaises(HTTPException) as caught:

            self.invoke()

        self.assertEqual(caught.exception.status_code, 404)
        self.db.execute.assert_called_once()

    def test_inconsistent_result_rejected(self):

        self.record.raw_result["quotation_id"] = str(uuid4())

        with self.assertRaises(HTTPException) as caught:

            self.invoke()

        self.assertEqual(caught.exception.status_code, 503)

    def test_processing_result_retrieval(self):

        self.record.extraction_status = "processing"
        self.record.raw_result = None
        self.record.processing_time_ms = None
        self.record.completed_at = None

        result, = self.invoke()

        self.assertEqual(
            result.extraction_status,
            "processing",
        )

        self.assertIsNone(result.result)


if __name__ == "__main__":
    unittest.main(verbosity=2)
