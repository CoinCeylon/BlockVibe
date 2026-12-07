
# FairTender — Tender Publication Workflow

## Implementation Scope

The backend implements internal tender publication
preparation, execution protection, blockchain outcome
persistence and publication finalization.

The buyer-facing publication status endpoint is available.

Actual Cardano transport integration and the publication
write endpoint remain pending.

## Implementation Files

- backend/app/services/publication_prepare.py
- backend/app/services/publication_execution.py
- backend/app/services/publication_outcome.py
- backend/app/services/publication_finalize.py
- backend/app/services/publication_service.py
- backend/app/schemas/publication.py

## Publication Sequence

1. Verify buyer authorization and tender ownership.
2. Lock the tender and validate its expected revision.
3. Build the trusted backend procurement rule payload.
4. Generate a secure private salt.
5. Generate the canonical SHA-256 rule commitment.
6. Persist the rule commitment, anchor and operation.
7. Commit the preparation transaction.
8. Claim the blockchain operation.
9. Persist execution intent before external requests.
10. Submit the commitment using the Cardano adapter.
11. Persist the reported transaction identifier.
12. Independently verify the Cardano anchor.
13. Persist verified blockchain evidence.
14. Rebuild and compare the current procurement rules.
15. Verify the submission deadline.
16. Finalize publication and record the audit event.

Steps involving external Cardano communication remain
pending integration.

## Commitment Protocol

Protocol: FairTender/v1

Reference Cardano commitment implementation: 785ab15.

Rule commitment:

    SHA256(
        UTF8(
            canonical([
                "FairTender/v1",
                "rule",
                private_salt,
                rule_payload
            ])
        )
    )

Private salts and rule payloads remain in backend storage.

Only the commitment digest is submitted for anchoring.

The final procurement rule payload must be agreed with
the Midnight integration team before actual publication.

## Operation Idempotency

Rule anchor operation key:

    anchor:rule:{commitment_digest}

The original request fingerprint is computed from the
canonical JSON request containing kind and digest.

Duplicate preparation and execution requests are rejected.

A claimed operation is conservatively marked
RECONCILIATION_REQUIRED before external communication.

This state also represents an operation whose execution
has started but whose outcome is not yet established.

## Transaction Boundaries

Preparation, execution claiming, transaction reporting,
verified evidence persistence and final publication
use separate database transactions.

Database row locks must not be held during external
Cardano service requests.

Automatic resubmission after an uncertain transaction
outcome is prohibited.

## Publication Requirements

- Authorized buyer and matching tender ownership.
- Matching rule revision.
- Valid submission deadline.
- Matching stored commitment and private payload.
- Confirmed Cardano anchor.
- Preprod network.
- Minimum two blockchain confirmations.
- Matching transaction identifiers.
- Completed blockchain operation.
- Matching request fingerprint.
- Matching current and committed procurement rules.

The tender remains unpublished until all finalization
requirements are satisfied.

## Cardano Adapter Integration

Member 5 is implementing the independent adapter on:

    feature/cardano-adapter

Proposed asynchronous interface:

    health()
    create_anchor(kind, digest)
    verify_anchor(tx_hash, kind, digest)
    aclose()

Cardano service reference: f41cfb0.

The adapter owns external communication and response
validation.

The backend owns authorization, database transactions,
procurement state and publication decisions.

## Verification Results

Publication state tests: 22/22.

Publication preparation tests: 16/16.

Publication execution tests: 16/16.

Publication outcome tests: 14/14.

Publication finalization tests: 16/16.

Total publication unit tests: 84.

Live publication status API checks: 12/12.

PostgreSQL integration checks: 16/16.

Total publication checks: 112.

Cumulative backend development checks: 370.

Registered API operations: 20.

## PostgreSQL Integration Verification

The database integration test uses the restricted
fairtender_backend database role.

A synthetic tender is created within an outer database
transaction.

SQLAlchemy savepoints allow internal service commits
without committing the outer test transaction.

Verified:

- Draft creation.
- Commitment preparation.
- Pending anchor and operation persistence.
- Commitment integrity.
- Duplicate preparation prevention.
- Committed tender editing rejection.
- Execution intent persistence.
- Duplicate execution prevention.
- Unconfirmed publication rejection.
- Audit record persistence.
- Complete rollback of temporary records.

Blockchain transactions submitted: 0.

Temporary records retained: 0.

## Test Commands

From the backend directory:

    python -m unittest discover -s tests -p "check_publication_states.py" -v

    python -m unittest discover -s tests -p "check_publication_prepare.py" -v

    python -m unittest discover -s tests -p "check_publication_execution.py" -v

    python -m unittest discover -s tests -p "check_publication_outcome.py" -v

    python -m unittest discover -s tests -p "check_publication_finalize.py" -v

    python -c "import runpy; runpy.run_path('tests/check_publication_db.py', run_name='__main__')"

## Current Limitations

- Final procurement payload agreement is pending.
- Cardano transport adapter integration is pending.
- Buyer-facing publication POST endpoint is pending.
- Genuine Preprod publication has not been performed.
- Confirmed outcome and successful finalization have
  been tested using mocked database sessions only.
- Concurrent database execution requires further testing.
- Database-level immutability requires further verification.
- Unknown transaction outcomes require reconciliation.
- The rollback-only test does not establish independent
  durable commits or concurrent transaction behaviour.

No fabricated confirmed blockchain evidence is used
in the live PostgreSQL integration test.


## Asynchronous Publication Orchestration

Implementation:

    backend/app/services/publication_orchestrator.py

The internal publish_new_tender function coordinates
the publication workflow using the integrated
asynchronous Cardano transport adapter.

Execution sequence:

1. Validate buyer authorization and revision.
2. Check Cardano service health.
3. Prepare and persist the rule commitment.
4. Claim the blockchain operation.
5. Submit the original commitment.
6. Persist the reported transaction identifier.
7. Independently verify the blockchain anchor.
8. Persist verified blockchain evidence.
9. Finalize tender publication.

Synchronous database phases execute through
asyncio.to_thread using separately scoped sessions.

Database sessions are closed before external
blockchain requests.

Uncertain submission outcomes do not trigger
automatic transaction resubmission.

## Updated Verification

Publication orchestration tests: 14/14.

Publication unit tests: 98/98.

Cardano adapter regression tests: 24/24.

Quotation editing tests: 18/18.

Combined regression tests: 140/140.

Cumulative backend development checks: 426.

Registered API operations: 21.

## Remaining Integration Requirements

- Final procurement rule payload agreement.
- Publication recovery and reconciliation.
- Buyer-facing publication write endpoint.
- Genuine end-to-end Cardano Preprod publication.
- Successful live supplier quotation management.
- Concurrent transaction safety verification.

The orchestrator currently supports initial publication
only. Interrupted operations require reconciliation.

Mocked orchestration tests do not constitute
successful live blockchain publication.

## Known-Transaction Recovery

Implementation:

    backend/app/services/publication_recovery.py

The recovery service loads an existing uncertain rule
anchor operation and validates its stored commitment,
ownership, operation identity and transaction ID.

The existing transaction is independently verified
through the Cardano transport adapter.

Verified evidence is persisted using the existing
publication outcome service.

Recovery never submits a replacement transaction.

Successful recovery leaves the tender in draft status
with a confirmed rule anchor, awaiting finalization.

## Recovery Verification

Known-transaction recovery tests: 9/9.
Combined regression tests: 93/93.
Cumulative backend development checks: 534.
Registered API operations: 26.

## Outstanding Recovery Requirements

- Authenticated Cardano operation lookup.
- Recovery when the transaction ID is unknown.
- Resumption of untouched pending operations.
- Final procurement rule payload agreement.
- Buyer-facing publication and recovery endpoints.
- Genuine Cardano Preprod tender publication.

The recovery tests use mocked database and blockchain
operations. No actual transaction was submitted.


## Untouched Pending Operation Resumption

Implementation:

    backend/app/services/publication_resume.py

The publication orchestrator now provides a shared
execution function for new and resumed publications.

An existing pending operation may be resumed only when:

- The buyer owns the tender.
- The expected rule version matches.
- The submission deadline has not passed.
- The tender remains an unpublished draft.
- The operation has never been attempted.
- No transaction ID has been recorded.
- The current procurement payload matches the
  originally committed payload.

The original commitment and operation are reused.

The execution phase claims the operation before
external blockchain submission.

Previously attempted or uncertain operations
must not be blindly resubmitted.

## Verification

Publication resumption tests: 11/11.
Combined regression tests: 80/80.
Cumulative backend development checks: 561.
Registered API operations: 26.

Live blockchain resumption and concurrency
verification remain pending.

