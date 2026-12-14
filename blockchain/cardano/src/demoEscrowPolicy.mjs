import {
  signAuthorization,
  verifyAuthorization
} from './authorization.mjs';

import {
  isHash
} from './commitments.mjs';


// ============================================================
// 1. Fixed DEMO policy
// ============================================================

export const DEMO_ESCROW_POLICY = Object.freeze({

  network: 'preprod',

  mode: 'DEMO',

  amount_lovelace: 5_000_000,

  authorization_ttl_ms: 300_000,

  minimum_confirmations: 2

});


// ============================================================
// 2. Validation utilities
// ============================================================

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const ADDRESS_PATTERN =
  /^addr_test1[023456789acdefghjklmnpqrstuvwxyz]+$/;


function require(condition, message) {

  if (!condition) {
    throw new Error(message);
  }
}


function validUuid(value) {

  return typeof value === 'string' &&
    UUID_PATTERN.test(value);
}


function validAddress(value) {

  return typeof value === 'string' &&
    value.length >= 11 &&
    ADDRESS_PATTERN.test(value);
}


function positiveSafeInteger(value) {

  return Number.isSafeInteger(value) &&
    value > 0;
}


// ============================================================
// 3. Explicit wallet mapping
// ============================================================

export function validateDemoWalletMapping(mapping) {

  require(
    mapping && typeof mapping === 'object',
    'Wallet mapping is required'
  );

  require(
    mapping.network === 'preprod',
    'Only Preprod wallet mapping is supported'
  );

  require(
    validUuid(mapping.buyer_organization_id),
    'Invalid buyer organization identifier'
  );

  require(
    validUuid(mapping.supplier_organization_id),
    'Invalid supplier organization identifier'
  );

  require(
    mapping.buyer_organization_id !==
      mapping.supplier_organization_id,
    'Buyer and supplier organizations must differ'
  );

  const addresses = [

    mapping.buyer_address,

    mapping.supplier_address,

    mapping.coordinator_address

  ];

  require(
    addresses.every(validAddress),
    'Invalid Preprod address format'
  );

  require(
    new Set(addresses).size === 3,
    'Wallet addresses must be distinct'
  );

  return Object.freeze({

    network: 'preprod',

    buyer_organization_id:
      mapping.buyer_organization_id,

    supplier_organization_id:
      mapping.supplier_organization_id,

    buyer_address:
      mapping.buyer_address,

    supplier_address:
      mapping.supplier_address,

    coordinator_address:
      mapping.coordinator_address

  });
}


// ============================================================
// 4. Verified anchor receipt validation
// ============================================================

function validateAnchorReceipt(
  receipt,
  expectedKind,
  expectedCommitment
) {

  require(
    receipt && typeof receipt === 'object',
    'Anchor receipt is required'
  );

  require(
    receipt.network === 'preprod',
    'Incorrect anchor network'
  );

  require(
    receipt.status === 'CONFIRMED',
    'Anchor is not confirmed'
  );

  require(
    receipt.kind === expectedKind,
    'Incorrect anchor kind'
  );

  require(
    isHash(receipt.commitment) &&
      receipt.commitment === expectedCommitment,
    'Anchor commitment mismatch'
  );

  require(
    isHash(receipt.cardano_tx_id),
    'Invalid anchor transaction hash'
  );

  require(
    Number.isSafeInteger(receipt.confirmations) &&
      receipt.confirmations >=
        DEMO_ESCROW_POLICY.minimum_confirmations,
    'Insufficient anchor confirmations'
  );

  require(
    positiveSafeInteger(receipt.block_height),
    'Invalid anchor block height'
  );

  return receipt.cardano_tx_id;
}


// ============================================================
// 5. Build the DEMO authorization payload
// ============================================================
//
// SECURITY BOUNDARY:
//
// The caller must supply trusted procurement data,
// authorized wallet mappings and independently verified
// blockchain anchor receipts.
//
// Never pass raw frontend requests directly to this module.
//

export function prepareDemoLockRequest(

  snapshot,

  walletMapping,

  { now = Date.now() } = {}

) {

  require(
    snapshot && typeof snapshot === 'object',
    'Trusted procurement snapshot is required'
  );

  require(
    snapshot.mode === 'DEMO',
    'Only DEMO authorization is supported'
  );

  const mapping =
    validateDemoWalletMapping(walletMapping);


  // Validate procurement identifiers.

  require(
    validUuid(snapshot.tender_id),
    'Invalid tender identifier'
  );

  require(
    validUuid(snapshot.winner_id),
    'Invalid winning quotation identifier'
  );

  require(
    validUuid(snapshot.demo_verification_id),
    'Invalid DEMO verification identifier'
  );


  // Resolve organizations using trusted mappings.

  require(
    snapshot.buyer_organization_id ===
      mapping.buyer_organization_id,
    'Buyer organization has no approved wallet mapping'
  );

  require(
    snapshot.supplier_organization_id ===
      mapping.supplier_organization_id,
    'Winning supplier has no approved wallet mapping'
  );


  // Validate commitment references.

  require(
    isHash(snapshot.rule_commitment),
    'Invalid rule commitment'
  );

  require(
    isHash(snapshot.frozen_bid_set),
    'Invalid frozen bid-set commitment'
  );

  const ruleTx = validateAnchorReceipt(

    snapshot.rule_anchor,

    'rule',

    snapshot.rule_commitment

  );

  const frozenTx = validateAnchorReceipt(

    snapshot.frozen_anchor,

    'frozen',

    snapshot.frozen_bid_set

  );

  require(
    ruleTx !== frozenTx,
    'Rule and frozen anchors must be distinct'
  );


  // Validate authorization timing.

  require(
    positiveSafeInteger(now) &&
      Number.isSafeInteger(
        now + DEMO_ESCROW_POLICY.authorization_ttl_ms
      ),
    'Invalid current time'
  );

  require(
    positiveSafeInteger(snapshot.deadline_ms) &&
      snapshot.deadline_ms > now,
    'Escrow deadline must be in the future'
  );

  const expiresMs = Math.min(

    now + DEMO_ESCROW_POLICY.authorization_ttl_ms,

    snapshot.deadline_ms

  );


  // Construct the exact authorization protocol fields.
  // Payment amount comes only from the fixed DEMO policy.

  const payload = Object.freeze({

    mode: 'DEMO',

    tender_id:
      snapshot.tender_id,

    winner_id:
      snapshot.winner_id,

    rule_commitment:
      snapshot.rule_commitment,

    frozen_bid_set:
      snapshot.frozen_bid_set,

    proof_ref:
      `demo:${snapshot.demo_verification_id}`,

    buyer_address:
      mapping.buyer_address,

    supplier_address:
      mapping.supplier_address,

    coordinator_address:
      mapping.coordinator_address,

    amount_lovelace:
      DEMO_ESCROW_POLICY.amount_lovelace,

    deadline_ms:
      snapshot.deadline_ms,

    expires_ms:
      expiresMs

  });

  return Object.freeze({

    payload,

    rule_tx: ruleTx,

    frozen_tx: frozenTx

  });
}


// ============================================================
// 6. Coordinator signing interface
// ============================================================
//
// Local library only. No HTTP endpoint.
//
// The caller owns coordinator approval and key access.
// No private keys are loaded from disk by this module.
//

export function signDemoLockRequest(

  snapshot,

  walletMapping,

  {

    privateKey,

    publicKey,

    now = Date.now()

  } = {}

) {

  require(
    privateKey?.type === 'private' &&
      privateKey.asymmetricKeyType === 'ed25519',
    'An Ed25519 private key is required'
  );

  require(
    publicKey?.type === 'public' &&
      publicKey.asymmetricKeyType === 'ed25519',
    'An Ed25519 public key is required'
  );

  const prepared = prepareDemoLockRequest(

    snapshot,

    walletMapping,

    { now }

  );

  // Reuse the original signing protocol.

  const authorization = signAuthorization(

    prepared.payload,

    privateKey

  );

  // Verify the newly generated authorization.

  verifyAuthorization(

    authorization,

    publicKey,

    {

      demo: true,

      now

    }

  );

  return Object.freeze({

    authorization: Object.freeze(authorization),

    rule_tx: prepared.rule_tx,

    frozen_tx: prepared.frozen_tx

  });
}
