
import test from 'node:test';
import assert from 'node:assert/strict';
import { submit } from '../src/wallet.mjs';

const HASH = 'a'.repeat(64);

const mockWallet = {
  signTxReturnFullTx: async () => 'signed-tx'
};

test('submits and confirms transaction', async () => {
  let submitted = false;

  const mockProvider = {
    submitTx: async tx => {
      assert.equal(tx, 'signed-tx');
      submitted = true;
      return HASH;
    }
  };

  const result = await submit(
    mockWallet,
    mockProvider,
    'unsigned-tx',
    {
      confirm: async hash => {
        assert.equal(submitted, true);
        assert.equal(hash, HASH);

        return {
          cardano_tx_id: hash,
          status: 'confirmed',
          confirmations: 2
        };
      }
    }
  );

  assert.equal(result, HASH);
});

test('preserves transaction hash on confirmation timeout',
  async () => {
    const mockProvider = {
      submitTx: async () => HASH
    };

    await assert.rejects(
      submit(mockWallet, mockProvider, 'unsigned-tx', {
        confirm: async () => {
          const error = new Error('Confirmation timeout');
          error.code = 'CONFIRMATION_TIMEOUT';
          throw error;
        }
      }),
      {
        code: 'CONFIRMATION_TIMEOUT',
        txHash: HASH,
        submitted: true
      }
    );
  }
);

test('does not confirm a rejected submission', async () => {
  let confirmationCalled = false;

  const mockProvider = {
    submitTx: async () => {
      throw new Error('Submission rejected');
    }
  };

  await assert.rejects(
    submit(mockWallet, mockProvider, 'unsigned-tx', {
      confirm: async () => {
        confirmationCalled = true;
      }
    }),
    /Submission rejected/
  );

  assert.equal(confirmationCalled, false);
});
