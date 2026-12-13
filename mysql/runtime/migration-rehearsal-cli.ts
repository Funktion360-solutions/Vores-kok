import mysql from 'mysql2/promise';
import {readPrivate} from './migration-deferred.ts';
import {rehearsalOptions,rehearseCore} from './migration-rehearsal.ts';
let db:ReturnType<typeof mysql.createPool>|undefined;
try{
 if(process.argv.length!==4)throw Error('invalid_arguments');
 const raw=JSON.parse(readPrivate(process.argv[2],16*1024*1024).toString('utf8')),mapping=JSON.parse(readPrivate(process.argv[3],4096).toString('utf8'));
 const config=rehearsalOptions();db=mysql.createPool(config);
 const result=await rehearseCore(db,String(config.database),raw,mapping);
 console.log(JSON.stringify(result,null,2));process.exitCode=result.status==='rolled_back'?2:1;
}catch{console.error('Rehearsal failed. Verify private files and a separate empty rehearsal database. No import performed.');process.exitCode=1;}
finally{await db?.end();}
