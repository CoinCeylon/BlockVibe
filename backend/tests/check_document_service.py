
"""Quotation document service and storage integration tests."""

import tempfile
import unittest

from dataclasses import replace

from datetime import datetime, timedelta, timezone

from pathlib import Path

from unittest.mock import Mock, patch

from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext

from app.models import (
    AuditLog,
    Quotation,
    QuotationDocument,
    Tender,
)

from app.services.document_storage import (
    DocumentStorageError,
    PrivatePDFStorage,
)

from app.services.document_service import (
    MAX_DOCUMENTS_PER_QUOTATION,
    upload_quotation_document,
    list_quotation_documents,
)


MODULE = "app.services.document_service"


class DocumentServiceTests(unittest.TestCase):

    def setUp(self):

        self.directory = tempfile.TemporaryDirectory()

        self.addCleanup(self.directory.cleanup)

        self.root = Path(
            self.directory.name
        ).resolve()

        self.storage = PrivatePDFStorage(
            self.root
        )

        self.context = OrganizationContext(
            uuid4(),

            uuid4(),

            "Synthetic Supplier",

            "supplier",

            "supplier",
        )

        self.now = datetime.now(timezone.utc)

        self.tender = Tender(
            id=uuid4(),

            status="published",

            submission_deadline=(
                self.now + timedelta(days=1)
            ),
        )

        self.quotation = Quotation(
            id=uuid4(),

            tender_id=self.tender.id,

            supplier_organization_id=(
                self.context.organization_id
            ),

            status="draft",

            confirmed_by=None,

            submitted_at=None,

            submission_sequence=None,

            updated_at=self.now,
        )

        self.pdf = (
            b"%PDF-1.7\n"
            b"Synthetic quotation document\n"
            b"%%EOF\n"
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

        self.count_query = Mock()

        self.count_query.scalar_one.return_value = 0

        self.db.execute.side_effect = [
            self.tender_query,

            self.quotation_query,

            self.commitment_query,

            self.count_query,
        ]

        self.lock_patcher = patch(
            f"{MODULE}.lock_open_tender",
            return_value=self.tender,
        )

        self.lock_tender = self.lock_patcher.start()

        self.addCleanup(self.lock_patcher.stop)


    def invoke(self, **changes):

        arguments = {
            "db": self.db,

            "context": self.context,

            "quotation_id": self.quotation.id,

            "expected_updated_at": self.now,

            "filename": "quotation.pdf",

            "content_type": "application/pdf",

            "pdf_bytes": self.pdf,

            "storage": self.storage,
        }

        return upload_quotation_document(
            **{
                **arguments,
                **changes,
            }
        )


    def stored_files(self):

        return list(
            self.root.rglob("*.pdf")
        )


    def added(self, model):

        return [
            call.args[0]

            for call in self.db.add.call_args_list

            if isinstance(call.args[0], model)
        ]


    def rejected(self, status, **changes):

        with self.assertRaises(HTTPException) as caught:

            self.invoke(**changes)

        self.assertEqual(
            caught.exception.status_code,
            status,
        )

        self.db.commit.assert_not_called()

        self.db.rollback.assert_called_once()

        self.assertEqual(
            self.stored_files(),
            [],
        )


    # TEST 1: Successful storage and metadata creation.

    def test_successful_upload(self):

        result = self.invoke()

        document, = self.added(QuotationDocument)

        audit, = self.added(AuditLog)

        self.assertEqual(
            result.document.id,
            document.id,
        )

        self.assertEqual(
            document.quotation_id,
            self.quotation.id,
        )

        self.assertEqual(
            document.uploaded_by,
            self.context.user_id,
        )

        self.assertEqual(
            document.file_size_bytes,
            len(self.pdf),
        )

        self.assertEqual(
            result.document.document_hash,
            document.document_hash,
        )

        self.assertEqual(
            len(self.stored_files()),
            1,
        )

        original = self.storage.read_verified(
            quotation_id=self.quotation.id,

            document_id=document.id,

            expected_size=document.file_size_bytes,

            expected_hash=document.document_hash,
        )

        self.assertEqual(original, self.pdf)

        self.assertGreater(
            self.quotation.updated_at,
            self.now,
        )

        self.assertEqual(
            result.quotation_updated_at,
            self.quotation.updated_at,
        )

        self.assertNotIn(
            "storage_path",
            result.document.model_dump(),
        )

        self.assertNotIn(
            "storage_bucket",
            result.document.model_dump(),
        )

        self.assertEqual(
            audit.event_type,
            "QUOTATION_DOCUMENT_UPLOADED",
        )

        self.assertNotIn(
            "original_filename",
            audit.event_details,
        )

        self.db.commit.assert_called_once()

        self.db.rollback.assert_not_called()


    # TEST 2: Buyer cannot upload.

    def test_buyer_rejected(self):

        buyer = replace(
            self.context,

            role="buyer",

            organization_type="buyer",
        )

        self.rejected(
            403,
            context=buyer,
        )

        self.db.execute.assert_not_called()


    # TEST 3: Foreign or missing quotation.

    def test_inaccessible_quotation(self):

        self.tender_query.scalar_one_or_none.return_value = None

        self.rejected(404)


    # TEST 4: Closed or unavailable tender.

    def test_closed_tender(self):

        self.lock_tender.side_effect = HTTPException(
            404,
            "Tender not available.",
        )

        self.rejected(404)


    # TEST 5: Outdated quotation revision.

    def test_stale_revision(self):

        self.rejected(
            409,

            expected_updated_at=(
                self.now - timedelta(seconds=1)
            ),
        )


    # TEST 6: Submitted quotation cannot be modified.

    def test_submitted_quotation(self):

        self.quotation.status = "accepted"

        self.rejected(409)


    # TEST 7: Confirmed quotation cannot be modified.

    def test_confirmed_quotation(self):

        self.quotation.confirmed_by = uuid4()

        self.rejected(409)


    # TEST 8: Existing bid commitment.

    def test_committed_quotation(self):

        self.commitment_query.scalar_one_or_none.return_value = (
            uuid4()
        )

        self.rejected(409)


    # TEST 9: Document count restriction.

    def test_document_limit(self):

        self.count_query.scalar_one.return_value = (
            MAX_DOCUMENTS_PER_QUOTATION
        )

        self.rejected(409)


    # TEST 10: Invalid PDF rejected.

    def test_invalid_pdf(self):

        self.rejected(
            422,

            pdf_bytes=b"Not a PDF",
        )

        self.db.execute.assert_not_called()


    # TEST 11: Timezone-naive revision rejected.

    def test_invalid_revision_timezone(self):

        self.rejected(
            422,

            expected_updated_at=(
                self.now.replace(tzinfo=None)
            ),
        )


    # TEST 12: Storage unavailable.

    def test_storage_failure(self):

        with patch.object(
            self.storage,

            "store",

            side_effect=DocumentStorageError(
                "DOCUMENT_WRITE_FAILED"
            ),
        ):

            self.rejected(503)


    # TEST 13: Failure before database commit.
    # The newly written file must be removed.

    def test_flush_failure_cleans_file(self):

        self.db.flush.side_effect = RuntimeError(
            "Synthetic database flush failure"
        )

        with self.assertRaises(RuntimeError):

            self.invoke()

        self.db.rollback.assert_called_once()

        self.db.commit.assert_not_called()

        self.assertEqual(
            self.stored_files(),
            [],
        )


    # TEST 14: Uncertain database commit.
    # Preserve the original file for reconciliation.

    def test_commit_failure_preserves_file(self):

        self.db.commit.side_effect = RuntimeError(
            "Synthetic uncertain commit outcome"
        )

        with self.assertLogs(
            MODULE,
            level="ERROR",
        ) as logs:

            with self.assertRaises(RuntimeError):

                self.invoke()

        self.db.rollback.assert_called_once()

        self.assertEqual(
            len(self.stored_files()),
            1,
        )

        self.assertTrue(
            any(
                "Document reconciliation required" in entry

                for entry in logs.output
            )
        )


    # TEST 15: Owned document metadata listing.

    def test_list_owned_documents(self):

        upload = self.invoke()

        document, = self.added(QuotationDocument)

        ownership_query = Mock()

        ownership_query.scalar_one_or_none.return_value = (
            self.quotation.id
        )

        documents_query = Mock()

        documents_query.scalars.return_value.all.return_value = [
            document
        ]

        read_db = Mock(spec=Session)

        read_db.execute.side_effect = [
            ownership_query,
            documents_query,
        ]

        result = list_quotation_documents(
            read_db,

            self.context,

            self.quotation.id,
        )

        self.assertEqual(
            len(result),
            1,
        )

        self.assertEqual(
            result[0].id,

            upload.document.id,
        )

        self.assertNotIn(
            "storage_path",

            result[0].model_dump(),
        )

        read_db.commit.assert_not_called()


    # TEST 16: Foreign document listing rejected.

    def test_foreign_document_listing(self):

        ownership_query = Mock()

        ownership_query.scalar_one_or_none.return_value = None

        read_db = Mock(spec=Session)

        read_db.execute.return_value = ownership_query

        with self.assertRaises(HTTPException) as caught:

            list_quotation_documents(
                read_db,

                self.context,

                uuid4(),
            )

        self.assertEqual(
            caught.exception.status_code,
            404,
        )

        read_db.execute.assert_called_once()

        read_db.commit.assert_not_called()


if __name__ == "__main__":

    unittest.main(verbosity=2)
