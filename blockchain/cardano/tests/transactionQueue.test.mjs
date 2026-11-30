
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep }
  from 'node:timers/promises';

import { TransactionQueue }
  from '../src/transactionQueue.mjs';

test('executes transactions in FIFO order', async () => {
  const queue = new TransactionQueue();
  const order = [];

  const tasks = [1, 2, 3].map(id =>
    queue.enqueue(async () => {
      await sleep(10);
      order.push(id);
      return id;
    })
  );

  const results = await Promise.all(tasks);

  assert.deepEqual(order, [1, 2, 3]);
  assert.deepEqual(results, [1, 2, 3]);
});

test('never executes multiple tasks simultaneously',
  async () => {
    const queue = new TransactionQueue();

    let active = 0;
    let maximum = 0;

    const tasks = Array.from({ length: 5 }, () =>
      queue.enqueue(async () => {
        active++;
        maximum = Math.max(maximum, active);

        await sleep(10);

        active--;
      })
    );

    await Promise.all(tasks);

    assert.equal(maximum, 1);
  }
);

test('continues after an ordinary task failure',
  async () => {
    const queue = new TransactionQueue();

    await assert.rejects(
      queue.enqueue(async () => {
        throw new Error('Invalid transaction');
      }),
      /Invalid transaction/
    );

    const result = await queue.enqueue(
      async () => 'success'
    );

    assert.equal(result, 'success');
    assert.equal(queue.status.blocked, false);
  }
);

test('blocks after an uncertain confirmation',
  async () => {
    const queue = new TransactionQueue();
    const HASH = 'a'.repeat(64);

    await assert.rejects(
      queue.enqueue(async () => {
        const error = new Error('Confirmation timeout');

        error.code = 'CONFIRMATION_TIMEOUT';
        error.txHash = HASH;
        error.submitted = true;

        throw error;
      }),
      { code: 'CONFIRMATION_TIMEOUT' }
    );

    let executed = false;

    await assert.rejects(
      queue.enqueue(async () => {
        executed = true;
      }),
      {
        code: 'QUEUE_BLOCKED',
        txHash: HASH
      }
    );

    assert.equal(executed, false);
    assert.equal(queue.status.blocked, true);
    assert.equal(queue.status.blockedByTx, HASH);
  }
);

test('blocks after an ambiguous submission failure',
  async () => {
    const queue = new TransactionQueue();

    await assert.rejects(
      queue.enqueue(async () => {
        const error = new Error('Network disconnected');
        error.submissionUnknown = true;
        throw error;
      }),
      /Network disconnected/
    );

    await assert.rejects(
      queue.enqueue(async () => 'should not execute'),
      { code: 'QUEUE_BLOCKED' }
    );
  }
);

test('reports pending and active tasks correctly',
  async () => {
    const queue = new TransactionQueue();

    const task1 = queue.enqueue(
      async () => sleep(20)
    );

    const task2 = queue.enqueue(
      async () => sleep(20)
    );

    assert.equal(queue.status.pending, 2);

    await Promise.resolve();

    assert.equal(queue.status.active, 1);
    assert.equal(queue.status.pending, 1);

    await Promise.all([task1, task2]);
    await queue.idle();

    assert.deepEqual(queue.status, {
      pending: 0,
      active: 0,
      blocked: false,
      blockedByTx: null
    });
  }
);

test('rejects non-function tasks', async () => {
  const queue = new TransactionQueue();

  await assert.rejects(
    queue.enqueue(null),
    TypeError
  );
});
