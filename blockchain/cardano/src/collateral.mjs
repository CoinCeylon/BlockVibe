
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

export async function ensureCollateral({
  readUtxos,
  prepare
}) {
  // Use a single wallet snapshot.
  let utxos = await readUtxos();

  let selected = selectSettlementInputs(utxos);

  if (selected) {
    return {
      ...selected,
      prepared: false
    };
  }

  // Prepare collateral once.
  console.log(
    'Preparing suitable collateral and fee UTxOs...'
  );

  await prepare();

  // Preparation must be confirmed before refreshing.
  utxos = await readUtxos();

  selected = selectSettlementInputs(utxos);

  if (!selected) {
    const error = new Error(
      'Suitable collateral or separate fee UTxOs unavailable'
    );

    error.code = 'COLLATERAL_UNAVAILABLE';

    throw error;
  }

  return {
    ...selected,
    prepared: true
  };
}
