import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { generateMnemonic } from 'bip39';
import { provider, wallet, split } from '../src/wallet.mjs';
import { anchor } from '../src/anchor.mjs';
import { commitment, newSalt, frozenBidSet } from '../src/commitments.mjs';
import { signAuthorization } from '../src/authorization.mjs';
import { lock, settle } from '../src/escrow.mjs';
const [cmd,...args]=process.argv.slice(2);
const roles=['buyer','supplier','coordinator'];
const json=path=>JSON.parse(readFileSync(path,'utf8'));
const write=(path,data)=>writeFileSync(path,JSON.stringify(data,null,2),{flag:'wx',mode:0o600});
async function main(){
  if(cmd==='init') {
    mkdirSync('.secrets',{recursive:true}); mkdirSync('.local',{recursive:true});
    if(existsSync('.secrets/wallets.json')) throw Error('Wallets already exist; do not overwrite');
    write('.secrets/wallets.json',Object.fromEntries(roles.map(r=>[r,generateMnemonic(256)])));
    const {publicKey,privateKey}=generateKeyPairSync('ed25519');
    writeFileSync('.secrets/coordinator-private.pem',privateKey.export({type:'pkcs8',format:'pem'}),{flag:'wx',mode:0o600});
    writeFileSync('.secrets/coordinator-public.pem',publicKey.export({type:'spki',format:'pem'}),{flag:'wx'});
    console.log('Created local test-only wallets and DEMO signing key. Never commit .secrets.'); return;
  }
  if(cmd==='fixture') {
    mkdirSync('.local',{recursive:true});
    const tender_id='DEMO-001';
    const rule={tender_id,min_ram_gb:16,criterion:'lowest_eligible_total'};
    const ruleSalt=newSalt(),rule_commitment=commitment('rule',rule,ruleSalt);
    const bids=[120000,110000,90000].map((price,i)=>{const bid_id=`B${i+1}`,payload={tender_id,bid_id,supplier_id:`S${i+1}`,total_minor_units:price,ram_gb:i===2?8:16},salt=newSalt(); return {bid_id,payload,salt,bid_commitment:commitment('bid',payload,salt)};});
    const frozenSalt=newSalt(),frozen_bid_set=frozenBidSet(tender_id,bids,frozenSalt);
    write('.local/fixture.json',{tender_id,rule,ruleSalt,rule_commitment,bids,frozenSalt,frozen_bid_set});
    console.log(JSON.stringify({rule_commitment,bid_commitments:bids.map(b=>b.bid_commitment),frozen_bid_set},null,2)); return;
  }
  const p=provider();
  if(cmd==='addresses') {for(const r of roles){const w=await wallet(r,p);console.log(r,await w.getChangeAddressBech32());}return;}
  if(cmd==='balance') {console.log(await (await wallet(args[0],p)).getBalanceMesh());return;}
  if(cmd==='split') {await split(await wallet(args[0],p),p);return;}
  if(cmd==='verify-anchor') {
    const [txHash,kind,digest]=args;
    if(!/^[0-9a-f]{64}$/.test(txHash||'')||!['rule','bid','frozen'].includes(kind)||!/^[0-9a-f]{64}$/.test(digest||''))throw Error('Use verify-anchor <txHash> <kind> <digest>');
    const get=async suffix=>{const res=await fetch(`https://cardano-preprod.blockfrost.io/api/v0/txs/${txHash}${suffix}`,{headers:{project_id:process.env.BLOCKFROST_PROJECT_ID}});if(!res.ok)throw Error(`Blockfrost ${res.status}; check transaction confirmation`);return res.json();};
    const [metadata,utxos,tx]=await Promise.all([get('/metadata'),get('/utxos'),get('')]);
    const expectedAddress=await (await wallet('coordinator',p)).getChangeAddressBech32();
    const match=metadata.some(m=>String(m.label)==='674'&&JSON.stringify(m.json_metadata?.msg)===JSON.stringify(['FairTender/v1',kind,digest]));
    if(!match||!utxos.inputs.some(i=>i.address===expectedAddress))throw Error('Commitment or anchor wallet mismatch');
    console.log(JSON.stringify({status:'confirmed',cardano_tx_id:txHash,block:tx.block,kind,commitment:digest}));return;
  }
  if(cmd==='anchor') {await anchor(await wallet('coordinator',p),p,args[0],args[1]);return;}
  if(cmd==='demo-auth') {
    const fixture=json('.local/fixture.json'); const minutes=Number(args[0]||15),name=args[1]||'release';
    if(!Number.isInteger(minutes)||minutes<2||!['release','refund'].includes(name))throw Error('Use demo-auth <minutes>=2+ release|refund');
    const addresses={}; for(const r of roles)addresses[r]=await (await wallet(r,p)).getChangeAddressBech32();
    const deadline_ms=Date.now()+minutes*60000;
    const payload={mode:'DEMO',tender_id:fixture.tender_id,winner_id:'S2',rule_commitment:fixture.rule_commitment,frozen_bid_set:fixture.frozen_bid_set,proof_ref:'DEMO-NOT-A-MIDNIGHT-PROOF',buyer_address:addresses.buyer,supplier_address:addresses.supplier,coordinator_address:addresses.coordinator,amount_lovelace:5000000,deadline_ms,expires_ms:deadline_ms-1000};
    write(`.local/${name}-auth.json`,signAuthorization(payload,readFileSync('.secrets/coordinator-private.pem'))); console.log('DEMO authorization created (not a real proof)');return;
  }
  if(cmd==='lock') {const env=json(`.local/${args[0]}-auth.json`);await lock(await wallet('buyer',p),p,env,readFileSync('.secrets/coordinator-public.pem'),{demo:true});return;}
  if(cmd==='release'||cmd==='refund') {const [name,hash,index,role]=args;const terms=json(`.local/${name}-auth.json`).payload;await settle(await wallet(role||(cmd==='release'?'coordinator':'buyer'),p),p,terms,hash,Number(index),cmd);return;}
  throw Error('Commands: init, fixture, addresses, balance, split, anchor, verify-anchor, demo-auth, lock, release, refund');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
