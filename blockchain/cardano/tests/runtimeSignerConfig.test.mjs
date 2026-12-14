import test from 'node:test';

import assert from 'node:assert/strict';

import {
  generateKeyPairSync,
  createHash
} from 'node:crypto';

import {
  RUNTIME_SIGNER_PURPOSE,
  RUNTIME_SIGNING_GATE,
  requireRuntimeSigningEnabled,
  validateRuntimeSignerConfig,
  publicKeyFingerprint,
  validateCoordinatorKeyPair
} from '../src/runtimeSignerConfig.mjs';


// Synthetic configuration only.
// No real wallets or keys are accessed.

function fixture() {

  return {

    purpose: RUNTIME_SIGNER_PURPOSE,

    wallet_mapping: {

      network: 'preprod',

      buyer_organization_id:
        '00000000-0000-4000-8000-000000000001',

      supplier_organization_id:
        '00000000-0000-4000-8000-000000000002',

      buyer_address:
        'addr_test1' + 'q'.repeat(50),

      supplier_address:
        'addr_test1' + 'p'.repeat(50),

      coordinator_address:
        'addr_test1' + 'z'.repeat(50)

    }

  };
}


function keys() {

  return generateKeyPairSync('ed25519');
}


// ============================================================
// 1. Runtime execution gate
// ============================================================

test('runtime signing is disabled by default', () => {

  for (const value of [
    undefined,
    '',
    '0',
    'true',
    'yes',
    '01'
  ]) {

    assert.throws(
      () => requireRuntimeSigningEnabled({
        [RUNTIME_SIGNING_GATE]: value
      }),
      /RUNTIME_SIGNING_DISABLED/
    );
  }
});


test('accepts only explicit runtime gate value', () => {

  assert.doesNotThrow(
    () => requireRuntimeSigningEnabled({
      [RUNTIME_SIGNING_GATE]: '1'
    })
  );
});


// ============================================================
// 2. Runtime configuration validation
// ============================================================

test('validates immutable trusted wallet configuration', () => {

  const config = fixture();

  const validated = validateRuntimeSignerConfig(
    config
  );

  assert.deepEqual(validated, config);

  assert.ok(Object.isFrozen(validated));

  assert.ok(Object.isFrozen(
    validated.wallet_mapping
  ));

  config.wallet_mapping.buyer_address =
    'changed';

  assert.notEqual(
    validated.wallet_mapping.buyer_address,
    'changed'
  );
});


test('rejects invalid runtime configuration fields', () => {

  const candidates = [
    null,
    [],
    {},
    { ...fixture(), amount_lovelace: 9000000 },
    { ...fixture(), private_key_path: 'injected.pem' },
    { ...fixture(), expected_fingerprint: 'a'.repeat(64) }
  ];

  for (const candidate of candidates) {

    assert.throws(
      () => validateRuntimeSignerConfig(candidate)
    );
  }
});


test('rejects wrong configuration purpose', () => {

  for (const purpose of [
    'OFFLINE_TEST_ONLY',
    'VERIFIED',
    '',
    null
  ]) {

    assert.throws(
      () => validateRuntimeSignerConfig({
        ...fixture(),
        purpose
      }),
      /INVALID_RUNTIME_PURPOSE/
    );
  }
});


test('rejects extra wallet mapping fields', () => {

  const config = fixture();

  config.wallet_mapping.amount_lovelace =
    9000000;

  assert.throws(
    () => validateRuntimeSignerConfig(config),
    /INVALID_RUNTIME_MAPPING_FIELDS/
  );
});


test('rejects invalid or non-Preprod wallet mappings', () => {

  const modifications = [

    { network: 'mainnet' },

    {
      buyer_address:
        'addr_test1' + 'p'.repeat(50)
    },

    {
      supplier_organization_id:
        'invalid-uuid'
    },

    {
      supplier_organization_id:
        '00000000-0000-4000-8000-000000000001'
    }

  ];

  for (const change of modifications) {

    const config = fixture();

    Object.assign(
      config.wallet_mapping,
      change
    );

    assert.throws(
      () => validateRuntimeSignerConfig(config)
    );
  }
});


// ============================================================
// 3. Public-key fingerprint
// ============================================================

test('computes SHA256 of canonical SPKI public key', () => {

  const { publicKey } = keys();

  const expected = createHash('sha256')
    .update(publicKey.export({
      type: 'spki',
      format: 'der'
    }))
    .digest('hex');

  assert.equal(
    publicKeyFingerprint(publicKey),
    expected
  );

  assert.match(expected, /^[0-9a-f]{64}$/);
});


test('accepts matching key pair and independently trusted pin', () => {

  const pair = keys();

  const fingerprint = publicKeyFingerprint(
    pair.publicKey
  );

  const result = validateCoordinatorKeyPair({

    ...pair,

    expectedFingerprint: fingerprint

  });

  assert.deepEqual(
    result,
    { fingerprint }
  );

  assert.ok(Object.isFrozen(result));
});


test('rejects incorrect or malformed trusted pin', () => {

  const pair = keys();

  for (const expectedFingerprint of [
    '0'.repeat(64),
    'A'.repeat(64),
    'invalid',
    '',
    undefined
  ]) {

    assert.throws(
      () => validateCoordinatorKeyPair({
        ...pair,
        expectedFingerprint
      })
    );
  }
});


test('rejects matching but untrusted replacement key pair', () => {

  const trusted = keys();

  const replacement = keys();

  assert.throws(
    () => validateCoordinatorKeyPair({

      ...replacement,

      expectedFingerprint:
        publicKeyFingerprint(trusted.publicKey)

    }),
    /COORDINATOR_PUBLIC_KEY_PIN_MISMATCH/
  );
});


test('rejects mismatched private key despite correct public key', () => {

  const trusted = keys();

  const replacement = keys();

  assert.throws(
    () => validateCoordinatorKeyPair({

      privateKey: replacement.privateKey,

      publicKey: trusted.publicKey,

      expectedFingerprint:
        publicKeyFingerprint(trusted.publicKey)

    }),
    /COORDINATOR_PRIVATE_KEY_MISMATCH/
  );
});


test('rejects non-Ed25519 and incorrect key types', () => {

  const ed = keys();

  const other = generateKeyPairSync(
    'ec',
    { namedCurve: 'prime256v1' }
  );

  const expectedFingerprint =
    publicKeyFingerprint(ed.publicKey);

  assert.throws(
    () => validateCoordinatorKeyPair({

      privateKey: other.privateKey,

      publicKey: ed.publicKey,

      expectedFingerprint

    }),
    /INVALID_COORDINATOR_PRIVATE_KEY/
  );

  assert.throws(
    () => validateCoordinatorKeyPair({

      privateKey: ed.privateKey,

      publicKey: other.publicKey,

      expectedFingerprint

    }),
    /INVALID_COORDINATOR_PUBLIC_KEY/
  );

  assert.throws(
    () => publicKeyFingerprint(ed.privateKey),
    /INVALID_COORDINATOR_PUBLIC_KEY/
  );

  assert.throws(
    () => validateCoordinatorKeyPair({

      privateKey: ed.publicKey,

      publicKey: ed.publicKey,

      expectedFingerprint

    }),
    /INVALID_COORDINATOR_PRIVATE_KEY/
  );
});
