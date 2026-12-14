
import 'dotenv/config';

const BASE_URL =
  'https://cardano-preprod.blockfrost.io/api/v0';

const isHash = value =>
  typeof value === 'string' &&
  /^[0-9a-f]{64}$/.test(value);

// BLAKE2b-256 hashes of the redeemers used by
// our current Aiken validator and Mesh transaction builder.
const RELEASE_REDEEMER =
  '923918e403bf43c34b4ef6b48eb2ee04babed17320d8d1b9ff9ad086e86f44ec';

const REFUND_REDEEMER =
  '8392f0c940435c06888f9bdb8c74a95dc69f156367d6a089cf008ae05caae01e';

export async function getEscrowStatus(
  expected,
  {
    projectId = process.env.BLOCKFROST_PROJECT_ID,
    fetchImpl = globalThis.fetch,
    minConfirmations = 2
  } = {}
) {
  const {
    txHash,
    index,
    scriptAddress,
    datumHash,
    buyerAddress,
    supplierAddress,
    amountLovelace
  } = expected;

  if (
    !isHash(txHash) ||
    !isHash(datumHash) ||
    !Number.isSafeInteger(index) ||
    index < 0 ||
    !scriptAddress ||
    !buyerAddress ||
    !supplierAddress ||
    buyerAddress === supplierAddress ||
    !Number.isSafeInteger(amountLovelace) ||
    amountLovelace <= 0 ||
    !Number.isInteger(minConfirmations) ||
    minConfirmations < 1
  ) {
    throw new Error('Invalid escrow reference');
  }

  if (!projectId?.startsWith('preprod')) {
    throw new Error('Invalid Blockfrost Preprod key');
  }

  async function get(path) {
    const response = await fetchImpl(
      `${BASE_URL}${path}`,
      {
        headers: { project_id: projectId },
        signal: AbortSignal.timeout(10000)
      }
    );

    if (response.status === 404) return null;

    if (!response.ok) {
      throw new Error(
        `Blockfrost HTTP ${response.status}`
      );
    }

    return response.json();
  }

  const base = {
    network: 'preprod',
    escrow_tx_id: txHash,
    escrow_output_index: index,
    amount_lovelace: amountLovelace,
    escrow_explorer:
      `https://preprod.cardanoscan.io/transaction/${txHash}`
  };

  const result = (status, extra = {}) => ({
    ...base,
    status,
    ...extra
  });

  const [lockTx, lockUtxos, latest] =
    await Promise.all([
      get(`/txs/${txHash}`),
      get(`/txs/${txHash}/utxos`),
      get('/blocks/latest')
    ]);

  if (!lockTx || !lockUtxos) {
    return result('NOT_FOUND');
  }

  if (
    !latest ||
    !Number.isSafeInteger(latest.height)
  ) {
    throw new Error('Invalid blockchain tip');
  }

  function depth(tx) {
    if (!Number.isSafeInteger(tx.block_height)) {
      throw new Error('Invalid block height');
    }

    return Math.max(
      0,
      latest.height - tx.block_height + 1
    );
  }

  if (
    lockTx.hash !== txHash ||
    lockTx.valid_contract !== true
  ) {
    throw new Error('Invalid escrow transaction');
  }

  const output = lockUtxos.outputs.find(
    o => o.output_index === index
  );

  if (!output) {
    return result('NOT_FOUND');
  }

  function hasExpectedAmount(o) {
    return (
      Array.isArray(o.amount) &&
      o.amount.length === 1 &&
      o.amount[0].unit === 'lovelace' &&
      o.amount[0].quantity === String(amountLovelace)
    );
  }

  if (
    output.address !== scriptAddress ||
    output.data_hash !== datumHash ||
    !output.inline_datum ||
    output.collateral !== false ||
    !hasExpectedAmount(output)
  ) {
    throw new Error('Escrow output does not match expected terms');
  }

  const lockConfirmations = depth(lockTx);

  if (lockConfirmations < minConfirmations) {
    return result('PENDING', {
      stage: 'lock',
      confirmations: lockConfirmations
    });
  }

  if (output.consumed_by_tx === null) {
    return result('LOCKED', {
      confirmations: lockConfirmations
    });
  }

  if (!isHash(output.consumed_by_tx)) {
    return result('SPENT_UNVERIFIED', {
      reason: 'Missing or invalid spending transaction reference'
    });
  }

  const spendingHash = output.consumed_by_tx;

  const settlement = {
    settlement_tx_id: spendingHash,
    settlement_explorer:
      `https://preprod.cardanoscan.io/transaction/${spendingHash}`
  };

  const [spendingTx, spendingUtxos, redeemers] =
    await Promise.all([
      get(`/txs/${spendingHash}`),
      get(`/txs/${spendingHash}/utxos`),
      get(`/txs/${spendingHash}/redeemers`)
    ]);

  const unverified = reason =>
    result('SPENT_UNVERIFIED', {
      ...settlement,
      reason
    });

  if (
    !spendingTx ||
    !spendingUtxos ||
    !Array.isArray(redeemers) ||
    spendingTx.hash !== spendingHash ||
    spendingTx.valid_contract !== true
  ) {
    return unverified(
      'Settlement transaction unavailable or invalid'
    );
  }

  const consumed = spendingUtxos.inputs.some(
    i =>
      i.tx_hash === txHash &&
      i.output_index === index &&
      i.collateral === false &&
      i.reference === false
  );

  if (!consumed) {
    return unverified('Escrow input not verified');
  }

  const confirmations = depth(spendingTx);

  if (confirmations < minConfirmations) {
    return result('PENDING', {
      ...settlement,
      stage: 'settlement',
      confirmations
    });
  }

  const spendingRedeemers = redeemers.filter(
    r => r.purpose === 'spend'
  );

  // Our current MVP settles one script input per transaction.
  if (spendingRedeemers.length !== 1) {
    return unverified(
      'Ambiguous spending redeemers'
    );
  }

  const redeemerHash =
    spendingRedeemers[0].redeemer_data_hash;

  let status;
  let recipient;

  if (redeemerHash === RELEASE_REDEEMER) {
    status = 'RELEASED';
    recipient = supplierAddress;

  } else if (redeemerHash === REFUND_REDEEMER) {
    status = 'REFUNDED';
    recipient = buyerAddress;

  } else {
    return unverified('Unknown settlement redeemer');
  }

  const payment = spendingUtxos.outputs.some(
    o =>
      o.address === recipient &&
      o.collateral === false &&
      hasExpectedAmount(o)
  );

  if (!payment) {
    return unverified('Expected payment output missing');
  }

  return result(status, {
    ...settlement,
    confirmations,
    recipient,
    fees_lovelace: spendingTx.fees
  });
}
