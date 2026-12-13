import {readFileSync,writeFileSync,mkdirSync,lstatSync,existsSync,unlinkSync,statSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {getStagingPool,closeStagingPool} from './database.ts';
import {captureStaging,encryptSnapshot,decryptSnapshot,validateSnapshot,summary} from './backup.ts';
const dir=join(homedir(),'Library','Application Support','dk.funktion360.voreskok.staging','backups');
try{
 process.umask(0o077);
 const action=process.argv[2],pass=process.env.VK_BACKUP_PASSPHRASE??'';
 if(pass.length<16||pass.length>1024)throw Error('backup_passphrase_required');
 if(action==='create'){
  if(process.argv.length!==3)throw Error('invalid_arguments');
  if(!existsSync(dir))mkdirSync(dir,{recursive:true,mode:0o700});
  const d=lstatSync(dir);if(!d.isDirectory()||d.isSymbolicLink()||d.uid!==process.getuid?.()||(d.mode&0o077)!==0)throw Error('unsafe_backup_directory');
  const snapshot=await captureStaging(getStagingPool(),process.env.MYSQL_DATABASE??'');
  const bytes=encryptSnapshot(snapshot,pass),result=summary(snapshot);
  const path=join(dir,'vk-'+new Date().toISOString().replace(/[:.]/g,'-')+'.vkbackup');
  writeFileSync(path,bytes,{flag:'wx',mode:0o600});
  try{const checked=summary(validateSnapshot(decryptSnapshot(readFileSync(path),pass)));if(checked.content_sha256!==result.content_sha256)throw Error('verification_failed');}
  catch(e){unlinkSync(path);throw e;}
  console.log(JSON.stringify({file:path,encrypted_bytes:bytes.length,verified:true,...result},null,2));
 }else if(action==='verify'){
  const file=process.argv[3];if(process.argv.length!==4||!file||statSync(file).size>17*1024*1024)throw Error('invalid_backup_file');
  console.log(JSON.stringify({verified:true,...summary(validateSnapshot(decryptSnapshot(readFileSync(file),pass)))},null,2));
 }else throw Error('Use create or verify <file>');
}catch{console.error('Backup operation failed. Verify staging credentials, passphrase, file permissions and size limits. No database changes performed.');process.exitCode=1;}
finally{await closeStagingPool();}
