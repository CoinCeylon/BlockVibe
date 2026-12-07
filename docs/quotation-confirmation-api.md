# FairTender - Supplier Quotation Confirmation API

## Endpoint

POST /api/v1/quotations/{quotation_id}/confirm

## Authentication

Authorization: Bearer ACCESS_TOKEN

X-Organization-ID: SUPPLIER_ORGANIZATION_UUID

Only the owning supplier organization may confirm
its quotation.

## Request

Content-Type: application/json

{
    "expected_updated_at": "2026-12-07T08:00:00.123456Z",
    "document_id": "DOCUMENT_UUID",
    "extraction_id": "EXTRACTION_UUID",
    "acknowledged": true
}

The supplier must explicitly acknowledge that the
quotation information has been reviewed.

The quotation revision must match the latest
updated_at timestamp exactly.

## Successful Response

HTTP 200 OK.

Response fields:

- quotation_id
- document_id
- extraction_id
- confirmed_by
- confirmed_at
- quotation_updated_at
- status
- is_confirmed

The status remains draft until successful
blockchain anchoring and bid submission.

## Confirmation Requirements

- Authorized supplier organization.
- Matching quotation ownership.
- Open and anchored tender.
- Unconfirmed draft quotation.
- Matching quotation revision.
- No existing bid commitment.
- Selected document belongs to the quotation.
- Original PDF integrity is verified.
- Selected extraction belongs to the document.
- Extraction status is extracted or needs_review.
- Complete financial and structural validation.
- Explicit supplier acknowledgement.

## Financial Validation

All monetary values use integer LKR minor units.

Required quotation fields include supplier name,
quotation reference, quotation date, validity date
and delivery period.

Quotation items must contain valid descriptions,
positive quantities and valid tender item references.

Line total = quantity * unit price.

Subtotal = sum of line totals.

Total = subtotal + tax - discount.

The final quotation total must be positive.

Tender budget, specification compliance, required
item coverage, delivery restrictions and supplier
credentials are evaluated separately.

Financial completeness does not establish eligibility.

## Confirmation Effects

- AI extraction review_status becomes reviewed.
- reviewed_by and reviewed_at are recorded.
- Original AI extraction result remains unchanged.
- Quotation confirmed_by is recorded.
- Quotation revision advances.
- Further quotation edits and uploads are rejected.
- Further extraction requests are rejected.
- Confirmation audit event is recorded.

The audit event identifies the selected document
and extraction for later commitment construction.

No blockchain transaction is submitted by this endpoint.

## Quotation Response Changes

Quotation summary and detail responses now include:

    confirmed_by

A draft quotation with a non-null confirmed_by
is confirmed and no longer editable.

Confirmation is not equivalent to accepted submission.

## Error Responses

401: Authentication required.
403: Insufficient permissions.
404: Quotation, tender, document or extraction unavailable.
409: Revision conflict or invalid confirmation state.
422: Invalid acknowledgement or quotation information.
503: Private document storage unavailable.

## Verification

Supplier confirmation and financial validation tests: 22/22.

Combined regression tests: 117/117.

Cumulative backend development checks: 525.

Registered API operations: 26.

## Current Limitations

- Successful live PostgreSQL confirmation is unverified.
- Confirmation HTTP integration testing remains pending.
- Confirmed quotations cannot currently be reopened.
- Manual-only confirmation without AI extraction is unsupported.
- Procurement eligibility is evaluated separately.
- Bid commitment and blockchain submission are pending.
- Concurrent transaction testing remains pending.


## Supplier Workflow PostgreSQL Integration

Implementation:

    backend/tests/check_supplier_workflow_db.py

Verification results:

- Real PostgreSQL integration checks: 16/16.
- Cumulative backend development checks: 550.
- Temporary database records retained: 0.
- Blockchain transactions: 0.
- External AI requests: 0.

The test verifies quotation creation, document storage,
AI result persistence, supplier editing, confirmation,
audit records and post-confirmation editing protection.

The test uses a restricted database runtime role,
an outer rollback-only transaction and temporary
filesystem storage.

The publication gate is substituted only inside the
isolated test process. The AI response is synthetic.

No fabricated blockchain evidence is persisted.

Genuine blockchain publication, live AI inference
and complete HTTP integration remain pending.

