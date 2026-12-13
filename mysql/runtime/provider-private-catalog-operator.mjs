// Explicit local operator functions, never a browser endpoint. No implicit content sync.
import {planPersonalKey} from './provider-key-policy.mjs';
import {createKeyLifecycleCoordinator} from './provider-key-lifecycle.mjs';
import {createCompanionKeyIssuer} from './provider-companion-key-issuer.mjs';
import {verifyCompanionInstallation,verifyCompanionPersonalKey} from './provider-companion-key-status.mjs';
import {fetchKeyInventory} from './provider-key-inventory.mjs';
import {validatePrivateCatalogPermit} from './provider-private-catalog-access.mjs';
const fail=code=>{throw Error(code);};
const same=(a,b)=>a&&b&&['actor','installation','membership_revision','valid_until','evidence_ref','scope'].every(k=>a[k]===b[k]);
// Permit and explicit operator confirmation are independent of membership status.
// Dependencies are local trusted adapters; this is not upstream authorization verification.
export function createPrivateCatalogOperator({directory,readOwner,readPermit,readReview,openBindings,vault,readMaster,request,withLock,now=Date.now}){
 if([readOwner,readPermit,readReview,openBindings,readMaster,request,withLock].some(x=>typeof x!=='function')||!vault)fail('operator_not_configured');
 async function owner(){const actor=await readOwner();if(typeof actor!=='string'||!actor)fail('operator_required');return actor;}
 async function permit(actor){
  const p=validatePrivateCatalogPermit(await readPermit(),now());
  const plan=planPersonalKey(await readReview(actor),now());
  if(p.actor!==actor||p.membership_revision!==plan.membership_revision||p.valid_until>plan.latest_key_expiry)fail('private_catalog_permit_invalid');
  return p;
 }
 async function verify(installation){return verifyCompanionInstallation(await readMaster(),installation,request);}
 async function inventory(installation){
  const master=await readMaster();
  if(!await verifyCompanionInstallation(master,installation,request))fail('companion_installation_unverified');
  return fetchKeyInventory(master,request);
 }
 return Object.freeze({
  async preflight(){
   const report={format:'vk-private-catalog-preflight-v1',owner_configured:false,permit_current:false,wrapping_key_format_valid:false,installation_verified:false,binding_state:'unknown',ready_for_operator_issue:false,api_access_enabled:false,provider_live_verified:false};
   let actor,p;
   try{actor=await owner();report.owner_configured=true;p=await permit(actor);report.permit_current=true;}catch{return report;}
   try{const check=await vault.check();report.wrapping_key_format_valid=check.status==='format_valid';report.installation_verified=await verify(p.installation);
    let r;try{r=openBindings(false);report.binding_state=r.status(actor)?.state??'not_bound';}catch{report.binding_state='register_unavailable';}finally{r?.close();}
    // Missing register is not silently created by a preflight.
    report.ready_for_operator_issue=report.wrapping_key_format_valid&&report.installation_verified&&report.binding_state==='not_bound';
   }catch{}
   return report;
  },
  async issue(){
   return withLock(async()=>{
    const actor=await owner(),p=await permit(actor);
    if(!await verify(p.installation))fail('companion_installation_unverified');
    const register=openBindings(false);
    try{
     const authorize=async(b,action)=>action==='issue'&&await readOwner()===actor&&b.actor===actor&&b.installation===p.installation&&b.membership_revision===p.membership_revision&&b.expires_at===p.valid_until&&same(p,await permit(actor));
     const issuer=createCompanionKeyIssuer({readMaster,verifyInstallation:verify,authorizeOperation:authorize,request,now});
     const coordinator=createKeyLifecycleCoordinator({register,readReview,authorize,issuer,vault,directory,readInventory:inventory,now});
     const result=await coordinator.issue(actor,p.installation,p.membership_revision,p.valid_until);
     if(result.status!=='credential_recorded')return result;
     const b=register.status(actor);
     try{
      const credential=await vault.read(directory,b,{now});
      if(!await verifyCompanionPersonalKey(credential,b,request,now)||!await authorize(b,'issue'))fail('key_proof_failed');
     }catch{
      register.hold(b.operation);
      return {format:'vk-key-lifecycle-v1',status:'reconciliation_required',binding_held:true,receipt_known:true,api_access_enabled:false};
     }
     return {...result,companion_key_verified:true};
    }finally{register.close();}
   });
  },
  async revoke(){
   return withLock(async()=>{
    const actor=await owner(),register=openBindings(false);
    try{
     const b=register.status(actor);
     if(!b||b.actor!==actor||!await verify(b.installation))fail('binding_scope_mismatch');
     // Revocation is allowed even after the private permit or membership expires.
     const authorize=async(ctx,action)=>action==='revoke'&&await readOwner()===actor&&ctx.actor===actor&&ctx.installation===b.installation&&ctx.operation===b.operation&&ctx.key_id===b.key_id;
     const issuer=createCompanionKeyIssuer({readMaster,verifyInstallation:verify,authorizeOperation:authorize,request,now});
     const coordinator=createKeyLifecycleCoordinator({register,readReview,authorize,issuer,vault,directory,readInventory:inventory,now});
     return await coordinator.revoke(actor,b.installation,b.operation);
    }finally{register.close();}
   });
  }
 });
}
