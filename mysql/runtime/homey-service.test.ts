import test from 'node:test';
import assert from 'node:assert/strict';
import {EVENTS,parseConfig,eventInput,createHomeyBridge} from './homey-service.ts';
import type {Pool} from 'mysql2/promise';
const actor='00000000-0000-4000-8000-000000000001',h='00000000-0000-4000-8000-000000000010',other='00000000-0000-4000-8000-000000000011';
const raw={household_id:h,homey_id:'a'.repeat(24),events:Object.fromEntries(EVENTS.map(e=>[e,'vk_'+e+'_'+'b'.repeat(32)]))};
test('fixed configuration and explicit event whitelist',()=>{
 assert.equal(parseConfig(raw).household_id,h);
 assert.throws(()=>parseConfig({...raw,url:'https://evil.test'}),{status:400});
 assert.throws(()=>parseConfig({...raw,events:{...raw.events,dinner_ready:'../other'}}),{status:400});
 for(const v of [{event:'dinner_ready',confirm:false},{event:'oven_on',confirm:true},{event:'dinner_ready',confirm:true,tag:'private'}])assert.throws(()=>eventInput(v),{status:400});
});
test('owner only, configured household only, manual confirmed emission, fixed destination and no retry',async()=>{
 let role='owner',time=10000,calls=0,success=true;
 const db={async execute(){return [[{role}],[]];}} as unknown as Pool;
 const request=async(url:unknown,init?:RequestInit)=>{calls++;assert.equal(url,'https://webhook.homey.app/'+raw.homey_id+'/'+raw.events.dinner_ready);assert.equal(init?.method,'GET');assert.equal(init?.redirect,'error');assert.equal(init?.body,undefined);return new Response('',{status:success?200:502});};
 const bridge=createHomeyBridge(db,parseConfig(raw),request as typeof fetch,()=>time);
 assert.equal((await bridge(actor,h,'status')).enabled,true);
 assert.equal((await bridge(actor,other,'status')).enabled,false);
 assert.equal(calls,0);
 await assert.rejects(bridge(actor,other,'emit',{event:'dinner_ready',confirm:true}),{status:503});
 role='member';await assert.rejects(bridge(actor,h,'emit',{event:'dinner_ready',confirm:true}),{status:403});role='owner';
 await assert.rejects(bridge(actor,h,'emit',{event:'dinner_ready',confirm:false}),{status:400});
 assert.equal((await bridge(actor,h,'emit',{event:'dinner_ready',confirm:true})).accepted,true);
 await assert.rejects(bridge(actor,h,'emit',{event:'dinner_ready',confirm:true}),{status:429});assert.equal(calls,1);
 time+=5000;success=false;await assert.rejects(bridge(actor,h,'emit',{event:'dinner_ready',confirm:true}),{status:502});assert.equal(calls,2);
 const disabled=createHomeyBridge(db,null,request as typeof fetch);
 await assert.rejects(disabled(actor,h,'emit',{event:'dinner_ready',confirm:true}),{status:503});assert.equal(calls,2);
});
