
# FairTender AI — Backend Extraction Service Integration

## Reference Implementation

AI branch: feature/ai

Reference commit: 1a6276e

Schema version: 1.0

## Service Contract

Development URL: http://127.0.0.1:8001

GET /health

POST /api/v1/extract

Content-Type: multipart/form-data

Request fields:

- file: PDF document
- quotation_id: canonical UUID
- tender_id: canonical UUID

Authentication:

    Authorization: Bearer INTERNAL_SERVICE_TOKEN

The service token must remain private and must never
be exposed to frontend applications.

## Document Limits

- Maximum PDF size: 20 MiB.
- Maximum page count: 50, enforced by the AI service.
- One active extraction request per AI worker.

## Implementation Files

- backend/app/schemas/ai_extraction.py
- backend/app/services/ai_client.py

## Supported Extraction Statuses

- extracted
- needs_review
- failed

Extraction results are recommendations for supplier review,
not accepted procurement submissions.

Missing values and financial discrepancies are preserved.

## Transport and Response Validation

- Multipart PDF forwarding.
- Internal Bearer authentication.
- Basic PDF signature and size validation.
- Canonical UUID matching.
- Schema version validation.
- Strict integer monetary representation.
- Defensive response size limit.
- Redirect prevention.
- HTTPS required for nonlocal service connections.

## Retry Policy

Maximum attempts: 3, including the initial request.

Retryable conditions:

- Connection establishment failure.
- Connection timeout.
- HTTP 503 with SERVICE_BUSY.

Connection retry delays: 0.5 and 1 second.

SERVICE_BUSY responses respect Retry-After.

Both numeric and HTTP-date Retry-After formats are supported.

If Retry-After exceeds the configured maximum automatic
wait of 10 seconds, return the error instead of retrying
earlier than requested.

Automatic retries are disabled for:

- Read timeouts.
- Write failures.
- Invalid authentication.
- Invalid requests.
- SERVICE_NOT_CONFIGURED.
- Unknown HTTP 503 errors.
- Extraction-domain failures.

Retries may be disabled using max_attempts=1.

## Timeout Policy

Initial connection timeout: 5 seconds.

Initial processing/read timeout: 120 seconds.

HTTP timeouts are not guaranteed whole-document deadlines.

## Verified Environment

- Windows.
- Python 3.11.3.
- Separate AI virtual environment.
- Tesseract 5.4.0.20240606.
- English OCR language data.

Tesseract environment variables:

- TESSERACT_CMD
- TESSDATA_PREFIX

The running AI service must inherit these variables.

## Test Commands

From the backend directory:

    python -m unittest discover -s tests -p "check_ai_client.py" -v

    python -m unittest discover -s tests -p "check_ai_retries.py" -v

    python -c "import runpy; runpy.run_path('tests/check_ai_live.py', run_name='__main__')"

    python -c "import runpy; runpy.run_path('tests/check_ai_scanned_live.py', run_name='__main__')"

Live tests require a running AI service and the matching
FAIRTENDER_AI_TOKEN environment variable.

## Verified Results

- Mocked adapter contract tests: 21/21.
- Mocked retry tests: 16/16.
- Live digital PDF checks: 9/9.
- Live scanned PDF integration: passed.

Total: 47 AI integration checks and test scenarios.

Cumulative backend checks: 258.

## Live PDF Scenarios

supplier_a.pdf:
    extracted

qt_017_incorrect_total.pdf:
    needs_review, TOTAL_MISMATCH

qt_024_missing_field.pdf:
    needs_review, REQUIRED_FIELD

corrupt.pdf:
    failed, PDF_EXTRACTION_FAILED

qt_012_scanned.pdf:
    extracted
    supplier: Demo Supplier 012
    total_price_minor: 890400000
    items: 1
    validation errors: none

Observed scanned PDF processing time on the final rerun:
1.913 seconds.

This is an individual observation, not a formal benchmark.

## Fixture Provenance

The original JSON and PDF fixtures were provided through
Member 3's backend integration handover package.

The scanned PDF fixture was obtained from:

ai/datasets/synthetic/qt_012_scanned.pdf

Reference commit: 1a6276e.

Only synthetic documents are used for integration testing.

## Current Limitations

- Private PDF storage is pending.
- Frontend-facing upload and extraction APIs are pending.
- Database extraction persistence is pending.
- Supplier review and final confirmation are pending.
- Actual concurrent SERVICE_BUSY recovery is untested.
- OCR_FAILED may include OCR infrastructure failures.
- Extraction accuracy is not guaranteed for every document.
- Permanent service configuration and deployment are pending.

The AI adapter does not authorize quotation submission,
determine procurement eligibility or select a winner.
