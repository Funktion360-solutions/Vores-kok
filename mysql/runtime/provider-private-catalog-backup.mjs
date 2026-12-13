// Offline private state backup; restoration is tested only in an isolated temporary directory.
// Never restores into the active register, never backs up plaintext credentials or wrapping keys.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {lstatSync,openSync,fstatSync,readFileSync,closeSync,constants,readdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {encryptSnapshot,decryptSnapshot} from './backup.ts';
import {openMembershipRegister} from './provider-membership.mjs';
import {openKeyBindings} from './provider-key-binding.mjs';
import {readOperator,readReviewer} from './provider-membership-admin.mjs';
const format='vk-private-catalog-backup-v1';
const MAX=10*1024*1024;
const sha=b=>createHash('sha256').update(b).digest('hex');
const credential=/^credential-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json$/;
const names=['membership.sqlite','key-bindings.sqlite','operator-id','reviewer-id','personal-catalog-permit.json','personal-catalog-operation.lock'];
const allowed=n=>names.includes(n)||credential.test(n);
const fail=code=>{throw Error(code);};
function privateDir(dir){
 const s=lstatSync(dir);
 if(typeof process.getuid!=='function'||process.getuid()===0||!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0)fail('unsafe_backup_path');
}
export function readPrivateCatalogBackupFile(path,max=16*1024*1024+64){
 let fd;
 try{
  fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const a=fstatSync(fd);
  if(!a.isFile()||a.nlink!==1||a.uid!==process.getuid()||(a.mode&0o077)!==0||a.size<1||a.size>max)fail('unsafe_backup_path');
  const bytes=readFileSync(fd),b=fstatSync(fd);
  if(bytes.length!==a.size||a.size!==b.size||a.mtimeMs!==b.mtimeMs||a.ctimeMs!==b.ctimeMs)fail('backup_source_changed');
  return bytes;
 }finally{if(fd!==undefined)closeSync(fd);}
}
function checkEnvelope(bytes){
 const e=JSON.parse(bytes.toString('utf8'));
 if(!e||Object.keys(e).sort().join(',')!=='ciphertext,format,nonce,tag'||e.format!=='vk-credential-v1'||! /^[a-f0-9]{24}$/.test(e.nonce)||! /^[a-f0-9]{32}$/.test(e.tag)||! /^[a-f0-9]{134}$/.test(e.ciphertext))fail('invalid_credential_envelope');
}
function collect(dir){
 privateDir(dir);const list=readdirSync(dir).sort();
 if(!list.includes('membership.sqlite')||list.length>1000||list.some(n=>!allowed(n)))fail('unexpected_backup_files');
 let size=0;
 return list.map(name=>{
  const bytes=readPrivateCatalogBackupFile(join(dir,name),MAX);
  size+=bytes.length;if(size>MAX)fail('backup_size_limit');
  if(credential.test(name))checkEnvelope(bytes);
  return {name,sha256:sha(bytes),data:bytes.toString('base64')};
 });
}
export function capturePrivateCatalogBackup(dir,passphrase,now=Date.now){
 // Caller must stop the service and exclude all other operators before copying the DELETE-mode files.
 // Unexpected SQLite sidecars or files are rejected; compare a second complete read for changes.
 const files=collect(dir);
 if(JSON.stringify(files)!==JSON.stringify(collect(dir)))fail('backup_source_changed');
 return encryptSnapshot({format,captured_at:new Date(now()).toISOString(),files},passphrase);
}
function decodeBackup(bytes,passphrase){
 const b=decryptSnapshot(bytes,passphrase);
 if(!b||Object.keys(b).sort().join(',')!=='captured_at,files,format'||b.format!==format||typeof b.captured_at!=='string'||new Date(b.captured_at).toISOString()!==b.captured_at||!Array.isArray(b.files)||b.files.length>1000)fail('invalid_catalog_backup');
 let total=0;const seen=new Set(),files=new Map();
 for(const f of b.files){
  if(!f||Object.keys(f).sort().join(',')!=='data,name,sha256'||typeof f.name!=='string'||!allowed(f.name)||seen.has(f.name)||typeof f.data!=='string'||f.data.length>MAX*2||typeof f.sha256!=='string')fail('invalid_catalog_backup');
  seen.add(f.name);const raw=Buffer.from(f.data,'base64');total+=raw.length;
  if(!raw.length||total>MAX||raw.toString('base64')!==f.data||sha(raw)!==f.sha256)fail('invalid_catalog_backup');
  if(credential.test(f.name))checkEnvelope(raw);
  files.set(f.name,raw);
 }
 if(!files.has('membership.sqlite'))fail('invalid_catalog_backup');
 return files;
}
function checkedDatabase(path,query){
 const db=new DatabaseSync(path,{readOnly:true});
 try{
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON;');
  if(db.prepare('PRAGMA journal_mode').get().journal_mode!=='delete'||db.prepare('PRAGMA quick_check').all().some(r=>r.quick_check!=='ok')||db.prepare('PRAGMA foreign_key_check').all().length)fail('backup_database_integrity_failed');
  return db.prepare(query).all();
 }finally{db.close();}
}
export async function rehearsePrivateCatalogBackup(bytes,passphrase,{vault,now=Date.now}={}){
 const files=decodeBackup(bytes,passphrase),dir=mkdtempSync(join(tmpdir(),'vk-private-restore-'));
 try{
  for(const [name,raw] of files)writeFileSync(join(dir,name),raw,{mode:0o600,flag:'wx'});
  const memberships=checkedDatabase(join(dir,'membership.sqlite'),'SELECT actor FROM membership');
  const m=openMembershipRegister(dir,{now});try{m.overview();for(const r of memberships){m.status(r.actor);m.workspace(r.actor);}}finally{m.close();}
  const owner=readOperator(dir),reviewer=readReviewer(dir);
  if(reviewer!==null&&reviewer!==owner)fail('backup_role_mismatch');
  let bindings=[];
  if(files.has('key-bindings.sqlite')){
   bindings=checkedDatabase(join(dir,'key-bindings.sqlite'),'SELECT * FROM binding');
   const b=openKeyBindings(dir,{now});try{for(const r of bindings)b.audit(r.operation);}finally{b.close();}
  }
  let recovered=0,unverified=0;
  for(const b of bindings){
   if(b.state!=='recorded')continue;
   if(!files.has('credential-'+b.operation+'.json'))fail('backup_credential_missing');
   if(Date.parse(b.expires_at)<=now()||!vault){unverified++;continue;}
   // Real decryption is possible only with the separately recovered wrapping key.
   const secret=await vault.read(dir,b,{now});
   if(typeof secret!=='string'||!/^ak_[a-f0-9]{64}$/.test(secret))fail('backup_credential_unavailable');
   recovered++;
  }
  return {format:'vk-private-catalog-backup-check-v1',status:'isolated_restore_verified',files:files.size,membership_rows:memberships.length,binding_rows:bindings.length,credential_roundtrips:recovered,recorded_credentials_unverified:unverified,wrapping_key_recovery_verified:false,operation_hold_present:files.has('personal-catalog-operation.lock'),active_restore_performed:false,api_access_enabled:false};
 }finally{rmSync(dir,{recursive:true,force:true});}
}
