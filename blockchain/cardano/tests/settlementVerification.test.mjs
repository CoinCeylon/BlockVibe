import test from 'node:test';
import assert from 'node:assert/strict';

import {
  waitForSettlementVerification
} from '../src/settlementVerification.mjs';

const txHash = 'a'.repeat(64);

const confirmed = {
  status: 'RELEASED',
  settlement_tx_id: txHash,
  confirmations: 2
};

const noWait = async () => {};

test('accepts an immediately verified settlement', async () => {
  const result = await waitForSettlementVerification({
    readStatus: async () => confirmed,
    txHash,
    target: 'RELEASED',
    wait: noWait
  });

  assert.deepEqual(result, confirmed);
});

test('handles delayed settlement indexing', async () => {
  let attempts = 0;

  const result = await waitForSettlementVerification({
    readStatus: async () => {
      attempts++;

      if (attempts === 1) {
        return { status: 'LOCKED' };
      }

      if (attempts === 2) {
        return {
          status: 'PENDING',
          settlement_tx_id: txHash
        };
      }

      if (attempts === 3) {
        return {
          status: 'SPENT_UNVERIFIED',
          settlement_tx_id: txHash
        };
      }

      return confirmed;
    },
    txHash,
    target: 'RELEASED',
    wait: noWait
  });

  assert.equal(attempts, 4);
  assert.deepEqual(result, confirmed);
});

test('fails safely after verification attempts are exhausted', async () => {
  let attempts = 0;

  await assert.rejects(
    waitForSettlementVerification({
      readStatus: async () => {
        attempts++;
        return { status: 'LOCKED' };
      },
      txHash,
      target: 'RELEASED',
      maxAttempts: 3,
      wait: noWait
    }),
    error =>
      error.code === 'SETTLEMENT_UNVERIFIED' &&
      error.txHash === txHash
  );

  assert.equal(attempts, 3);
});

test('rejects a different settlement transaction', async () => {
  await assert.rejects(
    waitForSettlementVerification({
      readStatus: async () => ({
        ...confirmed,
        settlement_tx_id: 'b'.repeat(64)
      }),
      txHash,
      target: 'RELEASED',
      wait: noWait
    }),
    { code: 'SETTLEMENT_UNVERIFIED' }
  );
});

test('rejects a conflicting settlement state', async () => {
  await assert.rejects(
    waitForSettlementVerification({
      readStatus: async () => ({
        ...confirmed,
        status: 'REFUNDED'
      }),
      txHash,
      target: 'RELEASED',
      wait: noWait
    }),
    { code: 'SETTLEMENT_UNVERIFIED' }
  );
});

test('accepts a verified refund', async () => {
  const refund = {
    ...confirmed,
    status: 'REFUNDED'
  };

  const result = await waitForSettlementVerification({
    readStatus: async () => refund,
    txHash,
    target: 'REFUNDED',
    wait: noWait
  });

  assert.deepEqual(result, refund);
});

test('requires sufficient settlement confirmation depth', async () => {
  let attempts = 0;

  const result = await waitForSettlementVerification({
    readStatus: async () => ({
      ...confirmed,
      confirmations: ++attempts
    }),
    txHash,
    target: 'RELEASED',
    wait: noWait
  });

  assert.equal(attempts, 2);
  assert.equal(result.confirmations, 2);
});
