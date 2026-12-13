import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,readFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openMembershipRegister} from './provider-membership.mjs';
import {configureOperator} from './provider-membership-admin.mjs';
import {openKeyBindings} from './provider-key-binding.mjs';
import {createKeychainVaultAccess} from './provider-wrapping-key.mjs';
import {capturePrivateCatalogBackup,rehearsePrivateCatalogBackup} from './provider-private-catalog-backup.mjs';
import {encryptSnapshot} from './backup.ts';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),installation=id(2),operation=id(3),expiry='2026-12-20T10:00:00.000Z',now=()=>Date.parse('2026-12-13T10:00:00.000Z');
const pass='fixture separate passphrase',key='ak_'+'a'.repeat(64),vault=createKeychainVaultAccess(async()=>Buffer.from('ab'.repeat(32)+'\n'));
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'vk-private-backup-test-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const m=openMembershipRegister(dir,{initialize:true,now});m.transition(actor,'request',0);const review=m.transition(actor,'approve',1,{valid_until:expiry,evidence_ref:id(4)});m.close();
 configureOperator(dir,actor);return {dir,review};
}
test('encrypted offline snapshot restores existing membership before binding initialization without touching source',async t=>{
 const {dir}=setup(t),before=readFileSync(join(dir,'membership.sqlite'));
 const bytes=capturePrivateCatalogBackup(dir,pass,now);
 assert.equal(bytes.includes(Buffer.from(actor)),false);
 const r=await rehearsePrivateCatalogBackup(bytes,pass,{now});
 assert.equal(r.membership_rows,1);assert.equal(r.binding_rows,0);assert.equal(r.active_restore_performed,false);
 assert.deepEqual(readFileSync(join(dir,'membership.sqlite')),before);
});
test('isolated restored SQLite binding and encrypted envelope roundtrip with fixture wrapping key',async t=>{
 const {dir,review}=setup(t),r=openKeyBindings(dir,{initialize:true,now});r.reserve(actor,installation,operation,review,expiry);
 const b=r.recordReceipt(operation,{installation,key_id:7,expires_at:expiry},review);r.close();await vault.store(dir,b,key,{now});
 const bytes=capturePrivateCatalogBackup(dir,pass,now);
 assert.equal(bytes.includes(Buffer.from(key)),false);
 const result=await rehearsePrivateCatalogBackup(bytes,pass,{vault,now});
 assert.equal(result.credential_roundtrips,1);assert.equal(result.wrapping_key_recovery_verified,false);assert.equal(result.api_access_enabled,false);
 await assert.rejects(rehearsePrivateCatalogBackup(bytes,pass,{vault:createKeychainVaultAccess(async()=>Buffer.from('cd'.repeat(32)+'\n')),now}),/credential_unavailable/);
 assert.equal((await rehearsePrivateCatalogBackup(bytes,pass,{now})).recorded_credentials_unverified,1);
});
test('backup refuses unexpected SQLite sidecars and symlink without modifying source',t=>{
 const {dir}=setup(t);writeFileSync(join(dir,'membership.sqlite-wal'),'unexpected',{mode:0o600});
 assert.throws(()=>capturePrivateCatalogBackup(dir,pass,now),/unexpected_backup_files/);
 rmSync(join(dir,'membership.sqlite-wal'));symlinkSync('/dev/null',join(dir,'reviewer-id'));
 assert.throws(()=>capturePrivateCatalogBackup(dir,pass,now));
});
test('wrong passphrase, corrupted archive and path traversal refused',async t=>{
 const {dir}=setup(t),bytes=capturePrivateCatalogBackup(dir,pass,now);
 await assert.rejects(rehearsePrivateCatalogBackup(bytes,'incorrect passphrase',{now}));
 const tampered=Buffer.from(bytes);tampered[tampered.length-1]^=1;
 await assert.rejects(rehearsePrivateCatalogBackup(tampered,pass,{now}));
 const forged=encryptSnapshot({format:'vk-private-catalog-backup-v1',captured_at:new Date(now()).toISOString(),files:[{name:'../outside',sha256:'bad',data:'YQ=='}]},pass);
 await assert.rejects(rehearsePrivateCatalogBackup(forged,pass,{now}),/invalid_catalog_backup/);
});
