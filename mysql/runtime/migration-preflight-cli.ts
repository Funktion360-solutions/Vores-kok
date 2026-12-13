import {readFileSync,statSync} from 'node:fs';
import {getStagingPool,closeStagingPool} from './database.ts';
import {parseSource,compareInventory,inspectTarget} from './migration-preflight.ts';
try{
 const path=process.argv[2];
 if(process.argv.length!==3||!path||statSync(path).size>262144)throw Error('invalid_inventory_file');
 const source=parseSource(JSON.parse(readFileSync(path,'utf8')));
 const target=await inspectTarget(getStagingPool(),process.env.MYSQL_DATABASE??'');
 console.log(JSON.stringify(compareInventory(source,target),null,2));
}catch{console.error('Migration preflight failed: verify source inventory, exact staging schema and TLS configuration. No import performed.');process.exitCode=1;}
finally{await closeStagingPool();}
