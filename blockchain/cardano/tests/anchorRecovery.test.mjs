import test from 'node:test';

import assert from 'node:assert/strict';

import {
  mkdtempSync,
  rmSync
} from 'node:fs';

import { tmpdir } from 'node:os';

import { join } from 'node:path';

import {
  canonical,
  sha256
} from '../src/commitments.mjs';

import {
  createOperationJournal
} from '../src/operationJournal.mjs';

import {
  anchorOperationKey,
  getAnchorOperation
} from '../src/anchorRecovery.mjs';


const DIGEST = 'a'.repeat(64);

const TX_HASH = 'b'.repeat(64);

const REPORTED_HASH = 'c'.repeat(64);

const KIND = 'rule';

const KEY = `anchor:${KIND}:${DIGEST}`;

const TIMESTAMP = '2026-12-04T06:26:40.699Z';


function receipt() {
  return {
    status: 'CONFIRMED',
    network: 'preprod',
    cardano_tx_id: TX_HASH,
    kind: KIND,
    commitment: DIGEST,
    confirmations: 3,
    block_height: 5488215,
    explorer:
      `https://preprod.cardanoscan.io/transaction/${TX_HASH}`
  };
}


function journalRecord(overrides = {}) {
  const request = {
    kind: KIND,
    digest: DIGEST
  };

  return {
    key: KEY,

    fingerprint: sha256(
      canonical(request)
    ),

    request,

    state: 'PENDING',

    cardano_tx_id: null,

    created_at: TIMESTAMP,

    updated_at: TIMESTAMP,

    ...overrides
  };
}


function lookup(record) {
  return getAnchorOperation(
    {
      kind: KIND,
      digest: DIGEST
    },
    {
      readOperation: key => {
        assert.equal(key, KEY);

        return record;
      }
    }
  );
}


function expectError(
  execute,
  code,
  status
) {
  assert.throws(
    execute,
    error =>
      error.code === code &&
      error.httpStatus === status
  );
}


test('supports all three anchor kinds', () => {

  for (const kind of [
    'rule',
    'bid',
    'frozen'
  ]) {
    assert.equal(
      anchorOperationKey(kind, DIGEST),
      `anchor:${kind}:${DIGEST}`
    );
  }
});


test('rejects invalid commitment references', () => {

  const cases = [
    ['unknown', DIGEST],
    ['rule', 'invalid'],
    ['rule', 'A'.repeat(64)],
    ['rule', null]
  ];

  for (const [kind, digest] of cases) {
    expectError(
      () => anchorOperationKey(kind, digest),
      'INVALID_COMMITMENT',
      400
    );
  }
});


test('returns pending operation evidence', () => {

  const result = lookup(
    journalRecord()
  );

  assert.deepEqual(result, {
    network: 'preprod',
    kind: KIND,
    commitment: DIGEST,
    state: 'PENDING',
    cardano_tx_id: null,
    reported_tx_id: null,
    error_code: null,
    updated_at: TIMESTAMP
  });
});


test('returns completed operation evidence', () => {

  const result = lookup(
    journalRecord({
      state: 'COMPLETED',
      cardano_tx_id: TX_HASH,
      result: receipt()
    })
  );

  assert.equal(
    result.state,
    'COMPLETED'
  );

  assert.equal(
    result.cardano_tx_id,
    TX_HASH
  );
});


test('preserves distinct recorded and reported hashes', () => {

  const result = lookup(
    journalRecord({
      state: 'RECONCILIATION_REQUIRED',

      cardano_tx_id: TX_HASH,

      reported_tx_id: REPORTED_HASH,

      error_code: 'REQUEST_FAILED'
    })
  );

  assert.equal(
    result.cardano_tx_id,
    TX_HASH
  );

  assert.equal(
    result.reported_tx_id,
    REPORTED_HASH
  );

  assert.equal(
    result.error_code,
    'REQUEST_FAILED'
  );
});


test('reported-only hash is not promoted', () => {

  const result = lookup(
    journalRecord({
      state: 'RECONCILIATION_REQUIRED',

      reported_tx_id: REPORTED_HASH,

      error_code: 'SUBMISSION_UNKNOWN'
    })
  );

  assert.equal(
    result.cardano_tx_id,
    null
  );

  assert.equal(
    result.reported_tx_id,
    REPORTED_HASH
  );
});


test('missing operation returns 404', () => {

  expectError(
    () => lookup(null),
    'OPERATION_NOT_FOUND',
    404
  );
});


test('rejects inconsistent journal identity', () => {

  const cases = [
    { key: 'wrong-key' },

    { fingerprint: 'd'.repeat(64) },

    {
      request: {
        kind: 'bid',
        digest: DIGEST
      }
    }
  ];

  for (const overrides of cases) {
    expectError(
      () => lookup(journalRecord(overrides)),
      'ANCHOR_JOURNAL_INVALID',
      500
    );
  }
});


test('rejects invalid operation state', () => {

  expectError(
    () => lookup(
      journalRecord({
        state: 'UNKNOWN'
      })
    ),
    'ANCHOR_JOURNAL_INVALID',
    500
  );
});


test('rejects malformed transaction hashes', () => {

  for (const overrides of [
    { cardano_tx_id: 'invalid' },

    { reported_tx_id: 'invalid' }
  ]) {
    expectError(
      () => lookup(journalRecord(overrides)),
      'ANCHOR_JOURNAL_INVALID',
      500
    );
  }
});


test('rejects inconsistent completed evidence', () => {

  const cases = [
    null,

    {
      ...receipt(),
      commitment: REPORTED_HASH
    },

    {
      ...receipt(),
      confirmations: 1
    },

    {
      ...receipt(),
      network: 'mainnet'
    },

    {
      ...receipt(),
      cardano_tx_id: REPORTED_HASH
    }
  ];

  for (const result of cases) {
    expectError(
      () => lookup(
        journalRecord({
          state: 'COMPLETED',
          cardano_tx_id: TX_HASH,
          result
        })
      ),
      'ANCHOR_JOURNAL_INVALID',
      500
    );
  }
});


test('rejects invalid journal timestamp', () => {

  expectError(
    () => lookup(
      journalRecord({
        updated_at: 'invalid'
      })
    ),
    'ANCHOR_JOURNAL_INVALID',
    500
  );
});


test('journal read failures are sanitized', () => {

  expectError(
    () => getAnchorOperation(
      {
        kind: KIND,
        digest: DIGEST
      },
      {
        readOperation: () => {
          throw new Error(
            'Sensitive internal information'
          );
        }
      }
    ),
    'ANCHOR_JOURNAL_INVALID',
    500
  );
});


test('lookup exposes only approved fields', () => {

  const original = journalRecord({
    unexpected_secret: 'private-value',

    error_code: 'unexpected private message'
  });

  const snapshot = structuredClone(
    original
  );

  const result = lookup(original);

  assert.equal(
    result.error_code,
    null
  );

  assert.equal(
    Object.hasOwn(
      result,
      'unexpected_secret'
    ),
    false
  );

  assert.deepEqual(
    original,
    snapshot
  );
});


test('reads real temporary journal without modifying it', async () => {

  const directory = mkdtempSync(
    join(tmpdir(), 'anchor-recovery-')
  );

  try {
    const journal =
      createOperationJournal({
        directory
      });

    await journal.runOperation(
      KEY,
      {
        kind: KIND,
        digest: DIGEST
      },
      async recordTxHash => {

        recordTxHash(TX_HASH);

        return receipt();
      }
    );

    const before = journal.readOperation(
      KEY
    );

    const result = getAnchorOperation(
      {
        kind: KIND,
        digest: DIGEST
      },
      {
        readOperation:
          journal.readOperation
      }
    );

    assert.equal(
      result.state,
      'COMPLETED'
    );

    assert.equal(
      result.cardano_tx_id,
      TX_HASH
    );

    const after = journal.readOperation(
      KEY
    );

    assert.deepEqual(
      after,
      before
    );

  } finally {
    rmSync(directory, {
      recursive: true,
      force: true
    });
  }
});
