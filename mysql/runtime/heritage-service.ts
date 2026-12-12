import {randomUUID} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket,ResultSetHeader} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
type Role='owner'|'admin'|'member'|'viewer';
const fail=(s:number,c:string)=>new RecipeError(s,c);
const invalid=()=>fail(400,'invalid_heritage_request');
const missing=()=>fail(404,'not_found');
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function id(v:unknown):string{if(typeof v!=='string'||!uuid.test(v))throw invalid();return v;}
function obj(v:unknown,keys:string[]):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw invalid();return v as Record<string,unknown>;}
function text(v:unknown,max:number,required=false):string|null{
 if(v===null||v===undefined){if(required)throw invalid();return null;}
 if(typeof v!=='string'||v.includes('\u0000'))throw invalid();const s=v.trim();
 if((required&&!s)||[...s].length>max)throw invalid();return s||null;
}
function year(v:unknown):number|null{if(v===null||v===undefined)return null;if(typeof v!=='number'||!Number.isInteger(v)||v<1500||v>2200)throw invalid();return v;}
export function personFields(input:unknown){
 const v=obj(input,['name','relation','birth_year','death_year','bio']);const birth=year(v.birth_year),death=year(v.death_year);
 if(birth!==null&&death!==null&&death<birth)throw invalid();
 return {name:text(v.name,120,true)!,relation:text(v.relation,120),birth_year:birth,death_year:death,bio:text(v.bio,12000)};
}
export function storyFields(input:unknown){
 const v=obj(input,['title','body','person_id','told_by','approx_year','historical_context']);
 return {title:text(v.title,200),body:text(v.body,50000,true)!,person_id:v.person_id==null?null:id(v.person_id),told_by:text(v.told_by,120),approx_year:year(v.approx_year),historical_context:text(v.historical_context,12000)};
}
export function noteFields(input:unknown){
 const v=obj(input,['body','visibility']);const visibility=v.visibility??'private';
 if(visibility!=='private'&&visibility!=='household')throw invalid();
 return {body:text(v.body,10000,true)!,visibility};
}
async function locked<T>(db:Pool,a:string,h:string,minimum:'viewer'|'member'|'admin',fn:(conn:PoolConnection,role:Role)=>Promise<T>):Promise<T>{
 id(a);id(h);const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [households]=await conn.execute<RowDataPacket[]>('SELECT id FROM households WHERE id=? FOR UPDATE',[h]);
  if(!households.length)throw missing();
  const [m]=await conn.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE household_id=? AND user_id=? FOR UPDATE',[h,a]);
  if(!m.length)throw missing();
  const role=m[0].role as Role,ranks=['viewer','member','admin','owner'];
  if(ranks.indexOf(role)<ranks.indexOf(minimum))throw fail(403,'forbidden');
  const result=await fn(conn,role);await conn.commit();return result;
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}
async function active(conn:PoolConnection,h:string,r:string){
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM recipes WHERE household_id=? AND id=? AND archived_at IS NULL FOR UPDATE',[h,id(r)]);if(!rows.length)throw missing();
}
async function personExists(conn:PoolConnection,h:string,p:string){
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM people WHERE household_id=? AND id=? FOR UPDATE',[h,id(p)]);if(!rows.length)throw missing();
}
export async function listPeople(db:Pool,a:string,h:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT p.id,p.name,p.relation,p.birth_year,p.death_year,p.bio,
 (SELECT COUNT(*) FROM recipes r WHERE r.household_id=p.household_id AND r.origin_person_id=p.id AND r.archived_at IS NULL) AS recipe_count
 FROM people p JOIN household_members m ON m.household_id=p.household_id AND m.user_id=? WHERE p.household_id=? ORDER BY p.name,p.id LIMIT 200`,[id(a),id(h)]);return rows;
}
export async function savePerson(db:Pool,a:string,h:string,p:string|undefined,input:unknown){
 const v=personFields(input);
 return locked(db,a,h,'member',async conn=>{
  if(p){await personExists(conn,h,p);await conn.execute('UPDATE people SET name=?,relation=?,birth_year=?,death_year=?,bio=?,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND household_id=?',[v.name,v.relation,v.birth_year,v.death_year,v.bio,p,h]);}
  else {p=randomUUID();await conn.execute('INSERT INTO people(id,household_id,name,relation,birth_year,death_year,bio,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[p,h,v.name,v.relation,v.birth_year,v.death_year,v.bio,a]);}
  return {id:p,...v};
 });
}
export async function deletePerson(db:Pool,a:string,h:string,p:string){
 return locked(db,a,h,'admin',async conn=>{
  await personExists(conn,h,p);
  const [r]=await conn.execute<RowDataPacket[]>('SELECT id FROM recipes WHERE household_id=? AND origin_person_id=? LIMIT 1',[h,p]);
  const [s]=await conn.execute<RowDataPacket[]>('SELECT id FROM recipe_stories WHERE household_id=? AND person_id=? LIMIT 1',[h,p]);
  if(r.length||s.length)throw fail(409,'person_in_use');
  await conn.execute('DELETE FROM people WHERE household_id=? AND id=?',[h,p]);return {id:p,deleted:true};
 });
}
export async function listStories(db:Pool,a:string,h:string,r:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT s.id,s.title,s.body,s.person_id,p.name AS person_name,s.told_by,s.approx_year,s.historical_context,s.position,s.created_at,s.updated_at
 FROM recipe_stories s JOIN recipes r ON r.id=s.recipe_id AND r.household_id=s.household_id AND r.archived_at IS NULL
 JOIN household_members m ON m.household_id=s.household_id AND m.user_id=?
 LEFT JOIN people p ON p.id=s.person_id AND p.household_id=s.household_id
 WHERE s.household_id=? AND s.recipe_id=? ORDER BY s.position,s.id LIMIT 100`,[id(a),id(h),id(r)]);return rows;
}
export async function saveStory(db:Pool,a:string,h:string,r:string,s:string|undefined,input:unknown){
 const v=storyFields(input);
 return locked(db,a,h,'member',async conn=>{
  await active(conn,h,r);if(v.person_id)await personExists(conn,h,v.person_id);
  const values=[v.title,v.body,v.person_id,v.told_by,v.approx_year,v.historical_context];
  if(s){
   const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM recipe_stories WHERE household_id=? AND recipe_id=? AND id=? FOR UPDATE',[h,r,id(s)]);if(!rows.length)throw missing();
   await conn.execute('UPDATE recipe_stories SET title=?,body=?,person_id=?,told_by=?,approx_year=?,historical_context=?,updated_at=UTC_TIMESTAMP(6) WHERE household_id=? AND recipe_id=? AND id=?',[...values,h,r,s]);
  }else{
   const [rows]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n,COALESCE(MAX(position),-1) AS last_position FROM recipe_stories WHERE household_id=? AND recipe_id=?',[h,r]);
   if(Number(rows[0].n)>=100)throw fail(409,'story_limit');
   s=randomUUID();await conn.execute('INSERT INTO recipe_stories(id,recipe_id,household_id,title,body,person_id,told_by,approx_year,historical_context,position,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[s,r,h,...values,Number(rows[0].last_position)+1,a]);
  }
  return {id:s,...v};
 });
}
export async function deleteStory(db:Pool,a:string,h:string,r:string,s:string){
 return locked(db,a,h,'member',async conn=>{
  await active(conn,h,r);
  const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM recipe_stories WHERE household_id=? AND recipe_id=? AND id=? FOR UPDATE',[h,r,id(s)]);if(!rows.length)throw missing();
  await conn.execute('UPDATE recipe_media SET story_id=NULL WHERE household_id=? AND recipe_id=? AND story_id=?',[h,r,s]);
  await conn.execute('DELETE FROM recipe_stories WHERE household_id=? AND recipe_id=? AND id=?',[h,r,s]);return {id:s,deleted:true};
 });
}
export async function listNotes(db:Pool,a:string,h:string,r:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT n.id,n.user_id,p.display_name AS author_name,n.body,n.visibility,n.created_at,n.updated_at
 FROM recipe_notes n JOIN recipes r ON r.id=n.recipe_id AND r.household_id=n.household_id AND r.archived_at IS NULL
 JOIN household_members m ON m.household_id=n.household_id AND m.user_id=?
 JOIN profiles p ON p.id=n.user_id WHERE n.household_id=? AND n.recipe_id=? AND (n.user_id=m.user_id OR n.visibility='household')
 ORDER BY n.created_at DESC,n.id LIMIT 200`,[id(a),id(h),id(r)]);return rows;
}
export async function saveNote(db:Pool,a:string,h:string,r:string,n:string|undefined,input:unknown){
 const v=noteFields(input);
 return locked(db,a,h,v.visibility==='household'?'member':'viewer',async conn=>{
  await active(conn,h,r);
  if(n){
   const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM recipe_notes WHERE household_id=? AND recipe_id=? AND id=? AND user_id=? FOR UPDATE',[h,r,id(n),a]);if(!rows.length)throw missing();
   await conn.execute('UPDATE recipe_notes SET body=?,visibility=?,updated_at=UTC_TIMESTAMP(6) WHERE household_id=? AND recipe_id=? AND id=? AND user_id=?',[v.body,v.visibility,h,r,n,a]);
  }else{
   n=randomUUID();await conn.execute('INSERT INTO recipe_notes(id,recipe_id,household_id,user_id,body,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[n,r,h,a,v.body,v.visibility]);
  }
  return {id:n,...v};
 });
}
export async function deleteNote(db:Pool,a:string,h:string,r:string,n:string){
 return locked(db,a,h,'viewer',async conn=>{
  await active(conn,h,r);
  const [result]=await conn.execute<ResultSetHeader>('DELETE FROM recipe_notes WHERE household_id=? AND recipe_id=? AND id=? AND user_id=?',[h,r,id(n),a]);
  if(!result.affectedRows)throw missing();return {id:n,deleted:true};
 });
}
