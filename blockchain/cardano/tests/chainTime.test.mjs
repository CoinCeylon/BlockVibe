
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getLatestSlot,
  waitForSlot
} from '../src/chainTime.mjs';

test('retrieves the latest blockchain slot', async () => {

  const result = await getLatestSlot({
    projectId: 'preprod-test',

    fetchImpl: async (url, options) => {

      assert.ok(url.endsWith('/blocks/latest'));

      assert.equal(
        options.headers.project_id,
        'preprod-test'
      );

      return {
        ok: true,
        json: async () => ({
          slot: 140336696
        })
      };
    }
  });

  assert.equal(result, 140336696);
});

test('rejects Blockfrost HTTP errors', async () => {

  await assert.rejects(
    getLatestSlot({
      projectId: 'preprod-test',

      fetchImpl: async () => ({
        ok: false,
        status: 403
      })
    }),

    /HTTP 403/
  );
});

test('rejects invalid blockchain slot responses',
  async () => {

    await assert.rejects(
      getLatestSlot({
        projectId: 'preprod-test',

        fetchImpl: async () => ({
          ok: true,
          json: async () => ({
            slot: null
          })
        })
      }),

      /Invalid blockchain slot/
    );
  }
);

test('returns immediately when slot is ready',
  async () => {

    let calls = 0;

    const result = await waitForSlot(100, {
      readSlot: async () => {
        calls++;
        return 105;
      }
    });

    assert.equal(result, 105);
    assert.equal(calls, 1);
  }
);

test('polls until the required slot is reached',
  async () => {

    let currentSlot = 98;

    const result = await waitForSlot(100, {
      timeoutMs: 1000,
      pollMs: 1,

      readSlot: async () =>
        ++currentSlot
    });

    assert.equal(result, 100);
  }
);

test('times out when blockchain slot is not ready',
  async () => {

    await assert.rejects(
      waitForSlot(100, {
        timeoutMs: 30,
        pollMs: 2,

        readSlot: async () => 90
      }),

      {
        code: 'CHAIN_SLOT_NOT_READY',
        requiredSlot: 100,
        latestSlot: 90
      }
    );
  }
);

test('rejects invalid required slots', async () => {

  await assert.rejects(
    waitForSlot(-1),

    /Invalid required slot/
  );
});
