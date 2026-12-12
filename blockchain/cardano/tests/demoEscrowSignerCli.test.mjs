import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { verifyAuthorization } from '../src/authorization.mjs';

const cli = fileURLToPath(new URL('../src/demoEscrowSignerCli.mjs', import.meta.url));
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const mapping = {network:'preprod',buyer_organization_id:uuid(3),supplier_organization_id:uuid(4),
 buyer_address:'addr_test1'+'q'.repeat(50),supplier_address:'addr_test1'+'p'.repeat(50),
 coordinator_address:'addr_test1'+'z'.repeat(50)};
const anchor = (kind,d,t) => ({network:'preprod',status:'CONFIRMED',kind,commitment:d.repeat(64),cardano_tx_id:t.repeat(64),confirmations:3,block_height:100});
function snapshot() { return {mode:'DEMO',tender_id:uuid(1),winner_id:uuid(2),buyer_organization_id:uuid(3),supplier_organization_id:uuid(4),demo_verification_id:uuid(5),rule_commitment:'a'.repeat(64),frozen_bid_set:'b'.repeat(64),rule_anchor:anchor('rule','a','c'),frozen_anchor:anchor('frozen','b','d'),deadline_ms:Date.now()+600000}; }
function withConfig(fn) {
 const dir=mkdtempSync(join(tmpdir(),'fairtender-offline-'));
 try {
  const keys=generateKeyPairSync('ed25519');
  writeFileSync(join(dir,'private.pem'),keys.privateKey.export({format:'pem',type:'pkcs8'}),{mode:0o600,flag:'wx'});
  writeFileSync(join(dir,'public.pem'),keys.publicKey.export({format:'pem',type:'spki'}),{flag:'wx'});
  writeFileSync(join(dir,'config.json'),JSON.stringify({purpose:'OFFLINE_TEST_ONLY',wallet_mapping:mapping}),{flag:'wx'});
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>['PATH','SYSTEMROOT','WINDIR','TEMP','TMP','PATHEXT','COMSPEC'].includes(k.toUpperCase())));
  const run=(data,args=['--offline-test-config',dir])=>spawnSync(process.execPath,[cli,...args],{input:typeof data==='string'?data:JSON.stringify(data),encoding:'utf8',timeout:10000,env});
  fn(run,keys,dir);
 } finally { rmSync(dir,{recursive:true,force:true}); }
}
function rejected(r){assert.ifError(r.error);assert.equal(r.status,1);assert.equal(r.stdout,'');assert.equal(r.stderr,'OFFLINE_SIGNING_REJECTED\n');}
test('signs synthetic snapshot and verifies with original protocol',()=>withConfig((run,keys)=>{
 const s=snapshot(), r=run(s);assert.ifError(r.error);assert.equal(r.status,0);assert.equal(r.stderr,'');
 const result=JSON.parse(r.stdout);assert.deepEqual(Object.keys(result).sort(),['authorization','frozen_tx','rule_tx']);
 const p=verifyAuthorization(result.authorization,keys.publicKey,{demo:true});
 assert.equal(p.amount_lovelace,5000000);assert.equal(p.winner_id,s.winner_id);assert.equal(p.proof_ref,'demo:'+s.demo_verification_id);
 assert.equal(result.rule_tx,s.rule_anchor.cardano_tx_id);assert.equal(result.frozen_tx,s.frozen_anchor.cardano_tx_id);
 assert.ok(p.expires_ms<=s.deadline_ms);assert.ok(p.expires_ms<=Date.now()+300000);
}));
test('rejects malformed JSON',()=>withConfig(run=>rejected(run('{'))));
test('rejects oversized input',()=>withConfig(run=>rejected(run(' '.repeat(65537)))));
test('rejects injected amount, key path, wallet or clock fields',()=>withConfig(run=>{
 for(const extra of [{amount_lovelace:6000000},{privateKey:'x'},{wallet_mapping:mapping},{now:1}]) rejected(run({...snapshot(),...extra}));
}));
test('rejects VERIFIED and unmapped supplier',()=>withConfig(run=>{
 rejected(run({...snapshot(),mode:'VERIFIED'}));rejected(run({...snapshot(),supplier_organization_id:uuid(9)}));
}));
test('rejects missing or mismatched anchor and expired deadline',()=>withConfig(run=>{
 const s=snapshot();delete s.rule_anchor;rejected(run(s));
 const b=snapshot();b.frozen_anchor.commitment='a'.repeat(64);rejected(run(b));
 rejected(run({...snapshot(),deadline_ms:Date.now()-1000}));
}));
test('rejects wrong public key',()=>withConfig((run,keys,dir)=>{
 writeFileSync(join(dir,'public.pem'),generateKeyPairSync('ed25519').publicKey.export({format:'pem',type:'spki'}));rejected(run(snapshot()));
}));
test('rejects missing offline flag or config purpose',()=>withConfig((run,keys,dir)=>{
 rejected(run(snapshot(),[]));writeFileSync(join(dir,'config.json'),JSON.stringify({purpose:'LIVE',wallet_mapping:mapping}));rejected(run(snapshot()));
}));
