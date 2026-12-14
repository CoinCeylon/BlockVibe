# FairTender - Runtime DEMO Escrow Coordinator Signer

## 1. Implementation status

The runtime signer is an integration-review candidate for the
FairTender Preprod DEMO escrow workflow.

The approved DEMO policies are:

- Fixed escrow amount: 5,000,000 lovelace.
- Explicit buyer and supplier organization UUID-to-wallet mapping.
- Maximum authorization lifetime: 300,000 milliseconds.
- Proof reference: demo:<verification-record-uuid>.
- Restricted local Node.js signing process.
- Exact signed request persistence before escrow submission.

The escrow amount is independent of the procurement price in LKR.

Verified backend commit:

    b81e6a09a45114c2c673d8a21c007c6b89caf7e6

Existing Cardano deployment:

    49764b1561ee4e0d331f0b107bb209306d1de91a

Runtime signing and live execution remain disabled until the
coordinated integration session.

## 2. CLI invocation

Working directory:

    blockchain/cardano

Command:

    node src/runtimeEscrowSignerCli.mjs

No additional command-line arguments are permitted.

Input:
- One UTF-8 JSON object through stdin.
- Maximum input size: 65,536 bytes.
- stdin must be closed after writing the request.

Success:
- Exit code 0.
- One signed request JSON object followed by a newline on stdout.
- Empty stderr under normal execution.

Application-level rejection:
- Exit code 1.
- Empty stdout.
- stderr: RUNTIME_SIGNING_REJECTED

Process startup errors, timeouts and abnormal termination must
also be treated as signing failures.

The CLI does not perform HTTP requests or submit transactions.

## 3. Trusted deployment environment

The following variables belong to the trusted signing process:

| Variable | Requirement |
| --- | --- |
| FAIRTENDER_RUNTIME_SIGNING_ENABLED | Exact value 1 during approved execution only |
| FAIRTENDER_RUNTIME_SIGNER_CONFIG_DIR | Absolute external configuration directory |
| FAIRTENDER_COORDINATOR_PUBLIC_KEY_SHA256 | Lowercase 64-character SHA-256 SPKI fingerprint |

The execution gate is disabled by default.

The fingerprint must be independently obtained from the
coordinator public key trusted by the deployed Cardano service.

Do not derive the trusted pin from an untrusted replacement key.

Do not obtain environment variables from frontend requests.

Do not configure actual runtime values until joint approval.

## 4. External configuration

The trusted directory contains exactly the required files:

    config.json
    private.pem
    public.pem

Other files are not consumed by this implementation.

Requirements:

- config.json: UTF-8 JSON.
- private.pem: unencrypted Ed25519 PKCS#8 private key.
- public.pem: Ed25519 SPKI public key.
- Each consumed file must be nonempty and at most 65,536 bytes.
- The public key and the public key derived from the private
  key must both match the independently trusted fingerprint.
- The directory and files must be protected by OS permissions.
- Store the directory outside every project repository/worktree.
- Never commit key files or actual runtime configuration.

The configuration contract is:

```typescript
interface RuntimeSignerConfig {
  purpose: "FAIRTENDER_DEMO_RUNTIME_V1";
  wallet_mapping: {
    network: "preprod";
    buyer_organization_id: string;
    supplier_organization_id: string;
    buyer_address: string;
    supplier_address: string;
    coordinator_address: string;
  };
}
```

All listed fields are required. Additional fields are rejected.

Organization identifiers must use lowercase canonical UUID
syntax. Buyer and supplier organizations must be different.

All three wallet addresses must be distinct and must match
the controlled wallets configured by the Cardano deployment.

The application-level address check validates syntax only,
not the complete Bech32 checksum or network identity.

The current mapping supports one approved buyer organization
and one approved winning supplier organization per configuration.

## 5. Input JSON contract

```typescript
interface ProcurementSnapshot {
  mode: "DEMO";
  tender_id: string;
  winner_id: string;
  buyer_organization_id: string;
  supplier_organization_id: string;
  demo_verification_id: string;
  rule_commitment: string;
  frozen_bid_set: string;
  rule_anchor: RuleAnchorReceipt;
  frozen_anchor: FrozenAnchorReceipt;
  deadline_ms: number;
}

interface AnchorReceipt {
  network: "preprod";
  status: "CONFIRMED";
  kind: "rule" | "frozen";
  commitment: string;
  cardano_tx_id: string;
  confirmations: number;
  block_height: number;
}

type RuleAnchorReceipt = AnchorReceipt & {
  kind: "rule";
};

type FrozenAnchorReceipt = AnchorReceipt & {
  kind: "frozen";
};
```

All fields are required. Additional fields are rejected at
the top level and within both anchor objects.

Field constraints:

- All five identity fields use lowercase canonical UUID syntax:
  tender_id, winner_id, buyer_organization_id,
  supplier_organization_id and demo_verification_id.
- winner_id identifies the winning quotation, not its organization.
- Both commitment fields and both Cardano transaction hashes
  are lowercase hexadecimal strings of exactly 64 characters.
- Each anchor commitment must match its corresponding snapshot
  commitment.
- Rule and frozen anchor transaction hashes must differ.
- confirmations must be a safe integer of at least 2.
- block_height must be a positive safe integer.
- deadline_ms is a future Unix timestamp in milliseconds.
- All integer fields must be within JavaScript safe integer limits.
- VERIFIED mode is not supported.

The backend must project independently verified Cardano receipts
onto the exact seven anchor fields. Explorer URLs and other
additional receipt fields must not be included.

The backend must construct this snapshot from authoritative
database records and independently verified blockchain evidence.

Never forward arbitrary frontend JSON directly to the signer.

The backend must ensure that the DEMO verification record exists
and authorizes the exact tender, winner and commitments.

No eligible winner means no escrow authorization.

## 6. Output JSON contract

```typescript
interface SignedEscrowRequest {
  authorization: {
    payload: {
      mode: "DEMO";
      tender_id: string;
      winner_id: string;
      rule_commitment: string;
      frozen_bid_set: string;
      proof_ref: string;
      buyer_address: string;
      supplier_address: string;
      coordinator_address: string;
      amount_lovelace: 5000000;
      deadline_ms: number;
      expires_ms: number;
    };
    signature: string;
  };
  rule_tx: string;
  frozen_tx: string;
}
```

The output contains exactly the fields shown above.

Signature:
- Ed25519.
- 64 raw signature bytes.
- Standard canonical Base64 encoding.
- Encoded length: 88 characters.

Generated policy fields:

    amount_lovelace = 5000000

    proof_ref = "demo:" + demo_verification_id

    expires_ms = min(signing_time_ms + 300000, deadline_ms)

The signer determines the amount, wallet addresses, proof reference,
expiry and signing time internally.

The caller cannot override these fields through request JSON.

The escrow settlement deadline is distinct from the tender's
procurement submission deadline.

## 7. Canonical authorization protocol

The runtime signer reuses src/authorization.mjs without modification.

The signed message is the UTF-8 canonical JSON encoding of
this ordered array:

```javascript
[
  "FairTender/escrow-auth/v1",
  "preprod",
  payload.mode,
  payload.tender_id,
  payload.winner_id,
  payload.rule_commitment,
  payload.frozen_bid_set,
  payload.proof_ref,
  payload.buyer_address,
  payload.supplier_address,
  payload.coordinator_address,
  payload.amount_lovelace,
  payload.deadline_ms,
  payload.expires_ms
]
```

The signature is generated over these canonical message bytes,
not over a separately hashed JSON document.

The outer rule_tx and frozen_tx fields are not part of this
signed array. They are included in the operation fingerprint
and independently checked against the signed commitments by
the Cardano service.

The runtime signer verifies its newly generated signature
before returning the result.

## 8. Python subprocess contract

The following illustrates invocation after approved provisioning.

node_executable, signer_path, trusted_environment and snapshot
must be supplied by trusted application configuration and logic.

```python
import json
import subprocess

from app.integrations.cardano import EscrowLockRequest

request_bytes = json.dumps(
    snapshot,
    ensure_ascii=False,
    allow_nan=False,
    separators=(",", ":"),
).encode("utf-8")

if len(request_bytes) > 65536:
    raise RuntimeError("Signing input too large")

result = subprocess.run(
    [node_executable, signer_path],
    input=request_bytes,
    capture_output=True,
    env=trusted_environment,
    timeout=15,
    shell=False,
    check=False,
)

if result.returncode != 0 or result.stderr:
    raise RuntimeError("Coordinator signing failed")

if not result.stdout or len(result.stdout) > 65536:
    raise RuntimeError("Invalid signer response")

request = EscrowLockRequest.model_validate_json(
    result.stdout
)
```

Use absolute trusted paths to the Node executable and signer.

The child environment must be allowlisted. Do not inherit
Cardano tokens, database credentials, AI credentials, NODE_OPTIONS
or unrelated backend environment configuration.

The Python backend must validate the output against its expected
snapshot and policy, not merely accept a structurally valid model.

EscrowLockRequest validates structure and signature encoding.
It does not independently verify the Ed25519 signature.

Use a trusted public-key verification mechanism where required.

Handle subprocess timeouts and decoding errors as signing failures.

Do not log signed authorizations or private configuration contents.

For an async FastAPI handler, execute the blocking subprocess
outside the event loop or use an appropriately bounded async
subprocess implementation.

## 9. Persistence and operation fingerprint

Before submitting an escrow lock operation, persist:

- Tender and winning quotation identity.
- DEMO verification record identity.
- Exact authorization payload and signature.
- Exact rule_tx and frozen_tx references.
- The complete signed request.
- Operation fingerprint.
- Execution state and timestamps.

The deployed Cardano service computes its operation fingerprint as:

```javascript
sha256(canonical({
  authorization: request.authorization,
  rule_tx: request.rule_tx,
  frozen_tx: request.frozen_tx
}))
```

The equivalent backend computation uses the existing shared
canonical JSON implementation:

```python
import hashlib

from app.core.commitments import canonical

request_data = request.model_dump(mode="json")

operation_fingerprint = hashlib.sha256(
    canonical(request_data).encode("utf-8")
).hexdigest()
```

The operation fingerprint must include the signature and both
anchor transaction references. It must not hash only the payload.

Do not use arbitrary raw JSON formatting or a new commitment
domain for this operation fingerprint.

Persist the request and fingerprint atomically before allowing
transaction submission.

Backend persistence must enforce a unique escrow operation
identity and prevent concurrent competing requests for one tender.

The persistence implementation belongs to the backend.
It has not been implemented or verified by this signer module.

## 10. Recovery and idempotency

After persistence and only during approved execution, the
existing Python adapter accepts:

```python
receipt = await cardano.lock_escrow(
    request.authorization,
    request.rule_tx,
    request.frozen_tx,
)
```

This calls POST /v1/escrow/lock.

The Cardano service can replay a completed identical lock
operation even after its original authorization has expired.

Do not regenerate a signed envelope for an existing operation.

Regenerating expiry or signature changes the request fingerprint
and can produce an operation conflict.

For an UNCERTAIN outcome:

1. Preserve the original signed request and fingerprint.
2. Preserve any recorded or reported transaction references.
3. Query the existing operation journal evidence.
4. Independently reconcile the blockchain state.
5. Do not blindly retry or submit another transaction.

For an expired authorization with no completed operation,
do not automatically sign a replacement. Resolve the previous
operation state and obtain explicit authorization under the
agreed recovery policy.

## 11. Security boundary and limitations

The implementation provides application-level safeguards,
not complete operating-system security isolation.

Before real-key provisioning:

- Verify actual Windows ACLs and the trusted execution identity.
- Prevent untrusted users from modifying the executable, source,
  configuration directory, key files and fingerprint setting.
- Exclude all project worktrees and untrusted writable directories
  from key storage.
- Confirm that the running Cardano service trusts the expected key.
- Verify actual wallet addresses and approved organization UUIDs.
- Restrict the signing process to trusted backend invocation.
- Keep live execution and signing disabled until joint approval.

The runtime signer cannot independently establish that a supplied
database verification record is genuine.

Anchor receipt checks validate supplied evidence fields.
They do not themselves query Cardano.

Standard JSON parsing does not independently reject duplicate
property names. The trusted caller must serialize validated
objects rather than forward raw user JSON.

Path checks reject direct symbolic links and enforce resolved
directory containment. They do not guarantee rejection of every
Windows reparse-point, mapped-drive, hard-link or filesystem race.

Windows ACL enforcement is not implemented in this CLI.

A subprocess using the same operating-system identity as the
backend is not a strong private-key isolation boundary.

Clearing a private-key input buffer does not guarantee complete
erasure of all cryptographic key material from process memory.

The execution gate and public-key pin are trusted deployment
controls, not defenses against an attacker who already controls
the signing process or its environment.

The original Cardano service is still DEMO-only. Do not
interpret demo:<uuid> as a cryptographic Midnight proof.

The five-minute limit is enforced by the signer policy. The
original Cardano verifier checks expiry but does not independently
enforce the same five-minute issuance limit for every possible
authorization source.

The offline prototype must never receive actual coordinator keys.

## 12. Reproducible verification

From blockchain/cardano:

```powershell
node --test tests/demoEscrowPolicy.test.mjs tests/demoEscrowSignerCli.test.mjs tests/fullSchemaCommitments.test.mjs tests/runtimeSignerConfig.test.mjs tests/runtimeEscrowSignerCli.test.mjs
```

Using the backend virtual environment:

```powershell
python -I -B tests/check_full_schema_commitments.py --backend-dir <backend-directory>
python -I -B tests/check_demo_policy_compatibility.py --backend-dir <backend-directory>
python -I -B tests/check_runtime_signer.py --backend-dir <backend-directory>
```

The backend-directory argument refers to the directory containing
the backend app/ package, not the repository root.

All runtime signing tests use temporary Ed25519 keys and
synthetic procurement data.

The Python transport tests use HTTPX MockTransport.

Verified final regression results:

| Suite | Passed |
| --- | ---: |
| DEMO policy | 24/24 |
| Offline signing CLI | 8/8 |
| JavaScript commitment fixtures | 8/8 |
| Runtime configuration | 13/13 |
| Runtime CLI | 21/21 |
| Python commitment compatibility | 8/8 |
| Python escrow compatibility | 7/7 |
| Python runtime signer compatibility | 8/8 |
| Total | 97/97 |

No real signing keys, real escrow submission requests or new
blockchain transactions were used during this regression run.

## 13. Shared commitment fixtures

Fixture file:

    tests/fixtures/full_schema_commitment_vectors.json

The shared vectors include full rule and bid payloads, canonical
strings, deterministic synthetic salts and expected SHA-256
commitments, plus the complete frozen bid set.

All accepted bids, including ineligible bids, remain in the
frozen set.

The test vectors establish cross-language commitment encoding
compatibility, not complete eligibility or Midnight proof binding.

Do not reuse synthetic fixture salts in actual procurements.

## 14. Joint integration readiness checklist

- [x] DEMO policy approval.
- [x] Published shared commitment fixtures.
- [x] Runtime signer implementation.
- [x] Public-key pin validation.
- [x] Default-disabled execution verification.
- [x] JavaScript runtime security tests.
- [x] Python subprocess compatibility.
- [x] Complete 97/97 offline regression verification.
- [ ] Approve actual buyer and supplier organization mappings.
- [ ] Verify actual wallet addresses against deployed service.
- [ ] Secure key provisioning and Windows ACL review.
- [ ] Confirm trusted process identity and environment.
- [ ] Backend authorization and fingerprint persistence.
- [ ] Coordinated runtime integration and execution approval.

Live signing and transaction submission must remain disabled
until all applicable integration prerequisites are satisfied.
