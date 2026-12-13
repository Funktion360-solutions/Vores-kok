// Owner-only private catalog pilot. The local permit is a documented operator attestation,
// not provider-side membership verification. No permission is inferred from an API key.
import {lstatSync,openSync,fstatSync,readFileSync,closeSync,constants} from 'node:fs';
import {join} from 'node:path';
import {readOperator} from './provider-membership-admin.mjs';
import {openMembershipRegister} from './provider-membership.mjs';
import {openKeyBindings} from './provider-key-binding.mjs';
import {createKeychainVaultAccess} from './provider-wrapping-key.mjs';
import {verifyCompanionPersonalKey} from './provider-companion-key-status.mjs';
import {planPersonalKey} from './provider-key-policy.mjs';
import {catalogOperationIdle} from './provider-catalog-operation-lock.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const id=x=>typeof x==='string'&&uuid.test(x)&&x!=='00000000-0000-0000-0000-000000000000';
const canonical=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const keyPattern=/^ak_[a-f0-9]{64}$/;
const fields=['format','actor','installation','membership_revision','valid_until','evidence_ref','scope'];
export function validatePrivateCatalogPermit(p,now=Date.now()){
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==fields.length||!fields.every(k=>Object.hasOwn(p,k))||p.format!=='vk-private-catalog-permit-v1'||p.scope!=='private_catalog_read'||![p.actor,p.installation,p.evidence_ref].every(id)||!Number.isSafeInteger(p.membership_revision)||p.membership_revision<1||!canonical(p.valid_until)||!Number.isFinite(now)||Date.parse(p.valid_until)<=now||Date.parse(p.valid_until)-now>30*86400000)throw Error('private_catalog_permit_invalid');
 return Object.fromEntries(fields.map(k=>[k,p[k]]));
}
export function readPrivateCatalogPermit(directory,now=Date.now()){
 const dir=lstatSync(directory);
 if(typeof process.getuid!=='function'||process.getuid()===0||!dir.isDirectory()||dir.isSymbolicLink()||dir.uid!==process.getuid()||(dir.mode&0o077)!==0)throw Error('private_catalog_permit_invalid');
 let fd;
 try{
  fd=openSync(join(directory,'personal-catalog-permit.json'),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const s=fstatSync(fd);
  if(!s.isFile()||s.nlink!==1||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size<1||s.size>2048)throw Error('private_catalog_permit_invalid');
  const raw=readFileSync(fd);if(raw.length>2048)throw Error('private_catalog_permit_invalid');
  return validatePrivateCatalogPermit(JSON.parse(raw.toString('utf8')),now);
 }finally{if(fd!==undefined)closeSync(fd);}
}
const bindingFields=['actor','installation','operation','membership_revision','expires_at','key_id','state'];
const same=(a,b,keys)=>a&&b&&keys.every(k=>a[k]===b[k]);
export function createPrivateCatalogResolver({readPermit,readOwner,readReview,readBinding,readCredential,verifyKey,now=Date.now}){
 if([readPermit,readOwner,readReview,readBinding,readCredential,verifyKey,now].some(x=>typeof x!=='function'))throw Error('private_catalog_not_configured');
 async function context(actor){
  if(!id(actor)||await readOwner()!==actor)throw Error('private_catalog_denied');
  const p=validatePrivateCatalogPermit(await readPermit(),now());
  if(p.actor!==actor)throw Error('private_catalog_denied');
  const review=await readReview(actor),plan=planPersonalKey(review,now());
  if(plan.membership_revision!==p.membership_revision||p.valid_until>plan.latest_key_expiry)throw Error('private_catalog_denied');
  const b=await readBinding(actor);
  if(!b||b.actor!==actor||b.installation!==p.installation||b.membership_revision!==p.membership_revision||b.state!=='recorded'||!id(b.operation)||!canonical(b.expires_at)||b.expires_at>p.valid_until||Date.parse(b.expires_at)<=now()||!Number.isInteger(b.key_id)||b.key_id<1||b.key_id>2147483647)throw Error('private_catalog_denied');
  return {permit:p,binding:Object.fromEntries(bindingFields.map(k=>[k,b[k]]))};
 }
 return async actor=>{
  try{
   const first=await context(actor);
   const credential=await readCredential(first.binding);
   if(typeof credential!=='string'||!keyPattern.test(credential)||await verifyKey(credential,first.binding)!==true)return null;
   const last=await context(actor);
   if(!same(first.permit,last.permit,fields)||!same(first.binding,last.binding,bindingFields))return null;
   return {actor,installation:last.binding.installation,operation:last.binding.operation,revision:last.binding.membership_revision,expires_at:last.binding.expires_at,credential,scope:'catalog_read'};
  }catch{return null;}
 };
}
function withRegister(open,fn){const db=open();try{return fn(db);}finally{db.close();}}
// No implicit initialization, no public/multiuser enable switch, no master read in web runtime.
// The permit can be installed only through a separately reviewed local operator procedure.
export function createLocalPrivateCatalogResolver(directory){
 const vault=createKeychainVaultAccess();
 const resolve=createPrivateCatalogResolver({
  readPermit:()=>{if(!catalogOperationIdle(directory))throw Error('operator_operation_locked');return readPrivateCatalogPermit(directory);},readOwner:()=>readOperator(directory),
  readReview:actor=>withRegister(()=>openMembershipRegister(directory),r=>r.status(actor)),
  readBinding:actor=>withRegister(()=>openKeyBindings(directory),r=>r.status(actor)),
  readCredential:b=>vault.read(directory,b),
  verifyKey:(credential,b)=>verifyCompanionPersonalKey(credential,b)
 });
 return actor=>process.platform==='darwin'?resolve(actor):Promise.resolve(null);
}
