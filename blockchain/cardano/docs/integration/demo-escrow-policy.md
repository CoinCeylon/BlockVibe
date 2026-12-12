# FairTender DEMO Escrow Policy and Coordinator Authorization

## 1. Implementation Status

Status: Tested local implementation.

Team policy approval and trusted backend orchestration
remain pending.

Development branch:

    feature/cardano-demo-policy

Cardano baseline:

    49764b1561ee4e0d331f0b107bb209306d1de91a

Python backend compatibility baseline:

    7faeaee

The implementation does not modify the existing Cardano
REST API, smart contract, wallet configuration or
authorization wire protocol.

## 2. Fixed DEMO Escrow Policy

Network: Cardano Preprod.

Authorization mode: DEMO.

Fixed escrow amount: 5000000 lovelace (5 test ADA).

Maximum authorization lifetime: 300000 milliseconds.

Minimum anchor confirmations: 2.

The escrow amount is independent of the actual
procurement price.

It is not an ADA-to-LKR currency conversion and does not
represent the full procurement payment value.

Transaction fees are separate from the escrow amount.

The fixed amount and authorization lifetime remain
proposed team policies.

## 3. Supplier Wallet Mapping

The initial DEMO supports one explicitly approved buyer
organization and one explicitly approved supplier
organization.

Required mapping fields:

    network
    buyer_organization_id
    supplier_organization_id
    buyer_address
    supplier_address
    coordinator_address

The winning quotation UUID is distinct from the supplier
organization UUID.

The trusted backend must resolve the winning quotation
to its actual supplier organization.

Unmapped organizations must be rejected.

Buyer, supplier and coordinator wallet addresses must
be distinct and must match the configured Cardano service
wallets before live execution.

Address syntax checks do not independently establish
Bech32 checksum validity, ownership or control.

Actual organization mappings require team approval.

## 4. Trusted Procurement Snapshot

The signing library accepts a trusted snapshot containing:

    mode
    tender_id
    winner_id
    buyer_organization_id
    supplier_organization_id
    demo_verification_id
    rule_commitment
    frozen_bid_set
    rule_anchor
    frozen_anchor
    deadline_ms

The caller must establish procurement correctness,
quotation ownership, authorized evaluation and
independent blockchain verification before signing.

The signing library must not receive arbitrary
frontend-controlled snapshots.

## 5. Anchor Evidence

Both rule and frozen-set anchor receipts must contain:

    network
    status
    kind
    commitment
    cardano_tx_id
    confirmations
    block_height

The implementation validates:

- Preprod network.
- CONFIRMED status.
- Correct anchor kind.
- Matching commitment digest.
- Valid transaction hash format.
- At least two confirmations.
- Positive safe-integer block height.
- Distinct rule and frozen transaction references.

The signing library validates supplied evidence
consistency but does not independently query Cardano.

## 6. Coordinator Signing Interface

Source module:

    src/demoEscrowPolicy.mjs

Exports:

    DEMO_ESCROW_POLICY

    validateDemoWalletMapping(mapping)

    prepareDemoLockRequest(snapshot, mapping, options)

    signDemoLockRequest(snapshot, mapping, options)

The signing options contain an authorized Ed25519
private key, its trusted public key and an optional
current timestamp.

The existing authorization.mjs signing and verification
functions are reused without changing canonical bytes.

The resulting authorization is verified before return.

The module does not load private keys from disk,
export private keys or expose a signing HTTP endpoint.

The actual authorization signing key must remain
restricted to the trusted coordinator component.

## 7. Authorization Fields

The signed payload contains:

    mode
    tender_id
    winner_id
    rule_commitment
    frozen_bid_set
    proof_ref
    buyer_address
    supplier_address
    coordinator_address
    amount_lovelace
    deadline_ms
    expires_ms

The proposed DEMO verification reference is:

    demo:<verification-record-uuid>

It identifies a trusted DEMO approval record.

It is not a genuine Midnight proof.

The expiry is calculated as the earlier of:

- Signing time plus 300000 milliseconds.
- Escrow settlement deadline.

## 8. Python Backend Integration

The signing function returns:

    authorization
    rule_tx
    frozen_tx

The existing Python adapter accepts these fields through:

    cardano.lock_escrow(
        authorization,
        rule_tx,
        frozen_tx
    )

The existing Cardano endpoint is:

    POST /v1/escrow/lock

The adapter validates the signed request structure
and returned escrow receipt.

Cryptographic authorization signature verification
is performed by the JavaScript implementation and
the Cardano service, not by the Python schema.

The new signing library is not yet connected to
the backend runtime.

## 9. Recovery and Idempotency

The backend must persist the approved authorization
envelope and operation identity before submission.

The same operation must retain identical signed
authorization terms and anchor references.

If submission becomes uncertain, reconcile the existing
operation using journal lookup and blockchain evidence.

Do not automatically retry uncertain mutations.

Do not silently create replacement authorizations
with different expiry timestamps for existing operations.

## 10. Midnight Integration Boundary

The current implementation supports DEMO mode only.

Genuine Midnight proof verification remains pending.

The proposed Midnight proof reference format is:

    midnight:v1:<digest>

The proof artifact reference is not automatically a
Midnight network transaction identifier.

Before genuine proof-based signing, the integration
must establish:

- Approved rule and bid payload schemas.
- Cross-component canonical commitment encoding.
- Binding between external and ZK frozen bid sets.
- Complete and unique accepted bid representation.
- Correct rule and eligibility binding.
- Deterministic winner selection.
- Independently established proof verification.
- Immutable verification evidence.

The current Cardano service does not independently
verify Midnight ZK proofs.

A genuine VERIFIED-mode implementation requires
reviewed changes to the relevant service and adapter
authorization restrictions.

## 11. Automated Test Evidence

Node.js version: v22.13.0.

Python version: 3.11.5.

### DEMO policy unit tests

Command:

    node --test tests/demoEscrowPolicy.test.mjs

Result: 24 passed, 0 failed.

Reported execution duration: 350.5808 milliseconds.

Coverage includes:

- Fixed escrow amount.
- Buyer and supplier organization mapping.
- Malformed identifiers and addresses.
- Anchor receipt consistency.
- Duplicate anchor references.
- Deadline and expiry validation.
- Unsafe numeric values.
- DEMO-only authorization.
- Ed25519 key validation.
- Signature verification.
- Immutable authorization objects.
- Signed-field tampering rejection.

### Cross-language compatibility checks

Executed against backend commit 7faeaee.

Result: 7 passed, 0 failed.

Checks:

1. JavaScript signed request generation.
2. Python authorization envelope validation.
3. Exact JSON contract compatibility.
4. Amount policy and timing preservation.
5. Escrow receipt schema compatibility.
6. Python adapter HTTP transport compatibility.
7. Rejection of mismatched escrow payment terms.

HTTPX MockTransport was used.

The compatibility test is available as a standalone
repository test:

    tests/check_demo_policy_compatibility.py

Run from blockchain/cardano using a Python environment
containing the backend's pinned dependencies:

    python -I -B tests/check_demo_policy_compatibility.py --backend-dir <backend-directory>

The backend directory must contain the app/integrations/cardano
package. The verified backend baseline is commit 7faeaee.

The saved test was executed successfully: 7/7 checks passed.

The JavaScript regression suite was also rerun:
24 passed, 0 failed, in 225.1154 milliseconds.

SHA-256 preservation of all four development files and
backend workspace cleanliness were verified after execution.

Repeated executions do not represent additional distinct
test coverage.

No actual HTTP requests or blockchain transactions
were performed by these compatibility checks.

Both backend workspace cleanliness and SHA-256
preservation of the policy source and test file
were verified after execution.

## 12. Remaining Limitations

- Team approval of the proposed DEMO policy.
- Actual buyer and supplier organization mappings.
- Trusted signing orchestration.
- Runtime database integration.
- Final shared procurement commitment specification.
- Genuine Midnight proof verification.
- Live Python-driven escrow execution.
- VERIFIED authorization support.

No original Cardano wallets, mnemonics, private keys
or operation journals were copied into this workspace.
