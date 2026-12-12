// Separate opt-in for browser reviews. No provider grants or key operations.
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const isId=v=>typeof v==='string'&&uuid.test(v);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function createMembershipReview(resolveSession,readOperator,readReviewer,openRegister,error){
 return async(actor,token,method,target,input)=>{
  if(!isId(actor)||typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token)||await resolveSession(token)!==actor)throw error(401,'authentication_required');
  let operator,reviewer;
  try{operator=readOperator();reviewer=readReviewer();}catch{throw error(503,'membership_admin_unavailable');}
  if(operator!==actor)throw error(403,'forbidden');
  if(!isId(target))throw error(400,'invalid_request');
  if(method!=='GET'&&method!=='POST')throw error(405,'method_not_allowed');
  if(method==='POST'){
   if(reviewer!==actor||target===actor)throw error(403,'forbidden');
   const action=input?.action;
   if(!['approve','renew','reject','revoke'].includes(action)||!exact(input,['approve','renew'].includes(action)?['action','revision','valid_until','evidence_ref']:['action','revision'])||!Number.isSafeInteger(input.revision)||input.revision<1)throw error(400,'invalid_review');
   if(['approve','renew'].includes(action)&&(!isId(input.evidence_ref)||typeof input.valid_until!=='string'||input.valid_until.length!==24))throw error(400,'invalid_review');
  }
  let register;
  try{
   register=openRegister();
   if(method==='POST')register.transition(target,input.action,input.revision,['approve','renew'].includes(input.action)?{valid_until:input.valid_until,evidence_ref:input.evidence_ref}:{});
   const state=register.snapshot(target);
   if(state.state==='not_requested')throw error(404,'membership_not_found');
   return {format:'vk-membership-review-v1',state:state.state,revision:state.revision,changed_at:state.changed_at,valid_until:state.valid_until,history:state.history.map(e=>({revision:e.revision,action:e.action,at:e.at})),verification:state.verification??null,can_review:reviewer===actor&&target!==actor,api_access_enabled:false,provider_live_verified:false};
  }catch(e){if(e?.status===404)throw e;if(['stale_revision','invalid_transition'].includes(e?.message))throw error(409,'membership_state_changed');if(['invalid_time','invalid_review_expiry','invalid_review','invalid_id','fresh_evidence_required'].includes(e?.message))throw error(400,'invalid_review');throw error(503,'membership_admin_unavailable');}
  finally{register?.close();}
 };
}
