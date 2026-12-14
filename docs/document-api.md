# FairTender — Private Quotation Document API

## Endpoints

POST /api/v1/quotations/{quotation_id}/documents

GET /api/v1/quotations/{quotation_id}/documents

## Authentication

Authorization: Bearer ACCESS_TOKEN

X-Organization-ID: SUPPLIER_ORGANIZATION_UUID

Only the owning supplier organization may access
quotation documents.

## Upload Request

Content-Type: multipart/form-data

Required fields:

- file: PDF binary file.
- expected_updated_at: Latest quotation revision timestamp.

The frontend must preserve the exact timestamp returned
by the backend, including fractional seconds.

## Upload Response

HTTP 201 Created.

Response fields:

- document
  - id
  - quotation_id
  - original_filename
  - content_type
  - file_size_bytes
  - document_hash
  - created_at
- quotation_updated_at

The frontend must replace its current quotation revision
with quotation_updated_at after a successful upload.

## Document Listing

HTTP 200 OK.

Returns an array of document metadata belonging to
the requested quotation.

The response does not expose storage paths,
storage buckets, credentials or PDF binary data.

## Upload Restrictions

- Maximum PDF size: 20 MiB.
- Maximum multipart request: 20 MiB + 64 KiB.
- Maximum five documents per quotation.
- Only application/pdf is accepted.
- Valid PDF filename and signature required.
- Only editable draft quotations can receive uploads.
- The tender must remain open and anchored.
- Committed or submitted quotations cannot be modified.
- Existing documents cannot be overwritten.

## Storage Configuration

Environment variable:

    FAIRTENDER_STORAGE_ROOT

The directory must be absolute, private and accessible
to the backend service account.

Windows development configuration:

    $env:FAIRTENDER_STORAGE_ROOT = Join-Path $env:LOCALAPPDATA "FairTender\quotation-documents"

Storage backend:

    local-private-quotation-documents

Storage key:

    {quotation_id}/{document_id}.pdf

The original PDF remains in private filesystem storage.
Document metadata and SHA-256 hashes are persisted
in PostgreSQL.

Never expose the storage directory as public static files.

## Error Responses

400: Invalid Content-Length.
401: Authentication required.
403: Insufficient permissions.
404: Quotation unavailable or inaccessible.
409: Revision conflict, invalid quotation state or document limit.
413: PDF or request size exceeds limit.
415: Unsupported PDF media type.
422: Invalid request or PDF validation failure.
503: Private storage unavailable.

## Transaction Safety

Document uploads advance the quotation revision.

Known pre-commit failures trigger rollback and
attempt cleanup of newly written files.

Files are preserved after uncertain database commit
outcomes until reconciliation establishes their status.

Filesystem and PostgreSQL writes are not one atomic
transaction.

## Verification

Private document storage tests: 16/16.
Document service tests: 16/16.
Document HTTP API tests: 13/13.

Total document module tests: 45/45.

Quotation editing regression tests: 18/18.

Combined regression tests: 63/63.

Cumulative backend development checks: 471.

## Test Commands

From the backend directory:

    python -m unittest discover -s tests -p "check_document_storage.py" -v

    python -m unittest discover -s tests -p "check_document_service.py" -v

    python -m unittest discover -s tests -p "check_document_api.py" -v

## Current Limitations

- Successful live authenticated uploads remain unverified.
- Real PostgreSQL document persistence remains unverified.
- API tests use mocked authorization and database services.
- Basic PDF signatures do not guarantee safe PDF content.
- Operating-system storage permissions must be configured.
- Crash-related orphaned files require reconciliation.
- Production upload concurrency and timeout limits are pending.
- Local storage requires a single backend host or shared storage.
- AI extraction and supplier review APIs are pending.

