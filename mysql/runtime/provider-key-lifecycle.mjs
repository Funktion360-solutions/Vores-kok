// Local operator lifecycle coordinator. Not registered in the production runtime or CLI.
// All external dependencies are explicitly trusted server-side adapters, not browser inputs.
// The coordinator never grants catalog access and never prints credentials.
import {randomUUID} from 'node:crypto';
import {planPersonalKey} from './provider-key-policy.mjs';
import {personalKeyLabel} from './provider-key-inventory.mjs';
import {reconcileBinding} from './provider-key-binding.mjs';
import {prepareKeyRevocation} from './provider-key-guard.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const isId=v=>typeof v==='string'&&uuid.test(v);
const isKeyId=v=>Number.isInteger(v)&&v>0&&v<=2147483647;
const keyPattern=/^ak_[a-f0-9]{64}$/;
const fail=code=>{throw Error(code);};
const same=(a,b)=>a&&b&&['actor','installation','operation','membership_revision','expires_at','key_id','state'].every(k=>a[k]===b[k]);
const status=(state,extra={})=>({format:'vk-key-lifecycle-v1',status:state,api_access_enabled:false,...extra});
export function createKeyLifecycleCoordinator({register,readReview,authorize,issuer,vault,directory,readInventory,now=Date.now,newOperation=randomUUID}){
 if(!register||!issuer||!vault||typeof directory!=='string'||[readReview,authorize,readInventory,now,newOperation].some(x=>typeof x!=='function'))fail('lifecycle_not_configured');
 const running=new Set();
 async function exclusive(actor,installation,fn){
  if(!isId(actor)||!isId(installation))fail('invalid_context');
  if(running.has(actor))fail('operation_in_progress');
  running.add(actor);
  try{return await fn();}finally{running.delete(actor);}
 }
 async function requireAuthority(context,action){
  let allowed=false;try{allowed=await authorize(Object.freeze({...context}),action)===true;}catch{}
  if(!allowed)fail('operator_authorization_required');
 }
 async function reviewFor(actor,revision,expiry){
  const review=await readReview(actor),plan=planPersonalKey(review,now());
  if(plan.membership_revision!==revision||!plan.latest_key_expiry||typeof expiry!=='string'||!Number.isFinite(Date.parse(expiry))||new Date(expiry).toISOString()!==expiry||Date.parse(expiry)<=now()||expiry>plan.latest_key_expiry)fail('review_not_current');
  return review;
 }
 function safeHold(actor,operation,receipt){
  // If the process crashes before this executes, the durable reservation or recorded binding
  // still prevents repeat issuance; an absent credential cannot be treated as usable.
  try{
   const b=register.status(actor);
   if(!b||b.operation!==operation)return false;
   if(receipt){try{register.holdReceipt(operation,receipt);return true;}catch{}}
   if(['reserved','recorded'].includes(b.state))register.hold(operation);
   return register.status(actor)?.state==='uncertain';
  }catch{return false;}
 }
 return Object.freeze({
  issue:(actor,installation,revision,expiry)=>exclusive(actor,installation,async()=>{
   if(!Number.isSafeInteger(revision)||revision<1)fail('review_not_current');
   const operation=newOperation();if(!isId(operation))fail('invalid_context');
   const context={actor,installation,operation,membership_revision:revision,expires_at:expiry};
   await requireAuthority(context,'issue');
   const review=await reviewFor(actor,revision,expiry);
   if(register.status(actor))fail('binding_already_reserved');
   await vault.check();
   // Require fresh inventory and reject any active candidate, not merely unexpired ones.
   const before=await readInventory(installation);
   if(!Array.isArray(before)||before.some(r=>r.label===personalKeyLabel(actor)&&r.is_active))fail('inventory_reconciliation_required');
   await requireAuthority(context,'issue');
   const fresh=await reviewFor(actor,revision,expiry);
   if(fresh.revision!==review.revision)fail('review_not_current');
   const reserved=register.reserve(actor,installation,operation,fresh,expiry);
   let receipt;
   try{
    await requireAuthority(reserved,'issue');
    await reviewFor(actor,revision,expiry);
    const created=await issuer.create(reserved);
    const r=created?.receipt;
    if(!r||Object.keys(r).length!==3||r.installation!==installation||r.expires_at!==expiry||!isKeyId(r.key_id)||before.some(k=>k.id===r.key_id))fail('receipt_requires_reconciliation');
    receipt={installation,key_id:r.key_id,expires_at:expiry};
    if(typeof created.credential!=='string'||!keyPattern.test(created.credential))fail('credential_unavailable');
    const currentReview=await reviewFor(actor,revision,expiry);
    await requireAuthority(reserved,'issue');
    const recorded=register.recordReceipt(operation,receipt,currentReview);
    await vault.store(directory,recorded,created.credential,{now});
    const recovered=await vault.read(directory,recorded,{now});
    const inventory=await readInventory(installation),finalReview=await reviewFor(actor,revision,expiry);
    await requireAuthority(recorded,'issue');
    if(recovered!==created.credential||!same(register.status(actor),recorded)||!Array.isArray(inventory)||reconcileBinding(actor,installation,recorded,finalReview,inventory,now()).status!=='metadata_consistent')fail('issuance_reconciliation_required');
    return status('credential_recorded',{binding_state:'recorded',credential_roundtrip:true,keys_issued:1});
   }catch{
    const held=safeHold(actor,operation,receipt);
    return status('reconciliation_required',{binding_held:held,receipt_known:!!receipt,keys_issued:null,credential_roundtrip:false});
   }
  }),
  revoke:(actor,installation,operation)=>exclusive(actor,installation,async()=>{
   if(!isId(operation))fail('invalid_context');
   const b=register.status(actor);
   if(!b||b.actor!==actor||b.installation!==installation||b.operation!==operation)fail('binding_scope_mismatch');
   await requireAuthority(b,'revoke');
   // Durable local denial precedes all external changes.
   prepareKeyRevocation(register,actor,installation,operation);
   const held=register.status(actor);
   try{
    await requireAuthority(held,'revoke');
    const observed=await issuer.disable(held);
    if(!observed||observed.installation!==installation||observed.key_id!==held.key_id||observed.is_active!==false||!same(held,register.status(actor)))fail('revocation_unconfirmed');
    const inventory=await readInventory(installation);
    const matching=Array.isArray(inventory)?inventory.filter(k=>k.id===held.key_id):[];
    if(matching.length!==1||matching[0].label!==personalKeyLabel(actor)||matching[0].is_active!==false||!same(held,register.status(actor)))fail('revocation_unconfirmed');
    register.retire(operation,{installation,key_id:held.key_id,is_active:false});
    return status('revocation_recorded',{binding_state:'retired',inactive_observation:true});
   }catch{return status('reconciliation_required',{binding_held:register.status(actor)?.state==='uncertain',inactive_observation:false});}
  })
 });
}
