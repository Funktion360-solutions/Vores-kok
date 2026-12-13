// Server-side companion catalog transport. Not wired to HTTP or an active credential resolver.
// No external URLs, upstream sync, persistence, import, master/admin endpoints or shared-key fallback.
import {normalizeProviderRecipe} from './common-recipe.ts';
const ORIGIN='http://127.0.0.1:5105';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const keyPattern=/^ak_[a-f0-9]{64}$/;
type Grant={actor:string;installation:string;operation:string;revision:number;expires_at:string;credential:string;scope:'catalog_read'};
type ResolveGrant=(actor:string)=>Promise<Grant|null>;
const fail=(code:string):never=>{throw Error(code);};
function record(x:unknown):Record<string,unknown>{if(!x||typeof x!=='object'||Array.isArray(x))return fail('catalog_contract_invalid');return x as Record<string,unknown>;}
function integer(x:unknown,min:number,max:number):number{if(typeof x!=='number'||!Number.isInteger(x)||x<min||x>max)return fail('catalog_contract_invalid');return x;}
function label(x:unknown,max:number):string{if(typeof x!=='string'||!x.trim()||x.length>max||/[\u0000-\u001f\u007f]/.test(x))return fail('catalog_contract_invalid');return x;}
function filters(params:URLSearchParams){
 const keys=['q','ingredient','category','max_minutes','sort','page','page_size'];
 for(const key of params.keys())if(!keys.includes(key)||params.getAll(key).length!==1)fail('catalog_query_invalid');
 const str=(name:string)=>{const v=(params.get(name)??'').trim();if(v.length>100||/[\u0000-\u001f\u007f]/.test(v))fail('catalog_query_invalid');return v;};
 const int=(name:string,min:number,max:number,fallback:number)=>{const v=params.get(name);if(v===null)return fallback;if(!/^\d{1,10}$/.test(v)||Number(v)<min||Number(v)>max)fail('catalog_query_invalid');return Number(v);};
 const sort=params.get('sort')??'title',sorts={title:'Title',time:'TotalTime',recent:'LastModified'};
 if(!Object.hasOwn(sorts,sort))fail('catalog_query_invalid');
 const page=int('page',1,1000,1),size=int('page_size',1,24,12),q=str('q'),ingredient=str('ingredient');
 const category=int('category',1,2147483647,0),minutes=int('max_minutes',1,40320,0);
 const query=new URLSearchParams({page:String(page),pageSize:String(size),sort:sorts[sort as keyof typeof sorts]});
 if(q)query.set('search',q);if(ingredient)query.set('ingredient',ingredient);
 if(category)query.set('categoryId',String(category));if(minutes)query.set('maxTotalMinutes',String(minutes));
 return {query,page,size};
}
async function boundedJson(r:Response){
 if(r.status!==200||!r.headers.get('content-type')?.toLowerCase().includes('application/json')){await r.body?.cancel();fail('catalog_unavailable');}
 const reader=r.body?.getReader();if(!reader)return fail('catalog_unavailable');
 const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2*1024*1024)fail('catalog_contract_invalid');chunks.push(value);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
function sameGrant(a:Grant,b:Grant){return a.actor===b.actor&&a.installation===b.installation&&a.operation===b.operation&&a.revision===b.revision&&a.expires_at===b.expires_at&&a.scope===b.scope&&a.credential===b.credential;}
// resolveGrant MUST be trusted server-side code checking rights, identity, current entitlement, binding,
// companion enforcement and credential storage. No such production resolver exists yet.
// An input supplied by a browser, a local review alone, or key shape alone is not authorization.
export function createCompanionCatalogTransport(resolveGrant:ResolveGrant,request:typeof fetch,now=Date.now){
 if(typeof resolveGrant!=='function'||typeof request!=='function')fail('catalog_not_configured');
 async function grant(actor:string):Promise<Grant>{
  if(typeof actor!=='string'||!uuid.test(actor))return fail('catalog_denied');
  let g:Grant|null;try{g=await resolveGrant(actor);}catch{return fail('catalog_denied');}
  const expires=Date.parse(g?.expires_at??''),time=now();
  if(!g||g.actor!==actor||!uuid.test(g.installation)||!uuid.test(g.operation)||g.scope!=='catalog_read'||!Number.isSafeInteger(g.revision)||g.revision<1||!Number.isFinite(time)||!Number.isFinite(expires)||new Date(expires).toISOString()!==g.expires_at||expires<=time||expires-time>30*86400000||typeof g.credential!=='string'||!keyPattern.test(g.credential))return fail('catalog_denied');
  // Copy primitives so a mutable resolver result cannot silently change the original grant.
  return {...g};
 }
 async function get<T>(actor:string,path:string,project:(raw:unknown)=>T):Promise<T>{
  const before=await grant(actor);let result:T;
  try{
   const response=await request(ORIGIN+path,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000),headers:{accept:'application/json','x-api-key':before.credential}});
   result=project(await boundedJson(response));
  }catch{return fail('catalog_unavailable');}
  const after=await grant(actor);if(!sameGrant(before,after))return fail('catalog_denied');
  return result;
 }
 return Object.freeze({
  async search(actor:string,params:URLSearchParams){
   const f=filters(params);
   return get(actor,'/api/v1/recipes?'+f.query,(raw)=>{
    const r=record(raw),total=integer(r.totalCount,0,2147483647);
    if(r.page!==f.page||r.pageSize!==f.size||r.totalPages!==Math.ceil(total/f.size)||!Array.isArray(r.items)||r.items.length!==Math.min(f.size,Math.max(0,total-(f.page-1)*f.size)))fail('catalog_contract_invalid');
    const items=r.items.map(v=>normalizeProviderRecipe(v,'mambeno'));
    if(new Set(items.map(v=>v.key)).size!==items.length)fail('catalog_contract_invalid');
    return {format:'vk-companion-catalog-page-v1',source:'mambeno',page:f.page,page_size:f.size,total_count:total,total_pages:r.totalPages,items:items.map(v=>({key:v.key,title:v.title,description:v.description,servings:v.servings,timing:v.timing,primary_category:v.primary_category,categories:v.categories,source_url:v.source_url,access:v.access}))};
   });
  },
  async detail(actor:string,key:string){
   if(typeof key!=='string'||!/^mambeno:[1-9]\d{0,9}$/.test(key)||Number(key.slice(8))>2147483647)fail('catalog_query_invalid');
   return get(actor,'/api/v1/recipes/'+key.slice(8),(raw)=>{const recipe=normalizeProviderRecipe(raw,'mambeno');if(recipe.key!==key)fail('catalog_contract_invalid');return recipe;});
  },
  async categories(actor:string){
   return get(actor,'/api/v1/categories',(raw)=>{
    if(!Array.isArray(raw)||raw.length>5000)return fail('catalog_contract_invalid');
    const rows=raw.map(v=>{const r=record(v);return {id:integer(r.id,1,2147483647),name:label(r.name,100),icon:label(r.icon,100),recipe_count:integer(r.recipeCount,0,2147483647),parent_id:r.parentId===null?null:integer(r.parentId,1,2147483647)};});
    if(new Set(rows.map(v=>v.id)).size!==rows.length)fail('catalog_contract_invalid');
    return rows;
   });
  }
 });
}
