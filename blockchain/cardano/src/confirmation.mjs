
import 'dotenv/config';
import { setTimeout as sleep } from 'node:timers/promises';

const BASE_URL =
  'https://cardano-preprod.blockfrost.io/api/v0';

export async function waitForConfirmation(
  txHash,
  {
    timeoutMs = 180000,
    pollMs = 5000,
    minConfirmations = 2,
    projectId = process.env.BLOCKFROST_PROJECT_ID,
    fetchImpl = globalThis.fetch
  } = {}
) {
  if (!/^[0-9a-f]{64}$/.test(txHash)) {
    throw new Error('Invalid transaction hash');
  }

  if (!projectId?.startsWith('preprod')) {
    throw new Error('Invalid Blockfrost Preprod key');
  }

  if (
    !Number.isInteger(minConfirmations) ||
    minConfirmations < 1 ||
    !Number.isFinite(timeoutMs) ||
    timeoutMs <= 0 ||
    !Number.isFinite(pollMs) ||
    pollMs <= 0
  ) {
    throw new Error('Invalid confirmation settings');
  }

  const deadline = performance.now() + timeoutMs;

  async function get(path) {
    const remaining = deadline - performance.now();

    if (remaining <= 0) return null;

    let response;

    try {
      response = await fetchImpl(`${BASE_URL}${path}`, {
        headers: {
          project_id: projectId
        },
        signal: AbortSignal.timeout(
          Math.max(1, Math.ceil(Math.min(10000, remaining)))
        )
      });
    } catch (error) {
      if (
        error instanceof TypeError ||
        error.name === 'TimeoutError' ||
        error.name === 'AbortError'
      ) {
        return null;
      }

      throw error;
    }

    if (
      response.status === 404 ||
      response.status === 429 ||
      response.status >= 500
    ) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`Blockfrost HTTP ${response.status}`);
    }

    return response.json();
  }

  while (performance.now() < deadline) {
    const tx = await get(`/txs/${txHash}`);

    if (tx) {
      if (tx.valid_contract === false) {
        const error = new Error(
          'Transaction included but script validation failed'
        );

        error.code = 'SCRIPT_VALIDATION_FAILED';
        error.txHash = txHash;

        throw error;
      }

      if (
        tx.valid_contract !== true ||
        !Number.isInteger(tx.block_height) ||
        tx.hash !== txHash ||
        !tx.block
      ) {
        throw new Error('Invalid transaction response');
      }

      const latest = await get('/blocks/latest');

      if (latest && Number.isInteger(latest.height)) {
        const confirmations =
          latest.height - tx.block_height + 1;

        if (confirmations >= minConfirmations) {
          return {
            cardano_tx_id: txHash,
            status: 'confirmed',
            block: tx.block,
            block_height: tx.block_height,
            confirmations,
            fees_lovelace: tx.fees,
            explorer:
              `https://preprod.cardanoscan.io/transaction/${txHash}`
          };
        }
      }
    }

    const remaining = deadline - performance.now();

    if (remaining > 0) {
      await sleep(Math.min(pollMs, remaining));
    }
  }

  const error = new Error(
    `Confirmation timeout for transaction ${txHash}`
  );

  error.code = 'CONFIRMATION_TIMEOUT';
  error.txHash = txHash;

  throw error;
}
