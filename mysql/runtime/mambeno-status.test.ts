import test from 'node:test';
import assert from 'node:assert/strict';
import type {Pool} from 'mysql2/promise';
import {createMambenoStatus} from './mambeno-status.ts';
const actor='00000000-0000-4000-8000-000000000001',h='00000000-0000-4000-8000-000000000002';
const db=(role:string|null)=>({execute:async (_sql:string,args:string[])=>{assert.deepEqual(args,[actor,h]);return [role?[{role}]:[]];}} as unknown as Pool);
const result={format:'vk-mambeno-empty-probe-v1',status:'verified',origin:'http://127.0.0.1:5105',health:'unsynced_expected',authentication:'required',administration:'denied',recipes:0,categories:0,recipe_not_found:true,content_imported:0,live_integration_enabled:false};
test('only household owner reaches keychain and probe',async()=>{
 for(const role of ['admin','member','viewer',null]){
  const check=createMambenoStatus(db(role),async()=>{assert.fail('keychain must not be called');},async()=>result);
  await assert.rejects(check(actor,h),{status:role?403:404});
 }
});
test('coalesces requests, caches success and suppresses secret-bearing errors',async()=>{
 let time=100000,reads=0,probes=0,fail=false;
 const check=createMambenoStatus(db('owner'),async()=>{reads++;return 'secret-fixture';},async key=>{probes++;assert.equal(key,'secret-fixture');if(fail)throw Error(key);return result;},()=>time);
 const [a,b]=await Promise.all([check(actor,h),check(actor,h)]);assert.deepEqual(a,b);assert.equal(a.state,'verified_empty');assert.equal(a.recipes,0);assert.equal(a.live_integration_enabled,false);
 assert.equal(reads,1);assert.equal(probes,1);await check(actor,h);assert.equal(probes,1);
 time+=30001;fail=true;const bad=await check(actor,h);assert.equal(bad.state,'unavailable_or_blocked');assert.equal(bad.recipes,null);assert.ok(!JSON.stringify(bad).includes('secret-fixture'));assert.equal(probes,2);
});
test('unexpected catalog report is blocked',async()=>{
 const check=createMambenoStatus(db('owner'),async()=> 'test',async()=>({...result,recipes:1}));
 assert.equal((await check(actor,h)).state,'unavailable_or_blocked');
});
