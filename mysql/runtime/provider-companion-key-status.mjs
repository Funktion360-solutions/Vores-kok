// Bounded loopback identity checks. No master credential is needed for normal catalog use.
import {personalKeyLabel} from './provider-key-inventory.mjs';
const origin='http://127.0.0.1:5105';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const keyPattern=/^ak_[a-f0-9]{64}$/;
const isId=v=>typeof v==='string'&&uuid.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
const canonical=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
async function get(path,credential,request){
 const r=await request(origin+path,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000),headers:{accept:'application/json','x-api-key':credential}});
 if(r.status!==200||!r.headers.get('content-type')?.toLowerCase().includes('application/json')){await r.body?.cancel();throw Error('key_status_unavailable');}
 const reader=r.body?.getReader();if(!reader)throw Error('key_status_unavailable');
 const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096)throw Error('key_status_unavailable');chunks.push(value);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function verifyCompanionInstallation(master,installation,request=fetch){
 try{
  if(!isId(installation)||typeof master!=='string'||master.length<16||master.length>512||/[^\x21-\x7e]/.test(master))return false;
  const r=await get('/Keys/Installation',master,request);
  return !!r&&Object.keys(r).length===2&&r.format==='vk-companion-installation-v1'&&r.installation===installation;
 }catch{return false;}
}
export async function verifyCompanionPersonalKey(credential,binding,request=fetch,now=Date.now){
 try{
  if(typeof credential!=='string'||!keyPattern.test(credential)||!binding||binding.state!=='recorded'||![binding.actor,binding.installation,binding.operation].every(isId)||!Number.isInteger(binding.key_id)||binding.key_id<1||binding.key_id>2147483647||!canonical(binding.expires_at)||Date.parse(binding.expires_at)<=now())return false;
  const r=await get('/api/v1/key-status',credential,request);
  return !!r&&Object.keys(r).length===7&&r.format==='vk-companion-personal-key-v1'&&r.installation===binding.installation&&r.keyId===binding.key_id&&r.name===personalKeyLabel(binding.actor)&&r.operation===binding.operation&&r.scope==='catalog_read'&&typeof r.expiresAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?Z$/.test(r.expiresAt)&&new Date(r.expiresAt).toISOString()===binding.expires_at&&Date.parse(binding.expires_at)>now();
 }catch{return false;}
}
