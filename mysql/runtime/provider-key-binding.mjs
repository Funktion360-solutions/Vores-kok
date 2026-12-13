// Standalone metadata register for future issuance. No network, secrets or access grants.
import {DatabaseSync} from 'node:sqlite';
import {lstatSync,openSync,closeSync} from 'node:fs';
import {join} from 'node:path';
import {planPersonalKey} from './provider-key-policy.mjs';
import {personalKeyLabel} from './provider-key-inventory.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const fail=code=>{throw Error(code);};
function id(v){if(typeof v!=='string'||!uuid.test(v))fail('invalid_id');return v;}
function stamp(v){if(typeof v!=='string'||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)fail('invalid_time');return v;}
function keyId(v){if(!Number.isInteger(v)||v<1||v>2147483647)fail('invalid_key_id');return v;}
function privatePath(path,dir){const s=lstatSync(path);if((dir?!s.isDirectory():!s.isFile()||s.nlink!==1)||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0)fail('unsafe_binding_path');}
export function openKeyBindings(directory,{initialize=false,now=Date.now}={}){
 if(typeof process.getuid!=='function'||process.getuid()===0)fail('requires_nonroot_operator');
 privatePath(directory,true);const path=join(directory,'key-bindings.sqlite');
 if(initialize){try{closeSync(openSync(path,'wx',0o600));}catch(e){if(e.code!=='EEXIST')throw e;}}
 privatePath(path,false);const db=new DatabaseSync(path);
 try{
  db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000;');
  if(db.prepare('PRAGMA journal_mode').get().journal_mode!=='delete')fail('unexpected_journal_mode');
  if(initialize)db.exec(`BEGIN IMMEDIATE;
   CREATE TABLE IF NOT EXISTS binding(operation TEXT PRIMARY KEY, actor TEXT NOT NULL, installation TEXT NOT NULL, membership_revision INTEGER NOT NULL CHECK(membership_revision>0), expires_at TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('reserved','recorded','uncertain','retired')), key_id INTEGER, changed_at TEXT NOT NULL, CHECK(state<>'recorded' OR key_id IS NOT NULL), CHECK(state<>'retired' OR key_id IS NOT NULL), UNIQUE(installation,key_id)) STRICT;
   CREATE UNIQUE INDEX IF NOT EXISTS one_open_binding ON binding(actor) WHERE state<>'retired';
   CREATE TABLE IF NOT EXISTS binding_event(seq INTEGER PRIMARY KEY, operation TEXT NOT NULL REFERENCES binding(operation), action TEXT NOT NULL, at TEXT NOT NULL) STRICT;
   COMMIT;`);
  db.prepare('SELECT operation,actor,installation,membership_revision,expires_at,state,key_id,changed_at FROM binding LIMIT 0').all();
  db.prepare('SELECT seq,operation,action,at FROM binding_event LIMIT 0').all();
 }catch(e){db.close();throw e;}
 const time=()=>stamp(new Date(now()).toISOString());
 const row=operation=>db.prepare('SELECT * FROM binding WHERE operation=?').get(id(operation));
 const current=actor=>db.prepare("SELECT * FROM binding WHERE actor=? AND state<>'retired'").get(id(actor));
 const event=(op,action,at)=>db.prepare('INSERT INTO binding_event(operation,action,at) VALUES(?,?,?)').run(op,action,at);
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}
 function reserve(actor,installation,operation,review,expiry){
  id(actor);id(installation);id(operation);stamp(expiry);
  return tx(()=>{const at=time(),plan=planPersonalKey(review,Date.parse(at));
   if(plan.membership_revision===null||expiry<=at||expiry>plan.latest_key_expiry)fail('review_not_current');
   if(current(actor)||row(operation))fail('binding_already_reserved');
   db.prepare("INSERT INTO binding(operation,actor,installation,membership_revision,expires_at,state,key_id,changed_at) VALUES(?,?,?,?,?,'reserved',NULL,?)").run(operation,actor,installation,plan.membership_revision,expiry,at);
   event(operation,'reserve',at);return {...row(operation)};
  });
 }
 // Future trusted issuer must supply metadata from the actual creation response, never a secret.
 function recordReceipt(operation,receipt,review){
  if(!receipt||typeof receipt!=='object'||Array.isArray(receipt)||Object.keys(receipt).length!==3||!['installation','key_id','expires_at'].every(k=>Object.hasOwn(receipt,k)))fail('invalid_receipt');
  id(receipt.installation);keyId(receipt.key_id);stamp(receipt.expires_at);
  return tx(()=>{const r=row(operation),at=time(),plan=planPersonalKey(review,Date.parse(at));
   if(!r||r.state!=='reserved')fail('invalid_binding_state');
   if(receipt.installation!==r.installation||receipt.expires_at!==r.expires_at||r.membership_revision!==plan.membership_revision||r.expires_at<=at||r.expires_at>plan.latest_key_expiry)fail('receipt_requires_reconciliation');
   if(db.prepare('SELECT operation FROM binding WHERE installation=? AND key_id=?').get(r.installation,receipt.key_id))fail('key_already_recorded');
   db.prepare("UPDATE binding SET state='recorded',key_id=?,changed_at=? WHERE operation=?").run(receipt.key_id,at,operation);event(operation,'record_receipt',at);return {...row(operation)};
  });
 }
 function hold(operation){return tx(()=>{const r=row(operation),at=time();if(!r||!['reserved','recorded'].includes(r.state))fail('invalid_binding_state');db.prepare("UPDATE binding SET state='uncertain',changed_at=? WHERE operation=?").run(at,operation);event(operation,'hold',at);return {...row(operation)};});}
 // Trusted receipt recovery only. Record a known ID without granting access when the review
 // changed or storage failed. Unknown/missing receipts remain unresolved; never guess an ID.
 function holdReceipt(operation,receipt){
  if(!receipt||typeof receipt!=='object'||Array.isArray(receipt)||Object.keys(receipt).length!==3||!['installation','key_id','expires_at'].every(k=>Object.hasOwn(receipt,k)))fail('invalid_receipt');
  id(receipt.installation);keyId(receipt.key_id);stamp(receipt.expires_at);
  return tx(()=>{const r=row(operation),at=time();
   if(!r||!['reserved','recorded','uncertain'].includes(r.state)||r.installation!==receipt.installation||r.expires_at!==receipt.expires_at||r.key_id!==null&&r.key_id!==receipt.key_id)fail('receipt_requires_reconciliation');
   if(db.prepare('SELECT operation FROM binding WHERE installation=? AND key_id=? AND operation<>?').get(r.installation,receipt.key_id,operation))fail('key_already_recorded');
   if(r.state==='uncertain'&&r.key_id===receipt.key_id)return {...r};
   db.prepare("UPDATE binding SET state='uncertain',key_id=?,changed_at=? WHERE operation=?").run(receipt.key_id,at,operation);
   event(operation,'hold_receipt',at);return {...row(operation)};
  });
 }
 // Only records an inactive observation; does not revoke a remote key. Unknown IDs cannot be retired.
 function retire(operation,observation){return tx(()=>{const r=row(operation),at=time();if(!r||!['recorded','uncertain'].includes(r.state)||r.key_id===null)fail('invalid_binding_state');
  if(!observation||Object.keys(observation).length!==3||observation.installation!==r.installation||observation.key_id!==r.key_id||observation.is_active!==false)fail('inactive_observation_required');
  db.prepare("UPDATE binding SET state='retired',changed_at=? WHERE operation=?").run(at,operation);event(operation,'retire',at);return {...row(operation)};
 });}
 function status(actor){const r=current(actor);return r?{...r}:null;}
 function audit(operation){id(operation);return db.prepare('SELECT action,at FROM binding_event WHERE operation=? ORDER BY seq DESC LIMIT 50').all(operation).map(r=>({...r}));}
 return {reserve,recordReceipt,hold,holdReceipt,retire,status,audit,close:()=>db.close()};
}
// Even a matching receipt and inventory do not prove entitlement or possession of a credential.
export function reconcileBinding(actor,installation,binding,review,inventory,now=Date.now()){
 id(actor);id(installation);const label=personalKeyLabel(actor),plan=planPersonalKey(review,now),issues=[];
 const candidates=inventory.filter(r=>r.label===label&&r.is_active&&(r.expires_at===null||Date.parse(r.expires_at)>now));
 if(!binding){if(candidates.length)issues.push('unbound_candidates');}
 else if(binding.actor!==actor||binding.installation!==installation)issues.push('binding_scope_mismatch');
 else{
  if(binding.state!=='recorded')issues.push('binding_not_confirmed');
  if(plan.membership_revision===null||binding.membership_revision!==plan.membership_revision||binding.expires_at>plan.latest_key_expiry||Date.parse(binding.expires_at)<=now)issues.push('membership_binding_stale');
  const match=inventory.find(r=>r.id===binding.key_id);
  if(!match||match.label!==label||!match.is_active||match.expiry_unknown||match.expires_at!==binding.expires_at||Date.parse(match.expires_at)<=now)issues.push('key_metadata_mismatch');
  if(candidates.some(r=>r.id!==binding.key_id))issues.push('unexpected_candidate');
 }
 return {format:'vk-key-binding-reconciliation-v1',status:issues.length?'review_required':binding?'metadata_consistent':'not_bound',issues,api_access_enabled:false,keys_changed:0,credential_verified:false};
}
