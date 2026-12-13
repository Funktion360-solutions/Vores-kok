import test from 'node:test';
import assert from 'node:assert/strict';
import {createCompanionKeyIssuer} from './provider-companion-key-issuer.mjs';
import {personalKeyLabel} from './provider-key-inventory.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const now=()=>Date.parse('2026-12-13T10:00:00.000Z'),expiry='2026-12-20T10:00:00.000Z';
const binding={actor:id(1),installation:id(2),operation:id(3),membership_revision:2,expires_at:expiry,state:'reserved',key_id:null};
const held={...binding,state:'uncertain',key_id:7};
const master='M'.repeat(32),credential='ak_'+'a'.repeat(64);
const row=(extra={})=>({id:7,name:personalKeyLabel(binding.actor),contactName:null,contactNote:'vk-operation-v2:'+binding.operation,expiresAt:expiry,isActive:true,...extra});
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
const adapter=(request,extra={})=>createCompanionKeyIssuer({readMaster:async()=>master,verifyInstallation:async x=>x===binding.installation,authorizeOperation:async()=>true,request,now,...extra});
const unconfirmed={message:'companion_key_operation_unconfirmed'};
test('create checks inventory and trusted authorization, sends exact bounded request once, validates receipt',async()=>{
 const paths=[],checks=[];
 const a=adapter(async(url,opts)=>{
  assert.equal(new URL(url).origin,'http://127.0.0.1:5105');assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');assert.equal(opts.headers['x-api-key'],master);
  const path=new URL(url).pathname;paths.push(path);
  if(path==='/Keys/GetAll'){assert.equal(opts.method,'GET');return json([]);}
  assert.equal(path,'/Keys/Create');assert.equal(opts.method,'POST');
  assert.deepEqual(JSON.parse(opts.body),{name:personalKeyLabel(binding.actor),contactName:null,contactNote:'vk-operation-v2:'+binding.operation,expiresAt:expiry});
  return json(row({key:credential}),201);
 },{authorizeOperation:async(b,a)=>{checks.push([b.operation,a]);return true;}});
 assert.deepEqual(await a.create(binding),{receipt:{installation:binding.installation,key_id:7,expires_at:expiry},credential});
 assert.deepEqual(paths,['/Keys/GetAll','/Keys/Create']);assert.deepEqual(checks,[[binding.operation,'issue'],[binding.operation,'issue']]);
});
test('unverified installation, unauthorized operation, malformed or expired reservation never sends request',async()=>{
 const no=async()=>assert.fail('unexpected request');
 for(const extra of [{verifyInstallation:async()=>false},{authorizeOperation:async()=>false},{readMaster:async()=>null}])await assert.rejects(adapter(no,extra).create(binding),unconfirmed);
 for(const b of [{...binding,state:'recorded'},{...binding,expires_at:new Date(now()).toISOString()},{...binding,key_id:7}])await assert.rejects(adapter(no).create(b),unconfirmed);
});
test('existing candidate, including expired-active candidate, blocks create',async()=>{
 for(const r of [row(),row({expiresAt:'2026-12-01T10:00:00Z'}),row({expiresAt:'2026-12-20T10:00:00'})]){
  let count=0;await assert.rejects(adapter(async(url)=>{count++;assert.match(url,/GetAll$/);return json([r]);}).create(binding),unconfirmed);assert.equal(count,1);
 }
});
test('lost or invalid creation receipt is sanitized and never retried',async()=>{
 for(const bad of [row({key:'bad'}),row({key:credential,contactNote:'wrong'}),row({key:credential,expiresAt:'2026-12-20T10:00:00'}),row({key:credential,isActive:false}),null]){
  let writes=0;await assert.rejects(adapter(async(url)=>{if(url.endsWith('/GetAll'))return json([]);writes++;return json(bad,201);}).create(binding),unconfirmed);assert.equal(writes,1);
 }
 let writes=0;await assert.rejects(adapter(async(url)=>{if(url.endsWith('/GetAll'))return json([]);writes++;throw Error('private fixture error');}).create(binding),unconfirmed);assert.equal(writes,1);
});
test('disable requires held exact key and operation, preserves fields, verifies inactive observation',async()=>{
 const calls=[];let active=true;
 const a=adapter(async(url,opts)=>{
  const path=new URL(url).pathname;calls.push([path,opts.method]);
  if(opts.method==='PUT'){assert.deepEqual(JSON.parse(opts.body),{name:personalKeyLabel(binding.actor),contactName:null,contactNote:'vk-operation-v2:'+binding.operation,expiresAt:expiry,isActive:false});active=false;}
  return json(row({isActive:active}));
 });
 assert.deepEqual(await a.disable(held),{installation:binding.installation,key_id:7,is_active:false});
 assert.deepEqual(calls,[['/Keys/GetById/7','GET'],['/Keys/Update/7','PUT'],['/Keys/GetById/7','GET']]);
});
test('foreign metadata, ambiguous expiry, missing key and failed inactive read never report revocation',async()=>{
 for(const bad of [row({contactNote:'different operation'}),row({id:8}),row({expiresAt:'2026-12-20T10:00:00'}),null]){
  let calls=0;await assert.rejects(adapter(async()=>{calls++;return json(bad,bad?200:404);}).disable(held),unconfirmed);assert.equal(calls,1);
 }
 let calls=0;await assert.rejects(adapter(async()=>{calls++;return json(row({isActive:calls!==2}));}).disable(held),unconfirmed);assert.equal(calls,3);
 await assert.rejects(adapter(async()=>assert.fail('unexpected request')).disable({...held,state:'recorded'}),unconfirmed);
});
test('already inactive exact key is verified read-only without deletion or rollover',async()=>{
 const methods=[];const result=await adapter(async(url,opts)=>{methods.push(opts.method);assert.match(url,/GetById\/7$/);return json(row({isActive:false}));}).disable(held);
 assert.equal(result.is_active,false);assert.deepEqual(methods,['GET','GET']);
});
