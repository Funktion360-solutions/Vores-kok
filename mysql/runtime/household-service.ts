import {randomUUID,randomBytes,createHash} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket} from 'mysql2/promise';
import {accountFields} from './account-service.ts';
import type {InviteIntent} from './invite-intent.ts';
import type {VerifiedIdentity} from './sessions.ts';
import {RecipeError} from './recipe-service.ts';
type Role='owner'|'admin'|'member'|'viewer';
type Grant=Exclude<Role,'owner'>;
const fail=(status:number,code:string)=>new RecipeError(status,code);
const invalid=()=>fail(400,'invalid_household_request');
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function id(v:string){if(typeof v!=='string'||!uuid.test(v))throw invalid();return v;}
function obj(v:unknown,keys:string[]):Record<string,unknown>{
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw invalid();return v as Record<string,unknown>;
}
function grant(v:unknown):Grant{if(v!=='admin'&&v!=='member'&&v!=='viewer')throw invalid();return v;}
function name(v:unknown){if(typeof v!=='string'||!v.trim()||[...v.trim()].length>100||v.includes('\u0000'))throw invalid();return v.trim();}
function hash(token:string){return createHash('sha256').update(token,'ascii').digest('hex');}
interface Member extends RowDataPacket{user_id:string;role:Role}
async function membership(conn:PoolConnection,h:string,a:string):Promise<Role|null>{
 const [rows]=await conn.execute<Member[]>('SELECT user_id,role FROM household_members WHERE household_id=? AND user_id=? FOR UPDATE',[h,a]);return rows[0]?.role??null;
}
async function locked<T>(db:Pool,h:string,fn:(conn:PoolConnection)=>Promise<T>):Promise<T>{
 id(h);const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM households WHERE id=? FOR UPDATE',[h]);
  if(!rows.length)throw fail(404,'not_found');
  const result=await fn(conn);await conn.commit();return result;
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}
async function manager(conn:PoolConnection,h:string,a:string):Promise<'owner'|'admin'>{
 const role=await membership(conn,h,id(a));
 if(!role)throw fail(404,'not_found');
 if(role!=='owner'&&role!=='admin')throw fail(403,'forbidden');return role;
}
function canGrant(role:Role|null,target:Grant){return role==='owner'||(role==='admin'&&target!=='admin');}
export async function listMembers(db:Pool,a:string,h:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT m.user_id,p.display_name,m.role,m.joined_at FROM household_members m
 JOIN household_members actor ON actor.household_id=m.household_id AND actor.user_id=?
 JOIN profiles p ON p.id=m.user_id WHERE m.household_id=? ORDER BY FIELD(m.role,'owner','admin','member','viewer'),p.display_name,m.user_id LIMIT 200`,[id(a),id(h)]);
 return rows;
}
export async function renameHousehold(db:Pool,a:string,h:string,input:unknown){
 const title=name(obj(input,['name']).name);
 return locked(db,h,async conn=>{await manager(conn,h,a);await conn.execute('UPDATE households SET name=?,updated_at=UTC_TIMESTAMP(6) WHERE id=?',[title,h]);return {id:h,name:title};});
}
export async function listInvites(db:Pool,a:string,h:string){
 return locked(db,h,async conn=>{
  await manager(conn,h,a);
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT id,role,created_at,expires_at,accepted_at,revoked_at,
   CASE WHEN accepted_at IS NOT NULL THEN 'accepted' WHEN revoked_at IS NOT NULL THEN 'revoked' WHEN expires_at<=UTC_TIMESTAMP(6) THEN 'expired' ELSE 'pending' END AS status
   FROM household_invites WHERE household_id=? ORDER BY created_at DESC,id LIMIT 100`,[h]);return rows;
 });
}
export async function createInvite(db:Pool,a:string,h:string,input:unknown){
 const role=grant(obj(input,['role']).role);
 return locked(db,h,async conn=>{
  const actor=await manager(conn,h,a);if(!canGrant(actor,role))throw fail(403,'forbidden');
  const [count]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM household_invites WHERE household_id=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP(6)',[h]);
  if(Number(count[0].n)>=30)throw fail(409,'invite_limit');
  const inviteId=randomUUID(),token=randomBytes(32).toString('base64url');
  await conn.execute('INSERT INTO household_invites(id,household_id,role,token_hash,created_by,created_at,expires_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)+INTERVAL 7 DAY)',[inviteId,h,role,hash(token),a]);
  return {id:inviteId,household_id:h,role,token,expires_in_seconds:604800};
 });
}
export async function revokeInvite(db:Pool,a:string,h:string,inviteId:string){
 id(inviteId);
 return locked(db,h,async conn=>{
  const actor=await manager(conn,h,a);
  const [rows]=await conn.execute<RowDataPacket[]>('SELECT role,accepted_at,revoked_at FROM household_invites WHERE household_id=? AND id=? FOR UPDATE',[h,inviteId]);
  const row=rows[0];if(!row)throw fail(404,'not_found');
  if(!canGrant(actor,row.role))throw fail(403,'forbidden');
  if(row.accepted_at!==null)throw fail(409,'already_accepted');
  if(row.revoked_at===null)await conn.execute('UPDATE household_invites SET revoked_at=UTC_TIMESTAMP(6) WHERE household_id=? AND id=?',[h,inviteId]);
  return {id:inviteId,revoked:true};
 });
}
/** Bearer invite, accepted only by an already authenticated local profile. No email matching or implicit role upgrade. */
export async function acceptInvite(db:Pool,a:string,input:unknown){
 id(a);const token=obj(input,['token']).token;
 if(typeof token!=='string'||! /^[A-Za-z0-9_-]{43}$/.test(token))throw invalid();
 const digest=hash(token);
 const [found]=await db.execute<RowDataPacket[]>('SELECT household_id FROM household_invites WHERE token_hash=?',[digest]);
 if(!found.length)throw fail(404,'invite_unavailable');
 const h=String(found[0].household_id);
 return locked(db,h,async conn=>{
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT id,role,email,created_by,accepted_at,revoked_at,(expires_at>UTC_TIMESTAMP(6)) AS valid
    FROM household_invites WHERE household_id=? AND token_hash=? FOR UPDATE`,[h,digest]);
  const row=rows[0];
  if(!row||row.email!==null||row.accepted_at!==null||row.revoked_at!==null||Number(row.valid)!==1||!row.created_by)throw fail(404,'invite_unavailable');
  const inviter=await membership(conn,h,row.created_by);
  if(!canGrant(inviter,row.role))throw fail(404,'invite_unavailable');
  if(await membership(conn,h,a))throw fail(409,'already_member');
  await conn.execute('INSERT INTO household_members(household_id,user_id,role,invited_by,joined_at) VALUES (?,?,?,?,UTC_TIMESTAMP(6))',[h,a,row.role,row.created_by]);
  await conn.execute('UPDATE household_invites SET accepted_at=UTC_TIMESTAMP(6),accepted_by=? WHERE household_id=? AND id=?',[a,h,row.id]);
  return {household_id:h,role:row.role};
 });
}
/** Only invoked after verified OIDC callback. New profile, membership, consumed invite and session commit together. */
export async function onboardInvite(db:Pool,identity:VerifiedIdentity,trustedIssuer:string,intent:InviteIntent){
 const u=new URL(trustedIssuer);
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||identity.issuer!==trustedIssuer||typeof identity.subject!=='string'||!identity.subject||Buffer.byteLength(identity.subject)>1024||Buffer.byteLength(identity.issuer)>1024)throw fail(401,'login_failed');
 if(!/^[a-f0-9]{64}$/.test(intent.digest))throw invalid();
 const display=accountFields({display_name:intent.display_name}).display_name;
 const issuer=Buffer.from(identity.issuer),subject=Buffer.from(identity.subject);
 const [found]=await db.execute<RowDataPacket[]>('SELECT household_id FROM household_invites WHERE token_hash=?',[intent.digest]);
 if(!found.length)throw fail(404,'invite_unavailable');
 const h=String(found[0].household_id);
 return locked(db,h,async conn=>{
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT id,role,email,created_by,accepted_at,revoked_at,(expires_at>UTC_TIMESTAMP(6)) AS valid FROM household_invites WHERE household_id=? AND token_hash=? FOR UPDATE`,[h,intent.digest]);
  const row=rows[0];
  if(!row||row.email!==null||row.accepted_at!==null||row.revoked_at!==null||Number(row.valid)!==1||!row.created_by||!canGrant(await membership(conn,h,row.created_by),row.role))throw fail(404,'invite_unavailable');
  const [links]=await conn.execute<RowDataPacket[]>('SELECT user_id FROM identity_links WHERE issuer=? AND subject=?',[issuer,subject]);
  let actor:string;
  if(links.length){
   actor=String(links[0].user_id);
   const [profiles]=await conn.execute<RowDataPacket[]>('SELECT id FROM profiles WHERE id=? FOR UPDATE',[actor]);if(!profiles.length)throw fail(409,'identity_changed');
   const [live]=await conn.execute<RowDataPacket[]>('SELECT user_id FROM identity_links WHERE issuer=? AND subject=? FOR UPDATE',[issuer,subject]);
   if(live[0]?.user_id!==actor)throw fail(409,'identity_changed');
   if(await membership(conn,h,actor))throw fail(409,'already_member');
   const [active]=await conn.execute<RowDataPacket[]>('SELECT token_hash FROM app_sessions WHERE user_id=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP(6) LIMIT 100 FOR UPDATE',[actor]);
   if(active.length>=100)throw fail(409,'session_limit');
  }else{
   // A concurrent link insertion fails the unique key and rolls back everything, never reassigns identity.
   actor=randomUUID();
   await conn.execute('INSERT INTO profiles(id,display_name,created_at,updated_at) VALUES (?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[actor,display]);
   await conn.execute('INSERT INTO identity_links(issuer,subject,user_id,linked_at) VALUES (?,?,?,UTC_TIMESTAMP(6))',[issuer,subject,actor]);
  }
  await conn.execute('INSERT INTO household_members(household_id,user_id,role,invited_by,joined_at) VALUES (?,?,?,?,UTC_TIMESTAMP(6))',[h,actor,row.role,row.created_by]);
  await conn.execute('UPDATE household_invites SET accepted_at=UTC_TIMESTAMP(6),accepted_by=? WHERE household_id=? AND id=?',[actor,h,row.id]);
  const token=randomBytes(32).toString('base64url');
  await conn.execute('INSERT INTO app_sessions(token_hash,issuer,subject,user_id,created_at,expires_at) VALUES (?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)+INTERVAL 8 HOUR)',[Buffer.from(hash(token),'hex'),issuer,subject,actor]);
  return token;
 });
}
export async function changeMember(db:Pool,a:string,h:string,target:string,input:unknown){
 id(target);const role=grant(obj(input,['role']).role);
 return locked(db,h,async conn=>{
  const actor=await manager(conn,h,a),current=await membership(conn,h,target);
  if(!current)throw fail(404,'not_found');
  if(target===a||current==='owner'||!canGrant(actor,current)||!canGrant(actor,role))throw fail(403,'forbidden');
  await conn.execute('UPDATE household_members SET role=? WHERE household_id=? AND user_id=?',[role,h,target]);
  return {user_id:target,role};
 });
}
export async function removeMember(db:Pool,a:string,h:string,target:string){
 id(target);
 return locked(db,h,async conn=>{
  const actor=await manager(conn,h,a),current=await membership(conn,h,target);
  if(!current)throw fail(404,'not_found');
  if(target===a||current==='owner'||!canGrant(actor,current))throw fail(403,'forbidden');
  await conn.execute('DELETE FROM household_members WHERE household_id=? AND user_id=?',[h,target]);
  return {user_id:target,removed:true};
 });
}
export async function transferOwnership(db:Pool,a:string,h:string,input:unknown){
 const target=id(obj(input,['user_id']).user_id as string);
 return locked(db,h,async conn=>{
  if(await manager(conn,h,a)!=='owner'||target===a)throw fail(403,'forbidden');
  const current=await membership(conn,h,target);
  if(!current)throw fail(404,'not_found');
  if(current==='owner')throw fail(409,'already_owner');
  await conn.execute("UPDATE household_members SET role='owner' WHERE household_id=? AND user_id=?",[h,target]);
  await conn.execute("UPDATE household_members SET role='admin' WHERE household_id=? AND user_id=?",[h,a]);
  return {owner:target,previous_owner:a,previous_owner_role:'admin'};
 });
}
