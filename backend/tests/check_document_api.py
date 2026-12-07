"""Isolated document HTTP API tests."""

import unittest

from datetime import datetime, timezone
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.api.documents import (
    router,
    DocumentUploadLimitMiddleware,
)

from app.core.authorization import (
    OrganizationContext,
    require_supplier,
)

from app.core.database import get_db

from app.schemas.document import (
    QuotationDocumentResponse,
    QuotationDocumentUploadResponse,
)


MODULE = "app.api.documents"


class DocumentAPITests(unittest.TestCase):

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

        self.path = (
            f"/api/v1/quotations/{self.quotation_id}"
            "/documents"
        )

        self.now = datetime.now(timezone.utc)

        self.pdf = b"%PDF-1.7\nSynthetic API fixture\n"

        self.document = QuotationDocumentResponse(
            id=self.document_id,
            quotation_id=self.quotation_id,
            original_filename="quotation.pdf",
            content_type="application/pdf",
            file_size_bytes=len(self.pdf),
            document_hash="a" * 64,
            created_at=self.now,
        )

        self.result = QuotationDocumentUploadResponse(
            document=self.document,
            quotation_updated_at=self.now,
        )

        self.app = FastAPI()

        # Small limit for isolated request-size tests.

        self.app.add_middleware(
            DocumentUploadLimitMiddleware,
            max_body_bytes=4096,
        )

        self.app.include_router(router)

        self.db = Mock()

        self.app.dependency_overrides[get_db] = (
            lambda: self.db
        )

        self.app.dependency_overrides[
            require_supplier
        ] = lambda: self.context

        self.client = TestClient(self.app)

        self.addCleanup(self.client.close)

        self.storage = self.start_patch(
            "PrivatePDFStorage.from_env",
            return_value=Mock(),
        )

        self.upload = self.start_patch(
            "upload_quotation_document",
            return_value=self.result,
        )

        self.list_documents = self.start_patch(
            "list_quotation_documents",
            return_value=[self.document],
        )

    def start_patch(self, name, **kwargs):

        patcher = patch(
            f"{MODULE}.{name}",
            **kwargs,
        )

        result = patcher.start()

        self.addCleanup(patcher.stop)

        return result

    def post(
        self,
        pdf=None,
        filename="quotation.pdf",
        media_type="application/pdf",
        revision=None,
    ):

        return self.client.post(
            self.path,
            data={
                "expected_updated_at": (
                    self.now.isoformat()
                    if revision is None
                    else revision
                ),
            },
            files={
                "file": (
                    filename,
                    self.pdf if pdf is None else pdf,
                    media_type,
                ),
            },
        )

    def test_successful_multipart_upload(self):

        response = self.post()

        self.assertEqual(response.status_code, 201)

        self.assertEqual(
            response.json()["document"]["id"],
            str(self.document_id),
        )

        arguments = self.upload.call_args.kwargs

        self.assertEqual(
            arguments["pdf_bytes"],
            self.pdf,
        )

        self.assertEqual(
            arguments["expected_updated_at"],
            self.now,
        )

        self.assertEqual(
            arguments["quotation_id"],
            self.quotation_id,
        )

        self.assertEqual(
            arguments["context"],
            self.context,
        )

        self.assertEqual(
            response.headers["Cache-Control"],
            "no-store",
        )

        self.assertNotIn(
            "storage_path",
            response.json()["document"],
        )

        self.upload.assert_called_once()

    def test_document_listing(self):

        response = self.client.get(self.path)

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.json()[0]["id"],
            str(self.document_id),
        )

        self.list_documents.assert_called_once_with(
            db=self.db,
            context=self.context,
            quotation_id=self.quotation_id,
        )

        self.assertEqual(
            response.headers["Cache-Control"],
            "no-store",
        )

    def test_missing_file(self):

        response = self.client.post(
            self.path,
            data={
                "expected_updated_at": self.now.isoformat()
            },
        )

        self.assertEqual(response.status_code, 422)

        self.upload.assert_not_called()

    def test_missing_revision(self):

        response = self.client.post(
            self.path,
            files={
                "file": (
                    "quotation.pdf",
                    self.pdf,
                    "application/pdf",
                ),
            },
        )

        self.assertEqual(response.status_code, 422)

        self.upload.assert_not_called()

    def test_invalid_revision(self):

        response = self.post(
            revision="not-a-timestamp"
        )

        self.assertEqual(response.status_code, 422)

        self.upload.assert_not_called()

    def test_naive_revision(self):

        response = self.post(
            revision="2026-12-07T09:00:00"
        )

        self.assertEqual(response.status_code, 422)

        self.upload.assert_not_called()

    def test_oversized_request(self):

        response = self.post(
            pdf=b"%PDF-" + b"x" * 4096
        )

        self.assertEqual(response.status_code, 413)

        self.upload.assert_not_called()

    def test_streamed_request_size_limit(self):

        def chunks():
            yield b"x" * 3000
            yield b"x" * 3000

        response = self.client.post(
            self.path,
            content=chunks(),
            headers={
                "Content-Type": "application/octet-stream"
            },
        )

        self.assertEqual(response.status_code, 413)

        self.upload.assert_not_called()

    def test_individual_file_size_limit(self):

        with patch(
            f"{MODULE}.MAX_PDF_BYTES",
            8,
        ):

            response = self.post()

        self.assertEqual(response.status_code, 413)

        self.upload.assert_not_called()

    def test_unauthorized_supplier_context(self):

        def denied():
            raise HTTPException(403, "Access denied.")

        self.app.dependency_overrides[
            require_supplier
        ] = denied

        response = self.post()

        self.assertEqual(response.status_code, 403)

        self.upload.assert_not_called()

    def test_stale_quotation_conflict(self):

        self.upload.side_effect = HTTPException(
            409,
            "Quotation changed. Reload before uploading.",
        )

        response = self.post()

        self.assertEqual(response.status_code, 409)

        self.assertEqual(
            response.headers["Cache-Control"],
            "no-store",
        )

    def test_inaccessible_document_listing(self):

        self.list_documents.side_effect = HTTPException(
            404,
            "Quotation not found.",
        )

        response = self.client.get(self.path)

        self.assertEqual(response.status_code, 404)

    def test_storage_unavailable(self):

        from app.services.document_storage import (
            DocumentStorageError,
        )

        self.storage.side_effect = DocumentStorageError(
            "STORAGE_NOT_CONFIGURED"
        )

        response = self.post()

        self.assertEqual(response.status_code, 503)

        self.upload.assert_not_called()


if __name__ == "__main__":
    unittest.main(verbosity=2)
