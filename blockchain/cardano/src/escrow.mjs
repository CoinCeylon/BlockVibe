import { readFileSync } from 'node:fs';
import { applyParamsToScript, resolvePlutusScriptAddress, resolvePaymentKeyHash, conStr, byteString, integer, unixTimeToEnclosingSlot, SLOT_CONFIG_NETWORK } from '@meshsdk/core';
import { sha256 } from './commitments.mjs';
import { verifyAuthorization } from './authorization.mjs';
import { builder, ada, submit } from './wallet.mjs';
function script() {
  const blueprint=JSON.parse(readFileSync('escrow/plutus.json','utf8'));
  const v=blueprint.validators.find(x=>x.title==='escrow.escrow.spend');
  if (!v) throw Error('Escrow validator not found; run aiken build and inspect blueprint');
  const code=applyParamsToScript(v.compiledCode,[]);
  return {code,address:resolvePlutusScriptAddress({code,version:'V3'},0)};
}
const keyHash=address=>resolvePaymentKeyHash(address);
function datum(t) {
  return conStr(0,[sha256(t.tender_id),sha256(t.winner_id),t.rule_commitment,t.frozen_bid_set,sha256(t.proof_ref),keyHash(t.buyer_address),keyHash(t.supplier_address),keyHash(t.coordinator_address)].map(byteString).concat([integer(t.amount_lovelace),integer(t.deadline_ms)]));
}
export async function lock(w,p,envelope,publicKey,options={}) {
  const t=verifyAuthorization(envelope,publicKey,options);
  const address=await w.getChangeAddressBech32();
  if (address!==t.buyer_address) throw Error('Wrong buyer wallet');
  const {address:scriptAddress}=script();
  const tx=await builder(p).txOut(scriptAddress,ada(t.amount_lovelace)).txOutInlineDatumValue(datum(t),'JSON').changeAddress(address).selectUtxosFrom(await w.getUtxosMesh()).complete();
  return submit(w,p,tx);
}
export async function settle(w,p,t,txHash,index,action) {
  if (!['release','refund'].includes(action)) throw Error('Unknown action');
  const {address:scriptAddress,code}=script();
  const u=(await p.fetchAddressUTxOs(scriptAddress)).find(x=>x.input.txHash===txHash && x.input.outputIndex===index);
  if (!u) throw Error('Escrow UTxO missing or already spent; check confirmation and index');
  const address=await w.getChangeAddressBech32();
  const coll=(await w.getCollateralMesh())[0];
  if (!coll) throw Error('No collateral; split wallet first');
  const funds=(await w.getUtxosMesh()).filter(x=>x.input.txHash!==coll.input.txHash || x.input.outputIndex!==coll.input.outputIndex);
  if (!funds.length) throw Error('Need separate fee and collateral UTxOs');
  const slot=ms=>unixTimeToEnclosingSlot(ms,SLOT_CONFIG_NETWORK.preprod);
  const b=builder(p).spendingPlutusScriptV3().txIn(txHash,index,u.output.amount,u.output.address).txInInlineDatumPresent().txInRedeemerValue(conStr(action==='release'?0:1,[]),'JSON').txInScript(code).txOut(action==='release'?t.supplier_address:t.buyer_address,ada(t.amount_lovelace)).requiredSignerHash(keyHash(address)).txInCollateral(coll.input.txHash,coll.input.outputIndex,coll.output.amount,coll.output.address).changeAddress(address).selectUtxosFrom(funds);
  if (action==='release') {
    const end=Math.min(Date.now()+180000,t.deadline_ms-2000);
    if (end<=Date.now()+10000) throw Error('Not enough time before deadline');
    b.invalidHereafter(slot(end));
  } else {
    if (Date.now()<t.deadline_ms+3000) throw Error('Refund deadline not reached');
    b.invalidBefore(slot(t.deadline_ms)+1).invalidHereafter(slot(Date.now()+180000));
  }
  const tx=await b.complete();
  return submit(w,p,tx);
}
