import test from 'node:test';
import assert from 'node:assert/strict';
import {createPersonalCatalogService} from './mambeno-personal-catalog.ts';
import {FIXTURES} from './provider-fixtures.ts';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),token='S'.repeat(43),now=()=>Date.parse('2026-12-13T10:00:00.000Z');
const grant={actor,installation:id(2),operation:id(3),revision:2,expires_at:'2026-12-20T10:00:00.000Z',credential:'ak_'+'a'.repeat(64),scope:'catalog_read' as const};
const dto=()=>({...structuredClone(FIXTURES[0]),sourceUrl:'https://mambeno.dk/synthetic-test-only/',categories:[{id:1,name:'Test',icon:'cookie'}]});
const response=(x:unknown)=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
const session=async(t:string)=>t===token?actor:null;
const noRequest:typeof fetch=async()=>{assert.fail('unexpected transport');};
const noGrant=async()=>{assert.fail('unexpected grant lookup');return null;};
test('personal catalog forwards only verified session actor; returns normalized recipe, never credential',async()=>{
 const lookups:string[]=[];
 const service=createPersonalCatalogService(session,async a=>{lookups.push(a);return grant;},async(url,opts)=>{
  assert.equal(String(url),'http://127.0.0.1:5105/api/v1/recipes/1');
  assert.equal((opts?.headers as Record<string,string>)['x-api-key'],grant.credential);
  return response(dto());
 },now);
 const result=await service(actor,token,'mambeno:1',new URLSearchParams());
 assert.deepEqual(lookups,[actor,actor]);assert.equal((result as {key:string}).key,'mambeno:1');
 assert.equal(JSON.stringify(result).includes(grant.credential),false);
});
test('invalid, foreign and expired session denied before grant or transport',async()=>{
 const service=createPersonalCatalogService(session,noGrant,noRequest,now);
 for(const [a,t] of [[id(9),token],[actor,'bad'],[actor,'X'.repeat(43)]])await assert.rejects(service(a,t,'mambeno:1',new URLSearchParams()),{status:401});
});
test('missing grant or foreign personal credential denies catalog before transport',async()=>{
 for(const g of [null,{...grant,actor:id(9)}]){
  const service=createPersonalCatalogService(session,async()=>g,noRequest,now);
  await assert.rejects(service(actor,token,'mambeno:1',new URLSearchParams()),{status:403});
 }
});
test('session revoked during fetch discards content and denies response',async()=>{
 let active=true;
 const service=createPersonalCatalogService(async()=>active?actor:null,async()=>grant,async()=>{active=false;return response(dto());},now);
 await assert.rejects(service(actor,token,'mambeno:1',new URLSearchParams()),{status:401});
});
test('forged selectors, query injection and transport errors mapped to safe errors',async()=>{
 const service=createPersonalCatalogService(session,noGrant,noRequest,now);
 for(const [s,q] of [['fixture:1',''],['mambeno:1','actor=forged'],['categories','key=forged'],[undefined,'actor=forged']] as const)await assert.rejects(service(actor,token,s,new URLSearchParams(q)),{status:400});
 const failed=createPersonalCatalogService(session,async()=>grant,async()=>{throw Error('private fixture error');},now);
 await assert.rejects(failed(actor,token,'mambeno:1',new URLSearchParams()),{status:503,message:'catalog_unavailable'});
});
