// Operator-only membership review register. No provider calls, credentials or grants.
import {DatabaseSync} from 'node:sqlite';
import {emptyPersonalWorkspace,validatePersonalWorkspace,personalWorkspaceSnapshot} from './ui/personal-catalog-state.js';
import {verificationStatus} from './provider-membership-verification.mjs';
import {membershipAnalytics} from './provider-membership-analytics.mjs';
import {mkdirSync,lstatSync,openSync,closeSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const maxAge=30*24*60*60*1000;
const fail=code=>{throw Error(code);};
function id(value){if(typeof value!=='string'||!uuid.test(value))fail('invalid_id');return value;}
function stamp(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))fail('invalid_time');const d=new Date(value);if(!Number.isFinite(d.getTime())||d.toISOString()!==value)fail('invalid_time');return value;}
function privatePath(path,dir){const s=lstatSync(path);if((dir?!s.isDirectory():!s.isFile()||s.nlink!==1)||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0)fail('unsafe_register_path');}
export function registerPath(){return join(homedir(),'Library','Application Support','dk.funktion360.voreskok.memberships');}
export function openMembershipRegister(directory,{initialize=false,now=Date.now}={}){
 if(typeof process.getuid!=='function'||process.getuid()===0)fail('requires_nonroot_operator');
 if(initialize){try{mkdirSync(directory,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}}
 privatePath(directory,true);const path=join(directory,'membership.sqlite');
 if(initialize){try{closeSync(openSync(path,'wx',0o600));}catch(e){if(e.code!=='EEXIST')throw e;}}
 privatePath(path,false);
 // Refuse unexpected journal modes; private directory protects SQLite sidecars.
 const db=new DatabaseSync(path);
 try{
  db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;');
  if(db.prepare('PRAGMA journal_mode').get().journal_mode!=='delete')fail('unexpected_journal_mode');
  if(initialize)db.exec(`BEGIN IMMEDIATE;
   CREATE TABLE IF NOT EXISTS membership(actor TEXT PRIMARY KEY, state TEXT NOT NULL CHECK(state IN ('pending','approved','rejected','revoked')), revision INTEGER NOT NULL CHECK(revision>0), changed_at TEXT NOT NULL, valid_until TEXT, evidence_ref TEXT, CHECK((state='approved' AND valid_until IS NOT NULL AND evidence_ref IS NOT NULL) OR (state<>'approved' AND valid_until IS NULL AND evidence_ref IS NULL))) STRICT;
   CREATE TABLE IF NOT EXISTS review_event(seq INTEGER PRIMARY KEY,actor TEXT NOT NULL REFERENCES membership(actor),revision INTEGER NOT NULL,action TEXT NOT NULL,at TEXT NOT NULL,UNIQUE(actor,revision)) STRICT;
   COMMIT;`);
  db.prepare('SELECT actor,state,revision,changed_at,valid_until,evidence_ref FROM membership LIMIT 0').all();
  db.prepare('SELECT seq,actor,revision,action,at FROM review_event LIMIT 0').all();
 }catch(e){db.close();throw e;}
 const row=actor=>db.prepare('SELECT * FROM membership WHERE actor=?').get(actor);
 const time=()=>stamp(new Date(now()).toISOString());
 const effective=(r,at)=>!r?'not_requested':r.state==='approved'&&r.valid_until<=at?'expired':r.state;
 function status(actor){id(actor);const r=row(actor),at=time(),state=effective(r,at);const result={state,revision:r?.revision??0,changed_at:r?.changed_at??null,valid_until:r?.valid_until??null,membership_review:state==='approved'?'manually_approved':'not_currently_approved',provider_live_verified:false,api_access_enabled:false};return {...result,verification:verificationStatus(result,Date.parse(at))};}
 function transition(actor,action,revision,review={}){
  id(actor);if(!Number.isSafeInteger(revision)||revision<0)fail('invalid_revision');
  if(!['request','approve','renew','reject','revoke','withdraw'].includes(action))fail('invalid_action');
  const keys=Object.keys(review);if(['approve','renew'].includes(action)?(keys.length!==2||!keys.includes('valid_until')||!keys.includes('evidence_ref')):keys.length!==0)fail('invalid_review');
  db.exec('BEGIN IMMEDIATE');
  try{
   const at=time(),r=row(actor),state=effective(r,at);if((r?.revision??0)!==revision)fail('stale_revision');
   let next,until=null,evidence=null;
   if(action==='request'&&['not_requested','expired','rejected','revoked'].includes(state))next='pending';
   else if(action==='approve'&&state==='pending'){until=stamp(review.valid_until);evidence=id(review.evidence_ref);if(until<=at||Date.parse(until)-Date.parse(at)>maxAge)fail('invalid_review_expiry');next='approved';}
   else if(action==='renew'&&state==='approved'&&verificationStatus({state,revision:r.revision,membership_review:'manually_approved',valid_until:r.valid_until},Date.parse(at)).renewal_due){until=stamp(review.valid_until);evidence=id(review.evidence_ref);if(until<=r.valid_until||Date.parse(until)-Date.parse(at)>maxAge)fail('invalid_review_expiry');if(evidence===r.evidence_ref)fail('fresh_evidence_required');next='approved';}
   else if(action==='reject'&&state==='pending')next='rejected';
   else if(action==='withdraw'&&state==='pending')next='revoked';
   else if(action==='revoke'&&['pending','approved','expired'].includes(state))next='revoked';
   else fail('invalid_transition');
   const rev=revision+1;
   db.prepare('INSERT INTO membership(actor,state,revision,changed_at,valid_until,evidence_ref) VALUES(?,?,?,?,?,?) ON CONFLICT(actor) DO UPDATE SET state=excluded.state,revision=excluded.revision,changed_at=excluded.changed_at,valid_until=excluded.valid_until,evidence_ref=excluded.evidence_ref').run(actor,next,rev,at,until,evidence);
   db.prepare('INSERT INTO review_event(actor,revision,action,at) VALUES(?,?,?,?)').run(actor,rev,action,at);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return status(actor);
 }
 function audit(actor){id(actor);return db.prepare('SELECT revision,action,at FROM review_event WHERE actor=? ORDER BY seq DESC LIMIT 50').all(actor).map(r=>({...r}));}
 function pending(){const rows=db.prepare("SELECT actor,revision,changed_at FROM membership WHERE state='pending' ORDER BY changed_at,actor LIMIT 101").all();return {items:rows.slice(0,100).map(r=>({...r})),has_more:rows.length>100};}
 function snapshot(actor){
  id(actor);db.exec('BEGIN');try{const result={...status(actor),history:audit(actor)};db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}
 }
 function overview(at=time()){const rows=db.prepare("SELECT CASE WHEN state='approved' AND valid_until<=? THEN 'expired' ELSE state END AS effective_state, COUNT(*) AS n FROM membership GROUP BY effective_state").all(at);
  const counts={pending:0,approved:0,rejected:0,revoked:0,expired:0};
  for(const r of rows){if(!Object.hasOwn(counts,r.effective_state))fail('invalid_state');counts[r.effective_state]=Number(r.n);}
  return {format:'vk-membership-overview-v1',as_of:at,counts,total:Object.values(counts).reduce((a,b)=>a+b,0),api_access_enabled:false};
 }
 function adminPage(state='pending',page=1){
  if(!['all','pending','approved','rejected','revoked','expired'].includes(state)||!Number.isInteger(page)||page<1||page>1000)fail('invalid_admin_filter');
  db.exec('BEGIN');try{
   const at=time(),summary=overview(at);
   const rows=db.prepare("SELECT actor,revision,changed_at,valid_until,state FROM (SELECT actor,revision,changed_at,valid_until,CASE WHEN state='approved' AND valid_until<=? THEN 'expired' ELSE state END AS state FROM membership) WHERE (?='all' OR state=?) ORDER BY changed_at DESC,actor LIMIT 21 OFFSET ?").all(at,state,state,(page-1)*20);
   const result={...summary,analytics:membershipAnalytics(db,at),items:rows.slice(0,20).map(r=>({...r})),has_more:rows.length>20};
   db.exec('COMMIT');return result;
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 function analytics(){db.exec('BEGIN');try{const result=membershipAnalytics(db,time());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}
 // Additive schema only on explicit authorized save; existing backups remain readable.
 function workspace(actor){
  id(actor);
  const exists=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='personal_workspace'").get();
  const stored=exists?db.prepare('SELECT version,payload FROM personal_workspace WHERE actor=?').get(actor):null;
  if(!stored)return {format:'vk-personal-workspace-v1',version:0,workspace:emptyPersonalWorkspace()};
  if(typeof stored.payload!=='string'||Buffer.byteLength(stored.payload)>65536)fail('invalid_workspace_payload');
  return personalWorkspaceSnapshot({format:'vk-personal-workspace-v1',version:stored.version,workspace:JSON.parse(stored.payload)});
 }
 function saveWorkspace(actor,expected,input){
  id(actor);if(!Number.isSafeInteger(expected)||expected<0||expected>=Number.MAX_SAFE_INTEGER)fail('invalid_workspace_revision');
  const next=validatePersonalWorkspace(input),payload=JSON.stringify(next);if(Buffer.byteLength(payload)>65536)fail('invalid_workspace_payload');
  db.exec('BEGIN IMMEDIATE');
  try{
   if(status(actor).state!=='approved')fail('workspace_denied');
   if(workspace(actor).version!==expected)fail('workspace_conflict');
   db.exec('CREATE TABLE IF NOT EXISTS personal_workspace(actor TEXT PRIMARY KEY REFERENCES membership(actor),version INTEGER NOT NULL CHECK(version>0),payload TEXT NOT NULL CHECK(length(payload)<=65536)) STRICT');
   db.prepare('INSERT INTO personal_workspace(actor,version,payload) VALUES(?,?,?) ON CONFLICT(actor) DO UPDATE SET version=excluded.version,payload=excluded.payload').run(actor,expected+1,payload);
   db.exec('COMMIT');return {format:'vk-personal-workspace-v1',version:expected+1,workspace:next};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 return {status,transition,audit,pending,snapshot,overview,adminPage,analytics,workspace,saveWorkspace,close:()=>db.close()};
}
