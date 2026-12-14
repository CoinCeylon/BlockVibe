import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canonical, commitment, frozenBidSet } from '../src/commitments.mjs';
const {vectors}=JSON.parse(readFileSync(new URL('./fixtures/full_schema_commitment_vectors.json',import.meta.url),'utf8'));
for(const v of vectors) test(v.name,()=>{
 assert.equal(canonical(['FairTender/v1',v.kind,v.salt,v.payload]),v.canonical);
 assert.equal(commitment(v.kind,v.payload,v.salt),v.sha256);
});
const [r,a,b,c,f]=vectors;
test('frozen ordering and all accepted bid digests',()=>{
 for(const v of [a,b,c]) assert.equal(v.payload.rule_commitment,r.sha256);
 assert.deepEqual(f.payload.bids,[a,b,c].map(v=>({bid_id:v.payload.bid_id,bid_commitment:v.sha256})));
 assert.equal(frozenBidSet(f.payload.tender_id,[...f.payload.bids].reverse(),f.salt),f.sha256);
});
test('omitting ineligible bid changes frozen digest',()=>assert.notEqual(frozenBidSet(f.payload.tender_id,f.payload.bids.slice(0,2),f.salt),f.sha256));
test('modified price changes commitment',()=>{const p=structuredClone(a.payload);p.total_price_minor+=2;p.subtotal_minor+=2;p.items[0].unit_price_minor+=1;p.items[0].line_total_minor+=2;assert.notEqual(commitment('bid',p,a.salt),a.sha256);});
