import test from 'node:test';
import assert from 'node:assert/strict';
import {createCompanionCatalogTransport} from './mambeno-catalog-transport.ts';
import {FIXTURES} from './provider-fixtures.ts';
const uid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=uid(1),now=()=>Date.parse('2026-12-13T10:00:00.000Z');
const grant={actor,installation:uid(2),operation:uid(3),revision:2,expires_at:'2026-12-20T10:00:00.000Z',credential:'ak_'+'a'.repeat(64),scope:'catalog_read' as const};
const dto=()=>({...structuredClone(FIXTURES[0]),sourceUrl:'https://mambeno.dk/synthetic-test-only/',categories:[{id:1,name:'Test',icon:'cookie'}]});
const response=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
const page=(items:unknown[]=[dto()])=>({items,totalCount:1,page:1,pageSize:12,totalPages:1});
const resolver=async()=>({...grant});
function client(reply:unknown){return createCompanionCatalogTransport(resolver,async()=>response(reply),now);}
test('search maps fixed loopback GET and returns summaries only; detail and categories use same grant boundary',async()=>{
 const paths:string[]=[];
 const c=createCompanionCatalogTransport(resolver,async(url,opts)=>{
  const u=new URL(String(url));paths.push(u.pathname);assert.equal(u.origin,'http://127.0.0.1:5105');assert.equal(opts?.method,'GET');assert.equal(opts?.redirect,'error');assert.equal(opts?.credentials,'omit');assert.equal((opts?.headers as Record<string,string>)['x-api-key'],grant.credential);
  if(u.pathname==='/api/v1/recipes'){assert.equal(u.searchParams.get('search'),'citron');assert.equal(u.searchParams.get('categoryId'),'1');assert.equal(u.searchParams.get('sort'),'TotalTime');return response(page());}
  if(u.pathname==='/api/v1/categories')return response([{id:1,name:'Test',icon:'cookie',recipeCount:1,parentId:null}]);
  return response(dto());
 },now);
 const r=await c.search(actor,new URLSearchParams('q=citron&category=1&sort=time'));
 assert.equal(r.items[0].key,'mambeno:1');assert.equal(r.items[0].access,'rights_required');assert.equal(Object.hasOwn(r.items[0],'ingredients'),false);
 assert.equal((await c.detail(actor,'mambeno:1')).ingredients[0].quantity,'400.0000');
 assert.equal((await c.categories(actor))[0].recipe_count,1);
 assert.deepEqual(paths,['/api/v1/recipes','/api/v1/recipes/1','/api/v1/categories']);
});
test('missing, foreign, expired, malformed or wrong-scope grant fails before any transport',async()=>{
 for(const g of [null,{...grant,actor:uid(9)},{...grant,expires_at:new Date(now()).toISOString()},{...grant,credential:'master-example'},{...grant,scope:'admin'},{...grant,revision:0}]){
  const c=createCompanionCatalogTransport(async()=>g as typeof grant|null,async()=>{assert.fail('unexpected transport');},now);
  await assert.rejects(c.detail(actor,'mambeno:1'),/catalog_denied/);
 }
});
test('fresh authorization required after response; revoked or changed binding discards result',async()=>{
 for(const changed of [null,{...grant,revision:3},{...grant,credential:'ak_'+'b'.repeat(64)}]){
  let count=0;const c=createCompanionCatalogTransport(async()=>++count===1?grant:changed,async()=>response(dto()),now);
  await assert.rejects(c.detail(actor,'mambeno:1'),/catalog_denied/);assert.equal(count,2);
 }
});
test('invalid selectors and arbitrary paths are rejected before resolver or transport',async()=>{
 const c=createCompanionCatalogTransport(async()=>{assert.fail('unexpected resolver');},async()=>{assert.fail('unexpected transport');},now);
 for(const q of ['url=https://example.invalid','q=a&q=b','page_size=200','category=0','sort=bad'])await assert.rejects(c.search(actor,new URLSearchParams(q)),/catalog_query_invalid/);
 for(const k of ['fixture:1','mambeno:0','mambeno:2147483648','mambeno:../Keys/GetAll'])await assert.rejects(c.detail(actor,k),/catalog_query_invalid/);
});
test('bad status, pagination, response identity and schema fail closed without leaking response',async()=>{
 for(const r of [{...page(),totalPages:2},{...page(),items:[dto(),dto()]},{...page(),items:[{...dto(),sourceUrl:'https://example.invalid/'}]}])await assert.rejects(client(r).search(actor,new URLSearchParams()),/catalog_unavailable/);
 await assert.rejects(client({...dto(),id:2}).detail(actor,'mambeno:1'),/catalog_unavailable/);
 await assert.rejects(createCompanionCatalogTransport(resolver,async()=>response({private:'secret'},403),now).detail(actor,'mambeno:1'),{message:'catalog_unavailable'});
 await assert.rejects(client([{id:1,name:'Test',icon:'cookie',recipeCount:1,parentId:null},{id:1,name:'Test',icon:'cookie',recipeCount:1,parentId:null}]).categories(actor),/catalog_unavailable/);
});
test('bounded payload and transport failure are sanitized',async()=>{
 for(const fn of [async()=>new Response('x'.repeat(2*1024*1024+1),{headers:{'content-type':'application/json'}}),async()=>{throw Error('fixture private error');}]){
  await assert.rejects(createCompanionCatalogTransport(resolver,fn,now).detail(actor,'mambeno:1'),{message:'catalog_unavailable'});
 }
});
