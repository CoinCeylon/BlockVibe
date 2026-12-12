import test from 'node:test';
import assert from 'node:assert/strict';

import {
  generateKeyPairSync
} from 'node:crypto';

import {
  DEMO_ESCROW_POLICY,
  validateDemoWalletMapping,
  prepareDemoLockRequest,
  signDemoLockRequest
} from '../src/demoEscrowPolicy.mjs';

import {
  verifyAuthorization
} from '../src/authorization.mjs';


// ============================================================
// Synthetic test fixtures
// ============================================================

const NOW = 1800000000000;

const TENDER =
  '00000000-0000-4000-8000-000000000001';

const WINNER =
  '00000000-0000-4000-8000-000000000002';

const BUYER =
  '00000000-0000-4000-8000-000000000003';

const SUPPLIER =
  '00000000-0000-4000-8000-000000000004';

const VERIFICATION =
  '00000000-0000-4000-8000-000000000005';

const OTHER_SUPPLIER =
  '00000000-0000-4000-8000-000000000006';


// Synthetic address-format fixtures.
// These are not actual payment destinations.

function walletMapping() {

  return {

    network: 'preprod',

    buyer_organization_id: BUYER,

    supplier_organization_id: SUPPLIER,

    buyer_address:
      'addr_test1' + 'q'.repeat(50),

    supplier_address:
      'addr_test1' + 'p'.repeat(50),

    coordinator_address:
      'addr_test1' + 'z'.repeat(50)

  };
}


function anchor(kind, commitment, tx) {

  return {

    network: 'preprod',

    status: 'CONFIRMED',

    kind,

    commitment,

    cardano_tx_id: tx,

    confirmations: 2,

    block_height: 100

  };
}


function snapshot() {

  return {

    mode: 'DEMO',

    tender_id: TENDER,

    winner_id: WINNER,

    buyer_organization_id: BUYER,

    supplier_organization_id: SUPPLIER,

    demo_verification_id: VERIFICATION,

    rule_commitment: 'a'.repeat(64),

    frozen_bid_set: 'b'.repeat(64),

    rule_anchor: anchor(
      'rule',
      'a'.repeat(64),
      'c'.repeat(64)
    ),

    frozen_anchor: anchor(
      'frozen',
      'b'.repeat(64),
      'd'.repeat(64)
    ),

    deadline_ms: NOW + 600000,

    procurement_price_minor: 25000000

  };
}


function prepare(
  input = snapshot(),
  mapping = walletMapping(),
  now = NOW
) {

  return prepareDemoLockRequest(
    input,
    mapping,
    { now }
  );

}


function sign(
  input = snapshot(),
  mapping = walletMapping(),
  keys = generateKeyPairSync('ed25519')
) {

  return signDemoLockRequest(

    input,

    mapping,

    {
      privateKey: keys.privateKey,
      publicKey: keys.publicKey,
      now: NOW
    }

  );

}


// ============================================================
// 1. Amount policy
// ============================================================

test('fixed DEMO amount is independent of procurement price', () => {

  const input = snapshot();

  input.procurement_price_minor = 99999999;
  input.amount_lovelace = 999999999;

  const result = prepare(input);

  assert.equal(
    DEMO_ESCROW_POLICY.amount_lovelace,
    5000000
  );

  assert.equal(
    result.payload.amount_lovelace,
    5000000
  );

});


// ============================================================
// 2. Wallet mapping
// ============================================================

test('maps only the approved supplier organization', () => {

  const mapping = walletMapping();

  const result = prepare(snapshot(), mapping);

  assert.equal(
    result.payload.supplier_address,
    mapping.supplier_address
  );

  assert.equal(result.payload.winner_id, WINNER);

  assert.notEqual(
    result.payload.winner_id,
    SUPPLIER
  );

});


test('rejects an unmapped winning supplier', () => {

  const input = snapshot();

  input.supplier_organization_id = OTHER_SUPPLIER;

  assert.throws(
    () => prepare(input),
    /no approved wallet mapping/
  );

});


test('rejects an unmapped buyer', () => {

  const input = snapshot();

  input.buyer_organization_id = OTHER_SUPPLIER;

  assert.throws(
    () => prepare(input),
    /no approved wallet mapping/
  );

});


test('rejects duplicate wallet addresses', () => {

  const mapping = walletMapping();

  mapping.supplier_address =
    mapping.buyer_address;

  assert.throws(
    () => validateDemoWalletMapping(mapping),
    /must be distinct/
  );

});


test('rejects non-Preprod wallet mapping', () => {

  const mapping = walletMapping();

  mapping.network = 'mainnet';

  assert.throws(
    () => validateDemoWalletMapping(mapping),
    /Only Preprod/
  );

});


// ============================================================
// 3. Anchor receipt validation
// ============================================================

test('rejects mismatched anchor commitments', () => {

  const input = snapshot();

  input.rule_anchor.commitment = 'e'.repeat(64);

  assert.throws(
    () => prepare(input),
    /Anchor commitment mismatch/
  );

});


test('rejects insufficient anchor confirmations', () => {

  const input = snapshot();

  input.frozen_anchor.confirmations = 1;

  assert.throws(
    () => prepare(input),
    /Insufficient anchor confirmations/
  );

});


test('rejects incorrect anchor kinds', () => {

  const input = snapshot();

  input.frozen_anchor.kind = 'bid';

  assert.throws(
    () => prepare(input),
    /Incorrect anchor kind/
  );

});


// ============================================================
// 4. Deadline and expiry
// ============================================================

test('creates the expected authorization expiry', () => {

  const result = prepare();

  assert.equal(
    result.payload.expires_ms,
    NOW + 300000
  );

});


test('authorization expiry cannot exceed escrow deadline', () => {

  const input = snapshot();

  input.deadline_ms = NOW + 60000;

  const result = prepare(input);

  assert.equal(
    result.payload.expires_ms,
    input.deadline_ms
  );

});


test('rejects expired escrow deadlines', () => {

  const input = snapshot();

  input.deadline_ms = NOW;

  assert.throws(
    () => prepare(input),
    /deadline must be in the future/
  );

});


// ============================================================
// 5. Authorization mode
// ============================================================

test('rejects VERIFIED mode before genuine proof integration', () => {

  const input = snapshot();

  input.mode = 'VERIFIED';

  assert.throws(
    () => prepare(input),
    /Only DEMO authorization/
  );

});


// ============================================================
// 6. Ed25519 signing and verification
// ============================================================

test('constructs and verifies a signed DEMO lock request', () => {

  const keys = generateKeyPairSync('ed25519');

  const request = sign(
    snapshot(),
    walletMapping(),
    keys
  );

  assert.equal(
    request.rule_tx,
    'c'.repeat(64)
  );

  assert.equal(
    request.frozen_tx,
    'd'.repeat(64)
  );

  assert.equal(
    request.authorization.payload.proof_ref,
    `demo:${VERIFICATION}`
  );

  assert.equal(
    Buffer.from(
      request.authorization.signature,
      'base64'
    ).length,
    64
  );

  const verified = verifyAuthorization(

    request.authorization,

    keys.publicKey,

    {
      demo: true,
      now: NOW
    }

  );

  assert.equal(
    verified.amount_lovelace,
    5000000
  );

});


test('rejects mismatched coordinator verification keys', () => {

  const signer = generateKeyPairSync('ed25519');

  const unrelated = generateKeyPairSync('ed25519');

  assert.throws(

    () => signDemoLockRequest(

      snapshot(),

      walletMapping(),

      {
        privateKey: signer.privateKey,
        publicKey: unrelated.publicKey,
        now: NOW
      }

    ),

    /Invalid coordinator signature/

  );

});


test('rejects tampering after authorization signing', () => {

  const keys = generateKeyPairSync('ed25519');

  const request = sign(
    snapshot(),
    walletMapping(),
    keys
  );

  const tampered = {

    ...request.authorization,

    payload: {

      ...request.authorization.payload,

      amount_lovelace: 6000000

    }

  };

  assert.throws(

    () => verifyAuthorization(

      tampered,

      keys.publicKey,

      {
        demo: true,
        now: NOW
      }

    ),

    /Invalid coordinator signature/

  );

});


// ============================================================
// Additional security boundary tests
// ============================================================

test('rejects malformed procurement identifiers', () => {

  const fields = [
    'tender_id',
    'winner_id',
    'demo_verification_id'
  ];

  for (const field of fields) {

    for (const invalid of [
      '',
      null,
      123,
      'invalid-uuid'
    ]) {

      const input = snapshot();

      input[field] = invalid;

      assert.throws(
        () => prepare(input),
        /Invalid/
      );

    }
  }

});


test('rejects invalid organization and address mappings', () => {

  const sameOrganization = walletMapping();

  sameOrganization.supplier_organization_id =
    sameOrganization.buyer_organization_id;

  assert.throws(

    () => validateDemoWalletMapping(
      sameOrganization
    ),

    /organizations must differ/

  );

  const invalidOrganization = walletMapping();

  invalidOrganization.supplier_organization_id =
    'invalid-uuid';

  assert.throws(

    () => validateDemoWalletMapping(
      invalidOrganization
    ),

    /Invalid supplier organization/

  );

  for (const invalid of [

    'addr1' + 'q'.repeat(50),

    'addr_test1',

    'invalid-address',

    null

  ]) {

    const mapping = walletMapping();

    mapping.supplier_address = invalid;

    assert.throws(

      () => validateDemoWalletMapping(mapping),

      /Invalid Preprod address/

    );

  }

});


test('rejects malformed and unconfirmed anchor receipts', () => {

  const cases = [

    [
      'network',
      'mainnet',
      /Incorrect anchor network/
    ],

    [
      'status',
      'PENDING',
      /Anchor is not confirmed/
    ],

    [
      'cardano_tx_id',
      'invalid-hash',
      /Invalid anchor transaction hash/
    ],

    [
      'block_height',
      0,
      /Invalid anchor block height/
    ],

    [
      'block_height',
      1.5,
      /Invalid anchor block height/
    ],

    [
      'confirmations',
      '2',
      /Insufficient anchor confirmations/
    ],

    [
      'confirmations',
      Number.MAX_SAFE_INTEGER + 1,
      /Insufficient anchor confirmations/
    ]

  ];

  for (const [
    field,
    value,
    expected
  ] of cases) {

    const input = snapshot();

    input.rule_anchor[field] = value;

    assert.throws(
      () => prepare(input),
      expected
    );

  }

  const missing = snapshot();

  missing.rule_anchor = null;

  assert.throws(
    () => prepare(missing),
    /Anchor receipt is required/
  );

});


test('rejects identical rule and frozen transaction references', () => {

  const input = snapshot();

  input.frozen_anchor.cardano_tx_id =
    input.rule_anchor.cardano_tx_id;

  assert.throws(

    () => prepare(input),

    /anchors must be distinct/

  );

});


test('rejects unsafe and noninteger timestamps', () => {

  const invalidTimes = [

    0,

    -1,

    NaN,

    Infinity,

    1.5,

    '1800000000000',

    Number.MAX_SAFE_INTEGER

  ];

  for (const invalid of invalidTimes) {

    assert.throws(

      () => prepare(
        snapshot(),
        walletMapping(),
        invalid
      ),

      /Invalid current time/

    );

  }

  for (const invalid of [

    NaN,

    Infinity,

    NOW + 0.5,

    String(NOW + 600000),

    Number.MAX_SAFE_INTEGER + 1

  ]) {

    const input = snapshot();

    input.deadline_ms = invalid;

    assert.throws(

      () => prepare(input),

      /Escrow deadline must be in the future/

    );

  }

});


test('rejects missing and incorrect cryptographic key types', () => {

  const ed = generateKeyPairSync('ed25519');

  const ec = generateKeyPairSync('ec', {

    namedCurve: 'prime256v1'

  });

  const invalidOptions = [

    {

      publicKey: ed.publicKey

    },

    {

      privateKey: ed.privateKey

    },

    {

      privateKey: ec.privateKey,

      publicKey: ed.publicKey

    },

    {

      privateKey: ed.privateKey,

      publicKey: ec.publicKey

    },

    {

      privateKey: ed.publicKey,

      publicKey: ed.publicKey

    }

  ];

  for (const options of invalidOptions) {

    assert.throws(

      () => signDemoLockRequest(

        snapshot(),

        walletMapping(),

        {

          ...options,

          now: NOW

        }

      ),

      /Ed25519/

    );

  }

});


test('prepared and signed authorization objects are immutable', () => {

  const prepared = prepare();

  const signed = sign();

  assert.ok(
    Object.isFrozen(DEMO_ESCROW_POLICY)
  );

  assert.ok(
    Object.isFrozen(prepared)
  );

  assert.ok(
    Object.isFrozen(prepared.payload)
  );

  assert.ok(
    Object.isFrozen(signed)
  );

  assert.ok(
    Object.isFrozen(signed.authorization)
  );

  assert.ok(
    Object.isFrozen(
      signed.authorization.payload
    )
  );

  assert.throws(

    () => {

      signed.authorization.payload.amount_lovelace =
        9000000;

    },

    TypeError

  );

  assert.equal(

    signed.authorization.payload.amount_lovelace,

    5000000

  );

});


test('rejects tampering with signed authorization fields', () => {

  const keys = generateKeyPairSync('ed25519');

  const request = sign(
    snapshot(),
    walletMapping(),
    keys
  );

  const original = request.authorization;

  const changes = {

    mode: 'VERIFIED',

    tender_id: OTHER_SUPPLIER,

    winner_id: OTHER_SUPPLIER,

    rule_commitment: 'e'.repeat(64),

    frozen_bid_set: 'f'.repeat(64),

    proof_ref: 'demo:' + OTHER_SUPPLIER,

    buyer_address:
      'addr_test1' + 'r'.repeat(50),

    supplier_address:
      'addr_test1' + 's'.repeat(50),

    coordinator_address:
      'addr_test1' + 't'.repeat(50),

    amount_lovelace: 6000000,

    deadline_ms: NOW + 900000,

    expires_ms: NOW + 240000

  };

  for (const [
    field,
    value
  ] of Object.entries(changes)) {

    const tampered = {

      ...original,

      payload: {

        ...original.payload,

        [field]: value

      }

    };

    assert.throws(

      () => verifyAuthorization(

        tampered,

        keys.publicKey,

        {

          demo: true,

          now: NOW

        }

      ),

      /Invalid coordinator signature|Authorization mode rejected/,

      `Tampering was accepted for ${field}`

    );

  }

});
