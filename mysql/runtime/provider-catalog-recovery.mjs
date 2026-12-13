// Read-only interrupted-operation diagnosis. Never clears a lock, retries a mutation,
// adopts a key, or grants access. Actual recovery requires an offline operator review.
import {personalKeyLabel} from './provider-key-inventory.mjs';
import {catalogOperationIdle} from './provider-catalog-operation-lock.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const report=(status,extra={})=>({format:'vk-catalog-recovery-v1',status,api_access_enabled:false,keys_changed:0,lock_cleared:false,...extra});
export function classifyInterruptedOperation({locked,actor,installation,binding,inventory}){
 if(locked!==true)return report('no_operation_hold');
 if(typeof actor!=='string'||!uuid.test(actor)||typeof installation!=='string'||!uuid.test(installation)||!Array.isArray(inventory))return report('inspection_unavailable');
 const label=personalKeyLabel(actor),ids=new Set();
 for(const r of inventory){
  if(!r||!Number.isInteger(r.id)||r.id<1||ids.has(r.id)||typeof r.is_active!=='boolean')return report('inspection_unavailable');
  ids.add(r.id);
 }
 const rows=inventory.filter(r=>r.label===label),active=rows.filter(r=>r.is_active);
 const details={candidate_count:rows.length,active_candidates:active.length};
 if(!binding)return report(active.length?'unbound_active_key':'no_open_binding',details);
 if(binding.actor!==actor||binding.installation!==installation||!['reserved','recorded','uncertain'].includes(binding.state))return report('binding_scope_mismatch',details);
 if(binding.key_id===null)return report('unknown_receipt_requires_review',details);
 const row=rows.find(r=>r.id===binding.key_id);
 if(!row||row.expiry_unknown!==false||row.expires_at!==binding.expires_at)return report('key_metadata_mismatch',details);
 if(active.some(r=>r.id!==row.id))return report('unexpected_active_candidate',details);
 return report(row.is_active?'known_key_requires_disable':'known_inactive_key_requires_review',details);
}
export function createInterruptedOperationInspector({directory,readOwner,readBinding,readInventory,verifyInstallation}){
 return async installation=>{
  try{
   if(catalogOperationIdle(directory))return report('no_operation_hold');
   if(typeof installation!=='string'||!uuid.test(installation))return report('inspection_unavailable');
   const actor=await readOwner();
   if(typeof actor!=='string'||!uuid.test(actor)||await verifyInstallation(installation)!==true)return report('inspection_unavailable');
   const b=await readBinding(actor),inventory=await readInventory(installation);
   if(catalogOperationIdle(directory)||await readOwner()!==actor||JSON.stringify(await readBinding(actor))!==JSON.stringify(b)||await verifyInstallation(installation)!==true)return report('inspection_unavailable');
   return classifyInterruptedOperation({locked:true,actor,installation,binding:b,inventory});
  }catch{return report('inspection_unavailable');}
 };
}
