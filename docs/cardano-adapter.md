# FairTender Python Cardano Transport Adapter

## 1. Purpose

The adapter provides asynchronous communication between
the FastAPI backend and the internal Cardano REST service.

It does not manage procurement authorization, database
sessions, tender publication or commitment generation.

## 2. Implementation References

- Adapter branch: feature/cardano-adapter
- Backend development baseline: 834d87d
- Cardano service reference: f41cfb0
- Commitment protocol reference: 785ab15
- Network: Cardano Preprod
- Authorization mode: DEMO
- Python: 3.11.5
- HTTPX: 0.29.0
- Pydantic: 2.14.4

## 3. Package Structure

backend/app/integrations/cardano/

- config.py: Environment and service configuration.
- schemas.py: Strict request and response models.
- exceptions.py: Structured operation errors.
- client.py: Asynchronous HTTP transport.
- __init__.py: Public package interface.

Tests:

- backend/tests/test_cardano_adapter.py
- backend/tests/check_cardano_live.py
- backend/tests/check_cardano_live_submission.py

## 4. Environment Configuration

Required environment variable:

    CARDANO_API_TOKEN

Optional environment variables and defaults:

    CARDANO_API_URL=http://127.0.0.1:3005
    CARDANO_CONNECT_TIMEOUT=10
    CARDANO_READ_TIMEOUT=60
    CARDANO_SUBMISSION_TIMEOUT=600

The authentication token must contain 64 lowercase
hexadecimal characters.

It must match the internal Cardano REST service token.

Do not commit authentication tokens, wallet credentials,
private salts or local transaction journals.

The current adapter deliberately restricts communication
to a localhost HTTP service.

Environment proxies and HTTP redirects are disabled.

## 5. Public Python Interface

Import:

    from app.integrations.cardano import (
        CardanoClient,
        CardanoConfig,
        CardanoHealth,
        AnchorReceipt,
        AnchorKind,
        CardanoError,
    )

Supported asynchronous methods:

    health() -> CardanoHealth

    create_anchor(
        kind: AnchorKind,
        digest: str,
    ) -> AnchorReceipt

    verify_anchor(
        tx_hash: str,
        kind: AnchorKind,
        digest: str,
    ) -> AnchorReceipt

    aclose() -> None

AnchorKind supports:

- rule
- bid
- frozen

The client supports asynchronous context management.

## 6. Integration Example

    config = CardanoConfig.from_env()

    async with CardanoClient(config) as cardano:

        health = await cardano.health()

        receipt = await cardano.create_anchor(
            kind="rule",
            digest=rule_commitment,
        )

        verified = await cardano.verify_anchor(
            tx_hash=receipt.cardano_tx_id,
            kind="rule",
            digest=rule_commitment,
        )

The example assumes that rule_commitment was generated
and persisted by the backend publication service.

The adapter does not generate commitments.

## 7. REST API Mapping

| Python method | HTTP method | Endpoint |
|---|---|---|
| health | GET | /health |
| create_anchor | POST | /v1/anchors |
| verify_anchor | POST | /v1/anchors/verify |

Health is public.

Anchor submission and verification require internal
Bearer token authentication.

The verification endpoint is read-only despite using POST.

## 8. Response Models

CardanoHealth fields:

- service
- status
- network
- authorization_mode
- busy

AnchorReceipt fields:

- status
- network
- cardano_tx_id
- kind
- commitment
- confirmations
- block_height
- explorer

Validation requirements:

- Network must be preprod.
- Authorization mode must be DEMO.
- Anchor status must be CONFIRMED.
- Commitment and transaction hashes must be valid.
- Minimum confirmation depth is two.
- Commitment kind must match the request.
- Commitment digest must match the request.
- Verification transaction hash must match the request.
- Explorer URL must match the transaction hash.

Creation receipts may be cached by the service.

Always perform fresh verification before final publication.

## 9. Exception Hierarchy

- CardanoError
- CardanoValidationError
- CardanoAuthenticationError
- CardanoBusyError
- CardanoConflictError
- CardanoTransportError
- CardanoUncertainOutcomeError
- CardanoReconciliationRequiredError
- CardanoResponseValidationError

CardanoReconciliationRequiredError inherits from
CardanoUncertainOutcomeError.

Each exception exposes:

- code
- operation
- http_status
- outcome
- requires_reconciliation
- to_dict()

Outcome values:

NOT_SUBMITTED:
The current request was rejected before execution.

UNCERTAIN:
A transaction may already exist. Reconciliation is required.

READ_FAILED:
A health or verification operation failed.

NOT_SUBMITTED does not establish that an earlier
submission for the same commitment does not exist.

## 10. Error Handling

| Condition | Outcome for create_anchor |
|---|---|
| Invalid local request | NOT_SUBMITTED |
| Recognized authentication rejection | NOT_SUBMITTED |
| Recognized SERVICE_BUSY response | NOT_SUBMITTED |
| Recognized pre-execution validation rejection | NOT_SUBMITTED |
| Submission timeout | UNCERTAIN |
| Transport failure | UNCERTAIN |
| Blockfrost provider failure | UNCERTAIN |
| Malformed success response | UNCERTAIN |
| Mismatched success receipt | UNCERTAIN |
| Operation conflict | UNCERTAIN |
| Reconciliation required | UNCERTAIN |
| Unexpected HTTP response | UNCERTAIN |

Read-only operation failures use READ_FAILED.

The adapter does not automatically retry requests.

Raw remote error messages are not forwarded to callers.

## 11. Idempotency

The Cardano service maintains persistent operation keys:

    anchor:{kind}:{digest}

An identical completed request returns the original
cached receipt without executing another transaction.

An existing incomplete or uncertain operation blocks
automatic resubmission.

Idempotency depends on preserving the original Cardano
service journal and deployment state.

The Python adapter does not maintain a separate
transaction journal.

## 12. Backend Publication Integration

Recommended workflow:

1. Validate tender ownership and publication eligibility.
2. Generate and persist the immutable rule payload.
3. Generate and persist the private salt and commitment.
4. Reserve the blockchain operation in the database.
5. Commit the database transaction and release row locks.
6. Call create_anchor.
7. Persist the returned transaction identity.
8. Perform fresh verify_anchor.
9. Open a new database transaction.
10. Revalidate the expected publication state.
11. Persist verified blockchain evidence.
12. Finalize tender publication.

The backend must prevent conflicting concurrent publication
operations and changes to the reserved rule revision.

Database row locks must not be held during blockchain calls.

The adapter does not modify tender or database state.

## 13. Reconciliation Strategy

If submission is uncertain:

- Preserve the original commitment and operation identity.
- Do not generate a replacement commitment.
- Do not blindly resubmit the operation.
- Obtain the transaction hash from trusted evidence.
- Verify the transaction against the original commitment.
- Reconcile backend and Cardano operation records.

If the transaction hash is unavailable, inspect the
Cardano service-side operation journal and logs.

The current Cardano REST API does not provide an
anchor-specific operation lookup endpoint.

Task cancellation propagates to the caller.

The backend must preserve pending operation evidence
when cancellation or process interruption occurs.

A verification failure does not prove that a prior
submission failed.

## 14. Automated Testing

Permanent mocked adapter regression tests: 24/24.

Additional checks:

- Initial foundation smoke checks: 5/5.
- Initial transport smoke checks: 9/9.
- Existing commitment interoperability checks: 38/38.
- Python compilation: passed.
- Dependency validation: passed.

All five original Cardano commitment vectors passed.

Mocked regression command from backend:

    python -m unittest discover -s tests -p test_cardano_adapter.py -v

Commitment interoperability command:

    python -c "import runpy; runpy.run_path('tests/check_commitments.py', run_name='__main__')"

## 15. Live Read-Only Integration Tests

All five live read-only checks passed:

- Service health.
- Existing rule anchor verification.
- Existing bid anchor verification.
- Existing frozen bid-set verification.
- Invalid authentication rejection with HTTP 401.

No blockchain transactions were submitted during
the read-only test suite.

## 16. Live Rule Anchor Submission

Testing date: 2026-12-04.

Synthetic tender UUID:

    b0edb855-0307-4e0c-a234-2fadd369cb3a

Python-generated rule commitment:

    0a19deafad96ce58408869f421b31e2e5d4438006c830c240df0ec85f3a9f331

Cardano transaction:

    b386b19808b9a28affe61177bd4c5de75b4d5c63b864ff95ef4b6119f4866bbd

Block height: 5488215.

Initial verified confirmation depth: 3.

Explorer:

https://preprod.cardanoscan.io/transaction/b386b19808b9a28affe61177bd4c5de75b4d5c63b864ff95ef4b6119f4866bbd

Results:

- Python commitment generation passed.
- Fixture persistence before submission passed.
- Live anchor submission passed.
- Fresh verification through the Python adapter passed.
- Persistent operation journal reached COMPLETED.
- Duplicate request returned the original transaction.
- Original journal remained unchanged.
- Incorrect commitment verification rejected with HTTP 409.
- Error classified as READ_FAILED.
- Original commitment remained valid.
- Six independent blockchain verification checks passed.

The synthetic fixture is for transport testing only.

It is not the finalized procurement rule payload.

Private salts and runtime evidence are stored outside
the Git repository.

## 17. Current Limitations

- The Cardano service operates in DEMO mode.
- Only anchoring transport methods are implemented.
- Escrow adapter methods are not implemented yet.
- Tender publication integration is pending.
- Final procurement payload agreement is pending.
- Genuine Midnight proof verification is pending.
- Unknown anchor submissions need service-side inspection.
- Automatic anchor journal reconciliation is unavailable.
- Confirmation receipts may become stale.
- HTTP submission timeout is a read timeout, not a
  guaranteed total operation deadline.
- Live creation was tested for rule anchors.
- Bid and frozen creation were tested with mocks;
  their existing transactions were verified live.
- The negative commitment test returned a generic
  REQUEST_FAILED response rather than a dedicated
  commitment mismatch error code.

## 18. Conclusion

The independent Python Cardano anchoring adapter has
passed mocked regression testing and live Cardano
Preprod integration testing.

The adapter is ready for staged integration into the
backend tender publication service.

No existing database schema, tender service, publication
route or commitment implementation was modified.

## 19. Client Constructor and Configuration

Public constructor:

    CardanoClient(
        config: CardanoConfig,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
    )

Configuration constructor:

    CardanoConfig(
        api_token: str,
        base_url: str = "http://127.0.0.1:3005",
        connect_timeout: float = 10.0,
        read_timeout: float = 60.0,
        submission_timeout: float = 600.0,
    )

The transport parameter supports dependency injection,
particularly HTTPX MockTransport for automated testing.

Normal application integration should omit the transport
parameter and use the default HTTPX asynchronous transport.

CardanoConfig is an immutable dataclass.

The API token is excluded from its normal representation.

Configuration can also be loaded using:

    config = CardanoConfig.from_env()

The adapter reads process environment variables directly.

It does not automatically load dotenv files or the
existing FastAPI application settings.

The application must provide the necessary environment
variables before constructing the client.

Invalid configuration raises ValueError and must be
handled before beginning a blockchain submission.

## 20. Client Lifecycle

Recommended usage:

    async with CardanoClient(config) as client:
        health = await client.health()

Alternatively, construct the client once and explicitly
close it when the owning application lifecycle ends:

    client = CardanoClient(config)

    try:
        health = await client.health()
    finally:
        await client.aclose()

The client internally owns an httpx.AsyncClient.

Connections can be reused across requests during the
client lifetime.

Do not reuse a client after closing it.

Do not share an AsyncClient across unrelated event loops.

If the backend bridges synchronous database services
with asynchronous network requests, it must manage the
client and event loop lifecycle consistently.

The adapter does not create, commit or close database
sessions.

Health checks do not reserve the Cardano service or
guarantee that the next submission will be accepted.

## 21. Exact Timeout Semantics

Default timeout configuration in seconds:

| Timeout | Health / verification | Anchor creation |
|---|---:|---:|
| Connection | 10 | 10 |
| Read | 60 | 600 |
| Write | 10 | 10 |
| Connection pool | 10 | 10 |

The connection timeout controls connection establishment.

The read timeout controls waiting for response data.

The submission timeout replaces the normal read timeout
for create_anchor requests.

The write and pool timeouts use connect_timeout.

These are HTTPX phase-specific timeouts, not guaranteed
total wall-clock deadlines.

The adapter does not implement an additional overall
operation deadline.

A client timeout does not cancel a blockchain transaction
already executing on the Cardano service.

Submission transport failures are conservatively
classified as UNCERTAIN, including connection failures.

No automatic transaction retries are implemented.

## 22. Structured Exception Attributes

Every CardanoError exposes the following attributes:

| Attribute | Type | Meaning |
|---|---|---|
| code | str | Stable adapter or recognized service error code |
| operation | str | health, create_anchor or verify_anchor |
| http_status | int or None | HTTP status when available |
| outcome | OperationOutcome | Operation outcome classification |
| requires_reconciliation | bool | True when outcome is UNCERTAIN |

The exception message is available through str(error).

The to_dict() method returns:

    {
        "code": error.code,
        "message": str(error),
        "operation": error.operation,
        "http_status": error.http_status,
        "outcome": error.outcome,
        "requires_reconciliation":
            error.requires_reconciliation,
    }

Example submission timeout:

    {
        "code": "TIMEOUT",
        "message": "Cardano service communication failed",
        "operation": "create_anchor",
        "http_status": null,
        "outcome": "UNCERTAIN",
        "requires_reconciliation": true
    }

Backend integration should catch CardanoError and inspect
the outcome attribute.

Do not rely solely on catching
CardanoUncertainOutcomeError, because other exception
types, such as CardanoConflictError, can also have
an UNCERTAIN outcome.

Unknown HTTP failures and malformed submission receipts
are treated conservatively.

Raw remote error messages are not forwarded to callers.

Task cancellation propagates as asyncio.CancelledError
rather than CardanoError.

The backend must preserve its operation record when
cancellation or process interruption occurs.

## 23. Transaction Hash Exposure

Successful anchor creation and verification return:

    AnchorReceipt.cardano_tx_id

The current CardanoError interface does not contain
cardano_tx_id, reported_tx_id or tx_hash attributes.

The REST API at reference commit f41cfb0 returns error
codes and messages but does not serialize transaction
hashes from service-side exceptions.

Consequently, the Python adapter cannot expose a
transaction hash from an uncertain submission response.

If create_anchor returns a valid receipt, the backend
should persist its transaction hash before subsequent
verification.

If verification later fails, preserve that hash.

If create_anchor fails with an uncertain outcome before
returning a receipt, transaction identity must be
recovered from trusted Cardano service-side evidence.

Never extract transaction hashes from arbitrary error
messages or untrusted response content.

## 24. Cardano Service Journal Semantics

Anchor operation key:

    anchor:{kind}:{digest}

Journal location relative to the Cardano service
working directory:

    .local/api-journal/

The journal filename is derived from the SHA-256 hash
of the operation key.

Relevant journal fields:

- key
- fingerprint
- request
- state
- cardano_tx_id
- reported_tx_id, when available
- error_code, when available
- result, when completed
- created_at
- updated_at

cardano_tx_id is recorded through the operation's
recordTxHash callback.

For anchor creation, the callback records the transaction
returned by the anchor execution function before the
subsequent anchor verification step.

reported_tx_id is captured from the txHash attribute
of a thrown service-side exception, when available.

It is not independently validated as the intended
operation transaction by the journal.

Depending on the operation and failure stage, a reported
hash may refer to an intended transaction candidate,
an auxiliary transaction or collateral preparation.

Collateral preparation is particularly relevant to
escrow settlement operations.

Neither field alone is sufficient to establish confirmed
anchor evidence.

## 25. Service-Side Journal Inspection

Journal inspection must be performed in the original
Cardano service working directory using the trusted
operationJournal module.

Example using the confirmed adapter test operation:

    node --input-type=module -e "import { readOperation } from './src/operationJournal.mjs'; const r = readOperation(process.argv[1]); console.log(JSON.stringify(r, null, 2));" "anchor:rule:0a19deafad96ce58408869f421b31e2e5d4438006c830c240df0ec85f3a9f331"

For another operation, use its original commitment kind
and digest from the persisted backend operation record.

Inspection is read-only.

Do not delete, overwrite or manually edit the journal.

## 26. Uncertain Anchor Reconciliation Procedure

1. Retain the original backend operation identity.
2. Retain the immutable rule payload, salt and digest.
3. Mark or preserve RECONCILIATION_REQUIRED.
4. Prevent automatic resubmission.
5. Check whether the original service request remains
   in progress.
6. Inspect the original Cardano service journal and logs.
7. Check the journal request against the expected kind
   and commitment digest.
8. Obtain any recorded or reported transaction candidate.
9. Verify each relevant candidate independently.
10. Persist only confirmed, matching blockchain evidence.
11. Reconcile backend state under the agreed publication
    consistency and authorization rules.

Independent verification must establish:

- Correct transaction identity.
- Cardano Preprod network.
- Valid transaction execution.
- Minimum two blockchain confirmations.
- Exact FairTender/v1 metadata.
- Expected commitment kind and digest.
- Expected coordinator funding wallet.

An auxiliary or collateral transaction must not be
accepted as the intended rule anchor.

A missing transaction hash, missing journal entry or
failed verification does not by itself establish that
no transaction was submitted.

If evidence remains insufficient, retain
RECONCILIATION_REQUIRED and escalate for investigation.

The current service does not provide an authenticated
anchor-operation lookup endpoint.

The existing escrow-operation endpoint must not be used
as an anchor-operation lookup endpoint.

The service currently supports automatic reconciliation
for certain known escrow settlement failures, but not
for uncertain anchor journal records.

A verified anchor may provide sufficient evidence for
an authorized backend reconciliation decision.

However, completing the backend reconciliation does
not automatically repair the Cardano service journal.

Recovery of an incomplete service-side anchor journal
requires a separately reviewed reconciliation procedure.

Do not invent or manually fabricate a COMPLETED record.

## 27. Database Integration Safety

The backend must use separate database transaction
phases around external blockchain operations.

Recommended phases:

Phase A:
- Validate and reserve the publication operation.
- Persist immutable commitment information.
- Commit and release row locks.

Phase B:
- Execute the Cardano HTTP request.
- Do not hold database row locks.

Phase C:
- Persist any successfully returned transaction hash.
- Commit before additional external verification calls.

Phase D:
- Independently verify the transaction.
- Do not hold database row locks.

Phase E:
- Reopen a database transaction.
- Revalidate the reserved publication state.
- Persist verified evidence.
- Finalize publication if all conditions are satisfied.

NOT_SUBMITTED describes only the current request.

It must not override an existing uncertain outcome or
establish that an earlier transaction does not exist.

READ_FAILED does not imply that an earlier submission
failed.

Backend operation claiming and duplicate execution
protection remain the responsibility of the backend.

## 28. Additional Live Testing Evidence

The direct Blockfrost verification of the adapter's
live rule anchor returned:

- Confirmation depth: 28.
- Transaction fee: 175401 lovelace.
- Block height: 5488215.
- Correct transaction identity: passed.
- Valid transaction: passed.
- Correct block height: passed.
- Sufficient confirmation depth: passed.
- Correct commitment metadata: passed.
- Correct coordinator wallet: passed.

The completed journal record was unchanged after
identical-request replay.

This documentation supplement clarifies the existing
implementation and does not introduce API changes.
