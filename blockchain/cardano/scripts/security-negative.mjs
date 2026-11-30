
import { readFileSync } from 'node:fs';

import { provider, wallet } from '../src/wallet.mjs';

import {
  evaluateInvalidSettlement
} from '../src/escrow.mjs';

import {
  verifyAuthorization
} from '../src/authorization.mjs';


async function main() {

  const [
    caseName,
    txHash,
    rawIndex = '0'
  ] = process.argv.slice(2);

  if (
    !['wrong-recipient', 'underpayment'].includes(caseName)
  ) {
    throw Error(
      'Usage: node scripts/security-negative.mjs ' +
      '<wrong-recipient|underpayment> <lock_tx_hash> <index>'
    );
  }

  if (!/^[0-9a-f]{64}$/.test(txHash || '')) {
    throw Error('Invalid Cardano transaction hash');
  }

  const index = Number(rawIndex);

  if (!Number.isInteger(index) || index < 0) {
    throw Error('Invalid output index');
  }

  // Read and verify the signed DEMO authorization.

  const envelope = JSON.parse(
    readFileSync('.local/release-auth.json', 'utf8')
  );

  const publicKey = readFileSync(
    '.secrets/coordinator-public.pem'
  );

  const terms = verifyAuthorization(
    envelope,
    publicKey,
    { demo: true }
  );

  const p = provider();

  const coordinator = await wallet(
    'coordinator',
    p
  );

  const result = await evaluateInvalidSettlement(
    coordinator,
    p,
    terms,
    txHash,
    index,
    caseName
  );

  console.log(
    JSON.stringify(result, null, 2)
  );

  if (!result.validator_rejected) {
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
