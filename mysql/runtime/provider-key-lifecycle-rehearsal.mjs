// Disposable lifecycle rehearsal: no live transport, account input, OS credential or provider access.
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {openKeyBindings,reconcileBinding} from './provider-key-binding.mjs';
import {openCredentialVault} from './provider-credential-vault.mjs';
import {prepareKeyRevocation,recordInactiveKey,assessPersonalKey} from './provider-key-guard.mjs';
import {personalKeyLabel} from './provider-key-inventory.mjs';
const scenarios=['issue','rotate','lost_receipt','membership_changed','vault_failure','revocation_unconfirmed','duplicate_candidate'];
const fixtureId=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
export function rehearseKeyLifecycle(scenario){
 if(!scenarios.includes(scenario))throw Error('invalid_rehearsal_scenario');
 const directory=mkdtempSync(join(tmpdir(),'vk-lifecycle-')),wrappingKey=randomBytes(32);
 const actor=fixtureId(1),installation=fixtureId(2),first=fixtureId(3),second=fixtureId(4);
 const at=Date.parse('2026-12-13T10:00:00.000Z'),expiry='2026-12-20T10:00:00.000Z';
 let review={state:'approved',membership_review:'manually_approved',revision:2,valid_until:'2026-12-22T10:00:00.000Z'};
 const keys=[];let register,created=0,retired=0,retryBlocked=false,issue='none',credentialRoundtrip=false;
 const label=personalKeyLabel(actor),vault=()=>openCredentialVault(directory,wrappingKey,{now:()=>at});
 const reopen=()=>{register.close();register=undefined;register=openKeyBindings(directory,{now:()=>at});};
 // The only issuer is this in-memory fixture, with no supplied transport or real credential.
 function createFixture(){const id=keys.length+1,key='ak_'+randomBytes(32).toString('hex');keys.push({id,label,is_active:true,expires_at:expiry,expiry_unknown:false});created++;return {receipt:{installation,key_id:id,expires_at:expiry},key};}
 function issueFixture(operation,fault){
  if(register.status(actor)||keys.some(k=>k.label===label&&k.is_active))throw Error('issuance_blocked');
  register.reserve(actor,installation,operation,review,expiry);
  try{
   const {receipt,key}=createFixture();
   if(fault==='lost_receipt')throw Error('fixture_receipt_lost');
   if(fault==='membership_changed')review={...review,state:'revoked',revision:3};
   const binding=register.recordReceipt(operation,receipt,review);
   if(fault==='vault_failure')writeFileSync(join(directory,'credential-'+operation+'.json'),'incomplete',{flag:'wx',mode:0o600});
   vault().store(binding,key);reopen();
   const current=register.status(actor);
   if(vault().read(current)!==key||reconcileBinding(actor,installation,current,review,keys,at).status!=='metadata_consistent')throw Error('fixture_reconciliation_failed');
   credentialRoundtrip=true;
  }catch(e){const current=register.status(actor);if(current?.operation===operation&&['reserved','recorded'].includes(current.state))register.hold(operation);throw e;}
 }
 try{
  register=openKeyBindings(directory,{initialize:true,now:()=>at});
  if(scenario==='duplicate_candidate')createFixture();
  try{
   issueFixture(first,scenario);
   if(['rotate','revocation_unconfirmed'].includes(scenario)){
    const p=prepareKeyRevocation(register,actor,installation,first);reopen();
    if(scenario==='rotate')keys.find(k=>k.id===p.key_id).is_active=false;
    recordInactiveKey(register,actor,installation,first,keys);retired++;
    issueFixture(second,'none');
   }
  }catch(e){const allowed=['issuance_blocked','fixture_receipt_lost','receipt_requires_reconciliation','credential_store_failed','remote_inactive_observation_required','fixture_reconciliation_failed'];issue=allowed.includes(e?.message)?e.message:'rehearsal_failed';}
  reopen();
  const binding=register.status(actor),guard=assessPersonalKey(actor,installation,review,binding,keys,at);
  if(issue!=='none'){try{issueFixture(second,'none');}catch(e){retryBlocked=e.message==='issuance_blocked';}}
  return {format:'vk-key-lifecycle-rehearsal-v1',scenario,status:issue==='none'?'rehearsed':'review_required',issue,simulated_keys_created:created,simulated_keys_retired:retired,simulated_active_keys:keys.filter(k=>k.is_active).length,binding_state:binding?.state??'not_bound',credential_roundtrip:credentialRoundtrip,retry_blocked:retryBlocked,guard_reason:guard.reason,api_access_enabled:false,real_keys_issued:0,real_keys_changed:0};
 }finally{try{register?.close();}finally{wrappingKey.fill(0);rmSync(directory,{recursive:true,force:true});}}
}
