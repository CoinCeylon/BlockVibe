
import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForConfirmation } from '../src/confirmation.mjs';

const HASH = 'a'.repeat(64);

const transaction = {
  hash: HASH,
  block: 'b'.repeat(64),
  block_height: 100,
  valid_contract: true,
  fees: '180000'
};

const options = {
  projectId: 'preprod-test',
  timeoutMs: 1000,
  pollMs: 1,
  minConfirmations: 2
};

const response = (status, data) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => data
});

test('confirms a valid transaction', async () => {
  const result = await waitForConfirmation(HASH, {
    ...options,
    fetchImpl: async url =>
      url.endsWith('/blocks/latest')
        ? response(200, { height: 102 })
        : response(200, transaction)
  });

  assert.equal(result.status, 'confirmed');
  assert.equal(result.cardano_tx_id, HASH);
  assert.equal(result.confirmations, 3);
});

test('polls until the transaction is indexed', async () => {
  let calls = 0;

  const result = await waitForConfirmation(HASH, {
    ...options,
    fetchImpl: async url => {
      if (url.endsWith('/blocks/latest')) {
        return response(200, { height: 101 });
      }

      calls++;

      return calls === 1
        ? response(404)
        : response(200, transaction);
    }
  });

  assert.equal(result.status, 'confirmed');
  assert.equal(calls, 2);
});

test('waits for sufficient confirmation depth', async () => {
  let height = 99;

  const result = await waitForConfirmation(HASH, {
    ...options,
    fetchImpl: async url =>
      url.endsWith('/blocks/latest')
        ? response(200, { height: ++height })
        : response(200, transaction)
  });

  assert.equal(result.confirmations, 2);
});

test('rejects failed script validation', async () => {
  await assert.rejects(
    waitForConfirmation(HASH, {
      ...options,
      fetchImpl: async () =>
        response(200, {
          ...transaction,
          valid_contract: false
        })
    }),
    { code: 'SCRIPT_VALIDATION_FAILED' }
  );
});

test('throws on invalid API credentials', async () => {
  await assert.rejects(
    waitForConfirmation(HASH, {
      ...options,
      fetchImpl: async () => response(403)
    }),
    /HTTP 403/
  );
});

test('times out when transaction remains pending', async () => {
  await assert.rejects(
    waitForConfirmation(HASH, {
      ...options,
      timeoutMs: 30,
      fetchImpl: async () => response(404)
    }),
    {
      code: 'CONFIRMATION_TIMEOUT',
      txHash: HASH
    }
  );
});

test('rejects an invalid transaction hash', async () => {
  await assert.rejects(
    waitForConfirmation('invalid-hash', options),
    /Invalid transaction hash/
  );
});
