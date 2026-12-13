// Operator-only empty-catalog contract probe. No UI, database writes, external provider or content ingestion.
const origin='http://127.0.0.1:5105';
const maxBytes=64*1024;
type Fetch=typeof fetch;
function record(v:unknown){if(!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid_response');return v as Record<string,unknown>;}
async function discard(r:Response){await r.body?.cancel();}
async function body(r:Response){
 if(!r.headers.get('content-type')?.toLowerCase().includes('application/json')){await discard(r);throw Error('invalid_content_type');}
 const reader=r.body?.getReader();if(!reader)throw Error('missing_body');
 const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maxBytes)throw Error('response_too_large');chunks.push(value);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function probeEmptyMambeno(key:string,request:Fetch=fetch){
 if(typeof key!=='string'||! /^[A-Za-z0-9_-]{32,128}$/.test(key))throw Error('invalid_probe_key');
 const get=(path:string,authenticated=false)=>request(origin+path,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000),headers:{accept:'application/json',...(authenticated?{'x-api-key':key}:{})}});
 const health=await get('/health');
 if(health.status!==503){await discard(health);throw Error('expected_unsynced_health');}
 const h=record(await body(health));
 if(h.status!=='Unhealthy'||h.dataLastUpdatedUtc!==null||typeof h.timestampUtc!=='string'||!Number.isFinite(Date.parse(h.timestampUtc)))throw Error('expected_unsynced_health');
 const anonymous=await get('/api/v1/recipes?page=1&pageSize=1');
 if(anonymous.status!==401){await discard(anonymous);throw Error('authentication_not_enforced');}await discard(anonymous);
 const recipes=await get('/api/v1/recipes?page=1&pageSize=1',true);
 if(recipes.status!==200){await discard(recipes);throw Error('recipe_endpoint_failed');}
 const page=record(await body(recipes));
 if(!Array.isArray(page.items)||page.items.length!==0||page.totalCount!==0||page.page!==1||page.pageSize!==1||page.totalPages!==0)throw Error('catalog_not_empty_or_contract_mismatch');
 const categories=await get('/api/v1/categories',true);
 if(categories.status!==200){await discard(categories);throw Error('category_endpoint_failed');}
 const values=await body(categories);
 if(!Array.isArray(values)||values.length!==0)throw Error('category_catalog_not_empty');
 for(const path of ['/Keys/GetAll','/Log']){
  const denied=await get(path,true);
  if(denied.status!==403){await discard(denied);throw Error('standard_key_has_admin_access');}await discard(denied);
 }
 const absent=await get('/api/v1/recipes/1',true);
 if(absent.status!==404){await discard(absent);throw Error('unexpected_recipe_detail');}await discard(absent);
 return {format:'vk-mambeno-empty-probe-v1',status:'verified',origin,health:'unsynced_expected',authentication:'required',administration:'denied',recipes:0,categories:0,recipe_not_found:true,content_imported:0,live_integration_enabled:false};
}
