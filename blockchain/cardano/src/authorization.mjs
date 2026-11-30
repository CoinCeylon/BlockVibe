import { verify, sign } from 'node:crypto';
import { canonical, isHash } from './commitments.mjs';
const fields=['tender_id','winner_id','rule_commitment','frozen_bid_set','proof_ref','buyer_address','supplier_address','coordinator_address','amount_lovelace','deadline_ms','expires_ms'];
export function authorizationBytes(p) {
  if (!p || fields.some(k=>!(k in p))) throw Error('Missing authorization fields');
  for (const k of ['tender_id','winner_id','proof_ref']) if (typeof p[k] !== 'string' || !p[k].length) throw Error(`Invalid ${k}`);
  for (const k of ['rule_commitment','frozen_bid_set']) if (!isHash(p[k])) throw Error(`Invalid ${k}`);
  for (const k of ['buyer_address','supplier_address','coordinator_address']) if (typeof p[k] !== 'string' || !p[k].startsWith('addr_test1')) throw Error(`Invalid ${k}`);
  for (const k of ['amount_lovelace','deadline_ms','expires_ms']) if (!Number.isSafeInteger(p[k]) || p[k]<=0) throw Error(`Invalid ${k}`);
  return Buffer.from(canonical(['FairTender/escrow-auth/v1','preprod',p.mode,...fields.map(k=>p[k])]));
}
export function verifyAuthorization(envelope, trustedPublicKey, {demo=false, now=Date.now()}={}) {
  const {payload:p,signature} = envelope;
  if (p.mode !== (demo?'DEMO':'VERIFIED')) throw Error('Authorization mode rejected');
  if (p.expires_ms<=now || p.deadline_ms<=now) throw Error('Expired authorization or deadline');
  if (p.expires_ms>p.deadline_ms || p.amount_lovelace<3000000) throw Error('Invalid expiry or amount');
  if (!verify(null,authorizationBytes(p),trustedPublicKey,Buffer.from(signature,'base64'))) throw Error('Invalid coordinator signature');
  return p;
}
// For coordinator-side fixture generation only; production must sign after proof verification.
export function signAuthorization(payload, privateKey) {
  return {payload,signature:sign(null,authorizationBytes(payload),privateKey).toString('base64')};
}
