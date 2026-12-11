import mysql from 'mysql2/promise';
import {rehearsalOptions} from './migration-rehearsal.ts';
import {installRehearsal} from './migration-rehearsal-install.ts';
let db:ReturnType<typeof mysql.createPool>|undefined;
try{
 if(process.argv.length!==2||process.env.VK_REHEARSAL_INSTALL!=='INSTALL_EMPTY_REHEARSAL_SCHEMA')throw Error('explicit_install_confirmation_required');
 const cfg=rehearsalOptions();db=mysql.createPool(cfg);
 console.log(JSON.stringify(await installRehearsal(db,String(cfg.database)),null,2));
}catch(e){console.error('Rehearsal setup refused or failed. DDL can be partially installed in the separate rehearsal database; do not retry blindly. Existing staging was not targeted.');process.exitCode=1;}
finally{await db?.end();}
