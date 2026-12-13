import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {withCatalogOperationLock,catalogOperationIdle} from './provider-catalog-operation-lock.mjs';
import {createPrivateCatalogOperator} from './provider-private-catalog-operator.mjs';
import {openKeyBindings} from './provider-key-binding.mjs';
import {createKeychainVaultAccess} from './provider-wrapping-key.mjs';
import {personalKeyLabel} from './provider-key-inventory.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=uid(1),installation=uid(2),expiry='2026-12-20T10:00:00.000Z',now=()=>Date.parse('2026-12-13T10:00:00.000Z');
const credential='ak_'+'a'.repeat(64),master='m'.repeat(32);
const permit={format:'vk-private-catalog-permit-v1',actor,installation,membership_revision:2,valid_until:expiry,evidence_ref:uid(4),scope:'private_catalog_read'};
const review={state:'approved',membership_review:'manually_approved',revision:2,valid_until:'2026-12-22T10:00:00.000Z'};
const json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{'content-type':'application/json'}});
function setup(t){
 const directory=mkdtempSync(join(tmpdir(),'vk-local-operator-'));t.after(()=>rmSync(directory,{recursive:true,force:true}));
 const openBindings=initialize=>openKeyBindings(directory,{initialize,now});
 openBindings(true).close();
 let p=permit,row=null,writes=0,proof=true;
 const request=async(url,o)=>{
  const path=new URL(url).pathname;
  if(path==='/api/v1/key-status'){
   assert.equal(o.headers['x-api-key'],credential);
   if(!proof||!row?.isActive)return json({},401);
   return json({format:'vk-companion-personal-key-v1',installation,keyId:row.id,name:row.name,operation:row.contactNote.slice('vk-operation-v2:'.length),expiresAt:row.expiresAt,scope:'catalog_read'});
  }
  assert.equal(o.headers['x-api-key'],master);
  if(path==='/Keys/Installation')return json({format:'vk-companion-installation-v1',installation});
  if(path==='/Keys/GetAll')return json(row?[row]:[]);
  if(path==='/Keys/Create'){writes++;row={id:7,...JSON.parse(o.body),isActive:true};return json({...row,key:credential},201);}
  if(path==='/Keys/GetById/7')return json(row);
  if(path==='/Keys/Update/7'){writes++;row={id:7,...JSON.parse(o.body)};return json(row);}
  assert.fail('unexpected request');
 };
 const operator=createPrivateCatalogOperator({directory,readOwner:()=>actor,readPermit:()=>p,readReview:()=>review,openBindings,vault:createKeychainVaultAccess(async()=>Buffer.from('ab'.repeat(32)+'\n')),readMaster:async()=>master,request,withLock:fn=>withCatalogOperationLock(directory,fn),now});
 const binding=()=>{const r=openBindings(false);try{return r.status(actor);}finally{r.close();}};
 return {directory,operator,binding,removePermit:()=>p=null,failProof:()=>proof=false,writes:()=>writes};
}
test('cross-process lock rejects a second operation and remains on uncertain outcome',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'vk-operator-lock-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 assert.equal(catalogOperationIdle(dir),true);
 await withCatalogOperationLock(dir,async()=>{
  assert.equal(catalogOperationIdle(dir),false);
  await assert.rejects(withCatalogOperationLock(dir,async()=>assert.fail('duplicate')),/operator_operation_locked/);
  return {status:'done'};
 });
 assert.equal(catalogOperationIdle(dir),true);
 await withCatalogOperationLock(dir,async()=>({status:'reconciliation_required'}));
 assert.equal(catalogOperationIdle(dir),false);
});
test('local operator preflight, real coordinator with fixture transport, exact proof and revoke after permit removal',async t=>{
 const s=setup(t),p=await s.operator.preflight();
 assert.equal(p.ready_for_operator_issue,true);assert.equal(p.api_access_enabled,false);assert.equal(s.writes(),0);
 const result=await s.operator.issue();assert.equal(result.companion_key_verified,true);assert.equal(result.status,'credential_recorded');assert.equal(s.binding().state,'recorded');assert.equal(catalogOperationIdle(s.directory),true);
 s.removePermit();assert.equal((await s.operator.preflight()).permit_current,false);
 const r=await s.operator.revoke();assert.equal(r.status,'revocation_recorded');assert.equal(s.binding(),null);assert.equal(s.writes(),2);
});
test('missing permit prevents issuing; failed exact proof holds binding and locks subsequent operations',async t=>{
 const s=setup(t);s.failProof();
 const r=await s.operator.issue();assert.equal(r.status,'reconciliation_required');assert.equal(s.binding().state,'uncertain');assert.equal(catalogOperationIdle(s.directory),false);
 await assert.rejects(s.operator.issue(),/operator_operation_locked/);assert.equal(s.writes(),1);
});
test('missing permit preflight fails closed without contacting provider',async t=>{
 const s=setup(t);s.removePermit();assert.equal((await s.operator.preflight()).ready_for_operator_issue,false);
 await assert.rejects(s.operator.issue(),/private_catalog_permit_invalid/);assert.equal(s.writes(),0);assert.equal(existsSync(join(s.directory,'personal-catalog-operation.lock')),true);
});
