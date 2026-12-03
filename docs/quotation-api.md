
# FairTender AI — Quotation Management API

## 1. Backend Connection

Base URL:

http://127.0.0.1:8000/api/v1

Swagger:

http://127.0.0.1:8000/docs

OpenAPI:

http://127.0.0.1:8000/openapi.json

## 2. Authentication

All quotation endpoints require:

    Authorization: Bearer ACCESS_TOKEN
    X-Organization-ID: SUPPLIER_ORGANIZATION_UUID

Only authenticated users with an active supplier
organization membership can access these endpoints.

Buyers and auditors cannot access supplier
quotations through these endpoints.

## 3. Available Endpoints

| Method | Path | Success |
|--------|------|---------|
| POST | /quotations | 201 |
| GET | /quotations | 200 |
| GET | /quotations/{quotation_id} | 200 |

## 4. Create Quotation Draft

POST /quotations

Example request:

    {
        "tender_id": "88690db3-29af-46a0-a518-478c3241b44e"
    }

The UUID above illustrates the request format.
The existing laptop tender is still unpublished,
so this request currently returns 404.

The backend verifies:

- Active supplier organization membership.
- Published tender status.
- Future submission deadline.
- Tender has not been closed or frozen.
- Valid rule commitment.
- Matching confirmed Cardano Preprod rule anchor.
- At least two recorded anchor confirmations.
- No existing quotation for the same tender
  and supplier organization.

The backend controls:

- Quotation UUID.
- Supplier organization ID.
- Creator identity.
- Currency: LKR.
- Schema version: 1.0.
- Initial status: draft.
- Creation and update timestamps.

The initial submission timestamp and sequence
are null.

The initial financial and quotation detail fields
are null until the quotation is populated.

The initial items array is empty.

Response: 201 Created.

Returns QuotationDetailResponse.

Duplicate creation returns 409 Conflict.

## 5. List Own Quotations

GET /quotations?limit=50&offset=0

Query parameters:

- limit: 1 to 100, default 50.
- offset: nonnegative integer, default 0.

Returns an array of QuotationSummaryResponse.

Only quotations belonging to the authenticated
supplier organization are returned.

Records are ordered by creation time, newest first,
with quotation UUID as a secondary ordering key.

An empty result is returned as an empty array.

## 6. Get Quotation Details

GET /quotations/{quotation_id}

Returns QuotationDetailResponse.

An unknown or inaccessible quotation returns 404.

## 7. Response Schemas

QuotationSummaryResponse:

- id
- tender_id
- supplier_organization_id
- quotation_reference
- supplier_name
- currency
- total_price_minor
- status
- created_at
- updated_at
- submitted_at

QuotationDetailResponse includes all summary fields
and additionally:

- schema_version
- quotation_date
- subtotal_minor
- tax_minor
- discount_minor
- delivery_days
- valid_until
- payment_terms
- submission_sequence
- items

QuotationItemResponse:

- id
- tender_item_id
- position
- description
- quantity
- unit_price_minor
- line_total_minor
- specifications
- brand
- model
- warranty_months

Nullable fields must be handled explicitly
by the frontend.

Consult the OpenAPI specification for field types
and nullability.

## 8. Monetary Representation

All monetary values use integer LKR minor units.

Example:

    LKR 125,000 = 12500000 minor units

Floating-point monetary values must not be used.

Current financial representation:

    total_price_minor =
        subtotal_minor
        + tax_minor
        - discount_minor

Final financial validation will be implemented
during quotation review and submission.

## 9. Quotation Statuses

Database-supported statuses:

- draft
- accepted
- cancelled

Only draft creation is currently implemented.

The frontend must not mark a quotation as accepted
or cancelled through local state in real API mode.

## 10. HTTP Errors

| Status | Meaning |
|--------|---------|
| 401 | Missing or invalid authentication |
| 403 | Insufficient role or organization permissions |
| 404 | Tender or quotation unavailable |
| 409 | Duplicate quotation or missing commitment/anchor |
| 422 | Invalid request or pagination |

API errors contain a JSON detail field.

Successful quotation responses use:

    Cache-Control: no-store

## 11. Frontend Integration

1. Authenticate the supplier.
2. Retrieve verified organization membership.
3. Send the required authentication and organization
   headers.
4. List existing quotations.
5. Retrieve an owned quotation when available.
6. Handle empty lists and nullable fields.
7. Handle 401, 403, 404, 409 and 422 responses.
8. Enable successful draft creation only when
   a genuinely published tender is available.

Keep Demo Mode separate from real API mode.

Do not simulate successful publication or quotation
submission in real API mode.

## 12. Audit Events

QUOTATION_DRAFT_CREATED

The service saves the quotation and audit event
within the same database transaction.

## 13. Verified Testing

- Quotation request schema tests: 12/12.
- Live API access tests: 21/21.
- Mocked quotation service unit tests: 13/13.

Total: 46 passed quotation checks.

Cumulative backend checks: 211 passed across
14 separate development test suites.

## 14. Current Limitations

- Genuine tender publication is pending.
- Successful live quotation creation is pending.
- Populated cross-supplier isolation testing is pending.
- Actual concurrent locking and database rollback
  behavior require further integration tests.
- Recorded anchor checks do not independently verify
  the Cardano blockchain.
- Quotation editing and cancellation are pending.
- Private PDF upload and storage are pending.
- AI extraction integration is pending.
- Supplier confirmation and final submission are pending.
- Bid commitment persistence is pending.
- Buyer and auditor quotation evaluation APIs
  are pending.

The successful creation path has been tested using
isolated mocked database sessions, not a fabricated
blockchain transaction or published database record.
