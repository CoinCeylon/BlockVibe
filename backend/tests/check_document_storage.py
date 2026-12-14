
"""Isolated private PDF storage tests."""

import hashlib
import os
import tempfile
import unittest

from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

from app.services.document_storage import (
    MAX_PDF_BYTES,
    STORAGE_BUCKET,
    DocumentStorageError,
    PrivatePDFStorage,
    build_storage_key,
)


class DocumentStorageTests(unittest.TestCase):

    def setUp(self):

        self.directory = tempfile.TemporaryDirectory()

        self.addCleanup(self.directory.cleanup)

        self.root = Path(
            self.directory.name
        ).resolve()

        self.storage = PrivatePDFStorage(
            self.root
        )

        self.quotation_id = uuid4()
        self.document_id = uuid4()

        # Synthetic bytes for storage validation only.
        # This is not a fully parsed PDF document.

        self.pdf = (
            b"%PDF-1.7\n"
            b"Synthetic quotation fixture\n"
            b"%%EOF\n"
        )

        self.arguments = {
            "quotation_id": self.quotation_id,

            "document_id": self.document_id,

            "filename": "quotation.pdf",

            "content_type": "application/pdf",

            "pdf_bytes": self.pdf,
        }

    def store(self, **changes):

        return self.storage.store(
            **{
                **self.arguments,
                **changes,
            }
        )

    def read(self, metadata, **changes):

        arguments = {
            "quotation_id": self.quotation_id,

            "document_id": self.document_id,

            "expected_size": metadata.file_size_bytes,

            "expected_hash": metadata.document_hash,
        }

        return self.storage.read_verified(
            **{
                **arguments,
                **changes,
            }
        )

    def rejected(self, code, **changes):

        with self.assertRaises(
            DocumentStorageError
        ) as caught:

            self.store(**changes)

        self.assertEqual(
            caught.exception.code,
            code,
        )

    # TEST 1: Successful PDF storage.

    def test_successful_storage(self):

        result = self.store()

        self.assertEqual(
            result.storage_bucket,
            STORAGE_BUCKET,
        )

        self.assertEqual(
            result.original_filename,
            "quotation.pdf",
        )

        self.assertEqual(
            result.file_size_bytes,
            len(self.pdf),
        )

        self.assertEqual(
            result.document_hash,
            hashlib.sha256(self.pdf).hexdigest(),
        )

        path = self.root / result.storage_path

        self.assertTrue(path.is_file())

        self.assertEqual(
            path.read_bytes(),
            self.pdf,
        )

    # TEST 2: Generated storage key.

    def test_backend_generated_path(self):

        result = self.store(
            filename="Supplier A.PDF"
        )

        self.assertEqual(
            result.storage_path,
            f"{self.quotation_id}/{self.document_id}.pdf",
        )

        self.assertNotIn(
            "Supplier A",
            result.storage_path,
        )

    # TEST 3: Unsafe filename rejection.

    def test_invalid_filenames(self):

        for filename in (
            "../quotation.pdf",
            "..\\quotation.pdf",
            "C:\\quotation.pdf",
            "/quotation.pdf",
            "quotation.exe",
            "",
            " quotation.pdf",
            "quotation\x00.pdf",
        ):

            with self.subTest(filename=filename):

                self.rejected(
                    "INVALID_FILENAME",
                    filename=filename,
                )

        self.assertEqual(
            list(self.root.iterdir()),
            [],
        )

    # TEST 4: Incorrect content type.

    def test_invalid_content_type(self):

        self.rejected(
            "INVALID_CONTENT_TYPE",
            content_type="image/png",
        )

    # TEST 5: Empty document.

    def test_empty_document(self):

        self.rejected(
            "EMPTY_DOCUMENT",
            pdf_bytes=b"",
        )

    # TEST 6: Oversized document.

    def test_oversized_document(self):

        oversized = (
            b"%PDF-"
            + b"x" * MAX_PDF_BYTES
        )

        self.rejected(
            "PDF_TOO_LARGE",
            pdf_bytes=oversized,
        )

    # TEST 7: Invalid PDF signature.

    def test_invalid_pdf_signature(self):

        self.rejected(
            "INVALID_PDF_SIGNATURE",
            pdf_bytes=b"Not a PDF",
        )

    # TEST 8: Existing document cannot be overwritten.

    def test_overwrite_rejected(self):

        metadata = self.store()

        self.rejected(
            "DOCUMENT_ALREADY_EXISTS",
            pdf_bytes=b"%PDF-1.7\nReplacement",
        )

        self.assertEqual(
            self.read(metadata),
            self.pdf,
        )

    # TEST 9: Different quotations remain separate.

    def test_quotation_storage_isolation(self):

        first = self.store()

        second = self.store(
            quotation_id=uuid4()
        )

        self.assertNotEqual(
            first.storage_path,
            second.storage_path,
        )

        self.assertTrue(
            (self.root / first.storage_path).is_file()
        )

        self.assertTrue(
            (self.root / second.storage_path).is_file()
        )

    # TEST 10: Read original verified PDF.

    def test_verified_read(self):

        metadata = self.store()

        self.assertEqual(
            self.read(metadata),
            self.pdf,
        )

    # TEST 11: Detect modified document contents.

    def test_tampered_document(self):

        metadata = self.store()

        path = self.root / metadata.storage_path

        modified = self.pdf.replace(
            b"Synthetic",
            b"Different",
        )

        self.assertEqual(
            len(modified),
            len(self.pdf),
        )

        path.write_bytes(modified)

        with self.assertRaises(
            DocumentStorageError
        ) as caught:

            self.read(metadata)

        self.assertEqual(
            caught.exception.code,
            "DOCUMENT_INTEGRITY_FAILED",
        )

    # TEST 12: Detect incorrect metadata.

    def test_invalid_metadata(self):

        metadata = self.store()

        with self.assertRaises(
            DocumentStorageError
        ) as caught:

            self.read(
                metadata,
                expected_hash="invalid",
            )

        self.assertEqual(
            caught.exception.code,
            "INVALID_DOCUMENT_METADATA",
        )

    # TEST 13: Detect missing document.

    def test_missing_document(self):

        metadata = self.store()

        (self.root / metadata.storage_path).unlink()

        with self.assertRaises(
            DocumentStorageError
        ) as caught:

            self.read(metadata)

        self.assertEqual(
            caught.exception.code,
            "DOCUMENT_UNAVAILABLE",
        )

    # TEST 14: Reject invalid identifiers.

    def test_invalid_identifiers(self):

        with self.assertRaises(
            DocumentStorageError
        ) as caught:

            build_storage_key(
                "../outside",
                self.document_id,
            )

        self.assertEqual(
            caught.exception.code,
            "INVALID_DOCUMENT_IDENTIFIER",
        )

    # TEST 15: Load private configuration.

    def test_environment_configuration(self):

        with patch.dict(
            os.environ,
            {
                "FAIRTENDER_STORAGE_ROOT":
                    str(self.root)
            },
        ):

            storage = PrivatePDFStorage.from_env()

            self.assertIsInstance(
                storage,
                PrivatePDFStorage,
            )

    # TEST 16: Missing configuration rejected.

    def test_missing_configuration(self):

        with patch.dict(
            os.environ,
            {},
            clear=True,
        ):

            with self.assertRaises(
                DocumentStorageError
            ) as caught:

                PrivatePDFStorage.from_env()

        self.assertEqual(
            caught.exception.code,
            "STORAGE_NOT_CONFIGURED",
        )


if __name__ == "__main__":

    unittest.main(verbosity=2)
