
# FairTender AI — Backend

## Overview

The FairTender AI backend provides the central
application and integration layer for a privacy-preserving
procurement and verifiable supplier selection platform.

## Technology Stack

- Python
- FastAPI
- SQLAlchemy
- PostgreSQL
- Supabase
- Alembic
- Psycopg
- Pydantic

## Database Foundation

The database currently contains:

- 23 application tables
- 50 foreign-key relationships
- 41 explicitly defined indexes
- 112 check constraints
- 67 backend RLS policies
- 3 applied Alembic migrations

The application models cover:

1. User profiles and organizations
2. Organization memberships
3. Supplier credentials and wallets
4. Tenders and eligibility criteria
5. Supplier quotations and documents
6. AI extraction results
7. Cryptographic bid commitments
8. Supplier evaluation and ranking
9. Procurement contracts
10. Delivery and inspection
11. Midnight verification records
12. Cardano blockchain anchors
13. Escrow transactions
14. Blockchain operation tracking
15. Audit logs

## Database Security

- Row Level Security enabled on application tables.
- Direct application-table access revoked from
  anonymous, authenticated and service roles.
- Dedicated restricted backend database role.
- Separate administrator connection for migrations.
- Runtime role cannot directly delete application records.
- Audit logs and bid commitments cannot be directly
  updated or deleted by the runtime role.
- Database credentials excluded from version control.

Individual user authorization, organization-level access
control and procurement workflow enforcement are
implemented separately at the application layer and
remain under development.

## Environment Configuration

Local environment files:

- `.env`: Restricted runtime database connection.
- `.env.migrations`: Administrator migration connection.

Required database configuration variables:

- `DATABASE_URL`
- `MIGRATION_DATABASE_URL`

Never commit actual credentials or environment files.

## Running the Backend

From the backend directory:

    python -m pip install -r requirements.txt

After configuring the runtime environment:

    python -m uvicorn app.main:app --reload

## Available Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | / | Project information |
| GET | /health | Backend health |
| GET | /health/db | Database connectivity |
| GET | /docs | Swagger documentation |
| GET | /openapi.json | OpenAPI specification |

## Database Migrations

Use the administrator migration configuration.

For a new development database, migrations require a
compatible Supabase project and administrator permissions.

Apply the migrations once the configuration is ready:

    python -m alembic upgrade head

The restricted database role is initially created without
login credentials. Its password and runtime connection
must be provisioned securely outside version control.

Check migration status:

    python -m alembic current
    python -m alembic heads
    python -m alembic check

## Database Testing

Run against a development database using the restricted
backend role:

    python -c "import runpy; runpy.run_path('tests/check_database_constraints.py', run_name='__main__')"

Latest development verification:

- 14 database constraint tests passed.
- 9 database operation and permission tests passed.
- 0 temporary test records retained.
- Backend and database health endpoints verified.

## Integration Architecture

The backend coordinates the following components:

- React frontend
- AI quotation extraction service
- Supabase authentication and private storage
- Midnight verification service
- Cardano commitment and escrow service

## Development Status

Completed:

- FastAPI project foundation
- PostgreSQL connectivity
- Application database models
- Alembic migrations
- Initial database security
- Restricted runtime database connection
- Initial database verification

Upcoming:

- Authentication and authorization
- Procurement REST APIs
- Private quotation document storage
- AI extraction integration
- Supplier evaluation workflow
- Midnight proof verification
- Cardano escrow integration
- Frontend integration
- End-to-end testing

## Development Branch

feature/backend

## License

Apache License 2.0

## Authentication and Authorization

Implemented:

- Supabase email/password authentication integration
- Server-side access-token verification
- Registration, login, refresh and logout endpoints
- Authenticated user profile retrieval
- Buyer and supplier onboarding
- Administrator-provisioned auditor membership
- Organization membership verification
- Reusable role-based permission dependencies
- Profile updates
- Restricted frontend CORS configuration

Authentication API documentation:

[Authentication API](../docs/authentication-api.md)

Additional environment variables:

- SUPABASE_URL
- SUPABASE_PUBLISHABLE_KEY
- FRONTEND_URL

Development verification completed:

- Database operation tests: 9/9
- Database constraint tests: 14/14
- Authentication session tests: 8/8
- Buyer onboarding tests: 10/10
- Multi-user RBAC tests: 10/10
- Three-role permission tests: 14/14
- Profile and CORS tests: 15/15

Total: 80 passed checks across seven test suites.

Public registration email delivery, browser token
handling and procurement-specific authorization
remain under development.

## Tender Management

Implemented:

- Authenticated buyer draft creation
- Tender item and eligibility criterion persistence
- Role-based tender listing and retrieval
- Organization-scoped tender ownership
- Draft confidentiality
- Draft editing with revision checking
- PostgreSQL row locking for draft modifications
- Draft cancellation without deleting records
- Transaction rollback on failed updates
- Procurement audit logging

API documentation:

[Tender Management API](../docs/tender-api.md)

Verified tender checks:

- Schema validation: 11/11
- Creation and retrieval: 16/16
- Editing and cancellation: 20/20

Total tender checks: 47/47.

Cumulative passed checks across the documented
backend development suites: 127.

Tender publication, cryptographic commitments,
quotation management, evaluation and blockchain
integration remain under development.

## Cryptographic Commitment Module

Implemented in `app/core/commitments.py`.

Supported functionality:

- JavaScript-compatible canonical JSON serialization.
- UTF-16 object key ordering.
- SHA-256 cryptographic commitments.
- Secure 32-byte random salt generation.
- Rule and bid commitment generation.
- Deterministic frozen bid-set commitments.
- Commitment verification and tamper detection.
- Safe integer and input validation.

Reference Cardano commit: `785ab15`.

All five supplied Cardano commitment vectors match
the Python implementation at the canonical JSON,
UTF-8 byte and SHA-256 digest levels.

### Commitment Tests

    python -c "import runpy; runpy.run_path('tests/check_commitments.py', run_name='__main__')"

Results: 38/38 checks passed.

Original Cardano fixture integrity: Verified.

Cumulative backend checks: 165 passed across
11 development test suites.

Protocol documentation:

    docs/commitment-protocol.md

Final procurement payload agreement, Midnight proof
compatibility, commitment persistence and blockchain
anchoring remain under development.

## Initial Quotation Management Module

Implemented supplier-only quotation endpoints:

- POST /api/v1/quotations
- GET /api/v1/quotations
- GET /api/v1/quotations/{quotation_id}

Supported functionality:

- Authenticated supplier organization access.
- Supplier ownership filtering.
- Quotation draft creation logic.
- Published tender and deadline checks.
- Recorded confirmed rule-anchor validation.
- Duplicate quotation prevention.
- Quotation listing and retrieval.
- Audit event construction.
- Transaction rollback handling.
- Pagination and request validation.

### Verification

Quotation schema tests:

    python -c "import runpy; runpy.run_path('tests/check_quotation_schemas.py', run_name='__main__')"

Live quotation access tests:

    python -c "import runpy; runpy.run_path('tests/check_quotation_management.py', run_name='__main__')"

Mocked quotation service tests:

    python -m unittest discover -s tests -p "check_quotation_service.py" -v

Results:

- Schema validation: 12/12.
- Live API access: 21/21.
- Mocked service tests: 13/13.

Total: 46 quotation checks passed.

Cumulative backend checks: 211 across 14 suites.

Total registered API operations: 19.

API documentation:

    ../docs/quotation-api.md

Successful live quotation creation requires a genuinely
published and anchored tender. Quotation editing,
private PDF storage, AI extraction and final quotation
submission remain under development.


## AI Extraction Service Integration

Reference AI commit: 1a6276e.

Implemented:

- Validated AI extraction response schemas.
- Authenticated multipart PDF forwarding.
- Document size and signature validation.
- Canonical UUID and schema compatibility checks.
- Financial discrepancy preservation.
- Bounded retries and Retry-After handling.
- Safe network and HTTP error handling.
- Live digital and scanned PDF extraction.

Verification:

- Adapter contract tests: 21/21.
- Retry tests: 16/16.
- Live digital PDF checks: 9/9.
- Scanned PDF integration: passed.

Total AI integration checks and scenarios: 47.

Cumulative backend checks: 258.

Documentation:

    ../docs/ai-integration.md

Private document storage, extraction persistence,
supplier review and frontend-facing extraction endpoints
remain under development.

## Tender Publication Foundation

Implemented:

- Publication request validation.
- Publication state classification.
- Buyer-only publication status endpoint.
- Tender ownership verification.
- Commitment and transaction consistency checks.
- Private commitment field protection.

Endpoint:

    GET /api/v1/tenders/{tender_id}/publication

Verification:

- Publication foundation tests: 22/22.
- Live publication API checks: 12/12.
- Total publication checks: 34.
- Cumulative backend checks: 292.
- Registered API operations: 20.

Documentation:

    ../docs/publication-api.md

Actual rule commitment persistence, Cardano anchoring,
reconciliation and publication finalization remain pending.


## Internal Tender Publication Workflow

Implemented:

- Atomic rule commitment preparation.
- Secure private salt generation.
- Detached procurement payload snapshots.
- Pending blockchain anchor and operation persistence.
- Operation execution claiming.
- Duplicate execution protection.
- Reported transaction identifier persistence.
- Verified blockchain outcome persistence.
- Final publication consistency checks.
- Publication audit logging.

Verification:

- Publication unit tests: 84/84.
- Live publication status API checks: 12/12.
- PostgreSQL integration checks: 16/16.
- Total publication checks: 112.
- Cumulative backend development checks: 370.
- Registered API operations: 20.

The rollback-only database integration test completed
without retaining temporary records or submitting
blockchain transactions.

Documentation:

    ../docs/publication-workflow.md

Final procurement payload agreement, Cardano adapter
integration and genuine tender publication remain pending.
