import {
  canonical,
  sha256,
  isHash
} from './commitments.mjs';

import {
  readOperation as defaultReadOperation
} from './operationJournal.mjs';


const ANCHOR_KINDS = [
  'rule',
  'bid',
  'frozen'
];

const OPERATION_STATES = [
  'PENDING',
  'COMPLETED',
  'RECONCILIATION_REQUIRED'
];


function recoveryError(
  message,
  code,
  httpStatus
) {
  const error = new Error(message);

  error.code = code;

  error.httpStatus = httpStatus;

  return error;
}


function invalidJournal() {
  return recoveryError(
    'Anchor journal evidence is invalid',
    'ANCHOR_JOURNAL_INVALID',
    500
  );
}


// Validate anchor operation identity.

export function anchorOperationKey(
  kind,
  digest
) {
  if (
    !ANCHOR_KINDS.includes(kind) ||
    !isHash(digest)
  ) {
    throw recoveryError(
      'Invalid anchor commitment',
      'INVALID_COMMITMENT',
      400
    );
  }

  return `anchor:${kind}:${digest}`;
}


// Read existing anchor evidence.
//
// This function does not submit transactions,
// modify the journal or query the blockchain.

export function getAnchorOperation(
  { kind, digest },
  {
    readOperation = defaultReadOperation
  } = {}
) {
  const key = anchorOperationKey(
    kind,
    digest
  );

  let record;

  try {
    record = readOperation(key);

  } catch {
    throw invalidJournal();
  }

  if (record === null) {
    throw recoveryError(
      'Anchor operation not found',
      'OPERATION_NOT_FOUND',
      404
    );
  }

  if (
    !record ||
    typeof record !== 'object' ||
    Array.isArray(record)
  ) {
    throw invalidJournal();
  }


  // Validate the original request identity
  // and stored request fingerprint.

  const expectedRequest = {
    kind,
    digest
  };

  const expectedBytes = canonical(
    expectedRequest
  );

  const expectedFingerprint = sha256(
    expectedBytes
  );

  let actualBytes;

  try {
    actualBytes = canonical(
      record.request
    );

  } catch {
    throw invalidJournal();
  }

  if (
    record.key !== key ||
    record.fingerprint !== expectedFingerprint ||
    actualBytes !== expectedBytes ||
    !OPERATION_STATES.includes(record.state)
  ) {
    throw invalidJournal();
  }


  // Preserve the distinction between an operation
  // transaction and an unverified reported hash.

  const recordedTx =
    record.cardano_tx_id ?? null;

  const reportedTx =
    record.reported_tx_id ?? null;

  if (
    (recordedTx !== null && !isHash(recordedTx)) ||
    (reportedTx !== null && !isHash(reportedTx))
  ) {
    throw invalidJournal();
  }


  // Check internal consistency for completed
  // operations without treating cached evidence
  // as fresh blockchain verification.

  if (record.state === 'COMPLETED') {
    const receipt = record.result;

    if (
      !recordedTx ||
      !receipt ||
      receipt.status !== 'CONFIRMED' ||
      receipt.network !== 'preprod' ||
      receipt.cardano_tx_id !== recordedTx ||
      receipt.kind !== kind ||
      receipt.commitment !== digest ||
      !Number.isSafeInteger(receipt.confirmations) ||
      receipt.confirmations < 2
    ) {
      throw invalidJournal();
    }
  }


  if (
    typeof record.updated_at !== 'string' ||
    !Number.isFinite(Date.parse(record.updated_at))
  ) {
    throw invalidJournal();
  }


  // Do not expose arbitrary journal data.

  const errorCode =
    typeof record.error_code === 'string' &&
    /^[A-Z0-9_]{1,100}$/.test(record.error_code)
      ? record.error_code
      : null;


  return {
    network: 'preprod',

    kind,

    commitment: digest,

    state: record.state,

    cardano_tx_id: recordedTx,

    reported_tx_id: reportedTx,

    error_code: errorCode,

    updated_at: record.updated_at
  };
}
