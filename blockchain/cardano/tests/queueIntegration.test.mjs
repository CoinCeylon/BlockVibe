
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

import { split, submit } from '../src/wallet.mjs';
import { anchor } from '../src/anchor.mjs';
import { transactionQueue } from '../src/transactionQueue.mjs';

test('split and anchor share the same transaction queue',
  async () => {
    let active = 0;
    let maximum = 0;

    const mockWallet = {
      getChangeAddressBech32: async () => {
        active++;
        maximum = Math.max(maximum, active);

        await sleep(20);

        active--;

        throw new Error('Mock stop before building');
      }
    };

    const results = await Promise.allSettled([
      split(mockWallet, {}),
      anchor(mockWallet, {}, 'bid', 'a'.repeat(64))
    ]);

    assert.equal(maximum, 1);

    assert.equal(results[0].status, 'rejected');
    assert.equal(results[1].status, 'rejected');

    assert.match(
      results[0].reason.message,
      /Mock stop before building/
    );

    assert.match(
      results[1].reason.message,
      /Mock stop before building/
    );

    await transactionQueue.idle();

    assert.equal(transactionQueue.status.active, 0);
    assert.equal(transactionQueue.status.pending, 0);
    assert.equal(transactionQueue.status.blocked, false);
  }
);

test('marks ambiguous submission failures',
  async () => {
    const mockWallet = {
      signTxReturnFullTx: async () => 'signed-tx'
    };

    const mockProvider = {
      submitTx: async () => {
        throw new Error('Network disconnected');
      }
    };

    await assert.rejects(
      submit(mockWallet, mockProvider, 'unsigned-tx'),
      {
        code: 'SUBMISSION_UNKNOWN',
        submissionUnknown: true
      }
    );
  }
);
