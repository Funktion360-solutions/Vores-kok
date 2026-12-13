import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {classifyInterruptedOperation,createInterruptedOperationInspector} from './provider-catalog-recovery.mjs';
import {personalKeyLabel} from './provider-key-inventory.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),installation=id(2),expiry='2026-12-20T10:00:00.000Z';
const binding={actor,installation,state:'uncertain',key_id:7,expires_at:expiry};
const row={id:7,label:personalKeyLabel(actor),is_active:true,expiry_unknown:false,expires_at:expiry};
const check=(extra={})=>classifyInterruptedOperation({locked:true,actor,installation,binding,inventory:[row],...extra});
test('known active and inactive key states require review without activating, clearing or mutating',()=>{
 for(const [r,status] of [[row,'known_key_requires_disable'],[{...row,is_active:false},'known_inactive_key_requires_review']]){
  const result=check({inventory:[r]});assert.equal(result.status,status);assert.equal(result.api_access_enabled,false);assert.equal(result.keys_changed,0);assert.equal(result.lock_cleared,false);
 }
});
test('unknown receipt, missing binding and missing key never adopt a candidate',()=>{
 assert.equal(check({binding:{...binding,key_id:null}}).status,'unknown_receipt_requires_review');
 assert.equal(check({binding:null}).status,'unbound_active_key');
 assert.equal(check({binding:null,inventory:[]}).status,'no_open_binding');
 assert.equal(check({inventory:[]}).status,'key_metadata_mismatch');
});
test('foreign installation, ambiguous expiry, unexpected active candidate and duplicate IDs denied',()=>{
 assert.equal(check({binding:{...binding,installation:id(9)}}).status,'binding_scope_mismatch');
 assert.equal(check({inventory:[{...row,expiry_unknown:true}]}).status,'key_metadata_mismatch');
 assert.equal(check({inventory:[row,{...row,id:8}]}).status,'unexpected_active_candidate');
 assert.equal(check({inventory:[row,row]}).status,'inspection_unavailable');
});
test('read-only inspector preserves actual hold and fails closed if state changes',async t=>{
 const directory=mkdtempSync(join(tmpdir(),'vk-recovery-'));t.after(()=>rmSync(directory,{recursive:true,force:true}));
 const file=join(directory,'personal-catalog-operation.lock');let b=binding,calls=0;
 const inspect=createInterruptedOperationInspector({directory,readOwner:()=>actor,readBinding:()=>b,readInventory:()=>{calls++;return [row];},verifyInstallation:()=>true});
 assert.equal((await inspect(installation)).status,'no_operation_hold');assert.equal(calls,0);
 writeFileSync(file,'operation in progress\n',{mode:0o600});
 assert.equal((await inspect(installation)).status,'known_key_requires_disable');assert.equal(readFileSync(file,'utf8'),'operation in progress\n');
 const changed=createInterruptedOperationInspector({directory,readOwner:()=>actor,readBinding:()=>b,readInventory:()=>{b={...binding,key_id:8};return [row];},verifyInstallation:()=>true});
 assert.equal((await changed(installation)).status,'inspection_unavailable');
});
