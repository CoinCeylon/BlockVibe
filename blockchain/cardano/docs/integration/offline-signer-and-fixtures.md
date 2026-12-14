# Offline signing CLI and full-schema fixtures (review candidate)

The CLI is an offline prototype only. It does not use the original service, its
wallets, actual signing keys, database, API token, journal or network. The
underlying policy library remains unchanged. Do not deploy this CLI or pass
real snapshots or keys to it. A local subprocess is not a security boundary.

Invocation (trusted operator, absolute temporary directory):

    node src/demoEscrowSignerCli.mjs --offline-test-config <absolute-test-dir>

The directory contains config.json (exact keys purpose: OFFLINE_TEST_ONLY and
wallet_mapping), private.pem (temporary Ed25519 PKCS#8) and public.pem (matching
SPKI). The test suite creates and removes these files automatically. This flag
is a guard against accidental use, not cryptographic proof that keys are fake.
The process takes one UTF-8 JSON snapshot through stdin and returns the signed
request on stdout. Input is capped at 65536 bytes. Extra input fields, including
amount, key paths, mapping and clock overrides, are rejected. Anchor receipts
must be projected to the seven fields required by the existing policy. Errors
return nonzero exit status with a generic stderr message and no authorization.
The trusted caller must set a subprocess timeout, not expose this CLI publicly,
validate authoritative database and chain evidence, and persist the exact
signed envelope before submission. No winner means no signing. Production
invocation, filesystem permissions, key pinning, mapping provisioning and
process isolation require team agreement and separate implementation/review.

## Tests (from blockchain/cardano)

    node --test tests/demoEscrowPolicy.test.mjs tests/demoEscrowSignerCli.test.mjs tests/fullSchemaCommitments.test.mjs
    python -I -B tests/check_full_schema_commitments.py --backend-dir <backend-dir>
    python -I -B tests/check_demo_policy_compatibility.py --backend-dir <backend-dir>

Use the backend virtual environment and verified backend baseline 7faeaee for
hashing/adapter tests. Run the CLI suite only with synthetic temporary keys.

## Shared fixtures

Share tests/fixtures/full_schema_commitment_vectors.json with Members 2 and 4.
It contains the complete proposed draft-1 rule payload, three bid payloads and
one frozen payload with canonical strings, deterministic synthetic salts and
SHA-256 digests. A and B tie on price; B has earlier accepted sequence; C is
cheapest but assumed ineligible. All three bids remain in the frozen set.
The fixture checks are encoding-level only, not database preparation tests,
eligibility attestation verification or actual Compact proof binding.
The exact schema remains subject to joint approval. Date-only quotation_date
and valid_until are intentionally YYYY-MM-DD, matching bid_prepare.py; timestamp
fields use UTC with six fractional digits. Do not use fixture salts in production.
The signed eligibility attestation is not implemented here; its exact signature
bytes, key policy and proof binding are still joint integration requirements.
