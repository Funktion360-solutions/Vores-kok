import {createHash} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket,ResultSetHeader} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
import {shortcutOptions,defaultShortcuts,maxShortcuts} from './ui/shortcut-state.js';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const validToken=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
const fail=(s:number,c:string)=>new RecipeError(s,c);
const hash=(token:string)=>createHash('sha256').update(token,'ascii').digest();
export function accountFields(input:unknown){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>k!=='display_name'))throw fail(400,'invalid_account_request');
 const v=(input as {display_name?:unknown}).display_name;
 if(typeof v!=='string'||/[\u0000-\u001f\u007f]/.test(v)||!v.trim()||[...v.trim()].length>80)throw fail(400,'invalid_account_request');
 return {display_name:v.trim()};
}
// Profile lock serializes account operations and session issuance. No arbitrary actor from request.
async function accountTransaction<T>(db:Pool,actor:string,token:unknown,fn:(conn:PoolConnection,current:Buffer)=>Promise<T>):Promise<T>{
 if(!uuid.test(actor)||!validToken(token))throw fail(401,'authentication_required');
 const current=hash(token),conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [profiles]=await conn.execute<RowDataPacket[]>('SELECT id FROM profiles WHERE id=? FOR UPDATE',[actor]);
  if(!profiles.length)throw fail(401,'authentication_required');
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT s.user_id FROM app_sessions s JOIN identity_links i ON i.issuer=s.issuer AND i.subject=s.subject AND i.user_id=s.user_id WHERE s.user_id=? AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP(6) FOR UPDATE`,[actor,current]);
  if(!rows.length)throw fail(401,'authentication_required');
  const result=await fn(conn,current);await conn.commit();return result;
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
export async function getAccount(db:Pool,actor:string,token:unknown){
 return accountTransaction(db,actor,token,async conn=>{
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT p.display_name,p.locale,DATE_FORMAT(p.created_at,'%Y-%m-%dT%H:%i:%sZ') AS created_at,
   (SELECT COUNT(*) FROM identity_links i WHERE i.user_id=p.id) AS linked_identities,
   (SELECT COUNT(*) FROM household_members m WHERE m.user_id=p.id) AS household_count FROM profiles p WHERE p.id=?`,[actor]);
  const r=rows[0];return {display_name:r.display_name,locale:r.locale,created_at:r.created_at,linked_identities:Number(r.linked_identities),household_count:Number(r.household_count)};
 });
}
export async function updateAccount(db:Pool,actor:string,token:unknown,input:unknown){
 const v=accountFields(input);
 return accountTransaction(db,actor,token,async conn=>{
  await conn.execute('UPDATE profiles SET display_name=?,updated_at=UTC_TIMESTAMP(6) WHERE id=?',[v.display_name,actor]);return v;
 });
}
export async function listSessions(db:Pool,actor:string,token:unknown){
 return accountTransaction(db,actor,token,async(conn,current)=>{
  // Expose an independently derived opaque selector, never the token hash or issuer/subject.
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT LOWER(SHA2(CONCAT('vk-session-selector-v1:',HEX(s.token_hash)),256)) AS selector,
   DATE_FORMAT(s.created_at,'%Y-%m-%dT%H:%i:%sZ') AS created_at,DATE_FORMAT(s.expires_at,'%Y-%m-%dT%H:%i:%sZ') AS expires_at,
   (s.token_hash=?) AS is_current
   FROM app_sessions s JOIN identity_links i ON i.issuer=s.issuer AND i.subject=s.subject AND i.user_id=s.user_id
   WHERE s.user_id=? AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP(6)
   ORDER BY is_current DESC,s.created_at DESC,s.token_hash LIMIT 101`,[current,actor]);
  if(rows.length>100)throw fail(409,'session_limit');
  return rows.map(r=>({selector:r.selector,created_at:r.created_at,expires_at:r.expires_at,is_current:Boolean(r.is_current)}));
 });
}
export async function revokeOtherSession(db:Pool,actor:string,token:unknown,selector:unknown){
 if(typeof selector!=='string'||! /^[a-f0-9]{64}$/.test(selector))throw fail(400,'invalid_session_selector');
 return accountTransaction(db,actor,token,async(conn,current)=>{
  const [r]=await conn.execute<ResultSetHeader>(`UPDATE app_sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE user_id=? AND token_hash<>? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP(6) AND LOWER(SHA2(CONCAT('vk-session-selector-v1:',HEX(token_hash)),256))=?`,[actor,current,selector]);
  if(r.affectedRows!==1)throw fail(404,'session_not_found');return {revoked:true};
 });
}
export async function revokeAllOtherSessions(db:Pool,actor:string,token:unknown){
 return accountTransaction(db,actor,token,async(conn,current)=>{
  const [r]=await conn.execute<ResultSetHeader>('UPDATE app_sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE user_id=? AND token_hash<>? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP(6)',[actor,current]);return {revoked_count:r.affectedRows};
 });
}

function validatedShortcuts(value:unknown):string[]{
 if(!Array.isArray(value)||value.length>maxShortcuts||value.some(v=>typeof v!=='string'||!shortcutOptions.includes(v))||new Set(value).size!==value.length)throw fail(400,'invalid_shortcuts');
 return [...value];
}
export function shortcutFields(input:unknown){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==2||Object.keys(input).some(k=>!['shortcuts','expected'].includes(k)))throw fail(400,'invalid_shortcuts');
 const v=input as {shortcuts?:unknown;expected?:unknown};
 return {shortcuts:validatedShortcuts(v.shortcuts),expected:validatedShortcuts(v.expected)};
}
async function readShortcuts(conn:PoolConnection,actor:string):Promise<string[]>{
 let rows:RowDataPacket[];
 try{[rows]=await conn.execute<RowDataPacket[]>('SELECT CAST(kitchen_shortcuts AS CHAR) AS shortcuts FROM profiles WHERE id=?',[actor]);}
 catch(e){if((e as {code?:string})?.code==='ER_BAD_FIELD_ERROR')throw fail(503,'shortcuts_schema_pending');throw e;}
 if(!rows.length)throw fail(401,'authentication_required');
 if(rows[0].shortcuts===null)return [...defaultShortcuts];
 try{return validatedShortcuts(JSON.parse(rows[0].shortcuts));}catch{throw fail(503,'invalid_stored_shortcuts');}
}
export async function getShortcuts(db:Pool,actor:string,token:unknown){
 return accountTransaction(db,actor,token,async conn=>({shortcuts:await readShortcuts(conn,actor)}));
}
export async function updateShortcuts(db:Pool,actor:string,token:unknown,input:unknown){
 const v=shortcutFields(input);
 return accountTransaction(db,actor,token,async conn=>{
  const before=await readShortcuts(conn,actor);
  if(JSON.stringify(before)!==JSON.stringify(v.expected))throw fail(409,'shortcuts_changed');
  await conn.execute('UPDATE profiles SET kitchen_shortcuts=?,updated_at=UTC_TIMESTAMP(6) WHERE id=?',[JSON.stringify(v.shortcuts),actor]);
  return {shortcuts:v.shortcuts};
 });
}
