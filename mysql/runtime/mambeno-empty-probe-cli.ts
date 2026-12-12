import {readMambenoServiceKey} from './mambeno-keychain.ts';
import {probeEmptyMambeno} from './mambeno-empty-probe.ts';
try{
 if(process.env.VK_MAMBENO_PROBE_CONFIRM!=='EMPTY_LOCAL_CATALOG_ONLY'||process.argv.length!==2)throw Error('explicit_empty_probe_required');
 const key=await readMambenoServiceKey();
 console.log(JSON.stringify(await probeEmptyMambeno(key),null,2));
}catch(e){const code=e instanceof Error&&/^[a-z_]+$/.test(e.message)?e.message:'local_probe_failed';console.error('Mambeno empty probe failed: '+code+'. No content imported.');process.exitCode=1;}
