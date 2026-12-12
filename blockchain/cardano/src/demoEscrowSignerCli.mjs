// Offline-only candidate for the backend/coordinator handoff.
import { open } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { createPrivateKey, createPublicKey } from 'node:crypto';
import { signDemoLockRequest } from './demoEscrowPolicy.mjs';

const LIMIT = 65536;
const SNAPSHOT = ['mode','tender_id','winner_id','buyer_organization_id',
  'supplier_organization_id','demo_verification_id','rule_commitment',
  'frozen_bid_set','rule_anchor','frozen_anchor','deadline_ms'];
const ANCHOR = ['network','status','kind','commitment','cardano_tx_id',
  'confirmations','block_height'];
const MAPPING = ['network','buyer_organization_id','supplier_organization_id',
  'buyer_address','supplier_address','coordinator_address'];
function exact(value, fields) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
      Object.keys(value).length !== fields.length ||
      !fields.every(k => Object.hasOwn(value, k))) throw new Error('INVALID_FIELDS');
}
async function localFile(path) {
  const fd = await open(path, 'r');
  try {
    const stat = await fd.stat();
    if (!stat.isFile() || stat.size > LIMIT) throw new Error('INVALID_FILE');
    const buf = Buffer.alloc(LIMIT + 1);
    let offset = 0;
    while (offset < buf.length) {
      const { bytesRead } = await fd.read(buf, offset, buf.length - offset, null);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset > LIMIT) throw new Error('INVALID_FILE');
    return buf.subarray(0, offset);
  } finally { await fd.close(); }
}
function parse(bytes) {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}
async function input() {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > LIMIT) throw new Error('INPUT_TOO_LARGE');
    chunks.push(chunk);
  }
  return parse(Buffer.concat(chunks));
}
async function main() {
  const [flag, dir, ...rest] = process.argv.slice(2);
  if (flag !== '--offline-test-config' || !dir || !isAbsolute(dir) || rest.length)
    throw new Error('INVALID_ARGS');
  const snapshot = await input();
  exact(snapshot, SNAPSHOT);
  exact(snapshot.rule_anchor, ANCHOR);
  exact(snapshot.frozen_anchor, ANCHOR);
  if (snapshot.mode !== 'DEMO') throw new Error('INVALID_MODE');
  const config = parse(await localFile(join(dir, 'config.json')));
  exact(config, ['purpose','wallet_mapping']);
  if (config.purpose !== 'OFFLINE_TEST_ONLY') throw new Error('INVALID_CONFIG');
  exact(config.wallet_mapping, MAPPING);
  // No keys, paths, wallet mapping, amount, or clock override from stdin.
  const keyBytes = await localFile(join(dir, 'private.pem'));
  let privateKey;
  try { privateKey = createPrivateKey(keyBytes); }
  finally { keyBytes.fill(0); }
  const publicKey = createPublicKey(await localFile(join(dir, 'public.pem')));
  const result = signDemoLockRequest(snapshot, config.wallet_mapping,
    { privateKey, publicKey, now: Date.now() });
  process.stdout.write(JSON.stringify(result) + '\n');
}
main().catch(() => {
  // Do not emit exception details, input, paths, keys or authorization on error.
  process.stderr.write('OFFLINE_SIGNING_REJECTED\n');
  process.exitCode = 1;
});
