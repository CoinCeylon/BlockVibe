
import 'dotenv/config';
import { readFileSync } from 'node:fs';

import {
  BlockfrostProvider,
  MeshTxBuilder,
  MeshWallet
} from '@meshsdk/core';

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
      const utxos = await w.getUtxos();

      const candidates = utxos.filter(u =>
        u.output.amount.length === 1 &&
        u.output.amount[0].unit === 'lovelace' &&
        BigInt(u.output.amount[0].quantity) >= 5000000n
      );

      candidates.sort((a, b) => {
        const av = BigInt(a.output.amount[0].quantity);
        const bv = BigInt(b.output.amount[0].quantity);

        return av < bv ? -1 : av > bv ? 1 : 0;
      });

      return candidates.slice(0, 1);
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
export async function submit(w, p, tx) {
  const signed = await w.signTxReturnFullTx(tx, false);
  const txId = await p.submitTx(signed);

  console.log(JSON.stringify({
    cardano_tx_id: txId,
    status: 'submitted',
    explorer:
      `https://preprod.cardanoscan.io/transaction/${txId}`
  }, null, 2));

  return txId;
}

// Convert lovelace to asset format
export const ada = n => [
  {
    unit: 'lovelace',
    quantity: String(n)
  }
];

// Create separate UTxOs for fees and collateral
export async function split(w, p) {
  const address = await w.getChangeAddressBech32();

  const tx = await builder(p)
    .txOut(address, ada(5000000))
    .txOut(address, ada(5000000))
    .changeAddress(address)
    .selectUtxosFrom(await w.getUtxosMesh())
    .complete();

  return submit(w, p, tx);
}
