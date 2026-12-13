// Session-scoped personal catalog service; deliberately not installed in local-server yet.
// Requires a trusted grant resolver. Local membership approval alone is never a grant.
import {createCompanionCatalogTransport} from './mambeno-catalog-transport.ts';
import {RecipeError} from './recipe-service.ts';
type ResolveSession=(token:string)=>Promise<string|null>;
type ResolveGrant=Parameters<typeof createCompanionCatalogTransport>[0];
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
export function createPersonalCatalogService(resolveSession:ResolveSession,resolveGrant:ResolveGrant,request:typeof fetch,now=Date.now){
 if(typeof resolveSession!=='function'||typeof resolveGrant!=='function'||typeof request!=='function')throw Error('personal_catalog_not_configured');
 return async(actor:string,token:string,selector:string|undefined,params:URLSearchParams)=>{
  if(typeof actor!=='string'||!uuid.test(actor)||typeof token!=='string'||!tokenPattern.test(token))throw new RecipeError(401,'authentication_required');
  async function checkSession(){
   try{if(await resolveSession(token)===actor)return;}catch{}
   throw new RecipeError(401,'authentication_required');
  }
  await checkSession();
  if(selector!==undefined&&([...params.keys()].length!==0||selector!=='categories'&&!/^mambeno:[1-9][0-9]{0,9}$/.test(selector)))throw new RecipeError(400,'invalid_request');
  const transport=createCompanionCatalogTransport(async requested=>{
   if(requested!==actor)return null;
   await checkSession();
   return resolveGrant(actor);
  },request,now);
  let result:unknown;
  try{
   result=selector===undefined?await transport.search(actor,params):selector==='categories'?await transport.categories(actor):await transport.detail(actor,selector);
  }catch(e){
   await checkSession();
   if(e instanceof Error&&e.message==='catalog_query_invalid')throw new RecipeError(400,'invalid_request');
   if(e instanceof Error&&e.message==='catalog_denied')throw new RecipeError(403,'live_provider_not_authorized');
   throw new RecipeError(503,'catalog_unavailable');
  }
  await checkSession();
  return result;
 };
}
