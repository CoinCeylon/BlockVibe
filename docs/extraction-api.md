# FairTender — AI Extraction API

## Endpoints

POST /api/v1/quotations/{quotation_id}/documents/{document_id}/extract

GET /api/v1/quotations/{quotation_id}/documents/{document_id}/extractions

## Authentication

Authorization: Bearer ACCESS_TOKEN

X-Organization-ID: SUPPLIER_ORGANIZATION_UUID

Only the owning supplier organization may initiate
extraction or retrieve extraction history.

## Extraction Request

Content-Type: application/json

Example:

{
    "expected_updated_at": "2026-12-07T08:00:00.123456Z"
}

The frontend must preserve the exact quotation revision
timestamp returned by the backend.

Additional client-controlled fields are rejected.

## Extraction Response

HTTP 200 OK.

Response fields:

- extraction_id
- document_id
- quotation_id
- extraction_status
- review_status
- result
- processing_time_ms
- error_code
- completed_at

The result field contains the validated AI extraction
response conforming to schema version 1.0.

It may be null if extraction is processing or if
a storage or transport failure occurred.

## Extraction Statuses

processing:
    Extraction has started but is not completed.

extracted:
    AI extraction completed.

needs_review:
    AI extraction completed with missing or
    inconsistent information.

failed:
    Storage, transport or extraction failure.

HTTP 200 does not independently indicate that
AI extraction succeeded.

The frontend must inspect extraction_status.

## Extraction History

The GET endpoint returns extraction attempts for
the selected document, newest first.

Previously stored results can be retrieved without
calling the AI service again.

Historical results remain accessible to the owning
supplier after the tender closes.

## Extraction Restrictions

- Supplier organization ownership is required.
- Tender must be open and anchored for new extraction.
- Quotation must remain an unconfirmed draft.
- Quotation revision must match.
- Document must belong to the quotation.
- Private storage metadata must be consistent.
- PDF size and SHA-256 integrity are verified.
- Maximum three extraction attempts per document.
- Another attempt is allowed only after failure.
- Duplicate processing or completed attempts are rejected.

## Transaction Boundaries

1. Validate ownership and reserve an extraction record.
2. Commit the processing state.
3. Close the database session.
4. Read and verify the original PDF.
5. Communicate with the AI extraction service.
6. Open an independent database session.
7. Persist the validated extraction result.
8. Commit and return the result.

Database sessions and row locks are not held across
the external AI service request.

## Configuration

Required environment variables:

    FAIRTENDER_AI_TOKEN
    FAIRTENDER_STORAGE_ROOT

Optional environment variable:

    AI_SERVICE_URL

Default AI service URL:

    http://127.0.0.1:8001

AI read timeout:

    120 seconds

HTTP timeouts are not guaranteed total request deadlines.

The internal AI service token must never be exposed
to the frontend or committed to Git.

Missing service configuration returns HTTP 503
before an extraction processing record is created.

## Supplier Review

The AI response is stored separately from the actual
supplier quotation.

Extraction does not automatically:

- Modify supplier quotation fields.
- Confirm a quotation.
- Submit a bid.
- Establish supplier eligibility.
- Select a procurement winner.

The supplier must review and correct extracted values
using the quotation editing workflow.

Extraction does not advance the quotation revision
because it does not change confirmed quotation fields.

## Error Handling

401: Authentication required.
403: Insufficient permissions.
404: Quotation or document unavailable.
409: Revision conflict, invalid state or attempt restriction.
422: Invalid request data.
503: Service configuration or stored result unavailable.

Persisted extraction failure codes include:

- AI_TRANSPORT_FAILED
- DOCUMENT_STORAGE_FAILED
- AI_EXTRACTION_FAILED

## Verification

Extraction persistence and orchestration tests: 19/19.

Extraction HTTP API tests: 9/9.

Extraction retrieval tests: 4/4.

Total new extraction integration tests: 32/32.

Combined regression tests: 132/132.

Cumulative backend development checks: 503.

Registered API operations: 25.

## Test Commands

From the backend directory:

    python -m unittest discover -s tests -p "check_extraction_service.py" -v

    python -m unittest discover -s tests -p "check_extraction_api.py" -v

## Current Limitations

- Successful live extraction persistence is unverified.
- API tests use mocked database and AI services.
- Interrupted processing records require recovery.
- Production concurrency controls are pending.
- The extraction request waits for AI processing.
- Supplier review and confirmation APIs are pending.
- Genuine end-to-end tender publication is pending.

AI extraction is an assistance mechanism, not
authoritative procurement verification.

