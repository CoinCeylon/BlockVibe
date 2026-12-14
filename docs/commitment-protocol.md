
# FairTender AI — Cryptographic Commitment Protocol

## 1. Purpose

The commitment protocol provides deterministic,
tamper-evident commitments for procurement rules,
supplier quotations and frozen bid sets.

The Python backend implementation is compatible
with the supplied Cardano JavaScript test vectors.

## 2. Reference Implementation

Repository: CoinCeylon/BlockVibe

Reference branch: feature/cardano

Reference commit: 785ab15

JavaScript implementation:

blockchain/cardano/src/commitments.mjs

Reference test vectors:

blockchain/cardano/docs/integration/commitment-test-vectors.json

## 3. Encoding Version

FairTender/v1

Supported commitment kinds:

- rule
- bid
- frozen

## 4. Commitment Construction

The commitment envelope is:

    ["FairTender/v1", kind, salt, payload]

The envelope is serialized using canonical JSON
and encoded as UTF-8 bytes.

The commitment is the SHA-256 digest of those bytes,
represented as 64 lowercase hexadecimal characters.

## 5. Canonical Serialization Rules

- Object keys are sorted recursively.
- Key ordering follows JavaScript UTF-16 code units.
- Array ordering is preserved.
- No unnecessary whitespace is included.
- UTF-8 encoding is used without a byte order mark.
- Unicode normalization is not performed.
- Boolean and null values are supported.
- Integer values must be within the JavaScript
  safe integer range.
- Floating-point values are rejected.
- Invalid Unicode surrogate strings are rejected.
- Non-string object keys are rejected.

Maximum safe integer:

    9007199254740991

The Python input policy is deliberately stricter
than JavaScript for floating-point inputs and
invalid Unicode surrogate strings.

## 6. Cryptographic Salt

Each new commitment must use a fresh salt generated
from 32 cryptographically secure random bytes.

The salt is represented as 64 lowercase hexadecimal
characters.

Python implementation:

    secrets.token_hex(32)

Fixed salts from test vectors must never be reused
for live procurement commitments.

Confidential payloads and private salts must not
be included in public blockchain anchor metadata.

Commitments provide integrity verification,
not encryption.

## 7. Rule Commitment

The rule commitment binds the agreed procurement
requirements to a deterministic digest.

It must be generated and persisted before the
tender becomes publicly available.

The final rule payload schema requires agreement
between the backend, Midnight and Cardano modules.

## 8. Bid Commitment

A bid commitment binds a confirmed supplier
quotation to its original data.

The backend will generate the commitment during
the finalized quotation submission workflow.

The final bid payload schema requires agreement
with the Midnight proof implementation.

## 9. Frozen Bid-Set Commitment

The frozen bid-set payload structure is:

    {
        "tender_id": "...",
        "bids": [
            {
                "bid_id": "...",
                "bid_commitment": "..."
            }
        ]
    }

Bid records are sorted by bid_id using UTF-16
string ordering.

Duplicate bid identifiers are rejected.

Invalid bid commitment digests are rejected.

An empty bid set is rejected by the commitment
generator and must be handled separately through
a no-award workflow.

The finalized procurement workflow must include
all timely accepted bids, including bids that
later fail eligibility evaluation.

The commitment generator alone cannot establish
whether the database supplied the complete bid set.

The proposed bid_id is the confirmed quotation UUID,
subject to final cross-module agreement.

## 10. Python Implementation

File:

    backend/app/core/commitments.py

Available functions:

- sha256(data)
- new_salt()
- is_hash(value)
- canonical(value)
- commitment(kind, payload, salt)
- verify_commitment(kind, payload, salt, expected_digest)
- frozen_bid_set(tender_id, bids, salt)

Only Python standard library modules are required.

## 11. Verification Tests

Test script:

    backend/tests/check_commitments.py

Reference fixture:

    backend/tests/fixtures/commitment-test-vectors.json

Run from the backend directory:

    python -c "import runpy; runpy.run_path('tests/check_commitments.py', run_name='__main__')"

Verified results:

- Canonical JSON compatibility: 5/5
- UTF-8 compatibility: 5/5
- SHA-256 compatibility: 5/5
- Frozen bid-set compatibility: 2/2
- Deterministic serialization: 4/4
- Salt generation: 2/2
- Tamper detection: 4/4
- Invalid input rejection: 11/11

Total: 38/38 checks passed.

The local fixture was verified byte for byte
against the original Cardano reference commit.

## 12. Current Limitations

- Final procurement payload schemas are pending.
- Midnight commitment compatibility is pending.
- Midnight proof-system numeric bounds are pending.
- Coordinator Ed25519 authorization is not implemented.
- Database commitment persistence is pending.
- Cardano anchor API integration is pending.
- Tender publication is pending.
- Complete accepted-bid-set verification is pending.
- Compatibility is verified against the supplied
  vectors and supported input domain, rather than
  every possible JavaScript value.

This module does not submit blockchain transactions
or modify database records.
