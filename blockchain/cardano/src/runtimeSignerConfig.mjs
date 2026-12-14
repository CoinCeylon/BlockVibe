import {
  createHash,
  createPublicKey
} from 'node:crypto';

import {
  validateDemoWalletMapping
} from './demoEscrowPolicy.mjs';


// ============================================================
// 1. Runtime configuration contract
// ============================================================

export const RUNTIME_SIGNER_PURPOSE =
  'FAIRTENDER_DEMO_RUNTIME_V1';

export const RUNTIME_SIGNING_GATE =
  'FAIRTENDER_RUNTIME_SIGNING_ENABLED';

const HASH_PATTERN = /^[0-9a-f]{64}$/;

const CONFIG_FIELDS = [
  'purpose',
  'wallet_mapping'
];

const MAPPING_FIELDS = [
  'network',
  'buyer_organization_id',
  'supplier_organization_id',
  'buyer_address',
  'supplier_address',
  'coordinator_address'
];


function require(condition, code) {

  if (!condition) {
    throw new Error(code);
  }
}


function exactFields(value, fields, code) {

  require(
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype,
    code
  );

  require(
    Object.keys(value).length === fields.length &&
    fields.every(field => Object.hasOwn(value, field)),
    code
  );
}


// ============================================================
// 2. Default-disabled runtime execution gate
// ============================================================

export function requireRuntimeSigningEnabled(
  environment = process.env
) {

  require(
    environment?.[RUNTIME_SIGNING_GATE] === '1',
    'RUNTIME_SIGNING_DISABLED'
  );
}


// ============================================================
// 3. Trusted wallet configuration
// ============================================================

export function validateRuntimeSignerConfig(config) {

  exactFields(
    config,
    CONFIG_FIELDS,
    'INVALID_RUNTIME_CONFIG_FIELDS'
  );

  require(
    config.purpose === RUNTIME_SIGNER_PURPOSE,
    'INVALID_RUNTIME_PURPOSE'
  );

  exactFields(
    config.wallet_mapping,
    MAPPING_FIELDS,
    'INVALID_RUNTIME_MAPPING_FIELDS'
  );

  const mapping = validateDemoWalletMapping(
    config.wallet_mapping
  );

  return Object.freeze({

    purpose: RUNTIME_SIGNER_PURPOSE,

    wallet_mapping: mapping

  });
}


// ============================================================
// 4. Canonical public-key fingerprint
// ============================================================

export function publicKeyFingerprint(publicKey) {

  require(
    publicKey?.type === 'public' &&
    publicKey.asymmetricKeyType === 'ed25519',
    'INVALID_COORDINATOR_PUBLIC_KEY'
  );

  const encoded = publicKey.export({

    type: 'spki',

    format: 'der'

  });

  return createHash('sha256')
    .update(encoded)
    .digest('hex');
}


// ============================================================
// 5. Verify private key against independently trusted pin
// ============================================================
//
// The expected fingerprint must originate from trusted
// deployment configuration, never from request JSON.
//
// This module does not load private keys from disk,
// enforce operating-system permissions, validate database
// records or submit blockchain transactions.
//

export function validateCoordinatorKeyPair({

  privateKey,

  publicKey,

  expectedFingerprint

} = {}) {

  require(
    typeof expectedFingerprint === 'string' &&
    HASH_PATTERN.test(expectedFingerprint),
    'INVALID_TRUSTED_KEY_FINGERPRINT'
  );

  require(
    privateKey?.type === 'private' &&
    privateKey.asymmetricKeyType === 'ed25519',
    'INVALID_COORDINATOR_PRIVATE_KEY'
  );

  const suppliedFingerprint =
    publicKeyFingerprint(publicKey);

  require(
    suppliedFingerprint === expectedFingerprint,
    'COORDINATOR_PUBLIC_KEY_PIN_MISMATCH'
  );

  const derivedPublicKey = createPublicKey(
    privateKey
  );

  const derivedFingerprint =
    publicKeyFingerprint(derivedPublicKey);

  require(
    derivedFingerprint === expectedFingerprint,
    'COORDINATOR_PRIVATE_KEY_MISMATCH'
  );

  return Object.freeze({

    fingerprint: expectedFingerprint

  });
}
