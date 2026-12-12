import {getStagingPool,closeStagingPool} from './database.ts';
import {readPrivate} from './migration-deferred.ts';
import {decryptSnapshot} from './backup.ts';
import {createMediaStore,localMediaRoot} from './media-service.ts';
import {reconcileImport} from './migration-reconciliation.ts';
try{
 if(process.argv.length!==4)throw Error('invalid_arguments');
 const pass=process.env.VK_BACKUP_PASSPHRASE??'',read=(path:string)=>decryptSnapshot(readPrivate(path,17*1024*1024),pass);
 const report=await reconcileImport(getStagingPool(),process.env.MYSQL_DATABASE??'',read(process.argv[2]),read(process.argv[3]),createMediaStore(localMediaRoot()));
 console.log(JSON.stringify(report,null,2));process.exitCode=report.status==='verified'?0:1;
}catch{console.error('Reconciliation failed. Check private archives, passphrase and staging connection. No database changes.');process.exitCode=1;}
finally{await closeStagingPool();}
