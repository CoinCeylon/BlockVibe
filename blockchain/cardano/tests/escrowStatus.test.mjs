
import test from 'node:test';
import assert from 'node:assert/strict';
import { getEscrowStatus }
  from '../src/escrowStatus.mjs';

const LOCK = 'a'.repeat(64);
const SPEND = 'b'.repeat(64);
const DATUM = 'c'.repeat(64);

const RELEASE =
  '923918e403bf43c34b4ef6b48eb2ee04babed17320d8d1b9ff9ad086e86f44ec';

const REFUND =
  '8392f0c940435c06888f9bdb8c74a95dc69f156367d6a089cf008ae05caae01e';

const expected = {
  txHash: LOCK,
  index: 0,
  scriptAddress: 'escrow-script',
  datumHash: DATUM,
  buyerAddress: 'buyer',
  supplierAddress: 'supplier',
  amountLovelace: 5000000
};

const amount = [{
  unit: 'lovelace',
  quantity: '5000000'
}];

function options({
  consumed = null,
  redeemer = RELEASE,
  recipient = 'supplier',
  lockHeight = 90,
  spendHeight = 95,
  latestHeight = 100,
  outputAddress = 'escrow-script',
  missing = false
} = {}) {

  const responses = {
    [`/txs/${LOCK}`]: {
      hash: LOCK,
      valid_contract: true,
      block_height: lockHeight
    },

    [`/txs/${LOCK}/utxos`]: {
      outputs: [{
        output_index: 0,
        address: outputAddress,
        data_hash: DATUM,
        inline_datum: 'd87980',
        amount,
        collateral: false,
        consumed_by_tx: consumed
      }]
    },

    '/blocks/latest': {
      height: latestHeight
    },

    [`/txs/${SPEND}`]: {
      hash: SPEND,
      valid_contract: true,
      block_height: spendHeight,
      fees: '244837'
    },

    [`/txs/${SPEND}/utxos`]: {
      inputs: [{
        tx_hash: LOCK,
        output_index: 0,
        collateral: false,
        reference: false
      }],

      outputs: [{
        address: recipient,
        collateral: false,
        amount
      }]
    },

    [`/txs/${SPEND}/redeemers`]: [{
      purpose: 'spend',
      redeemer_data_hash: redeemer
    }]
  };

  return {
    projectId: 'preprod-test',

    fetchImpl: async url => {
      const path = new URL(url).pathname
        .replace('/api/v0', '');

      const data = missing
        ? undefined
        : responses[path];

      return {
        ok: data !== undefined,
        status: data === undefined ? 404 : 200,
        json: async () => data
      };
    }
  };
}

test('identifies a locked escrow', async () => {
  const result = await getEscrowStatus(
    expected,
    options()
  );

  assert.equal(result.status, 'LOCKED');
});

test('verifies supplier payment release', async () => {
  const result = await getEscrowStatus(
    expected,
    options({
      consumed: SPEND,
      redeemer: RELEASE,
      recipient: 'supplier'
    })
  );

  assert.equal(result.status, 'RELEASED');
  assert.equal(result.recipient, 'supplier');
  assert.equal(result.settlement_tx_id, SPEND);
});

test('verifies buyer refund', async () => {
  const result = await getEscrowStatus(
    expected,
    options({
      consumed: SPEND,
      redeemer: REFUND,
      recipient: 'buyer'
    })
  );

  assert.equal(result.status, 'REFUNDED');
  assert.equal(result.recipient, 'buyer');
});

test('rejects an incorrect escrow output', async () => {
  await assert.rejects(
    getEscrowStatus(
      expected,
      options({ outputAddress: 'wrong-script' })
    ),
    /does not match expected terms/
  );
});

test('returns pending for insufficient lock depth',
  async () => {
    const result = await getEscrowStatus(
      expected,
      options({ lockHeight: 100 })
    );

    assert.equal(result.status, 'PENDING');
    assert.equal(result.stage, 'lock');
  }
);

test('returns pending for insufficient settlement depth',
  async () => {
    const result = await getEscrowStatus(
      expected,
      options({
        consumed: SPEND,
        spendHeight: 100
      })
    );

    assert.equal(result.status, 'PENDING');
    assert.equal(result.stage, 'settlement');
  }
);

test('does not classify an unknown redeemer',
  async () => {
    const result = await getEscrowStatus(
      expected,
      options({
        consumed: SPEND,
        redeemer: 'unknown'
      })
    );

    assert.equal(
      result.status,
      'SPENT_UNVERIFIED'
    );
  }
);

test('does not classify an incorrect recipient',
  async () => {
    const result = await getEscrowStatus(
      expected,
      options({
        consumed: SPEND,
        recipient: 'wrong-recipient'
      })
    );

    assert.equal(
      result.status,
      'SPENT_UNVERIFIED'
    );
  }
);

test('returns not found for missing transactions',
  async () => {
    const result = await getEscrowStatus(
      expected,
      options({ missing: true })
    );

    assert.equal(result.status, 'NOT_FOUND');
  }
);
