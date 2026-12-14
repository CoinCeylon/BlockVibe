# FairTender Cardano Escrow and Recovery Adapter

## 1. Overview

This extension provides typed asynchronous Python transport
methods for the existing FairTender Cardano REST service.

It extends the existing CardanoClient without replacing its
configuration, authentication, lifecycle management or
original anchor creation and verification methods.

Development branch:

    feature/cardano-escrow-adapter

Backend baseline:

    fa11436

Compatible original Cardano service:

    f41cfb0

Required Cardano recovery extension:

    49764b1561ee4e0d331f0b107bb209306d1de91a

Network: Cardano Preprod
Authorization mode: DEMO

## 2. Supported Methods

| Python method | REST endpoint |
|---|---|
| health() | GET /health |
| create_anchor(kind, digest) | POST /v1/anchors |
| verify_anchor(tx_hash, kind, digest) | POST /v1/anchors/verify |
| get_anchor_operation(kind, digest) | POST /v1/anchors/operation |
| lock_escrow(authorization, rule_tx, frozen_tx) | POST /v1/escrow/lock |
| release_escrow(tender_id) | POST /v1/escrow/release |
| refund_escrow(tender_id) | POST /v1/escrow/refund |
| get_escrow_status(tender_id) | POST /v1/escrow/status |
| get_escrow_operation(tender_id) | POST /v1/escrow/operation |

The release, refund and status methods accept an optional
keyword-only expected_lock parameter.

All methods are asynchronous.

## 3. Configuration

The existing CardanoConfig remains unchanged.

Environment variables:

    CARDANO_API_TOKEN
    CARDANO_API_URL
    CARDANO_CONNECT_TIMEOUT
    CARDANO_READ_TIMEOUT
    CARDANO_SUBMISSION_TIMEOUT

Default configuration:

    Base URL: http://127.0.0.1:3005
    Connect timeout: 10 seconds
    Read timeout: 60 seconds
    Submission read timeout: 600 seconds

The timeouts are HTTPX phase timeouts, not total wall-clock
operation deadlines.

Authentication uses the existing internal Bearer token.

The health endpoint does not require authentication.

Automatic redirects and environment proxy settings remain
disabled.

## 4. Client Lifecycle

    from app.integrations.cardano import (
        CardanoClient,
        CardanoConfig,
    )

    config = CardanoConfig.from_env()

    async with CardanoClient(config) as cardano:
        health = await cardano.health()

The client supports explicit aclose() and asynchronous
context management.

The backend must manage its client lifecycle appropriately.

## 5. Anchor Operation Recovery

Method:

    await cardano.get_anchor_operation(kind, digest)

Return type:

    AnchorOperationEvidence

Response fields:

- network
- kind
- commitment
- state
- cardano_tx_id
- reported_tx_id
- error_code
- updated_at
- in_progress

Supported states:

    PENDING
    COMPLETED
    RECONCILIATION_REQUIRED

A missing operation returns HTTP 404 with
OPERATION_NOT_FOUND.

Only a PENDING record may report in_progress=true.

The in_progress field is local to the current Cardano
service process.

The adapter validates the original commitment kind and
digest against the returned evidence.

Recorded and reported transaction hashes remain separate.

Missing evidence does not authorize automatic resubmission.

The backend must independently verify relevant transaction
candidates through verify_anchor before finalizing
publication.

The new lookup endpoint requires deployment of the Cardano
recovery extension at commit 49764b1.

API documentation:

https://github.com/CoinCeylon/BlockVibe/blob/49764b1/blockchain/cardano/docs/integration/anchor-operation-lookup.md

## 6. Escrow Authorization Contract

EscrowAuthorizationPayload contains:

- mode
- tender_id
- winner_id
- rule_commitment
- frozen_bid_set
- proof_ref
- buyer_address
- supplier_address
- coordinator_address
- amount_lovelace
- deadline_ms
- expires_ms

The authorization envelope contains:

    {
      "payload": { ... },
      "signature": "base64-encoded Ed25519 signature"
    }

Supported authorization mode: DEMO.

The minimum escrow amount is 3000000 lovelace.

Numerical terms must remain within the JavaScript safe
integer range.

Identifiers must be nonempty strings. New backend
procurement identifiers should use canonical UUIDs.

Legacy demonstration tender identifiers remain supported.

The adapter checks address format but does not validate
Bech32 checksums or wallet ownership.

The signature is checked for canonical Base64 encoding
and the expected 64-byte Ed25519 signature length.

Cryptographic verification remains the responsibility
of the trusted Cardano service.

The adapter does not generate authorization signatures.

Local validation intentionally does not reject expired
authorization timestamps solely because the current time
has passed them. This preserves the existing server's
completed-operation replay behavior.

The server remains responsible for authorization validity
when executing a new lock operation.

## 7. Escrow Lock

Method:

    await cardano.lock_escrow(
        authorization,
        rule_tx,
        frozen_tx,
    )

Request fields:

- authorization
- rule_tx
- frozen_tx

The rule and frozen-set transaction references must be
64-character lowercase hexadecimal hashes.

Return type:

    EscrowLockReceipt

Response fields:

- network
- status
- authorization_mode
- escrow_tx_id
- escrow_output_index
- datum_hash
- script_address
- amount_lovelace
- terms
- escrow_explorer
- confirmations

The receipt must have status LOCKED and at least two
confirmations.

All returned authorization terms must match the exact
original request.

The backend should persist the complete validated lock
receipt.

An existing cached lock receipt describes the original
lock operation, not necessarily the current unspent
status of the escrow.

Use get_escrow_status to obtain current chain evidence.

## 8. Supplier Release

Method:

    await cardano.release_escrow(
        tender_id,
        expected_lock=stored_lock_receipt,
    )

Return type:

    EscrowStatus

A successful response must report RELEASED.

When expected_lock is provided, the adapter validates:

- Original escrow transaction hash.
- Original escrow output index.
- Escrow amount.
- Expected supplier recipient.

The server resolves the escrow reference from its trusted
journal and enforces the release conditions.

## 9. Buyer Refund

Method:

    await cardano.refund_escrow(
        tender_id,
        expected_lock=stored_lock_receipt,
    )

Return type:

    EscrowStatus

A successful response must report REFUNDED.

When expected_lock is provided, the adapter validates:

- Original escrow transaction hash.
- Original escrow output index.
- Escrow amount.
- Expected buyer recipient.

The server enforces the refund deadline and transaction
conditions.

## 10. Expected Lock Evidence

Release, refund and status methods support an optional
EscrowLockReceipt object.

For example:

    from app.integrations.cardano import EscrowLockReceipt

    stored_lock_receipt = EscrowLockReceipt.model_validate(
        persisted_receipt_data
    )

The adapter validates the tender identity of the expected
lock before sending a request.

It compares the returned transaction reference, output
index, amount and applicable recipient against the
provided receipt.

The backend should provide expected_lock whenever a
trusted lock receipt is available.

IMPORTANT:

This is response validation, not an atomic server-side
settlement precondition.

The REST settlement request currently contains only
tender_id.

The server does not receive expected_lock.

A mismatched mutation response is classified as UNCERTAIN
because the transaction may already have executed.

A future server-side expected-output precondition would
provide stronger protection before submission.

## 11. Escrow Status

Method:

    await cardano.get_escrow_status(
        tender_id,
        expected_lock=stored_lock_receipt,
    )

Return type:

    EscrowStatus

Supported statuses:

- NOT_FOUND
- PENDING
- LOCKED
- SPENT_UNVERIFIED
- RELEASED
- REFUNDED

PENDING responses distinguish lock confirmation and
settlement confirmation stages.

SPENT_UNVERIFIED responses provide a reason and may
include a settlement transaction candidate.

RELEASED and REFUNDED require:

- Settlement transaction hash.
- Settlement explorer URL.
- At least two confirmations.
- Recipient.
- Transaction fee.

The adapter accepts canonical decimal string fees and
JSON integer fees and normalizes them to Python integers.

Negative amounts, floating-point values, Boolean values
and unsafe integer values are rejected.

The status method does not submit a blockchain transaction.

However, the server may reconcile an existing settlement
journal record using independently verified chain evidence.

Therefore, this endpoint is a blockchain query but is not
guaranteed to be free of local journal writes.

## 12. Escrow Operation Lookup

Method:

    await cardano.get_escrow_operation(tender_id)

Return type:

    EscrowOperationEvidence

Response fields:

- state
- cardano_tx_id
- reported_tx_id
- error_code
- updated_at

This endpoint retrieves the escrow lock operation.

It does not retrieve the settlement-operation journal
and does not return an operation-specific activity flag.

The reported transaction hash may refer to an auxiliary
transaction, including collateral preparation.

It must not automatically be treated as the intended
escrow transaction.

A missing record is returned as a structured HTTP 404
read failure.

## 13. Structured Exceptions

The existing CardanoError hierarchy is preserved.

Available outcome values:

    NOT_SUBMITTED
    UNCERTAIN
    READ_FAILED

NOT_SUBMITTED:

The current request was rejected before transaction
execution, or failed local validation.

This outcome does not resolve uncertainty from earlier
requests.

UNCERTAIN:

The transaction may have executed or existing operation
evidence requires investigation.

READ_FAILED:

A query failed or returned invalid evidence.

This outcome must not clear a previous uncertain
transaction state.

The structured error object contains:

- code
- message
- outcome
- operation
- http_status
- requires_reconciliation

Raw service error messages and authentication secrets
are not returned through the structured adapter errors.

## 14. Escrow Error Handling

| Condition | Classification |
|---|---|
| Invalid local mutation request | NOT_SUBMITTED |
| Invalid local query request | READ_FAILED |
| Authentication rejection | NOT_SUBMITTED for mutations |
| Service busy rejection | NOT_SUBMITTED for mutations |
| Invalid anchor references before lock | NOT_SUBMITTED |
| Wallet mismatch before lock | NOT_SUBMITTED |
| Existing operation conflict | UNCERTAIN for mutations |
| Existing operation needs reconciliation | UNCERTAIN for mutations |
| Settlement deadline rejection | UNCERTAIN for mutations |
| Escrow not locked | UNCERTAIN for mutations |
| Lock or settlement verification unavailable | UNCERTAIN |
| Mutation timeout or connection failure | UNCERTAIN |
| Invalid mutation receipt | UNCERTAIN |
| Missing operation lookup | READ_FAILED |
| Invalid query response | READ_FAILED |

The conservative classification of settlement deadline
and availability errors is intentional.

The adapter does not automatically retry transactions.

Cancellation propagates to the caller.

The backend must preserve operation evidence when a
mutation is interrupted, cancelled or times out.

## 15. Backend Persistence Responsibilities

The backend remains responsible for:

- User authorization and organizational permissions.
- Immutable commitment and payment term persistence.
- Procurement state transitions.
- Blockchain operation persistence.
- Database transaction management.
- Previous uncertain operation reconciliation.
- Genuine Midnight proof verification.
- Trusted coordinator authorization.

Persist the complete lock receipt before proceeding to
settlement.

Do not hold database locks across external Cardano HTTP
requests.

Do not treat a missing operation or temporary provider
failure as permission to submit another transaction.

Do not overwrite a recorded transaction hash with an
unverified reported hash.

## 16. Public Python Models

New anchor recovery models:

- AnchorOperationEvidence
- OperationState

New escrow models:

- EscrowAuthorizationPayload
- EscrowAuthorizationEnvelope
- EscrowLockRequest
- EscrowTenderRequest
- EscrowLockReceipt
- EscrowStatus
- EscrowOperationEvidence
- EscrowState

All public models are exported from:

    app.integrations.cardano

Models use strict validation, frozen instances and
rejection of unexpected fields.

## 17. Implementation Files

Modified:

    backend/app/integrations/cardano/__init__.py
    backend/app/integrations/cardano/client.py
    backend/app/integrations/cardano/schemas.py

Added:

    backend/app/integrations/cardano/escrow_schemas.py
    backend/tests/test_cardano_anchor_operation.py
    backend/tests/test_cardano_escrow_schemas.py
    backend/tests/test_cardano_escrow_transport.py
    backend/tests/check_cardano_escrow_live.py

The existing config.py and exceptions.py are unchanged.

No backend database migrations or dependency additions
are required by this extension.

## 18. Automated Regression Results

| Test category | Passed |
|---|---:|
| Original Cardano adapter tests | 24/24 |
| Anchor operation lookup tests | 10/10 |
| Escrow schema tests | 12/12 |
| Escrow transport tests | 15/15 |
| Total | 61/61 |

Final regression execution:

    Ran 61 tests in 2.628s
    OK

Python version: 3.11.5

Direct adapter dependencies:

    httpx==0.29.0
    pydantic==2.14.4

Compilation and pip check passed.

The automated tests use mocked HTTP transport and do not
submit live blockchain transactions.

## 19. Live Preprod Query Verification

Testing date: 2026-12-09

Original Cardano service commit: f41cfb0

The existing release and refund fixtures were retrieved
through the new Python escrow adapter.

Both original lock and settlement records were confirmed
as COMPLETED before live status verification.

No new blockchain transaction was submitted.

All four original journal files remained byte-for-byte
unchanged.

Live verification result:

    SUCCESS: 16/16 live verification checks

Authentication rejection and missing-operation handling
were also verified against the running REST service.

## 20. Existing Supplier Release Evidence

Tender:

    DEMO-001

Lock transaction:

    5be390f452119a4422fa0e7718df81e0eefbe2fd647a2abe187be12e1a05108d

Escrow output index: 0

Settlement transaction:

    2545326c40da4becf599a10cd70f37cc35f5ff3bdeb89ce1a37bb34cad33ae1a

Status: RELEASED

Amount: 5000000 lovelace

Observed confirmations: 22634

Settlement fee: 244433 lovelace

The verified recipient matched the original supplier.

Explorer:

https://preprod.cardanoscan.io/transaction/2545326c40da4becf599a10cd70f37cc35f5ff3bdeb89ce1a37bb34cad33ae1a

## 21. Existing Buyer Refund Evidence

Tender:

    1d806a43-c95c-4040-8e34-715b3dd81e78

Lock transaction:

    8005f2d45e4798f1569019ebfc89c080ee928b680b3f963fedc343037d15f598

Escrow output index: 0

Settlement transaction:

    dbc64c5bb533a52c28d070b887e4d96e52f4e9e938de0400b2c3734cfe69196d

Status: REFUNDED

Amount: 5000000 lovelace

Observed confirmations: 21484

Settlement fee: 244837 lovelace

The verified recipient matched the original buyer.

Explorer:

https://preprod.cardanoscan.io/transaction/dbc64c5bb533a52c28d070b887e4d96e52f4e9e938de0400b2c3734cfe69196d

## 22. Running Automated Tests

From the backend directory, using the adapter virtual
environment:

    python -m unittest discover -s tests -p "test_cardano*.py" -v

    python -m compileall -q app/integrations/cardano

    python -m pip check

The existing backend database and AI tests are outside
the scope of this isolated adapter regression suite.

## 23. Running Live Query Verification

Start the original Cardano service with its existing
configuration and persistent journal.

Ensure that the service is idle.

From the backend directory:

    python -c "import runpy; runpy.run_path('tests/check_cardano_escrow_live.py', run_name='__main__')" --cardano-dir "C:\Users\Master\BlockVibe\blockchain\cardano"

The live script requires the exact existing demonstration
fixtures and original journal records.

It reads the internal API token directly from the original
Cardano configuration without printing or copying it.

It does not call mutation methods.

The script is not intended to create missing fixtures.

## 24. Deployment Requirements

The backend and Cardano REST service must initially run
on the same host because the existing service is bound
to localhost.

The original configuration, wallets and journal must
be preserved.

Do not start multiple transaction-executing services
against the same wallet and journal environment.

The Cardano recovery service commit 49764b1 must be
deployed before get_anchor_operation can be used
against the live service.

Keep wallet credentials, private keys, API tokens and
runtime journal files outside version control.

## 25. Current Limitations

- Authorization mode remains DEMO.
- Genuine Midnight proof verification is pending.
- The adapter does not create coordinator signatures.
- The address format check is not cryptographic validation.
- Expected lock comparison is not a server-side precondition.
- Escrow operation lookup returns lock evidence only.
- Status queries may reconcile local settlement records.
- Live Python mutation execution has not been tested.
- The new anchor lookup method has passed mocked tests,
  but its live Python REST integration requires deployment
  of the recovery service.
- Genuine tender publication and complete procurement
  integration remain pending.
- The complete backend application regression suite has
  not been executed as part of this adapter extension.

## 26. Conclusion

All six requested extension methods are implemented.

All 61 automated adapter tests passed.

All 16 live escrow query verification checks passed.

The original release and refund transactions were
successfully retrieved and validated.

All four original journal records remained unchanged.

The extension is ready for staged backend integration
and coordinated deployment.

No new financial transaction is necessary for this
handover.
