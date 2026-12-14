
import 'dotenv/config';
import { setTimeout as sleep } from 'node:timers/promises';

const BASE_URL =
  'https://cardano-preprod.blockfrost.io/api/v0';

export async function getLatestSlot({
  projectId = process.env.BLOCKFROST_PROJECT_ID,
  fetchImpl = globalThis.fetch,
  timeoutMs = 10000
} = {}) {

  if (!projectId?.startsWith('preprod')) {
    throw new Error('Invalid Blockfrost Preprod key');
  }

  const response = await fetchImpl(
    `${BASE_URL}/blocks/latest`,
    {
      headers: {
        project_id: projectId
      },
      signal: AbortSignal.timeout(timeoutMs)
    }
  );

  if (!response.ok) {
    throw new Error(
      `Blockfrost HTTP ${response.status}`
    );
  }

  const block = await response.json();

  if (
    !Number.isSafeInteger(block.slot) ||
    block.slot < 0
  ) {
    throw new Error('Invalid blockchain slot');
  }

  return block.slot;
}

export async function waitForSlot(
  requiredSlot,
  {
    timeoutMs = 90000,
    pollMs = 5000,
    readSlot = getLatestSlot
  } = {}
) {

  if (
    !Number.isSafeInteger(requiredSlot) ||
    requiredSlot < 0
  ) {
    throw new Error('Invalid required slot');
  }

  if (
    !Number.isFinite(timeoutMs) ||
    timeoutMs <= 0 ||
    !Number.isFinite(pollMs) ||
    pollMs <= 0
  ) {
    throw new Error('Invalid slot polling settings');
  }

  const deadline = performance.now() + timeoutMs;

  let latestSlot = null;

  while (performance.now() < deadline) {

    const remaining = deadline - performance.now();

    latestSlot = await readSlot({
      timeoutMs: Math.max(
        1,
        Math.ceil(Math.min(10000, remaining))
      )
    });

    if (latestSlot >= requiredSlot) {
      return latestSlot;
    }

    const delay = deadline - performance.now();

    if (delay > 0) {
      await sleep(Math.min(pollMs, delay));
    }
  }

  const error = new Error(
    `Blockchain has not reached required slot ${requiredSlot}`
  );

  error.code = 'CHAIN_SLOT_NOT_READY';
  error.requiredSlot = requiredSlot;
  error.latestSlot = latestSlot;

  throw error;
}
