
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


// ============================================================
// Isolated temporary test journal
// ============================================================

function createTestJournal(t) {

  const directory = mkdtempSync(
    join(tmpdir(), 'fairtender-journal-')
  );

  t.after(() => {
    rmSync(directory, {
      recursive: true,
      force: true
    });
  });

  return {
    directory,

    ...createOperationJournal({
      directory
    })
  };
}


// ============================================================
// Test 1: Completed operations are not repeated
// ============================================================

test(
  'replays completed operation without resubmission',
  async t => {

    const { runOperation } =
      createTestJournal(t);

    let executions = 0;

    const execute = async () => {
      executions++;

      return {
        status: 'CONFIRMED'
      };
    };

    const first = await runOperation(
      'operation-1',
      { amount: 5000000 },
      execute
    );

    const second = await runOperation(
      'operation-1',
      { amount: 5000000 },
      execute
    );

    assert.equal(executions, 1);

    assert.deepEqual(first, second);

    assert.equal(
      second.status,
      'CONFIRMED'
    );
  }
);


// ============================================================
// Test 2: Reject changed operation terms
// ============================================================

test(
  'rejects reused operation with different terms',
  async t => {

    const { runOperation } =
      createTestJournal(t);

    await runOperation(
      'operation-2',
      { amount: 5000000 },

      async () => ({
        status: 'CONFIRMED'
      })
    );

    await assert.rejects(
      runOperation(
        'operation-2',
        { amount: 10000000 },

        async () => ({})
      ),

      {
        code: 'OPERATION_CONFLICT'
      }
    );
  }
);


// ============================================================
// Test 3: Uncertain operations cannot retry
// ============================================================

test(
  'blocks automatic retry of uncertain operations',
  async t => {

    const {
      runOperation,
      readOperation
    } = createTestJournal(t);

    let executions = 0;

    const execute = async () => {

      executions++;

      const error = new Error(
        'Submission outcome uncertain'
      );

      error.code = 'SUBMISSION_UNKNOWN';

      throw error;
    };

    await assert.rejects(
      runOperation(
        'operation-3',
        {},
        execute
      )
    );

    const record = readOperation(
      'operation-3'
    );

    assert.equal(
      record.state,
      'RECONCILIATION_REQUIRED'
    );

    await assert.rejects(
      runOperation(
        'operation-3',
        {},
        execute
      ),

      {
        code: 'RECONCILIATION_REQUIRED'
      }
    );

    assert.equal(executions, 1);
  }
);


// ============================================================
// Test 4: Block concurrent duplicate execution
// ============================================================

test(
  'prevents concurrent duplicate operations',
  async t => {

    const { runOperation } =
      createTestJournal(t);

    let executions = 0;

    let release;

    const gate = new Promise(resolve => {
      release = resolve;
    });

    const execute = async () => {

      executions++;

      await gate;

      return {
        status: 'CONFIRMED'
      };
    };

    const first = runOperation(
      'operation-4',
      {},
      execute
    );

    try {

      await assert.rejects(
        runOperation(
          'operation-4',
          {},
          execute
        ),

        {
          code: 'RECONCILIATION_REQUIRED'
        }
      );

    } finally {

      release();

      await first;
    }

    assert.equal(executions, 1);
  }
);


// ============================================================
// Test 5: Persist transaction hash across journal instances
// ============================================================

test(
  'preserves uncertain transaction hash after restart',
  async t => {

    const {
      directory,
      runOperation
    } = createTestJournal(t);

    const txHash = 'a'.repeat(64);

    await assert.rejects(
      runOperation(
        'operation-5',

        { amount: 5000000 },

        async recordTxHash => {

          recordTxHash(txHash);

          const error = new Error(
            'Confirmation timeout'
          );

          error.code =
            'CONFIRMATION_TIMEOUT';

          throw error;
        }
      )
    );


    // Simulate restarting the journal.

    const restarted = createOperationJournal({
      directory
    });

    const record = restarted.readOperation(
      'operation-5'
    );

    assert.equal(
      record.cardano_tx_id,
      txHash
    );

    assert.equal(
      record.state,
      'RECONCILIATION_REQUIRED'
    );

    assert.equal(
      record.error_code,
      'CONFIRMATION_TIMEOUT'
    );

    await assert.rejects(
      restarted.runOperation(
        'operation-5',

        { amount: 5000000 },

        async () => {
          throw new Error(
            'Must not execute again'
          );
        }
      ),

      {
        code: 'RECONCILIATION_REQUIRED'
      }
    );
  }
);
