import test from 'node:test';

import assert from 'node:assert/strict';

import {
  mkdtempSync,
  rmSync
} from 'node:fs';

import { tmpdir } from 'node:os';

import { join } from 'node:path';

import {
  createAnchorActivity,
  handleAnchorOperationLookup
} from '../src/anchorOperationRoute.mjs';

import {
  getAnchorOperation
} from '../src/anchorRecovery.mjs';

import {
  createOperationJournal
} from '../src/operationJournal.mjs';


const DIGEST = 'a'.repeat(64);

const TX_HASH = 'b'.repeat(64);

const TOKEN = 'c'.repeat(64);

const OTHER_DIGEST = 'd'.repeat(64);

const KIND = 'rule';

const KEY = `anchor:${KIND}:${DIGEST}`;


function apiError(code, httpStatus) {

  return Object.assign(
    new Error('Sensitive internal information'),
    {
      code,
      httpStatus
    }
  );
}


function evidence(overrides = {}) {

  return {
    network: 'preprod',

    kind: KIND,

    commitment: DIGEST,

    state: 'COMPLETED',

    cardano_tx_id: TX_HASH,

    reported_tx_id: null,

    error_code: null,

    updated_at:
      '2026-12-04T06:26:40.699Z',

    ...overrides
  };
}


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


async function execute(options = {}) {

  const calls = {
    authentication: 0,
    body: 0,
    lookup: 0,
    responses: []
  };

  const request = {
    method: 'POST',

    url: '/v1/anchors/operation',

    headers: {
      authorization: `Bearer ${TOKEN}`
    },

    ...options.request
  };

  const response = {};

  const handled =
    await handleAnchorOperationLookup(
      request,
      response,
      {
        authorized: req => {

          calls.authentication++;

          return (
            req.headers.authorization ===
            `Bearer ${TOKEN}`
          );
        },

        readBody: async () => {

          calls.body++;

          if (options.bodyError) {
            throw options.bodyError;
          }

          return options.body ?? {
            kind: KIND,
            digest: DIGEST
          };
        },

        lookup: body => {

          calls.lookup++;

          if (options.lookupError) {
            throw options.lookupError;
          }

          if (options.lookup) {
            return options.lookup(body);
          }

          return evidence(
            options.evidence
          );
        },

        isInProgress:
          options.isInProgress ??
          (() => false),

        respond: (res, status, data) => {

          assert.equal(res, response);

          calls.responses.push({
            status,
            data
          });
        }
      }
    );

  return {
    handled,
    ...calls
  };
}


// 1. Existing endpoints remain unchanged.

test('unrelated endpoints remain unchanged', async () => {

  const requests = [
    {
      method: 'POST',
      url: '/v1/anchors'
    },
    {
      method: 'POST',
      url: '/v1/anchors/verify'
    },
    {
      method: 'POST',
      url: '/v1/escrow/lock'
    },
    {
      method: 'GET',
      url: '/v1/anchors/operation'
    }
  ];

  for (const request of requests) {

    const result = await execute({
      request
    });

    assert.equal(result.handled, false);

    assert.equal(result.authentication, 0);

    assert.equal(result.body, 0);

    assert.equal(result.lookup, 0);

    assert.equal(
      result.responses.length,
      0
    );
  }
});


// 2. Authentication happens before journal access.

test('unauthorized lookup cannot access journal evidence', async () => {

  for (const headers of [
    {},
    {
      authorization: 'Bearer invalid'
    }
  ]) {

    const result = await execute({
      request: { headers }
    });

    assert.equal(result.handled, true);

    assert.equal(
      result.authentication,
      1
    );

    assert.equal(result.body, 0);

    assert.equal(result.lookup, 0);

    assert.deepEqual(
      result.responses,
      [
        {
          status: 401,

          data: {
            error: 'UNAUTHORIZED'
          }
        }
      ]
    );
  }
});


// 3. Completed operation lookup.

test('authenticated lookup returns completed evidence', async () => {

  const result = await execute();

  assert.equal(result.handled, true);

  assert.equal(
    result.authentication,
    1
  );

  assert.equal(result.body, 1);

  assert.equal(result.lookup, 1);

  assert.deepEqual(
    result.responses,
    [
      {
        status: 200,

        data: {
          ...evidence(),

          in_progress: false
        }
      }
    ]
  );
});


// 4. Query string handling.

test('lookup handles query strings consistently', async () => {

  const result = await execute({
    request: {
      url: '/v1/anchors/operation?test=1'
    }
  });

  assert.equal(
    result.handled,
    true
  );

  assert.equal(
    result.responses[0].status,
    200
  );
});


// 5. Exact active operation.

test('pending active operation is reported in progress', async () => {

  const activity =
    createAnchorActivity();

  await activity.run(
    KIND,
    DIGEST,
    async () => {

      const result = await execute({
        evidence: {
          state: 'PENDING',

          cardano_tx_id: null
        },

        isInProgress:
          activity.isInProgress
      });

      assert.equal(
        result.responses[0].data.in_progress,
        true
      );
    }
  );

  assert.equal(
    activity.isInProgress(
      KIND,
      DIGEST
    ),
    false
  );
});


// 6. Inactive pending and unrelated active operations.

test('pending operation is not active merely because another operation runs', async () => {

  const activity =
    createAnchorActivity();

  const options = {

    evidence: {
      state: 'PENDING',

      cardano_tx_id: null
    },

    isInProgress:
      activity.isInProgress
  };

  const inactive =
    await execute(options);

  assert.equal(
    inactive.responses[0].data.in_progress,
    false
  );

  await activity.run(
    KIND,
    OTHER_DIGEST,
    async () => {

      const result =
        await execute(options);

      assert.equal(
        result.responses[0].data.in_progress,
        false
      );
    }
  );

  await activity.run(
    'bid',
    DIGEST,
    async () => {

      const result =
        await execute(options);

      assert.equal(
        result.responses[0].data.in_progress,
        false
      );
    }
  );
});


// 7. Only pending operations may report in_progress.

test('completed and uncertain records are not reported active', async () => {

  for (const state of [
    'COMPLETED',
    'RECONCILIATION_REQUIRED'
  ]) {

    const result = await execute({
      evidence: { state },

      isInProgress: () => true
    });

    assert.equal(
      result.responses[0].data.in_progress,
      false
    );
  }
});


// 8. Invalid request body handling.

test('rejects malformed and oversized request bodies', async () => {

  const cases = [
    [
      'INVALID_JSON',
      400,
      'Invalid JSON request'
    ],

    [
      'INVALID_BODY',
      400,
      'Expected JSON object'
    ],

    [
      'BODY_TOO_LARGE',
      413,
      'Request body too large'
    ]
  ];

  for (const [code, status, message] of cases) {

    const result = await execute({
      bodyError: apiError(
        code,
        status
      )
    });

    assert.equal(result.lookup, 0);

    assert.deepEqual(
      result.responses,
      [
        {
          status,

          data: {
            error: code,
            message
          }
        }
      ]
    );
  }
});


// 9. Invalid and missing operation references.

test('rejects invalid and missing operation references', async () => {

  for (const [code, status] of [
    ['INVALID_COMMITMENT', 400],

    ['OPERATION_NOT_FOUND', 404]
  ]) {

    const result = await execute({
      lookupError: apiError(
        code,
        status
      )
    });

    assert.equal(
      result.responses[0].status,
      status
    );

    assert.equal(
      result.responses[0].data.error,
      code
    );
  }
});


// 10. Corrupted journal evidence.

test('invalid journal evidence errors are sanitized', async () => {

  const result = await execute({
    lookupError: apiError(
      'ANCHOR_JOURNAL_INVALID',
      500
    )
  });

  assert.deepEqual(
    result.responses,
    [
      {
        status: 500,

        data: {
          error: 'ANCHOR_JOURNAL_INVALID',

          message:
            'Anchor journal evidence is invalid'
        }
      }
    ]
  );
});


// 11. Unexpected exceptions.

test('unexpected exceptions do not expose private information', async () => {

  const errors = [
    new Error('Private internal data'),

    apiError(
      'OPERATION_NOT_FOUND',
      200
    ),

    apiError(
      'UNKNOWN_ERROR',
      500
    )
  ];

  for (const lookupError of errors) {

    const result = await execute({
      lookupError
    });

    assert.deepEqual(
      result.responses,
      [
        {
          status: 500,

          data: {
            error: 'REQUEST_FAILED',

            message:
              'Anchor operation lookup failed'
          }
        }
      ]
    );
  }
});


// 12. Activity tracker concurrency and cleanup.

test('activity tracker rejects overlap and clears state after failures', async () => {

  const activity =
    createAnchorActivity();

  await assert.rejects(
    activity.run(
      KIND,
      DIGEST,
      async () => {

        let executed = false;

        await assert.rejects(
          activity.run(
            KIND,
            OTHER_DIGEST,
            async () => {
              executed = true;
            }
          ),

          error =>
            error.code === 'SERVICE_BUSY' &&
            error.httpStatus === 409
        );

        assert.equal(
          executed,
          false
        );

        assert.equal(
          activity.isInProgress(
            KIND,
            DIGEST
          ),
          true
        );

        throw new Error(
          'Simulated execution failure'
        );
      }
    ),

    /Simulated execution failure/
  );

  assert.equal(
    activity.isInProgress(
      KIND,
      DIGEST
    ),
    false
  );

  const result = await activity.run(
    KIND,
    OTHER_DIGEST,
    async () => 'recovered'
  );

  assert.equal(
    result,
    'recovered'
  );

  assert.equal(
    activity.isInProgress(
      KIND,
      OTHER_DIGEST
    ),
    false
  );
});


// 13. Integration with a real temporary journal.

test('lookup reads pending and completed journal evidence without resubmission', async () => {

  const directory = mkdtempSync(
    join(
      tmpdir(),
      'anchor-operation-route-'
    )
  );

  const journal =
    createOperationJournal({
      directory
    });

  const activity =
    createAnchorActivity();

  let unblock;

  const gate = new Promise(
    resolve => {
      unblock = resolve;
    }
  );

  let executionCount = 0;

  const lookup = body =>
    getAnchorOperation(
      body,
      {
        readOperation:
          journal.readOperation
      }
    );

  const execution =
    journal.runOperation(
      KEY,

      {
        kind: KIND,
        digest: DIGEST
      },

      recordTxHash =>
        activity.run(
          KIND,
          DIGEST,
          async () => {

            executionCount++;

            await gate;

            recordTxHash(TX_HASH);

            return receipt();
          }
        )
    );

  try {

    const before =
      journal.readOperation(KEY);

    const pending = await execute({
      lookup,

      isInProgress:
        activity.isInProgress
    });

    assert.equal(
      pending.responses[0].status,
      200
    );

    assert.equal(
      pending.responses[0].data.state,
      'PENDING'
    );

    assert.equal(
      pending.responses[0].data.in_progress,
      true
    );

    assert.deepEqual(
      journal.readOperation(KEY),
      before
    );


    // Finish the simulated execution.

    unblock();

    await execution;

    const completedBefore =
      journal.readOperation(KEY);

    const completed = await execute({
      lookup,

      isInProgress:
        activity.isInProgress
    });

    assert.equal(
      completed.responses[0].data.state,
      'COMPLETED'
    );

    assert.equal(
      completed.responses[0].data.cardano_tx_id,
      TX_HASH
    );

    assert.equal(
      completed.responses[0].data.in_progress,
      false
    );


    // Replaying a completed operation must not
    // execute the callback or activate the tracker.

    const replay =
      await journal.runOperation(
        KEY,

        {
          kind: KIND,
          digest: DIGEST
        },

        async () => {

          executionCount++;

          throw new Error(
            'Unexpected duplicate execution'
          );
        }
      );

    assert.deepEqual(
      replay,
      receipt()
    );

    assert.equal(
      executionCount,
      1
    );

    assert.deepEqual(
      journal.readOperation(KEY),
      completedBefore
    );

  } finally {

    unblock();

    try {

      await execution;

    } finally {

      rmSync(directory, {
        recursive: true,

        force: true
      });
    }
  }
});
