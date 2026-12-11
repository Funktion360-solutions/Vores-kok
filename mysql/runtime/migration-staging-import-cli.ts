import {spawnSync} from 'node:child_process';
import {getStagingPool,closeStagingPool} from './database.ts';
import {readPrivate} from './migration-deferred.ts';
import {decryptSnapshot,validateSnapshot} from './backup.ts';
import {validateSourceArchive} from './migration-source-archive.ts';
import {createMediaStore,localMediaRoot} from './media-service.ts';
import {rehearseCore} from './migration-rehearsal.ts';
try{
 if(process.argv.length!==4||process.env.VK_STAGING_IMPORT_CONFIRM!=='COMMIT_VERIFIED_STAGING_IMPORT'||process.env.VK_STAGING_OWNER_CONFIRM!=='SAME_VERIFIED_OWNER'||process.env.VK_STAGING_RECOVERY_CONFIRM!=='SEPARATE_BACKUPS_AND_RECOVERY_PLAN'||process.platform!=='darwin'||!process.getuid?.())throw Error('explicit_local_confirmation_required');
 const job='gui/'+process.getuid()+'/dk.funktion360.voreskok.staging';
 const check=spawnSync('/bin/launchctl',['print',job],{encoding:'utf8',timeout:5000});
 if(check.error||check.status===null||check.status===0||! /Could not find service/i.test(check.stderr??''))throw Error('stop_service_first');
 // Refuse if local HTTP still responds (including a manual server).
 let responding=false;try{await fetch('http://127.0.0.1:3100/',{signal:AbortSignal.timeout(2000),redirect:'manual'});responding=true;}catch(e){if((e as {cause?:{code?:string}}).cause?.code!=='ECONNREFUSED')throw Error('cannot_verify_service_stopped');}
 if(responding)throw Error('stop_service_first');
 const pass=process.env.VK_BACKUP_PASSPHRASE??'';
 const archive=decryptSnapshot(readPrivate(process.argv[2],17*1024*1024),pass),{core:raw,mapping}=validateSourceArchive(archive);
 const backup=validateSnapshot(decryptSnapshot(readPrivate(process.argv[3],17*1024*1024),pass));
 const result=await rehearseCore(getStagingPool(),process.env.MYSQL_DATABASE??'',raw,mapping,{confirm:'COMMIT_VERIFIED_STAGING_IMPORT',backup,permanent:{archive,store:createMediaStore(localMediaRoot())}});
 console.log(JSON.stringify(result,null,2));process.exitCode=result.status==='committed'?0:1;
}catch(e){console.error('Staging import refused or failed. Check service, explicit approvals, private source archive and verified backup. If commit outcome is uncertain, inspect database before retrying.');process.exitCode=1;}
finally{await closeStagingPool();}
