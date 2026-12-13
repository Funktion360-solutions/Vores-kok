// Local operator credential vault access. No key creation, provider calls or access grants.
import {execFile} from 'node:child_process';
import {timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {userInfo} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openCredentialVault} from './provider-credential-vault.mjs';
export const WRAPPING_KEY_SERVICE='dk.funktion360.voreskok.operator.mambeno-vault-wrap-v1';
const unavailable=()=>Error('wrapping_key_unavailable');
const nibble=b=>b>=48&&b<=57?b-48:b>=97&&b<=102?b-87:-1;
// security -w prints the password followed by one newline. Accept exactly 32 bytes encoded as lowercase hex.
function decode(raw){
 if(!Buffer.isBuffer(raw)||raw.length!==65||raw[64]!==10)throw unavailable();
 const key=Buffer.alloc(32);
 for(let i=0;i<32;i++){
  const a=nibble(raw[2*i]),b=nibble(raw[2*i+1]);
  if(a<0||b<0){key.fill(0);throw unavailable();}
  key[i]=(a<<4)|b;
 }
 return key;
}
async function readLocalSecret(){
 if(process.platform!=='darwin'||typeof process.getuid!=='function'||process.getuid()===0)throw unavailable();
 const {username,homedir}=userInfo();
 const {stdout}=await promisify(execFile)('/usr/bin/security',
  ['find-generic-password','-s',WRAPPING_KEY_SERVICE,'-a',username,'-w',join(homedir,'Library/Keychains/login.keychain-db')],
  {encoding:'buffer',timeout:8000,maxBuffer:1024});
 return stdout;
}
// Each operation obtains its own key; the vault object and wrapping buffer never escape.
export function createKeychainVaultAccess(readSecret=readLocalSecret){
 async function use(operation){
  let raw,key;
  try{raw=await readSecret();key=decode(raw);}
  catch{throw unavailable();}
  finally{if(Buffer.isBuffer(raw))raw.fill(0);}
  try{return operation(key);}
  finally{key.fill(0);}
 }
 return Object.freeze({
  check:()=>use(()=>({format:'vk-vault-key-check-v1',status:'format_valid',recovery_verified:false,api_access_enabled:false})),
  verifyRecoveryCopy:async candidate=>{
   let recovered;
   try{
    recovered=decode(candidate);
    return await use(key=>{
     if(!timingSafeEqual(key,recovered))throw Error('wrapping_recovery_mismatch');
     return {format:'vk-vault-recovery-copy-v1',status:'copy_matches',independent_storage_operator_attested:true,restore_to_keychain_performed:false,api_access_enabled:false};
    });
   }finally{
    if(Buffer.isBuffer(candidate))candidate.fill(0);
    recovered?.fill(0);
   }
  },
  store:(directory,binding,credential,options)=>use(key=>openCredentialVault(directory,key,options).store(binding,credential)),
  read:(directory,binding,options)=>use(key=>openCredentialVault(directory,key,options).read(binding))
 });
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  if(process.argv.length!==2)throw unavailable();
  console.log(JSON.stringify(await createKeychainVaultAccess().check(),null,2));
 }catch{console.error('Vault wrapping key unavailable. Verify the separate local Keychain item and recovery plan. No keys changed.');process.exitCode=1;}
}
