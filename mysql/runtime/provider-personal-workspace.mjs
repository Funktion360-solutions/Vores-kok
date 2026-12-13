// Current session and personal catalog grant are checked on each request.
import {validatePersonalWorkspace} from './ui/personal-catalog-state.js';
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const actorPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export function createPersonalWorkspaceService(resolveSession,resolveGrant,openRegister,error,now=Date.now){
 if([resolveSession,resolveGrant,openRegister,error,now].some(x=>typeof x!=='function'))throw Error('workspace_not_configured');
 return async(actor,token,method,input)=>{
  if(typeof actor!=='string'||!actorPattern.test(actor)||typeof token!=='string'||!tokenPattern.test(token))throw error(401,'authentication_required');
  async function session(){let actual;try{actual=await resolveSession(token);}catch{}if(actual!==actor)throw error(401,'authentication_required');}
  await session();
  let grant;try{grant=await resolveGrant(actor);}catch{}
  if(!grant||grant.actor!==actor||grant.scope!=='catalog_read'||!Number.isFinite(Date.parse(grant.expires_at))||Date.parse(grant.expires_at)<=now())throw error(403,'catalog_denied');
  await session();
  let data;
  if(method==='PUT'){
   try{
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).sort().join(',')!=='expected_version,workspace'||!Number.isSafeInteger(input.expected_version)||input.expected_version<0||input.expected_version>=Number.MAX_SAFE_INTEGER)throw Error();
    data=validatePersonalWorkspace(input.workspace);
   }catch{throw error(400,'invalid_workspace');}
  }else if(method!=='GET')throw error(405,'method_not_allowed');
  let result,db;
  try{
   db=openRegister();const status=db.status(actor);
   if(status.state!=='approved'||status.revision!==grant.revision||Date.parse(grant.expires_at)<=now())throw Error('workspace_denied');
   result=method==='GET'?db.workspace(actor):db.saveWorkspace(actor,input.expected_version,data);
  }catch(e){
   if(e?.message==='workspace_denied')throw error(403,'catalog_denied');
   if(e?.message==='workspace_conflict')throw error(409,'workspace_conflict');
   throw error(503,'workspace_unavailable');
  }finally{db?.close();}
  await session();
  return result;
 };
}
