// Operator-only read of the existing companion API. Never a grant or a mutation.
import {createHash} from 'node:crypto';
const origin='http://127.0.0.1:5105';
const prefix='vk-member-v1:';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const managed=/^vk-member-v1:[a-f0-9]{64}$/;
const fail=code=>{throw Error(code);};
export function personalKeyLabel(actor){
 if(typeof actor!=='string'||!uuid.test(actor))fail('invalid_actor');
 return prefix+createHash('sha256').update('vk-member-v1:'+actor).digest('hex');
}
function utc(value){
 // EF SQLite may return DateTime without Kind. Preserve uncertainty, never guess a zone.
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})?$/.test(value))fail('invalid_inventory');
 const wall=value.slice(0,19),wallTime=Date.parse(wall+'Z');
 if(!Number.isFinite(wallTime)||new Date(wallTime).toISOString().slice(0,19)!==wall)fail('invalid_inventory');
 if(!/(?:Z|[+-]\d{2}:\d{2})$/.test(value))return {expires_at:null,expiry_unknown:true};
 const time=Date.parse(value);if(!Number.isFinite(time))fail('invalid_inventory');return {expires_at:new Date(time).toISOString(),expiry_unknown:false};
}
export function normalizeKeyInventory(value){
 if(!Array.isArray(value)||value.length>10000)fail('invalid_inventory');
 const ids=new Set();return value.map(r=>{
  if(!r||typeof r!=='object'||!Number.isInteger(r.id)||r.id<1||r.id>2147483647||ids.has(r.id)||typeof r.name!=='string'||r.name.length>200||typeof r.isActive!=='boolean'||!Object.hasOwn(r,'expiresAt')||Object.hasOwn(r,'key'))fail('invalid_inventory');
  ids.add(r.id);
  return {id:r.id,label:managed.test(r.name)?r.name:null,is_active:r.isActive,...(r.expiresAt===null?{expires_at:null,expiry_unknown:false}:utc(r.expiresAt))};
 });
}
export async function fetchKeyInventory(master,request=fetch){
 if(typeof master!=='string'||master.length<16||master.length>512||/[^\x21-\x7e]/.test(master))fail('invalid_operator_credential');
 try{
  const r=await request(origin+'/Keys/GetAll',{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000),headers:{accept:'application/json','x-api-key':master}});
  if(r.status!==200||!r.headers.get('content-type')?.toLowerCase().includes('application/json')){await r.body?.cancel();fail('inventory_unavailable');}
  const reader=r.body?.getReader();if(!reader)fail('inventory_unavailable');
  const chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2*1024*1024)fail('inventory_too_large');chunks.push(value);}return normalizeKeyInventory(JSON.parse(Buffer.concat(chunks).toString('utf8')));}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 }catch{fail('inventory_unavailable');}
}
export function inspectPersonalKeys(actor,review,inventory,now=Date.now()){
 const label=personalKeyLabel(actor);if(!Number.isFinite(now))fail('invalid_time');
 const rows=inventory.filter(r=>r.label===label);
 const active=rows.filter(r=>r.is_active&&(r.expires_at===null||Date.parse(r.expires_at)>now));
 const expires=Date.parse(review?.valid_until??'');
 const approved=review?.state==='approved'&&review.membership_review==='manually_approved'&&Number.isSafeInteger(review.revision)&&review.revision>0&&Number.isFinite(expires)&&expires>now&&expires-now<=30*86400000&&new Date(expires).toISOString()===review.valid_until;
 const issues=[];
 if(active.length>1)issues.push('duplicate_active_keys');
 if(active.length&&!approved)issues.push('active_without_current_review');
 if(active.some(r=>r.expiry_unknown))issues.push('ambiguous_key_expiry');
 if(active.some(r=>!r.expiry_unknown&&(r.expires_at===null||approved&&Date.parse(r.expires_at)>expires)))issues.push('unbounded_or_excessive_expiry');
 return {format:'vk-key-inventory-audit-v1',status:issues.length?'review_required':active.length?'candidate_found':'no_active_candidate',membership_review:approved?'current':'not_current',candidate_count:rows.length,active_candidates:active.length,issues,api_access_enabled:false,keys_changed:0,ownership_verified:false};
}
