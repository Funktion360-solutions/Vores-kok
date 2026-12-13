// Offline preparation of companion installation identity. No source activation or secret output.
// Caller must stop companion and exclude other writers. The existing config is backed up and
// verified before an atomic replacement. No automatic restore or overwrite of an existing ID.
import {randomUUID,createHash} from 'node:crypto';
import {openSync,closeSync,writeFileSync,fsyncSync,renameSync,unlinkSync,constants} from 'node:fs';
import {dirname,basename,join} from 'node:path';
import {encryptSnapshot,decryptSnapshot} from './backup.ts';
import {readPrivateCatalogBackupFile} from './provider-private-catalog-backup.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const validId=x=>typeof x==='string'&&uuid.test(x)&&x!=='00000000-0000-0000-0000-000000000000';
const fail=code=>{throw Error(code);};
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const digest=b=>createHash('sha256').update(b).digest('hex');
function exactKeys(o){
 if(!object(o))fail('invalid_companion_settings');
 const seen=new Set();
 for(const k of Object.keys(o)){
  const lower=k.toLowerCase();
  if(seen.has(lower)||k.includes(':')||['__proto__','constructor','prototype'].includes(lower))fail('ambiguous_companion_settings');
  seen.add(lower);
 }
}
export function prepareInstallationSettings(raw,installation){
 if(!validId(installation)||!Buffer.isBuffer(raw)||raw.length>256*1024)fail('invalid_companion_settings');
 let cfg;try{cfg=JSON.parse(raw.toString('utf8'));}catch{fail('invalid_companion_settings');}
 exactKeys(cfg);
 // ASP.NET configuration keys are case-insensitive. Reject alternate spelling of fields we rely on.
 for(const k of Object.keys(cfg))if(['recipesync','apikeys','voreskok'].includes(k.toLowerCase())&&!['RecipeSync','ApiKeys','VoresKok'].includes(k))fail('ambiguous_companion_settings');
 exactKeys(cfg.RecipeSync);exactKeys(cfg.ApiKeys);
 if(cfg.RecipeSync.Enabled!==false||typeof cfg.ApiKeys.MasterKey!=='string'||cfg.ApiKeys.MasterKey.length<32)fail('companion_settings_not_disabled');
 if(Object.hasOwn(cfg,'VoresKok'))exactKeys(cfg.VoresKok);
 for(const k of Object.keys(cfg.VoresKok??{}))if(k.toLowerCase()==='installationid'&&k!=='InstallationId')fail('ambiguous_companion_settings');
 const current=cfg.VoresKok?.InstallationId;
 if(current!==undefined&&(!validId(current)||current!==installation))fail('existing_installation_requires_review');
 if(current===installation)return {bytes:Buffer.from(raw),changed:false};
 return {bytes:Buffer.from(JSON.stringify({...cfg,VoresKok:{...cfg.VoresKok,InstallationId:installation}},null,2)+'\n'),changed:true};
}
export function verifySettingsBackup(archive,passphrase,expected){
 const decoded=decryptSnapshot(archive,passphrase);
 if(!object(decoded)||Object.keys(decoded).sort().join(',')!=='data,format,sha256'||decoded.format!=='vk-companion-settings-backup-v1'||typeof decoded.data!=='string'||typeof decoded.sha256!=='string')fail('settings_backup_invalid');
 const raw=Buffer.from(decoded.data,'base64');
 try{
  if(!raw.length||raw.length>256*1024||raw.toString('base64')!==decoded.data||digest(raw)!==decoded.sha256||expected&&!raw.equals(expected))fail('settings_backup_invalid');
  return {format:'vk-companion-settings-backup-check-v1',status:'verified',active_restore_performed:false};
 }finally{raw.fill(0);}
}
export function backupAndPrepareInstallationSettings(path,archive,passphrase,installation){
 const original=readPrivateCatalogBackupFile(path,256*1024);
 let prepared,temporary,fd;
 try{
  prepared=prepareInstallationSettings(original,installation);
  const bytes=encryptSnapshot({format:'vk-companion-settings-backup-v1',sha256:digest(original),data:original.toString('base64')},passphrase);
  writeFileSync(archive,bytes,{mode:0o600,flag:'wx',flush:true});
  verifySettingsBackup(readPrivateCatalogBackupFile(archive,1024*1024),passphrase,original);
  const current=readPrivateCatalogBackupFile(path,256*1024);
  try{if(!current.equals(original))fail('settings_changed_during_backup');}finally{current.fill(0);}
  if(prepared.changed){
   temporary=join(dirname(path),'.'+basename(path)+'.'+randomUUID()+'.tmp');
   fd=openSync(temporary,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
   writeFileSync(fd,prepared.bytes);fsyncSync(fd);closeSync(fd);fd=undefined;
   const before=readPrivateCatalogBackupFile(path,256*1024);
   try{if(!before.equals(original))fail('settings_changed_during_backup');}finally{before.fill(0);}
   renameSync(temporary,path);temporary=undefined;
   const after=readPrivateCatalogBackupFile(path,256*1024);
   try{if(!after.equals(prepared.bytes))fail('settings_verification_failed');}finally{after.fill(0);}
  }
  return {format:'vk-companion-installation-setup-v1',status:'installation_configured',settings_backup_verified:true,settings_changed:prepared.changed,source_sync_enabled:false,api_access_enabled:false};
 }finally{
  original.fill(0);prepared?.bytes.fill(0);
  if(fd!==undefined)closeSync(fd);
  if(temporary)try{unlinkSync(temporary);}catch{}
 }
}
