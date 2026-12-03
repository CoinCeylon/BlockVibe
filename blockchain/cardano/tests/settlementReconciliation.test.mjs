import test from 'node:test';
import assert from 'node:assert/strict';

import {
  mkdtempSync,
  rmSync
} from 'node:fs';

import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  createOperationJournal
} from '../src/operationJournal.mjs';

const lockHash = 'a'.repeat(64);
const settlementHash = 'b'.repeat(64);

const key = `settle:${lockHash}:0`;

const evidence = {
  network: 'preprod',
  escrow_tx_id: lockHash,
  escrow_output_index: 0,
  settlement_tx_id: settlementHash,
  status: 'RELEASED',
  confirmations: 2,
  amount_lovelace: 5000000
};

async function setup(t) {

  const directory = mkdtempSync(
    join(tmpdir(), 'cardano-reconcile-')
  );

  t.after(() => {
    rmSync(directory, {
      recursive: true,
      force: true
    });
  });

  const journal = createOperationJournal({
    directory
  });

  await assert.rejects(
    journal.runOperation(
      key,
      { action: 'release' },
      async recordTxHash => {

        recordTxHash(settlementHash);

        const error = new Error(
          'Verification incomplete'
        );

        error.code = 'SETTLEMENT_UNVERIFIED';

        throw error;
      }
    ),
    { code: 'SETTLEMENT_UNVERIFIED' }
  );

  return journal;
}

test('reconciles an independently verified settlement', async t => {

  const journal = await setup(t);

  assert.equal(
    journal.reconcileVerifiedSettlement(evidence),
    true
  );

  const record = journal.readOperation(key);

  assert.equal(record.state, 'COMPLETED');

  assert.equal(
    record.cardano_tx_id,
    settlementHash
  );

  assert.deepEqual(record.result, evidence);

  assert.equal(record.error_code, null);

  assert.equal(
    record.reconciliation.previous_error_code,
    'SETTLEMENT_UNVERIFIED'
  );
});

test('rejects a different settlement hash', async t => {

  const journal = await setup(t);

  assert.equal(
    journal.reconcileVerifiedSettlement({
      ...evidence,
      settlement_tx_id: 'c'.repeat(64)
    }),
    false
  );

  assert.equal(
    journal.readOperation(key).state,
    'RECONCILIATION_REQUIRED'
  );
});

test('rejects insufficient confirmations', async t => {

  const journal = await setup(t);

  assert.equal(
    journal.reconcileVerifiedSettlement({
      ...evidence,
      confirmations: 1
    }),
    false
  );

  assert.equal(
    journal.readOperation(key).state,
    'RECONCILIATION_REQUIRED'
  );
});

test('rejects a conflicting settlement action', async t => {

  const journal = await setup(t);

  assert.equal(
    journal.reconcileVerifiedSettlement({
      ...evidence,
      status: 'REFUNDED'
    }),
    false
  );

  assert.equal(
    journal.readOperation(key).state,
    'RECONCILIATION_REQUIRED'
  );
});

test('rejects an incorrect escrow output index', async t => {

  const journal = await setup(t);

  assert.equal(
    journal.reconcileVerifiedSettlement({
      ...evidence,
      escrow_output_index: 1
    }),
    false
  );

  assert.equal(
    journal.readOperation(key).state,
    'RECONCILIATION_REQUIRED'
  );
});

test('reconciliation is idempotent and prevents resubmission', async t => {

  const journal = await setup(t);

  assert.equal(
    journal.reconcileVerifiedSettlement(evidence),
    true
  );

  assert.equal(
    journal.reconcileVerifiedSettlement(evidence),
    false
  );

  const replay = await journal.runOperation(
    key,
    { action: 'release' },
    async () => {
      assert.fail(
        'Transaction must not be executed again'
      );
    }
  );

  assert.deepEqual(replay, evidence);
});
