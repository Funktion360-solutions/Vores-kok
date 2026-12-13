import {writeFileSync,unlinkSync} from 'node:fs';
import {getStagingPool,closeStagingPool} from './database.ts';
import {createMediaStore,localMediaRoot} from './media-service.ts';
import {encryptSnapshot,decryptSnapshot} from './backup.ts';
import {readPrivate} from './migration-deferred.ts';
import {captureBundle,validateBundle} from './backup-bundle.ts';
try{
 process.umask(0o077);
 const [action,path,...rest]=process.argv.slice(2),pass=process.env.VK_BACKUP_PASSPHRASE??'';
 if(!path||rest.length||pass.length<16||pass.length>1024)throw Error('invalid_arguments');
 const verify=()=>validateBundle(decryptSnapshot(readPrivate(path,17*1024*1024),pass));
 if(action==='create'){
  const bundle=await captureBundle(getStagingPool(),process.env.MYSQL_DATABASE??'',createMediaStore(localMediaRoot())),expected=validateBundle(bundle);
  writeFileSync(path,encryptSnapshot(bundle,pass),{mode:0o600,flag:'wx'});
  try{const actual=verify();if(actual.bundle_sha256!==expected.bundle_sha256)throw Error('verification_failed');console.log(JSON.stringify({file:path,verified:true,...actual},null,2));}catch(e){unlinkSync(path);throw e;}
 }else if(action==='verify')console.log(JSON.stringify({verified:true,...verify()},null,2));
 else throw Error('invalid_arguments');
}catch(e){const code=e instanceof Error&&/^[a-z_]+$/.test(e.message)?e.message:'backup_bundle_failed';console.error('Backup bundle failed: '+code+'. No database changes. Check passphrase, file permissions, media and staging connection.');process.exitCode=1;}
finally{await closeStagingPool();}
