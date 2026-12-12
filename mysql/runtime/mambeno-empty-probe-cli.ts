import {execFileSync} from 'node:child_process';
import {userInfo} from 'node:os';
import {probeEmptyMambeno} from './mambeno-empty-probe.ts';
try{
 if(process.env.VK_MAMBENO_PROBE_CONFIRM!=='EMPTY_LOCAL_CATALOG_ONLY'||process.argv.length!==2)throw Error('explicit_empty_probe_required');
 if(process.platform!=='darwin')throw Error('macos_keychain_required');
 const key=execFileSync('/usr/bin/security',['find-generic-password','-s','dk.funktion360.voreskok.staging.mambeno','-a',userInfo().username,'-w'],{encoding:'utf8',timeout:60000,stdio:['ignore','pipe','pipe']}).trim();
 if(!/^ak_[a-f0-9]{64}$/.test(key))throw Error('invalid_service_key');
 console.log(JSON.stringify(await probeEmptyMambeno(key),null,2));
}catch(e){const code=e instanceof Error&&/^[a-z_]+$/.test(e.message)?e.message:'local_probe_failed';console.error('Mambeno empty probe failed: '+code+'. No content imported.');process.exitCode=1;}
