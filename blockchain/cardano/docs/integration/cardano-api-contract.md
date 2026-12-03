# FairTender â€” Cardano API integration contract

**Revision:** draft v1 Â· source checkpoint `6957922` (`feature/cardano`)
**Audience:** Member 2 (FastAPI), Member 4 (Midnight), Member 5 (Cardano)
**Scope:** current Preprod DEMO interface, plus clearly marked cross-component decisions. This is hand-authored documentation, not a generated server specification or a production security certification. No application changes are required to adopt the current interface.

## 1. Service and ownership

- Base URL `http://127.0.0.1:3005` by default; Node HTTP service enforces localhost; port configurable. FastAPI must run on the same host/network namespace. Separate containers or hosts require a deliberate private-network configuration change and security review.
- All routes except `GET /health` require `Authorization: Bearer <CARDANO_API_TOKEN>` (32 random bytes, encoded as 64 lowercase hex characters). POST bodies are JSON objects; limit 65,536 bytes; responses are JSON with `Cache-Control: no-store`. Never expose tokens or signing keys to the frontend.
- Backend owns users/RBAC, tender and quotation data, approval/delivery rules, authoritative amounts, operation records and orchestration. Cardano service owns transaction execution, local operation journal and on-chain evidence. Current server uses three configured, distinct test wallets, not arbitrary user wallets. Backend must map these DEMO wallets explicitly; multi-wallet support is not implemented.
- `GET /health` reports process availability, not proof of chain connectivity or sufficient funds. POST requests are serialized, including read-only POSTs; concurrent POST can return `SERVICE_BUSY`.
- Current server starts only with `CARDANO_AUTH_MODE=DEMO`. All funds are test ADA. Do not claim actual Midnight proof verification, a trustless bridge or production custody.

## 2. Endpoint index and exact shapes

All successful HTTP responses use 200. `openapi.json` defines schemas and `api-examples.json` contains synthetic examples, not live transaction receipts or runnable signed payment requests.

| Method and path | JSON request | Successful response |
|---|---|---|
| GET `/health` | none | `Health` |
| GET `/v1/addresses` | none | `Addresses` |
| POST `/v1/anchors` | `kind`, `digest` | `Anchor` |
| POST `/v1/anchors/verify` | `tx_hash`, `kind`, `digest` | `Anchor` |
| POST `/v1/escrow/lock` | `authorization` (envelope), `rule_tx`, `frozen_tx` | `LockReceipt` |
| POST `/v1/escrow/release` | `tender_id` | `EscrowStatus` with `RELEASED` |
| POST `/v1/escrow/refund` | `tender_id` | `EscrowStatus` with `REFUNDED` |
| POST `/v1/escrow/status` | `tender_id` | `EscrowStatus` |
| POST `/v1/escrow/operation` | `tender_id` | `Operation` (lock only) |

**Health:** `service`, `status` (`running`), `network` (`preprod`), `authorization_mode` (`DEMO`), `busy` (boolean). **Addresses:** `buyer`, `supplier`, `coordinator`, `escrow` (strings).

**Anchor:** `status` (`CONFIRMED`), `network`, `cardano_tx_id`, `kind`, `commitment`, `confirmations`, `block_height`, `explorer`. The service checks the exact tx hash, `valid_contract`, minimum 2 confirmations, metadata label `674` with `json_metadata.msg = ["FairTender/v1", kind, digest]`, and an ordinary input from its coordinator wallet (not collateral/reference). This proves the digest was anchored, not the correctness of its preimage or supplier selection.

**LockReceipt:** `network`, `status` (`LOCKED`), `authorization_mode`, `escrow_tx_id`, `escrow_output_index`, `datum_hash`, `script_address`, `amount_lovelace`, `terms` (authorization payload), `escrow_explorer`, `confirmations`. The service verifies the signed envelope and configured wallet addresses and confirms both rule and frozen anchors, then deposits the exact amount with an inline datum. It identifies a unique matching output and checks on-chain state. Replaying a completed lock returns the original receipt, which can be stale after settlement; query status separately.

**EscrowStatus:** required `network`, `escrow_tx_id`, `escrow_output_index`, `amount_lovelace`, `escrow_explorer`, `status`. Conditional fields: `confirmations`, `stage` (`lock` or `settlement`), `settlement_tx_id`, `settlement_explorer`, `recipient`, `fees_lovelace`, `reason`. Do not assume optional fields are present or null. See examples for each variant.

**Operation:** `state`, `cardano_tx_id` (nullable), `reported_tx_id` (nullable), `error_code` (nullable), `updated_at` (ISO UTC string). Only exposes the lock journal, not anchor or settlement journals.

## 3. Identifiers and monetary representation

**Decision proposed, not finalized:** `winner_id` = winning quotation UUID; maintain supplier organization UUID separately and bind the selected quotation to the supplier wallet in the backend. Confirm with Member 4. The current `demo.mjs` fixture uses `S2` (supplier ID) and `B2` is its winning bid. Cardano validates `winner_id` as a nonempty string and stores its SHA-256 hash in the datum; it does not enforce UUID or supplier-vs-quotation semantics. Use consistent lowercase UUID strings at integration, with no trimming or rewriting after signing. Tender IDs in the API must be nonblank, at most 128 JS string code units. Existing fixture uses `DEMO-001`.

`amount_lovelace` is an exact positive integer, minimum 3,000,000 for authorized lock, maximum JS safe integer 9,007,199,254,740,991. 1 ADA = 1,000,000 lovelace. Use PostgreSQL BIGINT with range constraints; no float or decimal JSON string. Procurement fiat minor units and test ADA are separate; conversion/payment policy must be agreed, not inferred. `deadline_ms` and `expires_ms` are positive safe integer Unix milliseconds (UTC epoch), not seconds or ISO strings. Journal timestamps are ISO UTC strings. Wallet address validation at authorization checks `addr_test1` prefix; server additionally requires exact configured buyer/supplier/coordinator addresses. Tx hashes, datum hashes, commitments and salts are 64 lowercase hex characters. Output index is a nonnegative integer.

## 4. Commitment protocol (implemented, proposed for cross-team adoption)

`sha256(data) = createHash('sha256').update(data).digest('hex')`.

`commitment(kind, payload, salt) = SHA256(UTF8(canonical(["FairTender/v1", kind, salt, payload])))`.

`kind` is `rule`, `bid`, or `frozen`. `salt` is 32 random bytes encoded as 64 lowercase hexadecimal characters; the **hex string** itself is included in JSON, not decoded bytes. Each commitment uses its own fresh salt in normal operation; retain it privately for verification. Do not place raw quotation payload or salt on-chain or in frontend logs.

Canonical encoding from `src/commitments.mjs`:

- JSON null, string and boolean use JavaScript `JSON.stringify`; numbers must satisfy `Number.isSafeInteger`, including zero and negative integers in generic canonical data. Fractions, NaN and infinities rejected. JS `-0` serializes as `0`.
- Arrays preserve order. Plain objects recursively sort keys using JavaScript default `.sort()` (UTF-16 code-unit order), and serialize each key with `JSON.stringify` followed by `:` then the canonical value. Commas and colons have no whitespace. No added newline, BOM, Unicode normalization or extra escaping. UTF-8 encode the resulting string for hashing. Reject unsupported JS values. Use a restricted interoperable schema (ASCII field names and IDs) unless cross-language test vectors cover Unicode edge cases.
- Do not assume Python `json.dumps(sort_keys=True)` is byte-equivalent in all cases; match JS ordering, number restrictions and string escaping. Test exact bytes against `commitment-test-vectors.json` before integration. These are synthetic public salts, never use them for actual bids.
- Rule and bid payload business fields are **not** enforced by the generic hash function. Existing fixture rule: `{tender_id,min_ram_gb,criterion}`; bid: `{tender_id,bid_id,supplier_id,total_minor_units,ram_gb}`. These fixture schemas are not the finalized production procurement schema; agree field names, units, optional/null semantics and versions with M02/M04.

Frozen set: sort a copy of the nonempty bids array by `bid_id` using JS string comparison; reject duplicate IDs and invalid bid commitment hashes; retain only `bid_id` and `bid_commitment`. Compute `commitment('frozen', {tender_id, bids: sortedMappedBids}, frozenSalt)`. Agree on which eligible/submitted bids belong to the frozen set, and its freeze policy; the function itself does not establish completeness or selection correctness. The exact cross-component encoding is still proposed. Midnight may need a compatible circuit or a separately verified binding to the SHA-256 digest; do not substitute a different hash silently.

## 5. Coordinator authorization and signing

Envelope is `{ "payload": { ... }, "signature": "<Base64 Ed25519 signature>" }`.

All fields listed below are required. The order is the exact signing array order after the three domain/network/mode fields:

1. `tender_id` (nonempty string)
2. `winner_id` (nonempty string)
3. `rule_commitment` (64 hex)
4. `frozen_bid_set` (64 hex)
5. `proof_ref` (nonempty string)
6. `buyer_address` (Preprod address)
7. `supplier_address` (Preprod address)
8. `coordinator_address` (Preprod address)
9. `amount_lovelace` (integer)
10. `deadline_ms` (integer)
11. `expires_ms` (integer)

The payload also requires `mode` (`DEMO` in the running server). Exact signing preimage is UTF-8 of canonical JSON array:

```text
["FairTender/escrow-auth/v1","preprod",mode,tender_id,winner_id,rule_commitment,frozen_bid_set,proof_ref,buyer_address,supplier_address,coordinator_address,amount_lovelace,deadline_ms,expires_ms]
```

Ed25519 signs these bytes directly; do not SHA-256 prehash them. Node: `sign(null, authorizationBytes(payload), privateKey).toString('base64')`. Verify: `verify(null, authorizationBytes(payload), trustedPublicKey, Buffer.from(signature,'base64'))`. Use standard Base64 (64 signature bytes); API implementation uses Node's permissive Base64 decoder, so clients should emit canonical Base64. Key pair: Ed25519, PKCS#8 PEM private, SPKI PEM public. `expires_ms > now`, `deadline_ms > now`, `expires_ms <= deadline_ms`, `amount_lovelace >= 3000000`. Only enumerated fields are signed: do not interpret extra unsigned payload fields as trusted. Emit exactly the specified fields.

**Implemented today:** the DEMO fixture script (`scripts/demo.mjs`, `demo-auth`) generates the envelope using the local `.secrets/coordinator-private.pem`; the API loads the trusted public key from `CARDANO_AUTH_PUBLIC_KEY`. There is no HTTP signing endpoint. The Ed25519 authorization key is distinct from the Cardano coordinator wallet signing key. A proof reference such as `DEMO-NOT-A-MIDNIGHT-PROOF` is not a verified proof.

**Proposed VERIFIED flow (not implemented):** backend approves the selected quotation, obtains authentic finalized Midnight proof evidence, checks the expected contract/network, tender, winning quotation, rule commitment, frozen set, selection and eligibility policy, and binds supplier wallet and amount to authoritative procurement records. A restricted coordinator signing component signs only after successful checks and verifies required Cardano anchors. Member 5 and Members 2/4 must agree where this component lives, proof-verifier API, trust/key ownership, rotation and audit requirements. Never accept a caller-supplied boolean as proof verification. Actual proof verification and distinct VERIFIED key configuration are blockers; current server refuses VERIFIED mode. No proof data or signature key should be exposed to the UI.

## 6. Lock, release and refund conditions

- Lock: signed valid DEMO envelope, configured wallet match, valid confirmed rule/frozen anchor matching signed digests. Buyer wallet funds exact ADA-only escrow amount. Datum contains SHA-256 of tender ID, winner ID and proof reference; raw rule/frozen digests; buyer/supplier/coordinator payment key hashes; amount and deadline. The API verifies output address, observed datum hash/inline datum, amount and confirmations; it does not independently reconstruct and compare every datum field from chain data. Authorization expiry controls creating a lock, not future settlement.
- Release: backend must independently require authorized delivery/inspection approval (not enforced by Aiken). Coordinator Cardano wallet signs. Escrow must be LOCKED. API rejects if `now + 12000 >= deadline_ms`; builder uses end `min(now + 180000, deadline_ms - 2000)`, with additional >10-second and >10-slot validity checks. On-chain validity interval must be entirely before deadline. Exact amount is sent by service to supplier; Aiken requires an output to supplier payment key hash with at least that amount.
- Refund: backend must enforce authorized refund policy. Buyer Cardano wallet signs. Escrow must be LOCKED. API rejects if `now < deadline_ms + 3000`; builder waits until chain slot `slot(deadline_ms)+1`, then sets a validity interval after deadline with an approximately 180-second upper window. On-chain validity interval must be entirely after deadline. Service sends exact amount to buyer; Aiken requires payment of at least the amount to buyer payment key hash.
- Both on-chain paths require exactly one input with the same script payment credential, exact ADA-only deposit, positive amount, correct extra signatory; fees funded separately. No early refund, partial release or dispute workflow. No on-chain Midnight proof validation or delivery approval. Do not call release just because a frontend requests it. A token grants access to all internal API functions; FastAPI must enforce RBAC and business policy.
- Chain status verifier is deliberately more conservative than the validator: it requires an exact ADA-only recipient output to the full stored address and the expected redeemer, not merely a payment key hash with >= amount. It requires at least two confirmations (MVP threshold, not absolute finality). Schedule release with ample margin for collateral prep and confirmation.

## 7. On-chain status versus operation state

| Chain status | Meaning / backend action |
|---|---|
| `NOT_FOUND` | Chain transaction/output missing; may be indexing delay. Do not infer safe resubmission. Missing journal returns HTTP 404 instead. |
| `PENDING` | Insufficient confirmations. `stage` identifies lock or settlement; poll with backoff. |
| `LOCKED` | Matching confirmed unspent escrow output. Do not infer delivery approval. |
| `RELEASED` | Confirmed spending transaction and supplier payment independently verified. |
| `REFUNDED` | Confirmed spending transaction and buyer payment independently verified. |
| `SPENT_UNVERIFIED` | Spent output, but spending evidence/redeemer/payment cannot be fully verified; block further settlement and reconcile. |

`PENDING`, `COMPLETED`, `RECONCILIATION_REQUIRED` are **journal states**, separate from chain statuses. A completed lock operation can coexist with a released escrow. A pending HTTP request is not proof a transaction was submitted. Status may change due to chain visibility/reorg; do not treat a cached lock receipt as current chain state.

## 8. Idempotency, errors and reconciliation

Operation keys (server generated, no Idempotency-Key header):

- Anchor: `anchor:<kind>:<digest>`; request fingerprint hashes canonical `{kind,digest}`.
- Lock: `lock:<tender_id>`; hashes canonical `{authorization,rule_tx,frozen_tx}`; preserve the entire original envelope and references securely. One lock per tender in current service; no relock workflow.
- Settlement: `settle:<escrow_tx_id>:<escrow_output_index>`; hashes canonical `{action}`. Release/refund share the key. If current chain status already matches requested target, return that status; otherwise a prior settlement record blocks a new submission.

Journal reserves exclusively before execution, persists request fingerprint and known hash, stores completed result, and blocks uncertain or pending operations. Writes are local JSON files in `.local/api-journal`, with exclusive creation and temp-file rename. This is not distributed exactly-once execution, crash-proof storage or an automatic recovery service. Journal and wallet keys must persist securely across restarts. Never delete a journal entry or change IDs to bypass reconciliation. Hash may not be persisted if crash occurs before record callback; callback is after submission/confirmation in current implementation. `reported_tx_id` may refer to a collateral-preparation transaction, not the escrow transaction. Preserve evidence and verify its actual purpose.

Backend recommended policy: persist the request identity and operation before invoking a mutation; maintain unique records for anchor(kind,digest,network), tender escrow and settlement outpoint; avoid concurrent mutation calls, store exact returned hashes and errors, and use a durable job/state machine rather than assuming short HTTP timeouts. A successful operation returns a chain-verified result; `SERVICE_BUSY` means this request was not executed, but check whether an earlier request for the same operation is in progress before retrying. HTTP timeout/disconnect/5xx/`SUBMISSION_UNKNOWN`/`CONFIRMATION_TIMEOUT` is ambiguous: do not automatically retry a mutation. Poll read-only status and lock operation endpoint with bounded backoff; if operation not found or ambiguous, inspect service journal, logs, wallet and chain evidence with Member 5. Only replay the identical request after confirming it is safe or completed. For anchor/settlement uncertain cases there is no public journal lookup; manual recovery needed. Persist private request/envelope securely; avoid logging token, keys or salts. Suggested read retry delay 2â€“5 seconds increasing with jitter; not a server guarantee. Do not mark payment failed purely on a timeout.

### HTTP error contract

Error JSON is `{ "error": "CODE", "message": "..." }`; `UNAUTHORIZED` and non-POST `NOT_FOUND` responses omit message. Unknown or uncategorized errors can be `REQUEST_FAILED` with generic message; do not parse text as stable code.

| HTTP | Error codes / conditions |
|---|---|
| 400 | `INVALID_JSON`, `INVALID_BODY`, `INVALID_TENDER_ID`, `INVALID_COMMITMENT` (create anchor), `INVALID_ANCHORS`, `WALLET_MISMATCH` |
| 401 | `UNAUTHORIZED` |
| 404 | `NOT_FOUND`, `ESCROW_NOT_FOUND`, `OPERATION_NOT_FOUND` |
| 413 | `BODY_TOO_LARGE` |
| 409 | `SERVICE_BUSY`, `OPERATION_CONFLICT`, `RECONCILIATION_REQUIRED`, `ESCROW_OUTPUT_UNVERIFIED`, `ESCROW_UNVERIFIED`, `ESCROW_NOT_LOCKED`, `RELEASE_DEADLINE`, `REFUND_TOO_EARLY`, `SETTLEMENT_UNVERIFIED`; uncategorized `REQUEST_FAILED`; propagated errors such as `SUBMISSION_UNKNOWN`, `CONFIRMATION_TIMEOUT`, `COLLATERAL_UNAVAILABLE` when they carry these codes. |
| 502 | `BLOCKFROST_HTTP_ERROR` from `chainQueries.mjs`; not all provider failures use this code. |

Bad authorization signature/expired authorization, invalid verify-anchor references or mismatching metadata can surface as generic HTTP 409 `REQUEST_FAILED`, not dedicated 400 codes. Error code vocabulary is extensible; current implementation can propagate lower-level `error.code`. Do not assume every 409 is retryable. HTTP error responses are not guaranteed to include a transaction hash. Journal lookup is the lock evidence interface. `SPENT_UNVERIFIED` is a successful status response (200), not an error code.

## 9. Backend data model alignment checklist (recommendations)

| Record | Preserve |
|---|---|
| Tender/quotation/evaluation | tender UUID, quotation UUID (proposed winner), separate supplier UUID, authoritative amount/currency, frozen snapshot membership/version |
| Commitment | kind, exact digest, related entity/version, private salt/preimage in restricted storage, encoding version |
| Verification proof | proof reference, expected contract/network, proof status/evidence and matching public inputs; never trust a bare boolean |
| Wallet | organization/role, network, address; current service uses fixed test wallets |
| Anchor | network, kind, commitment, Cardano tx hash, block height, confirmations, status |
| Escrow | tender/winner/supplier IDs, lock tx hash and index, datum hash, script and participant addresses, amount, deadlines, mode, original signed envelope and anchor refs, current chain status, settlement tx hash, optional recipient/fees/confirmations |
| Operation | logical key/fingerprint, exact original request (protected), journal state, known/reported hashes (distinguish), error code, timestamps and reconciliation history |

Do not overload escrow chain status with application states such as not requested or delivery pending; maintain separate business/workflow status fields. UUIDs as strings on the wire. No raw private keys in the DB.

## 10. Test status and open decisions

54 Node tests passed at the checkpoint. Live Preprod CLI anchors, lock/release/refund and negative settlement evaluations were exercised previously; HTTP health/authentication/anchor verification exercised. REST mutation workflow, full HTTP integration test coverage and joint end-to-end testing remain pending. The OpenAPI file is hand-authored from source and examples are schema-checked, not evidence that live HTTP requests succeeded. The synthetic signature vector is signed with a throwaway key (public key provided, private not retained) and is not accepted by the deployed DEMO service.

Before integration: (1) agree winner ID semantics and exact rule/bid/frozen payload schemas with M04; (2) cross-check canonical bytes and proof binding; (3) agree trusted proof-verifier and signing-key ownership; (4) compare M02 schemas and adapter error policy; (5) run controlled Preprod HTTP mutation tests, then joint workflow. Keep separate feature branches; no merge or backend edits implied by this handoff.

Source basis: `blockchain/cardano/src/{commitments,authorization,escrow,escrowStatus,operationJournal,chainQueries,server}.mjs`, `scripts/demo.mjs`, and `escrow/validators/escrow.ak`, checkpoint `6957922` and supplied source audit. No credentials included.

## Settlement reliability update

Live Cardano Preprod testing on 2026-12-03 identified a case
where a confirmed settlement was not immediately independently
verifiable through Blockfrost.

The original supplier payment succeeded, but the API returned
SETTLEMENT_UNVERIFIED and the local operation journal entered
RECONCILIATION_REQUIRED.

The implementation now includes:

- Bounded settlement verification polling.
- Up to 15 verification attempts with 3000 ms polling intervals.
- Verification-only retries, without transaction resubmission.
- Reconciliation of known settlement transaction hashes.
- Automatic reconciliation when the escrow status endpoint
  independently verifies matching settlement evidence.
- Preservation of the original error in reconciliation history.

Automatic reconciliation requires the matching escrow reference,
settlement transaction hash, settlement action, at least two
confirmations and the original SETTLEMENT_UNVERIFIED error.

Unknown or ambiguous transaction submissions remain blocked
and require manual reconciliation.

The commitment encoding, authorization payload, anchor API and
identifier requirements remain unchanged.

Regression tests: 67 passed, 0 failed.
