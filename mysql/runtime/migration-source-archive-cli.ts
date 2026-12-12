import {writeFileSync} from 'node:fs';
import {readPrivate} from './migration-deferred.ts';
import {encryptSnapshot,decryptSnapshot} from './backup.ts';
import {sourceArchiveFromFiles,validateSourceArchive} from './migration-source-archive.ts';
try{
 process.umask(0o077);
 const [action,...args]=process.argv.slice(2),pass=process.env.VK_BACKUP_PASSPHRASE??'';
 if(action==='create'&&args.length===5){
  const archive=sourceArchiveFromFiles(args[0],args[1],args[2],args[3]),before=validateSourceArchive(archive).summary;
  writeFileSync(args[4],encryptSnapshot(archive,pass),{mode:0o600,flag:'wx'});
  const after=validateSourceArchive(decryptSnapshot(readPrivate(args[4],17*1024*1024),pass)).summary;
  if(before.sha256!==after.sha256)throw Error('archive_verification_failed');
  console.log(JSON.stringify({verified:true,...after},null,2));
 }else if(action==='verify'&&args.length===1){
  console.log(JSON.stringify({verified:true,...validateSourceArchive(decryptSnapshot(readPrivate(args[0],17*1024*1024),pass)).summary},null,2));
 }else throw Error('invalid_arguments');
}catch{console.error('Source archive operation failed. Check private files, passphrase and output path; no database changes.');process.exitCode=1;}
