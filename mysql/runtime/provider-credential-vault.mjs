// Isolated encrypted credential storage. No OS key retrieval, provider calls or access grants.
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {lstatSync,openSync,fstatSync,readFileSync,writeFileSync,closeSync,constants} from 'node:fs';
import {join} from 'node:path';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const keyPattern=/^ak_[a-f0-9]{64}$/;
const fail=code=>{throw Error(code);};
function context(binding,now){
 if(!binding||binding.state!=='recorded'||![binding.actor,binding.installation,binding.operation].every(v=>typeof v==='string'&&uuid.test(v))||!Number.isSafeInteger(binding.membership_revision)||binding.membership_revision<1||!Number.isInteger(binding.key_id)||binding.key_id<1||binding.key_id>2147483647||typeof binding.expires_at!=='string'||!Number.isFinite(Date.parse(binding.expires_at))||new Date(binding.expires_at).toISOString()!==binding.expires_at||!Number.isFinite(now)||Date.parse(binding.expires_at)<=now)fail('credential_binding_invalid');
 return Buffer.from(JSON.stringify(['vk-credential-v1',binding.actor,binding.installation,binding.operation,binding.membership_revision,binding.key_id,binding.expires_at]),'utf8');
}
function directoryCheck(directory){const s=lstatSync(directory);if(typeof process.getuid!=='function'||process.getuid()===0||!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0)fail('unsafe_credential_path');}
function decode(value,bytes){if(typeof value!=='string'||!new RegExp('^[a-f0-9]{'+bytes*2+'}$').test(value))fail('credential_unavailable');return Buffer.from(value,'hex');}
export function openCredentialVault(directory,wrappingKey,{now=Date.now}={}){
 if(!Buffer.isBuffer(wrappingKey)||wrappingKey.length!==32)fail('invalid_wrapping_key');
 directoryCheck(directory);
 const file=b=>join(directory,'credential-'+b.operation+'.json');
 function store(binding,key){
  const aad=context(binding,now());directoryCheck(directory);
  if(typeof key!=='string'||!keyPattern.test(key))fail('invalid_personal_credential');
  const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',wrappingKey,nonce);cipher.setAAD(aad);
  const encrypted=Buffer.concat([cipher.update(key,'utf8'),cipher.final()]);
  const envelope={format:'vk-credential-v1',nonce:nonce.toString('hex'),tag:cipher.getAuthTag().toString('hex'),ciphertext:encrypted.toString('hex')};
  try{writeFileSync(file(binding),JSON.stringify(envelope)+'\n',{flag:'wx',mode:0o600,flush:true});}catch{fail('credential_store_failed');}
  return {stored:true,api_access_enabled:false};
 }
 function read(binding){
  const aad=context(binding,now());let fd;
  try{
   directoryCheck(directory);fd=openSync(file(binding),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
   const s=fstatSync(fd);if(!s.isFile()||s.nlink!==1||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size>1024||s.size<1)fail('credential_unavailable');
   const buffer=readFileSync(fd);if(buffer.length>1024)fail('credential_unavailable');
   const e=JSON.parse(buffer.toString('utf8'));if(!e||Object.keys(e).length!==4||e.format!=='vk-credential-v1')fail('credential_unavailable');
   const decipher=createDecipheriv('aes-256-gcm',wrappingKey,decode(e.nonce,12));decipher.setAAD(aad);decipher.setAuthTag(decode(e.tag,16));
   const key=Buffer.concat([decipher.update(decode(e.ciphertext,67)),decipher.final()]).toString('utf8');
   if(!keyPattern.test(key))fail('credential_unavailable');return key;
  }catch{fail('credential_unavailable');}finally{if(fd!==undefined)closeSync(fd);}
 }
 return {store,read};
}
