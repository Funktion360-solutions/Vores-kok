// Operator-only acceptance of already authorized local catalog. Never initiates source sync.
import {createCompanionCatalogTransport} from './mambeno-catalog-transport.ts';
const ORIGIN='http://127.0.0.1:5105';
type ResolveGrant=Parameters<typeof createCompanionCatalogTransport>[0];
const fail=(code:string):never=>{throw Error(code);};
const allowedErrors=new Set(['catalog_denied','catalog_empty','category_catalog_empty','recipe_detail_incomplete','catalog_sync_not_current','catalog_access_boundary_failed','catalog_changed_during_check']);
async function health(request:typeof fetch,now:number){
 const r=await request(ORIGIN+'/health',{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000),headers:{accept:'application/json'}});
 if(r.status!==200||!r.headers.get('content-type')?.toLowerCase().includes('application/json')){await r.body?.cancel();fail('catalog_sync_not_current');}
 const reader=r.body?.getReader();if(!reader)return fail('catalog_sync_not_current');
 const chunks:Uint8Array[]=[];let size=0;let h;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096)fail('catalog_sync_not_current');chunks.push(value);}h=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 const stamp=h?.dataLastUpdatedUtc;
 if(h?.status!=='Healthy'||typeof stamp!=='string'||!stamp.endsWith('Z')||!Number.isFinite(Date.parse(stamp))||!Number.isFinite(now)||Date.parse(stamp)>now+60000||Date.parse(stamp)<now-7*86400000)fail('catalog_sync_not_current');
 return stamp as string;
}
export async function verifyPersonalCatalogAcceptance(actor:string,resolveGrant:ResolveGrant,request:typeof fetch=fetch,now=Date.now){
 try{
  // Resolve actual local grant first. Neither standard shared key nor master is an alternative.
  const g=await resolveGrant(actor);if(!g||g.actor!==actor||g.scope!=='catalog_read'||!/^ak_[a-f0-9]{64}$/.test(g.credential))fail('catalog_denied');
  const same=async()=>{const x=await resolveGrant(actor);if(!x||(['actor','installation','operation','revision','expires_at','credential','scope'] as const).some(k=>x[k]!==g[k]))fail('catalog_denied');};
  const get=async(path:string,expected:number,authenticated=false)=>{
   const r=await request(ORIGIN+path,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000),headers:{accept:'application/json',...(authenticated?{'x-api-key':g.credential}:{})}});
   await r.body?.cancel();if(r.status!==expected)fail('catalog_access_boundary_failed');
  };
  await get('/api/v1/recipes?page=1&pageSize=1',401);
  await get('/api/v1/categories',401);
  await get('/Keys/GetAll',403,true);
  await same();
  const firstSync=await health(request,now());
  const transport=createCompanionCatalogTransport(resolveGrant,request,now);
  const page=await transport.search(actor,new URLSearchParams('page_size=1'));
  if(page.total_count<1||page.items.length!==1)fail('catalog_empty');
  const categories=await transport.categories(actor);
  if(categories.length<1)fail('category_catalog_empty');
  const recipe=await transport.detail(actor,page.items[0].key);
  if(!recipe.ingredients.length||!recipe.steps.length)fail('recipe_detail_incomplete');
  const after=await health(request,now());
  if(firstSync!==after)fail('catalog_changed_during_check');
  await same();
  return {format:'vk-personal-catalog-acceptance-v1',status:'local_catalog_verified',recipe_count:page.total_count,category_count:categories.length,recipe_detail_verified:true,sync_current:true,anonymous_denied:true,administration_denied:true,provider_live_verified:false,authenticated_browser_acceptance:false,source_rights_independently_verified:false};
 }catch(e){const code=e instanceof Error?e.message:'';throw Error(allowedErrors.has(code)?code:'catalog_acceptance_unavailable');}
}
