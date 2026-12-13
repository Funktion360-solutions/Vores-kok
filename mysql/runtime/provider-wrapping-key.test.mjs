import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createKeychainVaultAccess,WRAPPING_KEY_SERVICE} from './provider-wrapping-key.mjs';
const sample=()=>Buffer.from('ab'.repeat(32)+'\n');
test('separate wrapping service; check gives only nonsecret format status and clears input',async()=>{
 assert.equal(WRAPPING_KEY_SERVICE,'dk.funktion360.voreskok.operator.mambeno-vault-wrap-v1');
 const raw=sample(),access=createKeychainVaultAccess(async()=>raw);
 assert.deepEqual(await access.check(),{format:'vk-vault-key-check-v1',status:'format_valid',recovery_verified:false,api_access_enabled:false});
 assert.ok(raw.every(b=>b===0));
});
test('malformed, master-shaped and empty inputs fail closed and clear buffers',async()=>{
 for(const raw of [Buffer.alloc(0),Buffer.from('ab'.repeat(32)),Buffer.from('AB'.repeat(32)+'\n'),Buffer.from('ak_'+'a'.repeat(64)+'\n'),Buffer.from('g'.repeat(64)+'\n'),Buffer.from('ab'.repeat(32)+'\r\n'),null,'ab'.repeat(32)+'\n']){
  await assert.rejects(createKeychainVaultAccess(async()=>raw).check(),{message:'wrapping_key_unavailable'});
  if(Buffer.isBuffer(raw))assert.ok(raw.every(b=>b===0));
 }
});
test('read failures are sanitized and never trigger a fallback',async()=>{
 let calls=0;
 const access=createKeychainVaultAccess(async()=>{calls++;throw Error('private fixture error');});
 await assert.rejects(access.check(),{message:'wrapping_key_unavailable'});assert.equal(calls,1);
});
test('fresh Keychain reads wrap existing vault operations, no plaintext on disk and no wrong-key recovery',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'vk-wrap-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const binding={actor:uid(1),installation:uid(2),operation:uid(3),membership_revision:2,key_id:1,expires_at:'2026-12-20T10:00:00.000Z',state:'recorded'};
 const options={now:()=>Date.parse('2026-12-13T10:00:00.000Z')},credential='ak_'+'a'.repeat(64),raws=[];
 const wrap=randomBytes(32).toString('hex');
 const access=createKeychainVaultAccess(async()=>{const r=Buffer.from(wrap+'\n');raws.push(r);return r;});
 assert.deepEqual(await access.store(dir,binding,credential,options),{stored:true,api_access_enabled:false});
 assert.equal(readFileSync(join(dir,'credential-'+binding.operation+'.json'),'utf8').includes(credential),false);
 assert.equal(await access.read(dir,binding,options),credential);
 await assert.rejects(access.store(dir,binding,credential,options),/credential_store_failed/);
 assert.equal(raws.length,3);assert.ok(raws.every(r=>r.every(b=>b===0)));
 await assert.rejects(createKeychainVaultAccess(async()=>Buffer.from((wrap[0]==='a'?'b':'a')+wrap.slice(1)+'\n')).read(dir,binding,options),/credential_unavailable/);
});
