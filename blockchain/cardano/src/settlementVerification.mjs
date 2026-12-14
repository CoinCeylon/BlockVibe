const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

export async function waitForSettlementVerification({
  readStatus,
  txHash,
  target,
  maxAttempts = 15,
  pollIntervalMs = 3000,
  wait = sleep
}) {
  if (
    typeof readStatus !== 'function' ||
    !/^[0-9a-f]{64}$/.test(txHash) ||
    !['RELEASED', 'REFUNDED'].includes(target) ||
    !Number.isSafeInteger(maxAttempts) ||
    maxAttempts < 1
  ) {
    throw new Error('Invalid settlement verification parameters');
  }

  let lastStatus;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = await readStatus();

    lastStatus = result.status;

    console.log(
      `Settlement verification ${attempt}/${maxAttempts}: ${lastStatus}`
    );

    if (
      result.status === target &&
      result.settlement_tx_id === txHash &&
      result.confirmations >= 2
    ) {
      return result;
    }

    // Never accept a different settlement transaction.
    if (
      result.settlement_tx_id &&
      result.settlement_tx_id !== txHash
    ) {
      break;
    }

    // Stop if a conflicting terminal state is observed.
    if (
      ['RELEASED', 'REFUNDED'].includes(result.status) &&
      result.status !== target
    ) {
      break;
    }

    if (attempt < maxAttempts) {
      await wait(pollIntervalMs);
    }
  }

  const error = new Error(
    `Settlement verification incomplete: ${lastStatus}`
  );

  error.code = 'SETTLEMENT_UNVERIFIED';
  error.txHash = txHash;

  throw error;
}
