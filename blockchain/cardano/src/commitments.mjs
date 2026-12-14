import { createHash, randomBytes } from 'node:crypto';
export const sha256 = data => createHash('sha256').update(data).digest('hex');
export const newSalt = () => randomBytes(32).toString('hex');
export const isHash = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
// Proposed encoding only. M02/M04 must agree on byte-level encoding.
export function canonical(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isSafeInteger(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && Object.getPrototypeOf(value) === Object.prototype) return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  throw Error('Only JSON values and safe integer amounts allowed');
}
export function commitment(kind, payload, salt) {
  if (!['rule','bid','frozen'].includes(kind) || !isHash(salt)) throw Error('Invalid commitment kind or salt');
  return sha256(canonical(['FairTender/v1',kind,salt,payload]));
}
export function frozenBidSet(tenderId, bids, salt) {
  const sorted = [...bids].sort((a,b)=>a.bid_id < b.bid_id ? -1 : a.bid_id > b.bid_id ? 1 : 0);
  if (!sorted.length || new Set(sorted.map(b=>b.bid_id)).size !== sorted.length || sorted.some(b=>!isHash(b.bid_commitment))) throw Error('Invalid bid set');
  return commitment('frozen',{tender_id:tenderId,bids:sorted.map(({bid_id,bid_commitment})=>({bid_id,bid_commitment}))},salt);
}
