
# FairTender AI — Tender Management API

## Backend Connection

Base URL:
http://127.0.0.1:8000/api/v1

Swagger:
http://127.0.0.1:8000/docs

OpenAPI:
http://127.0.0.1:8000/openapi.json

## Authentication

All tender endpoints require:

    Authorization: Bearer ACCESS_TOKEN
    X-Organization-ID: ORGANIZATION_UUID

The backend verifies organization membership and role.

## Available Endpoints

| Method | Path | Success |
|--------|------|---------|
| POST | /tenders | 201 |
| GET | /tenders | 200 |
| GET | /tenders/{tender_id} | 200 |
| PATCH | /tenders/{tender_id} | 200 |
| POST | /tenders/{tender_id}/cancel | 200 |

## Role Permissions

Buyer:
- Create draft tenders.
- View tenders owned by their organization.
- Update their organization's uncommitted drafts.
- Cancel their organization's uncommitted drafts.

Supplier:
- View published tenders with future deadlines.
- Cannot create, edit or cancel tenders.
- Cannot access private drafts.

Auditor:
- View previously published tenders belonging to
  their authorized organization.
- Cannot create, edit or cancel tenders.
- Cannot access unpublished drafts.

## 1. Create Draft Tender

POST /tenders

Buyer permissions required.

Example request:

    {
      "title": "University Laptop Procurement",
      "description": "Supply 10 laptops for a laboratory.",
      "category": "IT Equipment",
      "budget_minor": 250000000,
      "currency": "LKR",
      "submission_deadline": "2026-12-10T12:00:00+05:30",
      "max_delivery_days": 14,
      "evaluation_method": "lowest_price_eligible",
      "items": [
        {
          "product_name": "Laptop",
          "quantity": 10,
          "unit": "unit",
          "required_specifications": {
            "min_ram_gb": 16,
            "min_storage_gb": 512,
            "storage_type": "SSD"
          },
          "min_warranty_months": 24
        }
      ],
      "criteria": [
        {
          "criterion_type": "supplier_credential",
          "name": "Business Registration",
          "parameters": {
            "credential_type": "business_registration",
            "require_verified": true
          }
        }
      ]
    }

The deadline is illustrative and must be replaced
with a future timezone-aware datetime.

Monetary values are integer LKR minor units.

Example:

    LKR 2,500,000 = 250000000 minor units

Do not use floating-point monetary values.

The backend generates:

- Tender UUID
- Tender reference
- Buyer organization ID
- Item UUIDs and positions
- Criterion UUIDs and positions
- Initial status: draft
- Initial rule_version: 1

Rule commitment and frozen bid set are initially null.

Response: 201 Created.

Returns TenderDetailResponse.

## 2. List Tenders

GET /tenders?limit=50&offset=0

Supported query parameters:

- limit: 1 to 100, default 50
- offset: nonnegative integer, default 0

Returns an array of TenderSummaryResponse objects.

Accessible records depend on the authenticated role
and organization.

Records are ordered by creation time, newest first,
with the tender UUID as a secondary ordering key.

An empty result is represented by an empty array.

## 3. Get Tender Details

GET /tenders/{tender_id}

Returns TenderDetailResponse.

Summary fields:

- id
- reference
- buyer_organization_id
- title
- category
- budget_minor
- currency
- submission_deadline
- status
- created_at
- published_at

Additional detail fields:

- description
- max_delivery_days
- evaluation_method
- rule_version
- rule_commitment
- frozen_bid_set
- items
- criteria

Item and criterion responses include their generated
UUIDs and positions.

Returns 404 when the tender does not exist or is
not visible to the authenticated user.

## 4. Update Draft Tender

PATCH /tenders/{tender_id}

Only the owning buyer organization can update an
uncommitted draft tender.

Example:

    {
      "expected_rule_version": 1,
      "budget_minor": 260000000,
      "max_delivery_days": 21
    }

The expected_rule_version must match the currently
stored revision.

Editable fields:

- title
- description
- category
- budget_minor
- submission_deadline
- max_delivery_days
- items
- criteria

Omitted fields remain unchanged.

max_delivery_days can be cleared with null.
Other supplied update fields cannot be null.

When items or criteria are supplied:

- Send the complete corresponding ordered list.
- Existing records are updated by position.
- Existing record UUIDs are preserved.
- New records can be appended.
- Removing existing records is not supported.
- Do not include server-generated IDs or positions.
- Do not reorder records unintentionally.

A successful update increments rule_version.

Returns TenderDetailResponse.

A stale revision returns 409 Conflict. Retrieve the
latest tender before attempting another update.

Clients cannot modify ownership, status, references
or cryptographic commitment fields.

## 5. Cancel Draft Tender

POST /tenders/{tender_id}/cancel

Example:

    {
      "expected_rule_version": 2,
      "reason": "Procurement requirements changed."
    }

Only the owning buyer can cancel an uncommitted draft.

The tender status becomes cancelled and rule_version
is incremented.

Records and audit history are retained.

Cancelled tenders cannot be edited or cancelled again.

Returns TenderDetailResponse.

## Validation Rules

- Currency: LKR
- Evaluation method: lowest_price_eligible
- Budget: positive safe integer
- Submission deadline: future and timezone-aware
- Tender items: 1 to 100
- Quantity: 1 to 1,000,000
- Warranty: 0 to 120 months
- Delivery period: optional, 1 to 3650 days
- Eligibility criteria: maximum 50

These are provisional application limits, not
confirmed Midnight proof-system limits.

## HTTP Errors

| Status | Meaning |
|--------|---------|
| 401 | Missing or invalid authentication |
| 403 | Insufficient role or organization permission |
| 404 | Tender not found or inaccessible |
| 409 | Revision conflict or prohibited state change |
| 422 | Invalid request |

Errors contain a JSON detail field.

## Frontend Integration

1. Authenticate the user.
2. Obtain verified organization membership.
3. Send the required Bearer and organization headers.
4. Use POST /tenders to save a draft.
5. Retrieve tender details before editing.
6. Include the current rule_version when updating.
7. Replace the displayed revision after each update.
8. On 409, retrieve the latest tender before retrying.
9. Cancel only when the buyer confirms cancellation.

Disable publication controls in real API mode until
the publication endpoint is implemented.

## Audit Events

- TENDER_DRAFT_CREATED
- TENDER_DRAFT_UPDATED
- TENDER_DRAFT_CANCELLED

Business changes and their audit records are saved
within the same database transaction.

## Verified Testing

- Tender schema validation: 11/11
- Tender creation and retrieval: 16/16
- Tender editing and cancellation: 20/20

Total: 47 passed tender checks across these suites.

## Current Limitations

- Publication and blockchain anchoring are pending.
- Quotation submission is pending.
- Published tender cancellation is unsupported.
- Removing existing draft items is unsupported.
- Creation request idempotency is not implemented.
- Concurrent modification testing is pending.
- Separate buyer organization isolation requires
  additional integration testing.
- Final commitment payload and proof constraints
  require Cardano and Midnight alignment.
