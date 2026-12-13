import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createKeyLifecycleCoordinator} from './provider-key-lifecycle.mjs';
import {openKeyBindings} from './provider-key-binding.mjs';
import {createKeychainVaultAccess} from './provider-wrapping-key.mjs';
import {personalKeyLabel} from './provider-key-inventory.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=uid(1),installation=uid(2),operation=uid(3),expiry='2026-12-20T10:00:00.000Z';
const now=()=>Date.parse('2026-12-13T10:00:00.000Z'),credential='ak_'+'a'.repeat(64);
const review={state:'approved',membership_review:'manually_approved',revision:2,valid_until:'2026-12-22T10:00:00.000Z'};
function setup(t){
 const directory=mkdtempSync(join(tmpdir(),'vk-key-coordinator-'));
 let register=openKeyBindings(directory,{initialize:true,now}),current={...review},permitted=true,created=0,disabled=0;
 const inventory=[],vault=createKeychainVaultAccess(async()=>Buffer.from('ab'.repeat(32)+'\n'));
 const issuer={
  async create(b){
   assert.equal(register.status(actor).state,'reserved');created++;
   const row={id:created,label:personalKeyLabel(actor),is_active:true,expires_at:expiry,expiry_unknown:false};inventory.push(row);
   return {receipt:{installation,key_id:row.id,expires_at:expiry},credential};
  },
  async disable(b){
   assert.equal(register.status(actor).state,'uncertain');disabled++;
   inventory.find(k=>k.id===b.key_id).is_active=false;return {installation,key_id:b.key_id,is_active:false};
  }
 };
 const make=(overrides={})=>createKeyLifecycleCoordinator({register,directory,vault,issuer,readReview:async()=>({...current}),authorize:async()=>permitted,readInventory:async()=>inventory.map(k=>({...k})),now,newOperation:()=>operation,...overrides});
 t.after(()=>{register.close();rmSync(directory,{recursive:true,force:true});});
 return {directory,make,issuer,vault,inventory,register:()=>register,reopen:()=>{register.close();register=openKeyBindings(directory,{now});},review:r=>current={...r},permit:v=>permitted=v,counts:()=>({created,disabled})};
}
test('issue persists reservation and encrypted receipt, reopens and revokes before retirement',async t=>{
 const s=setup(t),result=await s.make().issue(actor,installation,2,expiry);
 assert.deepEqual(result,{format:'vk-key-lifecycle-v1',status:'credential_recorded',api_access_enabled:false,binding_state:'recorded',credential_roundtrip:true,keys_issued:1});
 assert.equal(readFileSync(join(s.directory,'credential-'+operation+'.json'),'utf8').includes(credential),false);
 s.reopen();assert.equal(s.register().status(actor).state,'recorded');
 const retired=await s.make().revoke(actor,installation,operation);
 assert.equal(retired.status,'revocation_recorded');assert.equal(retired.api_access_enabled,false);assert.equal(s.register().status(actor),null);
 assert.deepEqual(s.counts(),{created:1,disabled:1});assert.equal(s.inventory[0].is_active,false);
 assert.deepEqual(s.register().audit(operation).map(x=>x.action),['retire','hold','record_receipt','reserve']);
});
test('authorization, stale review, active duplicate and unavailable vault block before reservation/creation',async t=>{
 const s=setup(t);s.permit(false);
 await assert.rejects(s.make().issue(actor,installation,2,expiry),/operator_authorization_required/);s.permit(true);
 await assert.rejects(s.make().issue(actor,installation,1,expiry),/review_not_current/);
 s.inventory.push({id:9,label:personalKeyLabel(actor),is_active:true,expires_at:null});
 await assert.rejects(s.make().issue(actor,installation,2,expiry),/inventory_reconciliation_required/);s.inventory.pop();
 await assert.rejects(s.make({vault:{...s.vault,check:async()=>{throw Error('wrapping_key_unavailable');}}}).issue(actor,installation,2,expiry),/wrapping_key_unavailable/);
 assert.equal(s.register().status(actor),null);assert.equal(s.counts().created,0);
});
test('lost receipt leaves durable unknown hold and blocks second creation after reopen',async t=>{
 const s=setup(t),issuer={...s.issuer,create:async b=>{await s.issuer.create(b);throw Error('private fixture error');}};
 const r=await s.make({issuer}).issue(actor,installation,2,expiry);
 assert.equal(r.status,'reconciliation_required');assert.equal(r.receipt_known,false);assert.equal(r.binding_held,true);
 s.reopen();assert.equal(s.register().status(actor).key_id,null);
 await assert.rejects(s.make().issue(actor,installation,2,expiry),/binding_already_reserved/);
 await assert.rejects(s.make().revoke(actor,installation,operation),/unresolved_key_identity/);assert.equal(s.counts().created,1);
});
test('changed membership after receipt retains exact key ID in denied hold; explicit revoke possible',async t=>{
 const s=setup(t),issuer={...s.issuer,create:async b=>{const r=await s.issuer.create(b);s.review({...review,state:'revoked',revision:3});return r;}};
 const r=await s.make({issuer}).issue(actor,installation,2,expiry);assert.equal(r.receipt_known,true);assert.equal(r.binding_held,true);
 s.reopen();const b=s.register().status(actor);assert.equal(b.state,'uncertain');assert.equal(b.key_id,1);
 assert.equal((await s.make().revoke(actor,installation,operation)).status,'revocation_recorded');
});
test('actual exclusive vault write failure retains known ID in durable hold',async t=>{
 const s=setup(t);writeFileSync(join(s.directory,'credential-'+operation+'.json'),'partial',{flag:'wx',mode:0o600});
 const r=await s.make().issue(actor,installation,2,expiry);assert.equal(r.status,'reconciliation_required');assert.equal(r.binding_held,true);
 s.reopen();assert.equal(s.register().status(actor).key_id,1);assert.equal(s.register().status(actor).state,'uncertain');
 assert.equal((await s.make().revoke(actor,installation,operation)).status,'revocation_recorded');
});
test('unconfirmed revoke leaves hold across reopen; missing key is not inactive proof',async t=>{
 const s=setup(t);await s.make().issue(actor,installation,2,expiry);
 const r=await s.make({issuer:{...s.issuer,disable:async b=>({installation,key_id:b.key_id,is_active:false})}}).revoke(actor,installation,operation);
 assert.equal(r.status,'reconciliation_required');assert.equal(r.inactive_observation,false);
 s.reopen();assert.equal(s.register().status(actor).state,'uncertain');assert.equal(s.inventory[0].is_active,true);
 assert.equal((await s.make().revoke(actor,installation,operation)).status,'revocation_recorded');
});
test('same-process concurrent operation blocked; repeated issue blocked by persistent reservation',async t=>{
 const s=setup(t);let release,entered;
 const gate=new Promise(r=>release=r),ready=new Promise(r=>entered=r);
 const c=s.make({issuer:{...s.issuer,create:async b=>{entered();await gate;return s.issuer.create(b);}}});
 const p=c.issue(actor,installation,2,expiry);await ready;
 await assert.rejects(c.issue(actor,installation,2,expiry),/operation_in_progress/);
 await assert.rejects(s.make().issue(actor,installation,2,expiry),/binding_already_reserved/);
 release();assert.equal((await p).status,'credential_recorded');assert.equal(s.counts().created,1);
});
test('holdReceipt refuses mismatched installation, expiry and key identity; never records access',t=>{
 const s=setup(t),r=s.register();r.reserve(actor,installation,operation,review,expiry);
 for(const bad of [{installation:uid(9),key_id:1,expires_at:expiry},{installation,key_id:1,expires_at:review.valid_until}])assert.throws(()=>r.holdReceipt(operation,bad),/receipt_requires_reconciliation/);
 assert.equal(r.holdReceipt(operation,{installation,key_id:1,expires_at:expiry}).state,'uncertain');
 assert.throws(()=>r.holdReceipt(operation,{installation,key_id:2,expires_at:expiry}),/receipt_requires_reconciliation/);
 assert.equal(r.status(actor).key_id,1);
});
