
"""Backend-controlled private quotation PDF storage."""

import hashlib
import hmac
import os
import re
import unicodedata

from dataclasses import dataclass
from pathlib import Path
from uuid import UUID


MAX_PDF_BYTES = 20 * 1024 * 1024

STORAGE_BUCKET = "local-private-quotation-documents"

HASH_PATTERN = re.compile(r"[0-9a-f]{64}")


class DocumentStorageError(Exception):
    """Safe storage error without confidential path details."""

    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


@dataclass(frozen=True)
class StoredPDF:

    storage_bucket: str
    storage_path: str
    original_filename: str
    content_type: str
    file_size_bytes: int
    document_hash: str


def validate_filename(filename: str) -> str:

    if (
        not isinstance(filename, str)
        or not filename.strip()
        or len(filename) > 255
        or filename != filename.strip()
        or "/" in filename
        or "\\" in filename
        or ":" in filename
        or filename in (".", "..")
        or not filename.lower().endswith(".pdf")
        or any(
            unicodedata.category(char).startswith("C")
            for char in filename
        )
    ):

        raise DocumentStorageError(
            "INVALID_FILENAME"
        )

    return filename


def validate_pdf(
    filename: str,
    content_type: str,
    pdf_bytes: bytes,
) -> None:

    validate_filename(filename)

    if content_type != "application/pdf":

        raise DocumentStorageError(
            "INVALID_CONTENT_TYPE"
        )

    if type(pdf_bytes) is not bytes or not pdf_bytes:

        raise DocumentStorageError(
            "EMPTY_DOCUMENT"
        )

    if len(pdf_bytes) > MAX_PDF_BYTES:

        raise DocumentStorageError(
            "PDF_TOO_LARGE"
        )

    if not pdf_bytes.startswith(b"%PDF-"):

        raise DocumentStorageError(
            "INVALID_PDF_SIGNATURE"
        )


def build_storage_key(
    quotation_id: UUID,
    document_id: UUID,
) -> str:

    if (
        not isinstance(quotation_id, UUID)
        or not isinstance(document_id, UUID)
    ):

        raise DocumentStorageError(
            "INVALID_DOCUMENT_IDENTIFIER"
        )

    return f"{quotation_id}/{document_id}.pdf"


class PrivatePDFStorage:

    """
    Single-host private filesystem storage.

    Storage directories must be controlled by the
    backend service account.

    Never mount the storage root as a public
    static-files directory.

    All authorization is performed by the calling
    procurement service.
    """

    def __init__(self, root: Path):

        try:

            root = Path(root)

            if not root.is_absolute():
                raise ValueError(
                    "Absolute storage path required."
                )

            resolved = root.resolve(strict=True)

            if not resolved.is_dir():
                raise ValueError(
                    "Storage directory required."
                )

            self._root = resolved

        except (OSError, ValueError, RuntimeError):

            raise DocumentStorageError(
                "STORAGE_NOT_CONFIGURED"
            ) from None

    @classmethod
    def from_env(cls):

        root = os.environ.get(
            "FAIRTENDER_STORAGE_ROOT"
        )

        if not root:

            raise DocumentStorageError(
                "STORAGE_NOT_CONFIGURED"
            )

        return cls(Path(root))

    def _document_path(
        self,
        quotation_id: UUID,
        document_id: UUID,
    ) -> Path:

        key = build_storage_key(
            quotation_id,
            document_id,
        )

        path = self._root / key

        try:

            resolved = path.resolve()

            if not resolved.is_relative_to(
                self._root
            ):

                raise DocumentStorageError(
                    "INVALID_STORAGE_PATH"
                )

            if path.parent.is_symlink() or path.is_symlink():

                raise DocumentStorageError(
                    "INVALID_STORAGE_PATH"
                )

        except (OSError, RuntimeError):

            raise DocumentStorageError(
                "INVALID_STORAGE_PATH"
            ) from None

        return path

    def store(
        self,
        *,
        quotation_id: UUID,
        document_id: UUID,
        filename: str,
        content_type: str,
        pdf_bytes: bytes,
    ) -> StoredPDF:

        validate_pdf(
            filename,
            content_type,
            pdf_bytes,
        )

        path = self._document_path(
            quotation_id,
            document_id,
        )

        digest = hashlib.sha256(
            pdf_bytes
        ).hexdigest()

        created = False

        try:

            path.parent.mkdir(
                mode=0o700,
                parents=False,
                exist_ok=True,
            )

            # Exclusive creation prevents overwriting
            # existing documents.

            with path.open("xb") as output:

                created = True

                output.write(pdf_bytes)

                output.flush()

                os.fsync(output.fileno())

        except FileExistsError:

            raise DocumentStorageError(
                "DOCUMENT_ALREADY_EXISTS"
            ) from None

        except OSError:

            # Clean up an incomplete write when possible.

            if created:

                try:

                    path.unlink(missing_ok=True)

                except OSError:

                    pass

            raise DocumentStorageError(
                "DOCUMENT_WRITE_FAILED"
            ) from None

        return StoredPDF(
            storage_bucket=STORAGE_BUCKET,

            storage_path=build_storage_key(
                quotation_id,
                document_id,
            ),

            original_filename=filename,

            content_type="application/pdf",

            file_size_bytes=len(pdf_bytes),

            document_hash=digest,
        )

    def read_verified(
        self,
        *,
        quotation_id: UUID,
        document_id: UUID,
        expected_size: int,
        expected_hash: str,
    ) -> bytes:

        """
        Load the original document and validate it
        against trusted database metadata.

        Never accept expected_hash or expected_size
        directly from the frontend.
        """

        if (
            type(expected_size) is not int
            or not 1 <= expected_size <= MAX_PDF_BYTES
            or not isinstance(expected_hash, str)
            or not HASH_PATTERN.fullmatch(expected_hash)
        ):

            raise DocumentStorageError(
                "INVALID_DOCUMENT_METADATA"
            )

        path = self._document_path(
            quotation_id,
            document_id,
        )

        try:

            with path.open("rb") as source:

                data = source.read(
                    MAX_PDF_BYTES + 1
                )

        except OSError:

            raise DocumentStorageError(
                "DOCUMENT_UNAVAILABLE"
            ) from None

        if (
            len(data) != expected_size
            or len(data) > MAX_PDF_BYTES
            or not data.startswith(b"%PDF-")
        ):

            raise DocumentStorageError(
                "DOCUMENT_INTEGRITY_FAILED"
            )

        actual_hash = hashlib.sha256(
            data
        ).hexdigest()

        if not hmac.compare_digest(
            actual_hash,
            expected_hash,
        ):

            raise DocumentStorageError(
                "DOCUMENT_INTEGRITY_FAILED"
            )

        return data


    def discard_uncommitted(
        self,
        *,
        quotation_id: UUID,
        document_id: UUID,
        expected_size: int,
        expected_hash: str,
    ) -> None:

        """
        Remove a newly created file after a known
        pre-commit database failure.

        Never use this method to delete a committed
        document or resolve an uncertain commit.
        """

        self.read_verified(
            quotation_id=quotation_id,
            document_id=document_id,
            expected_size=expected_size,
            expected_hash=expected_hash,
        )

        path = self._document_path(
            quotation_id,
            document_id,
        )

        try:

            path.unlink()

        except OSError:

            raise DocumentStorageError(
                "DOCUMENT_CLEANUP_FAILED"
            ) from None
