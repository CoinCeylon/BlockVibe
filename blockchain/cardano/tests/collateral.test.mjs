
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  selectCollateral,
  selectSettlementInputs,
  ensureCollateral,
  utxoId
} from '../src/collateral.mjs';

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
      }
    });

    assert.equal(result.prepared, true);
    assert.equal(reads, 2);
    assert.equal(result.funds.length, 1);
  }
);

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
        }
      }),

      { code: 'COLLATERAL_UNAVAILABLE' }
    );

    assert.equal(preparations, 1);
  }
);
