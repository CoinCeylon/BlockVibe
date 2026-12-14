
# FairTender — Tender Publication API

## Current Implementation

The publication status endpoint allows authorized buyers
to retrieve publication progress for their own tenders.

Actual blockchain submission and publication orchestration
are not implemented at this stage.

## Endpoint

GET /api/v1/tenders/{tender_id}/publication

## Authentication

Authorization: Bearer ACCESS_TOKEN

X-Organization-ID: BUYER_ORGANIZATION_UUID

Only authorized buyers belonging to the tender's
owning organization may access this endpoint.

## Response Fields

- tender_id
- tender_status
- rule_version
- publication_state
- rule_commitment
- operation_id
- operation_state
- anchor_status
- cardano_tx_id
- confirmations
- network
- explorer_url
- submission_deadline
- published_at
- deadline_passed

Private salts and commitment payloads are excluded.

Successful responses use Cache-Control: no-store.

## Publication States

NOT_STARTED:
    Uncommitted tender draft.

PENDING:
    Publication operation initiated.

RECONCILIATION_REQUIRED:
    Blockchain outcome requires reconciliation.

FAILED:
    Definitive operation failure.

CONFIRMED_AWAITING_PUBLICATION:
    Confirmed anchor recorded, publication not finalized.

PUBLISHED:
    Publication successfully completed.

CANCELLED:
    Tender cancelled before commitment.

EXPIRED:
    Uncommitted draft deadline passed.

INCONSISTENT:
    Publication records require investigation.

## HTTP Status Codes

200: Publication status retrieved.

401: Authentication required.

403: Insufficient permissions.

404: Tender not found or inaccessible.

422: Invalid tender identifier.

## Publication Security Requirements

Future publication operations must:

- Verify buyer authorization.
- Check the expected tender revision.
- Validate the submission deadline.
- Generate commitments on the backend.
- Generate private salts securely.
- Persist the commitment and operation before external I/O.
- Avoid holding database locks during blockchain requests.
- Independently verify Cardano anchor evidence.
- Require at least two confirmations.
- Prevent duplicate blockchain operations.
- Reconcile uncertain transaction outcomes.
- Publish only after all required checks pass.

## Testing

Publication foundation tests: 22/22.

Live publication API checks: 12/12.

Total publication checks: 34.

Cumulative backend development checks: 292.

Registered API operations: 20.

## Test Commands

From the backend directory:

    python -m unittest discover -s tests -p "check_publication_states.py" -v

    python -c "import runpy; runpy.run_path('tests/check_publication_api.py', run_name='__main__')"

## Current Limitations

- Status is derived from stored database evidence.
- Independent live blockchain verification is pending.
- Actual tender publication is pending.
- Final procurement payload agreement is pending.
- Concurrent publication and reconciliation require testing.
- Populated blockchain record integration tests are pending.
- Separate buyer organization isolation requires further testing.

The status API does not submit transactions or modify
procurement records.


## Internal Publication Implementation Update

Internal publication preparation, operation claiming,
reported transaction persistence, verified outcome
persistence and finalization are implemented.

Updated verification:

- Publication unit tests: 84/84.
- Live publication status API checks: 12/12.
- PostgreSQL integration checks: 16/16.
- Total publication checks: 112.
- Cumulative backend checks: 370.

See publication-workflow.md for the detailed internal
publication architecture and verification results.

The publication status endpoint remains read-only.

Actual Cardano communication and the buyer-facing
publication write endpoint remain pending.
