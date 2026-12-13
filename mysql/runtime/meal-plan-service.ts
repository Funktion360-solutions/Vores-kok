import {randomUUID} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
const fail=(s:number,c:string)=>new RecipeError(s,c);
const invalid=()=>fail(400,'invalid_meal_plan');
const missing=()=>fail(404,'not_found');
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const DAY=86400000;
function id(v:unknown):string{if(typeof v!=='string'||!uuid.test(v))throw invalid();return v;}
function object(v:unknown,keys:string[]):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw invalid();return v as Record<string,unknown>;}
export function dateValue(v:unknown):number{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'2000-01-01'||v>'2100-12-31')throw invalid();
 const t=Date.parse(v+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==v)throw invalid();return t;
}
function dateString(t:number){const s=new Date(t).toISOString().slice(0,10);dateValue(s);return s;}
function text(v:unknown,max:number):string|null{if(v==null)return null;if(typeof v!=='string'||v.includes('\u0000')||[...v.trim()].length>max)throw invalid();return v.trim()||null;}
function stamp(v:unknown):string{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{6}$/.test(v))throw invalid();return v;}
export function mealFields(input:unknown,edit=false){
 const v=object(input,['plan_date','slot','recipe_id','title','servings','notes',...(edit?['expected_updated_at']:[])]);
 const plan_date=dateString(dateValue(v.plan_date)),slot=v.slot??'dinner';
 if(!['breakfast','lunch','dinner','snack'].includes(String(slot))||typeof slot!=='string')throw invalid();
 const recipe_id=v.recipe_id==null?null:id(v.recipe_id),title=text(v.title,200),servings=v.servings??null;
 if(!recipe_id&&!title)throw invalid();
 if(servings!==null&&(typeof servings!=='number'||!Number.isInteger(servings)||servings<1||servings>1000))throw invalid();
 return {plan_date,slot,recipe_id,title,servings,notes:text(v.notes,2000),expected_updated_at:edit?stamp(v.expected_updated_at):null};
}
export function weekFields(input:unknown){
 const v=object(input,['source_start','target_start']);
 const source=dateValue(v.source_start),target=dateValue(v.target_start);
 if(new Date(source).getUTCDay()!==1||new Date(target).getUTCDay()!==1||Math.abs(source-target)<7*DAY)throw invalid();
 return {source, target, from:dateString(source),to:dateString(source+6*DAY),targetFrom:dateString(target),targetTo:dateString(target+6*DAY)};
}
async function locked<T>(db:Pool,a:string,h:string,fn:(conn:PoolConnection)=>Promise<T>):Promise<T>{
 id(a);id(h);const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [households]=await conn.execute<RowDataPacket[]>('SELECT id FROM households WHERE id=? FOR UPDATE',[h]);
  if(!households.length)throw missing();
  const [m]=await conn.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE household_id=? AND user_id=? FOR UPDATE',[h,a]);
  if(!m.length)throw missing();if(!['owner','admin','member'].includes(m[0].role))throw fail(403,'forbidden');
  const result=await fn(conn);await conn.commit();return result;
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}
const projection="p.id,DATE_FORMAT(p.plan_date,'%Y-%m-%d') AS plan_date,p.slot,p.position,p.recipe_id,p.title AS custom_title,COALESCE(p.title,r.title) AS title,p.servings,p.notes,DATE_FORMAT(p.updated_at,'%Y-%m-%d %H:%i:%s.%f') AS updated_at";
async function getEntry(conn:PoolConnection,h:string,e:string){
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT '+projection+' FROM meal_plan_entries p LEFT JOIN recipes r ON r.id=p.recipe_id AND r.household_id=p.household_id WHERE p.household_id=? AND p.id=?',[h,id(e)]);
 if(!rows.length)throw missing();return rows[0];
}
async function assertRecipe(conn:PoolConnection,h:string,r:string|null,existing:string|null=null){
 if(r===null||r===existing)return;
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM recipes WHERE household_id=? AND id=? AND archived_at IS NULL FOR UPDATE',[h,r]);
 if(!rows.length)throw invalid();
}
async function nextPosition(conn:PoolConnection,h:string,date:string,slot:string){
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n,COALESCE(MAX(position),-1) AS last_position FROM meal_plan_entries WHERE household_id=? AND plan_date=? AND slot=?',[h,date,slot]);
 if(Number(rows[0].n)>=12)throw fail(409,'meal_slot_limit');
 return Number(rows[0].last_position)+1;
}
export async function createMeal(db:Pool,a:string,h:string,input:unknown){
 const v=mealFields(input);
 return locked(db,a,h,async conn=>{
  await assertRecipe(conn,h,v.recipe_id);
  const position=await nextPosition(conn,h,v.plan_date,v.slot),e=randomUUID();
  await conn.execute('INSERT INTO meal_plan_entries(id,household_id,plan_date,slot,position,recipe_id,title,servings,notes,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[e,h,v.plan_date,v.slot,position,v.recipe_id,v.title,v.servings,v.notes,a]);
  return getEntry(conn,h,e);
 });
}
export async function updateMeal(db:Pool,a:string,h:string,e:string,input:unknown){
 const v=mealFields(input,true);
 return locked(db,a,h,async conn=>{
  const old=await getEntry(conn,h,e);
  if(old.updated_at!==v.expected_updated_at)throw fail(409,'version_conflict');
  await assertRecipe(conn,h,v.recipe_id,old.recipe_id);
  const position=old.plan_date===v.plan_date&&old.slot===v.slot?old.position:await nextPosition(conn,h,v.plan_date,v.slot);
  await conn.execute('UPDATE meal_plan_entries SET plan_date=?,slot=?,position=?,recipe_id=?,title=?,servings=?,notes=?,updated_at=GREATEST(UTC_TIMESTAMP(6),updated_at+INTERVAL 1 MICROSECOND) WHERE household_id=? AND id=?',[v.plan_date,v.slot,position,v.recipe_id,v.title,v.servings,v.notes,h,e]);
  return getEntry(conn,h,e);
 });
}
export async function deleteMeal(db:Pool,a:string,h:string,e:string,input:unknown){
 const expected=stamp(object(input,['expected_updated_at']).expected_updated_at);
 return locked(db,a,h,async conn=>{
  const old=await getEntry(conn,h,e);if(old.updated_at!==expected)throw fail(409,'version_conflict');
  await conn.execute('DELETE FROM meal_plan_entries WHERE household_id=? AND id=?',[h,e]);return {id:e,deleted:true};
 });
}
export async function copyWeek(db:Pool,a:string,h:string,input:unknown){
 const w=weekFields(input);
 return locked(db,a,h,async conn=>{
  const [target]=await conn.execute<RowDataPacket[]>('SELECT id FROM meal_plan_entries WHERE household_id=? AND plan_date BETWEEN ? AND ? LIMIT 1',[h,w.targetFrom,w.targetTo]);
  if(target.length)throw fail(409,'target_week_not_empty');
  const [source]=await conn.execute<RowDataPacket[]>('SELECT '+projection+',r.archived_at FROM meal_plan_entries p LEFT JOIN recipes r ON r.id=p.recipe_id AND r.household_id=p.household_id WHERE p.household_id=? AND p.plan_date BETWEEN ? AND ? ORDER BY p.plan_date,p.slot,p.position,p.id LIMIT 337',[h,w.from,w.to]);
  if(!source.length)throw fail(409,'source_week_empty');
  if(source.length>336)throw fail(409,'week_limit');
  let detached=0;const counts=new Map<string,number>();
  for(const row of source){
   const date=dateString(w.target+(dateValue(row.plan_date)-w.source));
   const key=date+'|'+row.slot,position=counts.get(key)??0;
   if(position>=12)throw fail(409,'meal_slot_limit');counts.set(key,position+1);
   const archive=row.recipe_id!==null&&row.archived_at!==null;
   if(archive)detached++;
   await conn.execute('INSERT INTO meal_plan_entries(id,household_id,plan_date,slot,position,recipe_id,title,servings,notes,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[randomUUID(),h,date,row.slot,position,archive?null:row.recipe_id,archive?row.title:row.custom_title,row.servings,row.notes,a]);
  }
  return {copied:source.length,detached_archived_recipes:detached,source_start:w.from,target_start:w.targetFrom};
 });
}

/** Explicit approval of a bounded set of dinners. All selected dates must still be empty. */
export async function approvePlannerWeek(db:Pool,a:string,h:string,input:unknown){
 const v=object(input,['week_start','servings','meals','confirm']);
 const start=dateValue(v.week_start);
 if(new Date(start).getUTCDay()!==1||v.confirm!==true||typeof v.servings!=='number'||!Number.isInteger(v.servings)||v.servings<1||v.servings>1000||!Array.isArray(v.meals)||v.meals.length<1||v.meals.length>7)throw invalid();
 dateString(start+6*DAY);
 const days=new Set<string>();
 const selected=v.meals.map(raw=>{
  const m=object(raw,['date','recipe_id','version']),d=dateValue(m.date);
  if(d<start||d>start+6*DAY||days.has(m.date as string)||typeof m.version!=='number'||!Number.isInteger(m.version)||m.version<1||m.version>2147483647)throw invalid();
  days.add(m.date as string);return {date:m.date as string,recipe_id:id(m.recipe_id),version:m.version};
 });
 return locked(db,a,h,async conn=>{
  for(const m of selected){
   const [existing]=await conn.execute<RowDataPacket[]>("SELECT id FROM meal_plan_entries WHERE household_id=? AND plan_date=? AND slot='dinner' LIMIT 1",[h,m.date]);
   if(existing.length)throw fail(409,'planner_dinner_exists');
   const [recipes]=await conn.execute<RowDataPacket[]>('SELECT version,servings FROM recipes WHERE household_id=? AND id=? AND archived_at IS NULL FOR UPDATE',[h,m.recipe_id]);
   if(!recipes.length||recipes[0].version!==m.version||recipes[0].servings==null||recipes[0].servings<1)throw fail(409,'planner_recipe_changed');
  }
  for(const m of selected)await conn.execute("INSERT INTO meal_plan_entries(id,household_id,plan_date,slot,position,recipe_id,title,servings,notes,created_by,created_at,updated_at) VALUES (?,?,?,'dinner',0,?,NULL,?,NULL,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",[randomUUID(),h,m.date,m.recipe_id,v.servings,a]);
  return {saved:selected.length,week_start:v.week_start};
 });
}
