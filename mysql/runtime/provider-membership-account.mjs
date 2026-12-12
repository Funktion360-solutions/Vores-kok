// Session-bound self-service only. Operator review remains outside HTTP.
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export function createMembershipAccount(resolveSession,openRegister,error){
 return async(actor,token,method,input)=>{
  if(typeof actor!=='string'||!uuid.test(actor)||typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))throw error(401,'authentication_required');
  if(method!=='GET'&&method!=='POST')throw error(405,'method_not_allowed');
  if(method==='POST'&&(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==2||!Object.hasOwn(input,'revision')||!Object.hasOwn(input,'confirms_paid_membership')||!Number.isSafeInteger(input.revision)||input.revision<0||input.confirms_paid_membership!==true))throw error(400,'invalid_membership_request');
  if(await resolveSession(token)!==actor)throw error(401,'authentication_required');
  let register;
  try{
   register=openRegister();
   const state=method==='GET'?register.status(actor):register.transition(actor,'request',input.revision);
   return {format:'vk-membership-account-v1',state:state.state,revision:state.revision,changed_at:state.changed_at,valid_until:state.valid_until,membership_review:state.membership_review,provider_live_verified:false,api_access_enabled:false};
  }catch(e){if(['stale_revision','invalid_transition'].includes(e?.message))throw error(409,'membership_state_changed');throw error(503,'membership_unavailable');}
  finally{register?.close();}
 };
}
