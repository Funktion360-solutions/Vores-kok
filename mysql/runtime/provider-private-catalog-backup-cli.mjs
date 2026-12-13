// Offline macOS state backup. Never writes to the original register or restores into it.
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {registerPath} from './provider-membership.mjs';
import {createKeychainVaultAccess} from './provider-wrapping-key.mjs';
import {capturePrivateCatalogBackup,readPrivateCatalogBackupFile,rehearsePrivateCatalogBackup} from './provider-private-catalog-backup.mjs';
try{
 process.umask(0o077);
 const [action,file,...rest]=process.argv.slice(2),pass=process.env.VK_BACKUP_PASSPHRASE??'';
 if(process.platform!=='darwin'||process.getuid()===0||!file||rest.length||pass.length<16||pass.length>1024||!['create','verify'].includes(action))throw Error('invalid_arguments');
 if(action==='create'){
  if(process.env.VK_PRIVATE_BACKUP_CONFIRM!=='LOCAL_SERVICES_STOPPED_NO_OTHER_OPERATORS')throw Error('operator_confirmation_required');
  for(const port of [3100,3443]){
   const r=spawnSync('/usr/sbin/lsof',['-nP','-iTCP:'+port,'-sTCP:LISTEN'],{encoding:'utf8',timeout:5000});
   if(r.status!==1||r.error||r.stderr||r.stdout)throw Error('local_service_not_confirmed_stopped');
  }
  const bytes=capturePrivateCatalogBackup(registerPath(),pass);
  const report=await rehearsePrivateCatalogBackup(bytes,pass,{vault:createKeychainVaultAccess()});
  writeFileSync(file,bytes,{mode:0o600,flag:'wx',flush:true});
  console.log(JSON.stringify({...report,encrypted_archive_created:true},null,2));
 }else{
  console.log(JSON.stringify(await rehearsePrivateCatalogBackup(readPrivateCatalogBackupFile(file),pass,{vault:createKeychainVaultAccess()}),null,2));
 }
}catch{console.error('Private catalog backup failed. Check offline state, file permissions, passphrase and separate wrapping key. No active restore performed.');process.exitCode=1;}
