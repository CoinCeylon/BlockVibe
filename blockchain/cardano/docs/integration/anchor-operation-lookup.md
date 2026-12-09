# FairTender Authenticated Anchor Operation Lookup

## 1. Purpose

The anchor operation lookup endpoint enables the backend
to recover previously persisted Cardano operation evidence
using the original commitment kind and digest.

The endpoint is authenticated and read-only.

It does not submit blockchain transactions, modify
persistent operation records or automatically authorize
transaction resubmission.

## 2. Implementation References

- Development branch: feature/cardano-recovery
- Original Cardano service baseline: f41cfb0
- Network: Cardano Preprod
- Authorization mode: DEMO
- Node.js: 22.13.0
- npm: 10.9.2

The existing Cardano anchoring, verification and escrow
interfaces remain compatible.

The previously integrated Python anchoring adapter does
not require modification to its existing methods.

## 3. Endpoint

    POST /v1/anchors/operation

Required headers:

    Authorization: Bearer <CARDANO_API_TOKEN>
    Content-Type: application/json

The endpoint uses the same internal authentication
function as the existing Cardano REST API.

The maximum request body size is 65536 bytes.

## 4. Request Contract

Example:

    {
      "kind": "rule",
      "digest": "0a19deafad96ce58408869f421b31e2e5d4438006c830c240df0ec85f3a9f331"
    }

Supported commitment kinds:

- rule
- bid
- frozen

The digest must be a 64-character lowercase hexadecimal
SHA-256 commitment.

The original operation key is:

    anchor:{kind}:{digest}

The lookup does not generate a new commitment.

## 5. Successful Response

HTTP 200:

    {
      "network": "preprod",
      "kind": "rule",
      "commitment": "0a19deafad96ce58408869f421b31e2e5d4438006c830c240df0ec85f3a9f331",
      "state": "COMPLETED",
      "cardano_tx_id": "b386b19808b9a28affe61177bd4c5de75b4d5c63b864ff95ef4b6119f4866bbd",
      "reported_tx_id": null,
      "error_code": null,
      "updated_at": "2026-12-04T06:26:40.699Z",
      "in_progress": false
    }

## 6. Response Fields

| Field | Type | Meaning |
|---|---|---|
| network | string | Cardano network, preprod |
| kind | string | Original commitment kind |
| commitment | string | Original commitment digest |
| state | string | Persistent journal state |
| cardano_tx_id | string or null | Recorded operation transaction hash |
| reported_tx_id | string or null | Unverified reported transaction hash |
| error_code | string or null | Sanitized journal error code |
| updated_at | string | Journal update timestamp |
| in_progress | boolean | Exact operation currently executing in this service process |

No raw journal records, wallet credentials, private
salts, authorization envelopes or arbitrary exception
messages are returned.

## 7. Persistent Operation States

### PENDING

The operation has been reserved but has not completed.

A PENDING record may represent an active operation or
an incomplete operation from an interrupted process.

### COMPLETED

The service previously completed the operation.

The recorded transaction hash can be retrieved.

The backend must perform fresh independent anchor
verification before treating the transaction as
confirmed publication evidence.

### RECONCILIATION_REQUIRED

The operation outcome requires investigation.

Any recorded and reported transaction candidates are
returned separately when available.

The backend must not automatically resubmit.

## 8. Runtime Activity Semantics

The in_progress field is operation-specific.

It is true only when:

- The persistent operation state is PENDING.
- The exact commitment kind and digest correspond
  to the active anchor executor in this server process.

| State | in_progress | Meaning |
|---|---|---|
| PENDING | true | Original anchor executor is active |
| PENDING | false | Reserved or incomplete operation |
| COMPLETED | false | Previously completed operation |
| RECONCILIATION_REQUIRED | false | Outcome requires investigation |

A different active anchor does not cause an unrelated
pending operation to report in_progress.

The global service busy flag is not used to infer
operation-specific activity.

The activity tracker is cleared when execution finishes
or throws an exception.

Completed operation replay does not activate the tracker.

The activity tracker resets when the service restarts.

It is process-local and does not provide distributed
locking or activity detection across multiple services.

A false in_progress value does not prove that
resubmission is safe.

## 9. Missing Operations

HTTP 404:

    {
      "error": "OPERATION_NOT_FOUND",
      "message": "Anchor operation not found"
    }

A missing journal record establishes only that the
requested record was not found in the current journal.

It does not establish that no transaction was submitted.

The backend must not automatically resubmit an uncertain
operation based on this response.

## 10. Transaction Identity Semantics

cardano_tx_id:

The operation transaction recorded by the existing
Cardano operation executor.

reported_tx_id:

A transaction hash reported through a service-side
exception.

A reported hash may be an intended transaction candidate
or an auxiliary transaction.

Collateral preparation is particularly relevant to
escrow settlement operations.

The lookup never promotes a reported transaction hash
into cardano_tx_id.

Neither field alone establishes confirmed blockchain
evidence.

The existing independent verification endpoint must
validate transaction identity, commitment metadata,
coordinator wallet and confirmation depth.

## 11. Error Contract

| HTTP status | Error code | Meaning |
|---|---|---|
| 400 | INVALID_COMMITMENT | Invalid kind or digest |
| 400 | INVALID_JSON | Malformed JSON |
| 400 | INVALID_BODY | Body is not a JSON object |
| 401 | UNAUTHORIZED | Missing or invalid authentication |
| 404 | OPERATION_NOT_FOUND | Matching journal record not found |
| 413 | BODY_TOO_LARGE | Request exceeds size limit |
| 500 | ANCHOR_JOURNAL_INVALID | Journal evidence is inconsistent or unreadable |
| 500 | REQUEST_FAILED | Unexpected lookup failure |

Expected error messages are sanitized.

A lookup failure must not override an existing uncertain
transaction outcome.

## 12. Concurrency and Authentication

Anchor operation lookup is dispatched before the global
transaction busy guard.

Authentication is performed before body processing or
journal access.

The endpoint does not acquire or clear the busy flag.

This allows authenticated operation lookup while the
original anchor executor is active.

Existing transaction submission endpoints remain
protected by the global busy guard.

The existing anchor verification endpoint also remains
subject to the original busy guard.

If independent verification returns SERVICE_BUSY,
wait for the current operation to finish and retry the
read-only verification, not transaction creation.

## 13. Journal Integrity Validation

The lookup validates:

- Original operation key.
- Original request kind and digest.
- Canonical request fingerprint.
- Supported journal state.
- Recorded transaction hash format.
- Reported transaction hash format.
- Journal update timestamp.
- Completed receipt identity and commitment consistency.
- Minimum cached confirmation depth for completed records.

Cached completed evidence does not replace fresh
blockchain verification.

The original journal format is unchanged.

## 14. Recommended Backend Recovery Procedure

1. Retrieve the original persisted operation identity.
2. Preserve the original immutable commitment.
3. Call POST /v1/anchors/operation.
4. If in_progress is true, wait or poll with bounded
   read-only requests.
5. If the operation is completed, obtain the recorded
   transaction hash.
6. If reconciliation is required, inspect available
   transaction candidates.
7. Independently verify a relevant candidate using
   POST /v1/anchors/verify.
8. Persist confirmed matching evidence only.
9. Revalidate backend publication consistency.
10. Finalize publication when all backend conditions
    are satisfied.

If lookup returns 404, journal evidence is invalid,
or transaction verification is inconclusive, preserve
RECONCILIATION_REQUIRED.

Do not generate a replacement commitment.

Do not automatically resubmit a blockchain transaction.

Database locks must not be held during external
Cardano HTTP requests.

Backend publication decisions and database state
transitions remain the responsibility of the backend.

## 15. Independent Verification Request

    POST /v1/anchors/verify

Example body:

    {
      "tx_hash": "b386b19808b9a28affe61177bd4c5de75b4d5c63b864ff95ef4b6119f4866bbd",
      "kind": "rule",
      "digest": "0a19deafad96ce58408869f421b31e2e5d4438006c830c240df0ec85f3a9f331"
    }

The existing Python method verify_anchor can be used
for this verification without changing its interface.

## 16. Implementation Files

New source files:

- src/anchorRecovery.mjs
- src/anchorOperationRoute.mjs

Modified source file:

- src/server.mjs

New regression tests:

- tests/anchorRecovery.test.mjs
- tests/anchorOperationRoute.test.mjs
- tests/anchorOperationHttp.test.mjs

The original operationJournal.mjs implementation is
unchanged.

## 17. Automated Testing

| Test category | Passed |
|---|---:|
| Original Cardano regression tests | 67/67 |
| Anchor journal lookup tests | 15/15 |
| Route and activity tracker tests | 13/13 |
| HTTP integration test | 1/1 |
| Total | 96/96 |

All 29 recovery-specific tests passed.

The HTTP integration test covers 15 scenarios within
one test runner entry.

It uses actual localhost HTTP requests and the real
server source, authentication, routing, busy guard and
persistent journal logic.

Blockchain execution and wallet dependencies are
simulated in an isolated temporary directory.

No actual blockchain transactions are submitted by
the automated recovery tests.

Test commands:

    node --test tests/anchorRecovery.test.mjs

    node --test tests/anchorOperationRoute.test.mjs

    node --test tests/anchorOperationHttp.test.mjs

    npm test

The final full regression execution reported:

- Tests: 96
- Passed: 96
- Failed: 0
- Cancelled: 0
- Skipped: 0
- Duration: 5915.3824 milliseconds

## 18. Original Journal Recovery Evidence

The original live Cardano rule anchor was recovered
using the new journal lookup module.

Commitment:

    0a19deafad96ce58408869f421b31e2e5d4438006c830c240df0ec85f3a9f331

Recovered transaction:

    b386b19808b9a28affe61177bd4c5de75b4d5c63b864ff95ef4b6119f4866bbd

Results:

- Original operation found: passed.
- Persistent state COMPLETED: passed.
- Original transaction identity recovered: passed.
- Original journal bytes unchanged: passed.
- Independent Cardano Preprod verification: passed.
- Observed confirmation depth: 19132.
- Block height: 5488215.

Transaction explorer:

https://preprod.cardanoscan.io/transaction/b386b19808b9a28affe61177bd4c5de75b4d5c63b864ff95ef4b6119f4866bbd

The original transaction used a synthetic test commitment.

This recovery check does not constitute genuine tender
publication testing.

## 19. Deployment Requirements

The existing Cardano MVP service binds to localhost.

The initial joint backend integration must run the
Cardano REST service and Python backend on the same
machine or use a separately reviewed deployment design.

The original Cardano service configuration, wallets
and persistent journal must be preserved.

Do not run two transaction-executing Cardano services
against the same wallet and journal environment.

Do not copy API tokens, wallet mnemonics, private keys,
private salts or runtime journals into Git.

The recovery branch must be integrated into the original
service workspace before the updated endpoint is used
with the original live configuration.

Deployment must be coordinated while the service is idle.

## 20. Current Limitations

- The Cardano service remains in DEMO mode.
- Activity detection is local to one service process.
- Journal lookup is read-only.
- Automatic anchor journal reconciliation is not implemented.
- A missing operation does not authorize resubmission.
- The existing Python adapter does not yet have a typed
  anchor operation lookup method.
- The updated REST service has not yet been deployed
  using the original live wallet configuration.
- Genuine end-to-end tender publication is pending.
- Escrow transport adapter development is separate.

## 21. Conclusion

The authenticated anchor operation lookup extension
has passed all automated regression tests, simulated
HTTP integration scenarios, original journal recovery
and fresh independent Cardano Preprod verification.

The extension is ready for staged backend integration
and coordinated deployment.

Existing Cardano anchoring and escrow execution
interfaces remain unchanged.
