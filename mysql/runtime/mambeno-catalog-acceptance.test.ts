import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyPersonalCatalogAcceptance} from './mambeno-catalog-acceptance.ts';
import {FIXTURES} from './provider-fixtures.ts';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),now=()=>Date.parse('2026-12-13T10:00:00.000Z');
const grant={actor,installation:id(2),operation:id(3),revision:2,expires_at:'2026-12-20T10:00:00.000Z',credential:'ak_'+'a'.repeat(64),scope:'catalog_read' as const};
const dto=()=>({...structuredClone(FIXTURES[0]),sourceUrl:'https://mambeno.dk/synthetic-test-only/',categories:[{id:1,name:'Test',icon:'cookie'}]});
const response=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
const resolver=async()=>grant;
type Opt={empty?:boolean;noCategories?:boolean;noSteps?:boolean;stale?:boolean;anonOpen?:boolean;adminOpen?:boolean;changed?:boolean;wrongDetail?:boolean};
function mock(opts:Opt={}):typeof fetch{
 let health=0;
 return async (url,o)=>{
  const u=new URL(String(url));assert.equal(u.origin,'http://127.0.0.1:5105');assert.equal(o?.method,'GET');assert.equal(o?.redirect,'error');
  const key=(o?.headers as Record<string,string>)['x-api-key'];
  if(u.pathname==='/health'){assert.equal(key,undefined);health++;return response({status:'Healthy',dataLastUpdatedUtc:opts.stale?'2026-12-01T10:00:00Z':opts.changed&&health>1?'2026-12-13T09:30:00Z':'2026-12-13T09:00:00Z'});}
  if(u.pathname==='/Keys/GetAll'){assert.equal(key,grant.credential);return response({},opts.adminOpen?200:403);}
  if(!key)return response({},opts.anonOpen?200:401);
  assert.equal(key,grant.credential);
  if(u.pathname==='/api/v1/categories')return response(opts.noCategories?[]:[{id:1,name:'Test',icon:'cookie',recipeCount:1,parentId:null}]);
  if(u.pathname==='/api/v1/recipes')return response({items:opts.empty?[]:[dto()],totalCount:opts.empty?0:1,page:1,pageSize:1,totalPages:opts.empty?0:1});
  if(u.pathname==='/api/v1/recipes/1')return response({...dto(),id:opts.wrongDetail?2:1,steps:opts.noSteps?[]:dto().steps});
  assert.fail('unexpected request');
 };
}
test('acceptance returns counts only after protected fresh nonempty list, categories and matching detail',async()=>{
 const r=await verifyPersonalCatalogAcceptance(actor,resolver,mock(),now);
 assert.equal(r.status,'local_catalog_verified');assert.equal(r.recipe_count,1);assert.equal(r.category_count,1);
 assert.equal(r.authenticated_browser_acceptance,false);assert.equal(r.provider_live_verified,false);
 assert.equal(JSON.stringify(r).includes(grant.credential),false);assert.equal(JSON.stringify(r).includes(dto().title),false);
});
test('empty catalogs and missing categories or details never pass acceptance',async()=>{
 for(const [options,error] of [[{empty:true},'catalog_empty'],[{noCategories:true},'category_catalog_empty'],[{noSteps:true},'recipe_detail_incomplete'],[{wrongDetail:true},'catalog_acceptance_unavailable']] as const)
  await assert.rejects(verifyPersonalCatalogAcceptance(actor,resolver,mock(options),now),{message:error});
});
test('stale or changed sync status cannot pass acceptance',async()=>{
 await assert.rejects(verifyPersonalCatalogAcceptance(actor,resolver,mock({stale:true}),now),/catalog_sync_not_current/);
 await assert.rejects(verifyPersonalCatalogAcceptance(actor,resolver,mock({changed:true}),now),/catalog_changed_during_check/);
});
test('anonymous or admin access failure, absent grant or changed grant fail closed',async()=>{
 for(const options of [{anonOpen:true},{adminOpen:true}])await assert.rejects(verifyPersonalCatalogAcceptance(actor,resolver,mock(options),now),/catalog_access_boundary_failed/);
 await assert.rejects(verifyPersonalCatalogAcceptance(actor,async()=>null,async()=>assert.fail('unexpected transport'),now),/catalog_denied/);
 let n=0;await assert.rejects(verifyPersonalCatalogAcceptance(actor,async()=>++n===1?grant:{...grant,revision:3},mock(),now),/catalog_denied/);
});
