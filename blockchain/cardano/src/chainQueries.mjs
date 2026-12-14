
import 'dotenv/config';

import { isHash } from './commitments.mjs';

const BASE_URL =
  'https://cardano-preprod.blockfrost.io/api/v0';


// ============================================================
// Query Cardano Preprod through Blockfrost
// ============================================================

export async function chainGet(
  path,
  {
    projectId = process.env.BLOCKFROST_PROJECT_ID,
    fetchImpl = globalThis.fetch
  } = {}
) {
  if (!projectId?.startsWith('preprod')) {
    throw new Error(
      'Invalid Blockfrost Preprod API key'
    );
  }

  const response = await fetchImpl(
    BASE_URL + path,
    {
      headers: {
        project_id: projectId
      },

      signal: AbortSignal.timeout(15000)
    }
  );

  if (!response.ok) {
    const error = new Error(
      `Blockfrost HTTP ${response.status}`
    );

    error.code = 'BLOCKFROST_HTTP_ERROR';
    error.status = response.status;

    throw error;
  }

  return response.json();
}


// ============================================================
// Verify an existing on-chain commitment anchor
// ============================================================

export async function verifyAnchor(
  txHash,
  kind,
  digest,
  coordinatorAddress,
  options = {}
) {
  if (
    !isHash(txHash) ||
    !isHash(digest) ||
    !['rule', 'bid', 'frozen'].includes(kind)
  ) {
    throw new Error(
      'Invalid anchor reference'
    );
  }

  if (
    typeof coordinatorAddress !== 'string' ||
    !coordinatorAddress.startsWith('addr_test1')
  ) {
    throw new Error(
      'Invalid coordinator address'
    );
  }

  const [
    tx,
    utxos,
    metadata,
    tip
  ] = await Promise.all([
    chainGet(`/txs/${txHash}`, options),

    chainGet(
      `/txs/${txHash}/utxos`,
      options
    ),

    chainGet(
      `/txs/${txHash}/metadata`,
      options
    ),

    chainGet('/blocks/latest', options)
  ]);


  // Verify transaction identity and validity.

  if (
    tx.hash !== txHash ||
    tx.valid_contract !== true
  ) {
    throw new Error(
      'Invalid Cardano anchor transaction'
    );
  }


  // Verify confirmation depth.

  if (
    !Number.isSafeInteger(tip.height) ||
    !Number.isSafeInteger(tx.block_height)
  ) {
    throw new Error(
      'Invalid blockchain height'
    );
  }

  const confirmations =
    tip.height - tx.block_height + 1;

  if (confirmations < 2) {
    throw new Error(
      'Insufficient anchor confirmations'
    );
  }


  // Verify the exact FairTender metadata.

  const expectedMetadata = [
    'FairTender/v1',
    kind,
    digest
  ];

  const metadataMatches = metadata.some(m =>
    String(m.label) === '674' &&
    JSON.stringify(m.json_metadata?.msg) ===
      JSON.stringify(expectedMetadata)
  );

  if (!metadataMatches) {
    throw new Error(
      'Commitment metadata mismatch'
    );
  }


  // Verify that the coordinator funded the anchor.
  // Exclude collateral and reference inputs.

  const walletMatches = utxos.inputs.some(i =>
    i.address === coordinatorAddress &&
    i.collateral === false &&
    i.reference === false
  );

  if (!walletMatches) {
    throw new Error(
      'Anchor coordinator wallet mismatch'
    );
  }


  // Return independently verified chain evidence.

  return {
    status: 'CONFIRMED',

    network: 'preprod',

    cardano_tx_id: txHash,

    kind,

    commitment: digest,

    confirmations,

    block_height: tx.block_height,

    explorer:
      `https://preprod.cardanoscan.io/transaction/${txHash}`
  };
}
