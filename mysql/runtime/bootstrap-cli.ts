import {getStagingPool,closeStagingPool,checkFoundation} from './database.ts';
import {bootstrapOwner} from './bootstrap-owner.ts';
try{
 const db=getStagingPool();
 if(!(await checkFoundation(db)).ready)throw new Error('Foundation not ready');
 console.log(JSON.stringify(await bootstrapOwner(db),null,2));
}catch{console.error('Bootstrap refused or failed. Check staging, explicit confirmation, verified dashboard UID, names and empty database. No automatic retry.');process.exitCode=1;}
finally{await closeStagingPool();}
