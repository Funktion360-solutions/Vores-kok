import {execFile} from 'node:child_process';
import {userInfo} from 'node:os';
import {promisify} from 'node:util';
const run=promisify(execFile);
export async function readMambenoServiceKey(){
 if(process.platform!=='darwin')throw Error('macos_keychain_required');
 const {stdout}=await run('/usr/bin/security',['find-generic-password','-s','dk.funktion360.voreskok.staging.mambeno','-a',userInfo().username,'-w'],{encoding:'utf8',timeout:8000,maxBuffer:4096});
 const key=stdout.trim();
 if(!/^ak_[a-f0-9]{64}$/.test(key))throw Error('invalid_service_key');
 return key;
}
