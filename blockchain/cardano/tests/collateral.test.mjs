
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  selectCollateral,
  selectSettlementInputs,
  ensureCollateral,
  utxoId
} from '../src/collateral.mjs';


// ============================================================
// Mock UTxO helper
// ============================================================

function utxo(
  hash,
  index,
  lovelace,
  token = false
) {
  return {
    input: {
      txHash: hash,
      outputIndex: index
    },

    output: {
      amount: [
        {
          unit: 'lovelace',
          quantity: String(lovelace)
        },

        ...(token
          ? [{
              unit: 'example-token',
              quantity: '1'
            }]
          : [])
      ]
    }
  };
}


// ============================================================
// Test 1: Select suitable ADA-only collateral
// ============================================================

test('selects the smallest suitable ADA-only collateral',
  () => {
    const candidates = [
      utxo('a', 0, 10000000),
      utxo('b', 0, 5000000),
      utxo('c', 0, 2000000),
      utxo('d', 0, 5000000, true)
    ];

    const selected = selectCollateral(candidates);

    assert.equal(selected.input.txHash, 'b');
  }
);


// ============================================================
// Test 2: No suitable collateral
// ============================================================

test('returns null when no suitable collateral exists',
  () => {
    const candidates = [
      utxo('a', 0, 2000000),
      utxo('b', 0, 6000000, true)
    ];

    assert.equal(
      selectCollateral(candidates),
      null
    );
  }
);


// ============================================================
// Test 3: Separate collateral from transaction inputs
// ============================================================

test('excludes collateral from normal transaction inputs',
  () => {
    const selected = selectSettlementInputs([
      utxo('a', 0, 5000000),
      utxo('a', 1, 2000000),
      utxo('b', 0, 3000000)
    ]);

    assert.equal(
      utxoId(selected.collateral),
      'a:0'
    );

    assert.deepEqual(
      selected.funds.map(utxoId),
      ['a:1', 'b:0']
    );
  }
);


// ============================================================
// Test 4: Reject collateral without fee inputs
// ============================================================

test('rejects collateral without separate fee inputs',
  () => {
    assert.equal(
      selectSettlementInputs([
        utxo('a', 0, 5000000)
      ]),
      null
    );
  }
);


// ============================================================
// Test 5: Reuse existing collateral
// ============================================================

test('uses existing collateral without preparation',
  async () => {
    let preparationCalls = 0;

    const result = await ensureCollateral({
      readUtxos: async () => [
        utxo('a', 0, 5000000),
        utxo('b', 0, 2000000)
      ],

      prepare: async () => {
        preparationCalls++;
      }
    });

    assert.equal(result.prepared, false);
    assert.equal(preparationCalls, 0);
  }
);


// ============================================================
// Test 6: Automatic collateral preparation
// ============================================================

test('automatically prepares and refreshes collateral',
  async () => {
    let prepared = false;
    let reads = 0;

    const result = await ensureCollateral({
      readUtxos: async () => {
        reads++;

        return prepared
          ? [
              utxo('b', 0, 5000000),
              utxo('b', 1, 5000000)
            ]
          : [utxo('a', 0, 20000000)];
      },

      prepare: async () => {
        prepared = true;
        return 'b';
      },

      maxAttempts: 3,
      pollIntervalMs: 0
    });

    assert.equal(result.prepared, true);
    assert.equal(reads, 2);
    assert.equal(result.funds.length, 1);
  }
);


// ============================================================
// Test 7: Safe failure when collateral is unavailable
// ============================================================

test('fails safely if preparation does not create suitable inputs',
  async () => {
    let preparations = 0;

    await assert.rejects(
      ensureCollateral({
        readUtxos: async () => [
          utxo('a', 0, 2000000)
        ],

        prepare: async () => {
          preparations++;
        },

        maxAttempts: 3,
        pollIntervalMs: 0
      }),

      { code: 'COLLATERAL_UNAVAILABLE' }
    );

    assert.equal(preparations, 1);
  }
);


// ============================================================
// Test 8: Handle delayed Blockfrost UTxO indexing
// ============================================================

test('polls until prepared collateral becomes visible',
  async () => {
    let reads = 0;
    let preparations = 0;

    const result = await ensureCollateral({
      readUtxos: async () => {
        reads++;

        // Simulate delayed Blockfrost indexing.
        if (reads < 4) {
          return [
            utxo('old', 0, 20000000)
          ];
        }

        // Newly prepared outputs become visible.
        return [
          utxo('new', 0, 5000000),
          utxo('new', 1, 5000000)
        ];
      },

      prepare: async () => {
        preparations++;
        return 'new';
      },

      maxAttempts: 5,
      pollIntervalMs: 0
    });

    assert.equal(result.prepared, true);
    assert.equal(reads, 4);
    assert.equal(preparations, 1);

    assert.equal(
      utxoId(result.collateral),
      'new:0'
    );

    assert.equal(result.funds.length, 1);

    assert.equal(
      utxoId(result.funds[0]),
      'new:1'
    );
  }
);


// ============================================================
// Test 9: Prevent repeated preparation on timeout
// ============================================================

test('does not prepare collateral repeatedly on timeout',
  async () => {
    let preparations = 0;
    let reads = 0;

    await assert.rejects(
      ensureCollateral({
        readUtxos: async () => {
          reads++;

          return [
            utxo('old', 0, 20000000)
          ];
        },

        prepare: async () => {
          preparations++;
          return 'new';
        },

        maxAttempts: 3,
        pollIntervalMs: 0
      }),

      { code: 'COLLATERAL_UNAVAILABLE' }
    );

    // Preparation must execute only once.
    assert.equal(preparations, 1);

    // One initial read and three polling attempts.
    assert.equal(reads, 4);
  }
);


// ============================================================
// Test 10: Stop immediately if preparation fails
// ============================================================

test('does not poll if collateral preparation fails',
  async () => {
    let reads = 0;
    let preparations = 0;

    await assert.rejects(
      ensureCollateral({
        readUtxos: async () => {
          reads++;
          return [];
        },

        prepare: async () => {
          preparations++;

          throw new Error(
            'Preparation failed'
          );
        },

        maxAttempts: 3,
        pollIntervalMs: 0
      }),

      /Preparation failed/
    );

    // No additional polling after preparation failure.
    assert.equal(reads, 1);
    assert.equal(preparations, 1);
  }
);
