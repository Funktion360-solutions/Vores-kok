// Fixed local companion administration adapter. Not wired to any CLI, runtime or HTTP endpoint.
// Trusted local callers must separately enforce operator authority, content rights and entitlement.
// An uncertain mutation must never be automatically retried. No actual request is made by importing this module.
import {personalKeyLabel,fetchKeyInventory} from './provider-key-inventory.mjs';
const origin='http://127.0.0.1:5105';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const keyPattern=/^ak_[a-f0-9]{64}$/;
const fail=()=>{throw Error('companion_key_operation_unconfirmed');};
const isId=v=>typeof v==='string'&&uuid.test(v);
const isKeyId=v=>Number.isInteger(v)&&v>0&&v<=2147483647;
const timestamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v;
function validate(binding,state,now){
 if(!binding||binding.state!==state||![binding.actor,binding.installation,binding.operation].every(isId)||!Number.isSafeInteger(binding.membership_revision)||binding.membership_revision<1||!timestamp(binding.expires_at)||!Number.isFinite(now))fail();
 if(state==='reserved'&&(binding.key_id!==null||Date.parse(binding.expires_at)<=now||Date.parse(binding.expires_at)-now>30*86400000))fail();
 if(state==='uncertain'&&!isKeyId(binding.key_id))fail();
 return Object.freeze({...binding});
}
const note=b=>'vk-operation-v2:'+b.operation;
function payload(b,active){return {name:personalKeyLabel(b.actor),contactName:null,contactNote:note(b),expiresAt:b.expires_at,...(active===undefined?{}:{isActive:active})};}
function metadata(r,b,{created=false}={}){
 if(!r||typeof r!=='object'||Array.isArray(r)||!isKeyId(r.id)||!created&&r.id!==b.key_id||r.name!==personalKeyLabel(b.actor)||r.contactName!==null||r.contactNote!==note(b)||typeof r.isActive!=='boolean'||typeof r.expiresAt!=='string')fail();
 // Never infer a timezone for an unspecified EF/SQLite DateTime.
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?Z$/.test(r.expiresAt)||!Number.isFinite(Date.parse(r.expiresAt))||new Date(r.expiresAt).toISOString()!==b.expires_at)fail();
 if(!created&&Object.hasOwn(r,'key'))fail();
 return {id:r.id,label:r.name,is_active:r.isActive,expires_at:b.expires_at,expiry_unknown:false};
}
async function json(response,status){
 if(response.status!==status||!response.headers.get('content-type')?.toLowerCase().includes('application/json')){await response.body?.cancel();fail();}
 const reader=response.body?.getReader();if(!reader)fail();
 const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>64*1024)fail();chunks.push(value);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function createCompanionKeyIssuer({readMaster,verifyInstallation,authorizeOperation,request,now=Date.now}){
 if([readMaster,verifyInstallation,authorizeOperation,request].some(v=>typeof v!=='function'))fail();
 async function authorization(b,action){
  if(await verifyInstallation(b.installation)!==true||await authorizeOperation(b,action)!==true)fail();
 }
 async function master(b,action){
  await authorization(b,action);
  const key=await readMaster();
  if(typeof key!=='string'||key.length<16||key.length>512||/[^\x21-\x7e]/.test(key))fail();
  return key;
 }
 async function call(b,action,path,method,status,data){
  const key=await master(b,action);
  const response=await request(origin+path,{method,redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000),headers:{accept:'application/json','x-api-key':key,...(data===undefined?{}:{'content-type':'application/json'})},...(data===undefined?{}:{body:JSON.stringify(data)})});
  return {value:await json(response,status),master:key};
 }
 async function guard(fn){try{return await fn();}catch{fail();}}
 return Object.freeze({
  create:binding=>guard(async()=>{
   const b=validate(binding,'reserved',now());
   const inventory=await fetchKeyInventory(await master(b,'issue'),request);
   // Any active candidate, even an expired or ambiguous one, requires explicit reconciliation.
   if(inventory.some(r=>r.label===personalKeyLabel(b.actor)&&r.is_active))fail();
   if(Date.parse(b.expires_at)<=now())fail();
   const {value,master:used}=await call(b,'issue','/Keys/Create','POST',201,payload(b));
   const observed=metadata(value,b,{created:true});
   if(!observed.is_active||typeof value.key!=='string'||!keyPattern.test(value.key)||value.key===used||inventory.some(r=>r.id===observed.id))fail();
   return {receipt:{installation:b.installation,key_id:observed.id,expires_at:b.expires_at},credential:value.key};
  }),
  disable:binding=>guard(async()=>{
   const b=validate(binding,'uncertain',now()),path='/Keys/GetById/'+b.key_id;
   const before=metadata((await call(b,'revoke',path,'GET',200)).value,b);
   if(before.is_active){
    const changed=metadata((await call(b,'revoke','/Keys/Update/'+b.key_id,'PUT',200,payload(b,false))).value,b);
    if(changed.is_active)fail();
   }
   const after=metadata((await call(b,'revoke',path,'GET',200)).value,b);
   if(after.is_active)fail();
   return {installation:b.installation,key_id:b.key_id,is_active:false};
  })
 });
}
