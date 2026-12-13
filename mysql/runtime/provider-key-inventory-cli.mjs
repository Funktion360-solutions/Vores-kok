// Explicit, optional local operator inspection. No master key in arguments, environment or output.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {userInfo} from 'node:os';
import {openMembershipRegister,registerPath} from './provider-membership.mjs';
import {personalKeyLabel,fetchKeyInventory,inspectPersonalKeys} from './provider-key-inventory.mjs';
let register;
try{
 if(process.platform!=='darwin'||process.getuid()===0||process.argv.length!==3||process.env.VK_KEY_INVENTORY_CONFIRM!=='READ_ONLY_LOCAL_KEYS')throw Error('operator_confirmation_required');
 const actor=process.argv[2];personalKeyLabel(actor);
 register=openMembershipRegister(registerPath());
 const {stdout}=await promisify(execFile)('/usr/bin/security',['find-generic-password','-s','dk.funktion360.voreskok.operator.mambeno-master','-a',userInfo().username,'-w'],{encoding:'utf8',timeout:8000,maxBuffer:4096});
 const inventory=await fetchKeyInventory(stdout.trim());
 console.log(JSON.stringify(inspectPersonalKeys(actor,register.status(actor),inventory),null,2));
}catch{console.error('Read-only key inspection failed. Verify local operator authorization, separate master Keychain item and companion availability. No keys changed.');process.exitCode=1;}
finally{register?.close();}
