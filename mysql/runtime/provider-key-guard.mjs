// Fail-closed decision and revocation preparation. No remote calls or credential access.
import {reconcileBinding} from './provider-key-binding.mjs';
import {personalKeyLabel} from './provider-key-inventory.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const isId=v=>typeof v==='string'&&uuid.test(v);
const denied=reason=>({format:'vk-key-guard-v1',status:'denied',reason,api_access_enabled:false,remote_keys_changed:0});
// Trusted server-side inputs only. A successful metadata check is never an access grant.
export function assessPersonalKey(actor,installation,review,binding,inventory,now=Date.now()){
 if(!isId(actor)||!isId(installation)||!Number.isFinite(now)||!Array.isArray(inventory))return denied('invalid_context');
 if(!binding)return denied('binding_missing');
 if(binding.actor!==actor||binding.installation!==installation)return denied('binding_scope_mismatch');
 if(binding.state!=='recorded')return denied('binding_not_confirmed');
 try{
  const r=reconcileBinding(actor,installation,binding,review,inventory,now);
  if(r.status!=='metadata_consistent')return {...denied('reconciliation_required'),issues:r.issues};
  return {...denied('activation_not_implemented'),metadata_consistent:true};
 }catch{return denied('reconciliation_unavailable');}
}
// Caller is a trusted local operator, not a user-facing endpoint. Hold first, then plan.
// A held binding must remain denied even if the remote key is still active.
export function prepareKeyRevocation(register,actor,installation,operation){
 if(![actor,installation,operation].every(isId))throw Error('invalid_context');
 const r=register.status(actor);
 if(!r||r.actor!==actor||r.installation!==installation||r.operation!==operation)throw Error('binding_scope_mismatch');
 if(!['recorded','uncertain'].includes(r.state)||!Number.isInteger(r.key_id)||r.key_id<1||r.key_id>2147483647)throw Error('unresolved_key_identity');
 if(r.state==='recorded')register.hold(operation);
 const held=register.status(actor);
 if(!held||held.state!=='uncertain'||held.operation!==operation||held.key_id!==r.key_id||held.installation!==installation)throw Error('revocation_hold_unconfirmed');
 return {format:'vk-key-revocation-plan-v1',status:'held_pending_remote_verification',operation,installation,key_id:r.key_id,api_access_enabled:false,remote_keys_changed:0};
}
// This records an observation; it does not perform or independently prove remote revocation.
// The future trusted transport must fetch fresh metadata from the verified installation.
export function recordInactiveKey(register,actor,installation,operation,inventory){
 if(![actor,installation,operation].every(isId)||!Array.isArray(inventory))throw Error('invalid_context');
 const r=register.status(actor);
 if(!r||r.actor!==actor||r.installation!==installation||r.operation!==operation||r.state!=='uncertain'||!Number.isInteger(r.key_id)||r.key_id<1)throw Error('binding_scope_mismatch');
 const matches=inventory.filter(k=>k.id===r.key_id);
 if(matches.length!==1||matches[0].label!==personalKeyLabel(actor)||matches[0].is_active!==false)throw Error('remote_inactive_observation_required');
 // A missing key, timeout or expired-but-active key is NOT an inactive observation.
 register.retire(operation,{installation,key_id:r.key_id,is_active:false});
 return {format:'vk-key-revocation-plan-v1',status:'inactive_observation_recorded',api_access_enabled:false,remote_keys_changed:0,remote_revocation_independently_verified:false};
}
