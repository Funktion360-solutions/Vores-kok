import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,existsSync,lstatSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInitialPrivateCatalogPermit,PRIVATE_USE_CONFIRMATION} from './provider-private-catalog-setup.mjs';
import {createKeychainVaultAccess} from './provider-wrapping-key.mjs';
import {catalogOperationIdle} from './provider-catalog-operation-lock.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),installation=id(2),evidenceRef=id(3),validUntil='2026-12-20T10:00:00.000Z',now=()=>Date.parse('2026-12-13T10:00:00.000Z');
const review={state:'approved',membership_review:'manually_approved',revision:2,valid_until:'2026-12-22T10:00:00.000Z'};
function setup(t){
 const directory=mkdtempSync(join(tmpdir(),'vk-permit-setup-'));t.after(()=>rmSync(directory,{recursive:true,force:true}));
 const file=join(directory,'personal-catalog-permit.json');
 const run=(extra={})=>createInitialPrivateCatalogPermit({directory,installation,evidenceRef,validUntil,confirmation:PRIVATE_USE_CONFIRMATION,readOwner:()=>actor,readReview:()=>review,verifyInstallation:async()=>true,now,...extra});
 return {directory,file,run};
}
test('first permit records only bounded owner attestation, no secret or grant, and refuses overwrite',async t=>{
 const s=setup(t),result=await s.run();
 assert.equal(result.status,'permit_recorded');assert.equal(result.api_access_enabled,false);assert.equal(result.provider_live_verified,false);
 const text=readFileSync(s.file,'utf8'),p=JSON.parse(text);
 assert.equal(p.actor,actor);assert.equal(p.membership_revision,2);assert.equal(p.valid_until,validUntil);assert.equal(p.scope,'private_catalog_read');
 assert.equal(lstatSync(s.file).mode&0o777,0o600);
 assert.equal((await s.run({evidenceRef:id(9)})).status,'existing_permit_requires_review');
 assert.equal(readFileSync(s.file,'utf8'),text);assert.equal(catalogOperationIdle(s.directory),true);
});
test('missing confirmation, expired membership, excessive expiry and unverified installation fail before writes',async t=>{
 const s=setup(t);
 for(const extra of [{confirmation:'yes'},{readReview:()=>({...review,state:'revoked'})},{validUntil:'2026-12-24T10:00:00.000Z'},{verifyInstallation:async()=>false}])await assert.rejects(s.run(extra));
 assert.equal(existsSync(s.file),false);assert.equal(catalogOperationIdle(s.directory),true);
});
test('changed review or owner is denied under operation lock and existing symlink is never followed',async t=>{
 const s=setup(t);let n=0;
 assert.equal((await s.run({readReview:()=>++n===1?review:{...review,revision:3}})).status,'review_changed');
 assert.equal(existsSync(s.file),false);
 symlinkSync('/dev/null',s.file);
 assert.equal((await s.run()).status,'existing_permit_requires_review');
 assert.equal(lstatSync(s.file).isSymbolicLink(),true);assert.equal(catalogOperationIdle(s.directory),true);
});
test('separate recovery copy must match exact Keychain bytes, clears buffers, and cannot grant access',async()=>{
 const raw=Buffer.from('ab'.repeat(32)+'\n'),candidate=Buffer.from(raw);
 const a=createKeychainVaultAccess(async()=>raw);
 assert.deepEqual(await a.verifyRecoveryCopy(candidate),{format:'vk-vault-recovery-copy-v1',status:'copy_matches',independent_storage_operator_attested:true,restore_to_keychain_performed:false,api_access_enabled:false});
 assert.ok(raw.every(b=>b===0));assert.ok(candidate.every(b=>b===0));
 const wrong=Buffer.from('cd'.repeat(32)+'\n');
 await assert.rejects(createKeychainVaultAccess(async()=>Buffer.from('ab'.repeat(32)+'\n')).verifyRecoveryCopy(wrong),/wrapping_recovery_mismatch/);
 assert.ok(wrong.every(b=>b===0));
 const malformed=Buffer.from('bad');
 await assert.rejects(a.verifyRecoveryCopy(malformed),/wrapping_key_unavailable/);assert.ok(malformed.every(b=>b===0));
});
