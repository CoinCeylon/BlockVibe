# FairTender backend lifecycle integration candidate

## Scope

Buyer closure, deterministic evaluation, proposed Midnight proof/v1 transport,
DEMO-only contract award, protected runtime signing and escrow, complete delivery,
inspection and scoped auditor records. All transaction/signing gates are disabled
by default. This candidate is not a claim of live proof or transaction success.

## API

See /openapi.json for exact request and response models. All routes are under
/api/v1. Use Bearer authentication and X-Organization-ID. Buyer mutations require
owned tenders/contracts. Suppliers can submit complete delivery only for their
winning contract. Auditors are scoped to their buyer organization.

- POST /tenders/{tender_id}/close; GET /tenders/{tender_id}/closure
- POST /tenders/{tender_id}/evaluate; GET /tenders/{tender_id}/evaluation
- POST and GET /tenders/{tender_id}/verification
- POST /tenders/{tender_id}/award; GET /tenders/{tender_id}/contract
- GET /contracts/{contract_id}
- GET /contracts/{contract_id}/escrow; POST /escrow/lock, /release, /refund under that contract
- POST and GET /contracts/{contract_id}/deliveries
- POST /deliveries/{delivery_id}/inspect; GET /deliveries/{delivery_id}/inspection
- GET /auditor/tenders/{tender_id}/records and /events

A GET status reports stored database evidence; it is not a new chain read.
After an uncertain blockchain mutation, GET status, then only an explicit
user recovery action. No automatic transaction retries. Completed lock replay
is permitted only with a COMPLETED Cardano journal and identical saved request.
Unresolved/missing evidence blocks execution. A fresh independent chain read is
required before recording terminal lock or settlement. The current adapter's
expected_lock is a response check, not a remote precondition. Keep the service
restricted to a single trusted integration host and do not permit parallel
out-of-band Cardano submissions. Concurrent-request testing remains required.

## DEMO policy and persistence

Use an immutable audit event DEMO_AUTHORIZATION_APPROVED (its UUID is the
DEMO verification record), never a simulated VerificationProof. Signed request
and its full canonical SHA-256 fingerprint are atomically persisted with the
EscrowTransaction and BlockchainOperation in ESCROW_SIGNED_REQUEST_PREPARED.
The full validated lock receipt is persisted in ESCROW_LOCK_VERIFIED. This uses
existing append-only audit privileges, no new migration. The audit events contain
private operational evidence: never return raw event_details through any API.
The auditor events API deliberately returns empty event_details. A future
production design should use a dedicated private authorization table.

DEMO escrow is exactly 5,000,000 lovelace on Preprod, independent of LKR price.
The configured test settlement window is measured from contract award, not
from procurement submission deadline or delivery due date. The actual window
must be agreed for the controlled demonstration. Release requires accepted
complete delivery before deadline (12 s safety margin); refund requires at
least 3 s after deadline and no accepted delivery. No partial settlement or
manual winner override. Disputed/accepted-but-expired delivery needs review.

## Runtime configuration

Existing DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, storage, AI and
Cardano configuration remains unchanged. Only provision secrets securely on
trusted host. Do not commit environment files, key material or authorization
signatures. In addition to existing rule and bid payload approval gates:

- FAIRTENDER_DEMO_AWARD_ENABLED=1 only after joint DEMO award approval.
- FAIRTENDER_DEMO_ESCROW_ENABLED=1 only after joint escrow approval.
- FAIRTENDER_DEMO_ESCROW_WINDOW_SECONDS: agreed integer 60..2592000.
- FAIRTENDER_RUNTIME_SIGNING_ENABLED=1 only during approved signing.
- FAIRTENDER_NODE_EXECUTABLE: absolute trusted node.exe.
- FAIRTENDER_RUNTIME_SIGNER_PATH: absolute path to runtimeEscrowSignerCli.mjs at reviewed 5e7d40b.
- FAIRTENDER_RUNTIME_SIGNER_CONFIG_DIR: external trusted configuration directory.
- FAIRTENDER_COORDINATOR_PUBLIC_KEY_SHA256: independently verified SPKI fingerprint.

The signer uses a bounded JSON subprocess, no shell, an allowlisted child
environment, compares the returned fields against the authoritative snapshot
and approved wallet mapping, and validates signature encoding. Node checks its
signature and public-key pin; Cardano verifies the signature independently.
OS permissions and actual mapping remain joint deployment requirements.

## Midnight

The proof transport uses the proposed FairTender/proof/v1 contract. The
eligibility preimage is UTF8(canonical(["FairTender/eligibility/v1", payload]));
SHA-256 digest and Ed25519 signature over these exact bytes. The signing key
must be separate from Cardano. Private witness data goes only to the authenticated
internal proof service. Pending, unavailable, generated and failed states
never expose a verified winner. NO_BIDS produces no proof. Full-binding proof
verification and actual service availability must be established before approval.

Runtime-only optional dependency: cryptography (install/pin through the team's
approved dependency management before enabling eligibility signing). New config:
MIDNIGHT_SERVICE_URL, FAIRTENDER_MIDNIGHT_TOKEN, FAIRTENDER_MIDNIGHT_ENABLED,
FAIRTENDER_MIDNIGHT_APPROVED_CIRCUIT, FAIRTENDER_MIDNIGHT_FULL_BINDING_APPROVED
(exact approved circuit version), FAIRTENDER_MIDNIGHT_NETWORK,
FAIRTENDER_ELIGIBILITY_PRIVATE_KEY_PATH, FAIRTENDER_ELIGIBILITY_PUBLIC_KEY_SHA256,
FAIRTENDER_ELIGIBILITY_KEY_ID. Loopback HTTP or trusted HTTPS only. Gate remains
disabled until Member 4 confirms the precise contract and genuine proof binding.
The backend currently trusts the approved independent verification service's
response; it does not implement a standalone Compact proof verifier. Cardano
remains DEMO-only, even if Midnight verification succeeds.

## Evaluation limitations

Complete stored rule/bid payloads are rebuilt and compared before evaluation.
Eligibility is captured using the existing deterministic evaluation engine and
persisted credential evidence. Historical credential revocation/organization
state at the deadline is not fully modeled. All accepted bids are included.

## Verification

Use tests/check_tender_close_api.py, tests/check_lifecycle.py and the existing
rollback-only tests/check_bid_execution_db.py, extended by lifecycle_db_scenario.
The fixture uses synthetic signatures and receipts strictly inside a rolled-back
transaction. No live transaction or genuine Midnight proof is implied by passing
these tests. The refund live flow, signer on actual provisioned keys, concurrent
requests and full joint integration remain unverified until tested separately.
