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
