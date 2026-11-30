
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { waitForConfirmation } from './confirmation.mjs';
import { transactionQueue } from './transactionQueue.mjs';

import {
  BlockfrostProvider,
  MeshTxBuilder,
  MeshWallet
} from '@meshsdk/core';

import {
  selectCollateral,
  ensureCollateral
} from './collateral.mjs';


// Connect to Cardano Preprod
export function provider() {
  const key = process.env.BLOCKFROST_PROJECT_ID || '';

  if (
    process.env.CARDANO_NETWORK !== 'preprod' ||
    !key.startsWith('preprod')
  ) {
    throw new Error(
      'Set CARDANO_NETWORK=preprod and a valid Blockfrost key in .env'
    );
  }

  return new BlockfrostProvider(key);
}

// Initialize test wallet
export async function wallet(role, p) {
  const wallets = JSON.parse(
    readFileSync('.secrets/wallets.json', 'utf8')
  );

  const words = wallets[role];

  if (!words) {
    throw new Error('Unknown wallet role; run init');
  }

  const w = new MeshWallet({
    networkId: 0,
    fetcher: p,
    submitter: p,
    key: {
      type: 'mnemonic',
      words: words.split(' ')
    }
  });

  if (typeof w.init === 'function') {
    await w.init();
  }

  // Compatibility adapter for existing FairTender code
  return {
    getChangeAddressBech32: () => w.getChangeAddress(),
    getUtxosMesh: () => w.getUtxos(),
    getBalanceMesh: () => w.getBalance(),
    getCollateralMesh: async () => {
      const selected = selectCollateral(
        await w.getUtxos()
      );

      return selected ? [selected] : [];
    },

    signTxReturnFullTx: (tx, partialSign = false) =>
      w.signTx(tx, partialSign)
  };
}

// Create transaction builder
export const builder = p =>
  new MeshTxBuilder({
    fetcher: p,
    submitter: p,
    evaluator: p
  }).setNetwork('preprod');

// Sign and submit transaction

export async function submit(
  w,
  p,
  tx,
  { confirm = waitForConfirmation } = {}
) {
  // Sign the transaction
  const signed = await w.signTxReturnFullTx(tx, false);

  // Submit to Cardano Preprod
  let txId;

  try {
    txId = await p.submitTx(signed);

  } catch (error) {
    const failure = new Error(
      `Submission outcome uncertain: ${error.message || String(error)}`,
      { cause: error }
    );

    failure.code = 'SUBMISSION_UNKNOWN';
    failure.submissionUnknown = true;

    throw failure;
  }

  const explorer =
    `https://preprod.cardanoscan.io/transaction/${txId}`;

  console.log(JSON.stringify({
    cardano_tx_id: txId,
    status: 'submitted',
    explorer
  }, null, 2));

  console.log('Checking blockchain confirmation...');

  try {
    // Verify transaction inclusion
    const confirmation = await confirm(txId);

    console.log(JSON.stringify(
      confirmation,
      null,
      2
    ));

    // Preserve compatibility with existing callers
    return txId;

  } catch (error) {
    console.error(JSON.stringify({
      cardano_tx_id: txId,
      status: error.code === 'SCRIPT_VALIDATION_FAILED'
        ? 'script_validation_failed'
        : 'confirmation_unverified',
      code: error.code || 'CONFIRMATION_ERROR',
      message: error.message,
      explorer
    }, null, 2));

    // Preserve the submitted hash for reconciliation
    const failure = new Error(error.message, {
      cause: error
    });

    failure.code = error.code || 'CONFIRMATION_ERROR';
    failure.txHash = txId;
    failure.submitted = true;

    throw failure;
  }
}


// Convert lovelace to asset format
export const ada = n => [
  {
    unit: 'lovelace',
    quantity: String(n)
  }
];

// Create separate UTxOs for fees and collateral
async function splitInternal(w, p) {
  const address = await w.getChangeAddressBech32();

  const tx = await builder(p)
    .txOut(address, ada(5000000))
    .txOut(address, ada(5000000))
    .changeAddress(address)
    .selectUtxosFrom(await w.getUtxosMesh())
    .complete();

  return submit(w, p, tx);
}

export function split(w, p) {
  return transactionQueue.enqueue(
    () => splitInternal(w, p)
  );
}

export async function ensureSettlementFunds(w, p) {
  return ensureCollateral({
    readUtxos: () => w.getUtxosMesh(),

    prepare: () => splitInternal(w, p)
  });
}