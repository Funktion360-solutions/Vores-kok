import {spawnSync} from 'node:child_process';
import {getStagingPool,closeStagingPool} from './database.ts';
import {readPrivate} from './migration-deferred.ts';
import {decryptSnapshot,validateSnapshot} from './backup.ts';
import {rehearseCore} from './migration-rehearsal.ts';
try{
 if(process.argv.length!==5||process.env.VK_STAGING_REHEARSAL_CONFIRM!=='ROLLBACK_ONLY_EXISTING_STAGING'||process.platform!=='darwin'||!process.getuid?.())throw Error('explicit_local_confirmation_required');
 const job='gui/'+process.getuid()+'/dk.funktion360.voreskok.staging';
 const check=spawnSync('/bin/launchctl',['print',job],{encoding:'utf8',timeout:5000});
 if(check.error||check.status===null||check.status===0||! /Could not find service/i.test(check.stderr??''))throw Error('stop_service_first');
 // Refuse if local HTTP still responds (including a manual server).
 let responding=false;try{await fetch('http://127.0.0.1:3100/',{signal:AbortSignal.timeout(2000),redirect:'manual'});responding=true;}catch(e){if((e as {cause?:{code?:string}}).cause?.code!=='ECONNREFUSED')throw Error('cannot_verify_service_stopped');}
 if(responding)throw Error('stop_service_first');
 const raw=JSON.parse(readPrivate(process.argv[2],16*1024*1024).toString('utf8')),mapping=JSON.parse(readPrivate(process.argv[3],4096).toString('utf8'));
 const backup=validateSnapshot(decryptSnapshot(readPrivate(process.argv[4],17*1024*1024),process.env.VK_BACKUP_PASSPHRASE??''));
 const result=await rehearseCore(getStagingPool(),process.env.MYSQL_DATABASE??'',raw,mapping,{confirm:'ROLLBACK_ONLY_EXISTING_STAGING',backup});
 console.log(JSON.stringify(result,null,2));process.exitCode=result.status==='rolled_back'?0:1;
}catch(e){console.error('Staging rehearsal refused or failed. Check service is stopped, explicit confirmation, private export and fresh verified backup. No permanent import requested.');process.exitCode=1;}
finally{await closeStagingPool();}
