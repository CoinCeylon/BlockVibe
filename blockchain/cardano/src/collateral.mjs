
export const MIN_COLLATERAL = 5000000n;

export function utxoId(utxo) {
  return `${utxo.input.txHash}:${utxo.input.outputIndex}`;
}

export function selectCollateral(
  utxos,
  minimum = MIN_COLLATERAL
) {
  const candidates = utxos.filter(u =>
    u.output.amount.length === 1 &&
    u.output.amount[0].unit === 'lovelace' &&
    BigInt(u.output.amount[0].quantity) >= minimum
  );

  candidates.sort((a, b) => {
    const av = BigInt(a.output.amount[0].quantity);
    const bv = BigInt(b.output.amount[0].quantity);

    return av < bv ? -1 : av > bv ? 1 : 0;
  });

  return candidates[0] ?? null;
}

export function selectSettlementInputs(utxos) {
  const collateral = selectCollateral(utxos);

  if (!collateral) {
    return null;
  }

  const funds = utxos.filter(
    u => utxoId(u) !== utxoId(collateral)
  );

  if (funds.length === 0) {
    return null;
  }

  return {
    collateral,
    funds
  };
}

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

export async function ensureCollateral({
  readUtxos,
  prepare,
  maxAttempts = 15,
  pollIntervalMs = 2000,
  wait = sleep
}) {
  if (
    !Number.isInteger(maxAttempts) ||
    maxAttempts < 1 ||
    !Number.isSafeInteger(pollIntervalMs) ||
    pollIntervalMs < 0
  ) {
    throw new Error('Invalid collateral polling configuration');
  }

  const existing = selectSettlementInputs(
    await readUtxos()
  );

  if (existing) {
    return {
      ...existing,
      prepared: false
    };
  }

  console.log(
    'Preparing suitable collateral and fee UTxOs...'
  );

  // Submit the preparation transaction only once.
  // Preparation must finish successfully before polling.
  const preparationTx = await prepare();

  for (
    let attempt = 1;
    attempt <= maxAttempts;
    attempt++
  ) {
    const utxos = await readUtxos();

    // When the preparation hash is available,
    // require the newly created outputs to be visible.
    const candidates = preparationTx
      ? utxos.filter(
          u => u.input.txHash === preparationTx
        )
      : utxos;

    const selected = selectSettlementInputs(candidates);

    if (selected) {
      return {
        ...selected,
        prepared: true
      };
    }

    if (attempt < maxAttempts) {
      await wait(pollIntervalMs);
    }
  }

  const error = new Error(
    'Collateral preparation completed, but suitable UTxOs are not yet available'
  );

  error.code = 'COLLATERAL_UNAVAILABLE';
  error.preparationTx = preparationTx;

  throw error;
}
