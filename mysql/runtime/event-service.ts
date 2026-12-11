import {randomUUID} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const fail=(s:number,c:string)=>new RecipeError(s,c);
const invalid=()=>fail(400,'invalid_event');
const id=(v:unknown)=>{if(typeof v!=='string'||!uuid.test(v))throw invalid();return v;};
function obj(v:unknown,keys:string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw invalid();return v as Record<string,unknown>;}
function text(v:unknown,max:number,required=false){if(v==null&&!required)return null;if(typeof v!=='string'||v.includes('\u0000')||[...v.trim()].length>max||required&&!v.trim())throw invalid();return v.trim()||null;}
function integer(v:unknown,min:number,max:number,nullable=false){if(v==null&&nullable)return null;if(typeof v!=='number'||!Number.isInteger(v)||v<min||v>max)throw invalid();return v;}
function arr(v:unknown,max:number){if(!Array.isArray(v)||v.length>max)throw invalid();return v;}
function date(v:unknown){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'2000-01-01'||v>'2100-12-31'||!Number.isFinite(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw invalid();return v;}
function time(v:unknown){if(typeof v!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw invalid();return v;}
export function eventFields(input:unknown,editing=false){
 const v=obj(input,['title','event_date','serving_time','guest_count','budget_ore','contribution_ore','guests','menu','tasks','notes',...(editing?['version']:[])]);
 const menu=arr(v.menu??[],8).map(raw=>{
  const m=obj(raw,['recipe_id','title','course','servings','minutes','offset']);
  return {recipe_id:m.recipe_id==null?null:id(m.recipe_id),title:text(m.title,200,true)!,course:text(m.course,80),servings:integer(m.servings,1,1000,true),minutes:integer(m.minutes,0,40320,true),offset:integer(m.offset??0,-720,720)!};
 });
 const ids=menu.filter(m=>m.recipe_id!==null).map(m=>m.recipe_id);if(new Set(ids).size!==ids.length)throw invalid();
 const guests=arr(v.guests??[],100).map(g=>text(g,100,true)!);
 const tasks=arr(v.tasks??[],100).map(raw=>{const t=obj(raw,['title','date','done']);if(typeof t.done!=='boolean')throw invalid();return {title:text(t.title,200,true)!,date:t.date==null?null:date(t.date),done:t.done};});
 return {title:text(v.title,160,true)!,event_date:date(v.event_date),serving_time:time(v.serving_time),guest_count:integer(v.guest_count,1,1000)!,budget_ore:integer(v.budget_ore,0,100000000,true),contribution_ore:integer(v.contribution_ore,0,10000000,true),plan:{guests,menu,tasks,notes:text(v.notes,4000)},version:editing?integer(v.version,1,2147483646):null};
}
async function locked<T>(db:Pool,a:string,h:string,fn:(conn:PoolConnection)=>Promise<T>){
 id(a);id(h);const conn=await db.getConnection();try{
 await conn.beginTransaction();
 const [hh]=await conn.execute<RowDataPacket[]>('SELECT id FROM households WHERE id=? FOR UPDATE',[h]);if(!hh.length)throw fail(404,'not_found');
 const [m]=await conn.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE household_id=? AND user_id=? FOR UPDATE',[h,a]);if(!m.length)throw fail(404,'not_found');if(!['owner','admin','member'].includes(m[0].role))throw fail(403,'forbidden');
 const result=await fn(conn);await conn.commit();return result;
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
const fields="e.id,e.title,DATE_FORMAT(e.event_date,'%Y-%m-%d') AS event_date,e.serving_time,e.guest_count,e.budget_ore,e.contribution_ore,e.plan,e.version";
function output(row:RowDataPacket){const {plan,...rest}=row;return {...rest,plan:typeof plan==='string'?JSON.parse(plan):plan};}
export async function listEvents(db:Pool,a:string,h:string,key?:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT ${fields} FROM kitchen_events e JOIN household_members m ON m.household_id=e.household_id AND m.user_id=? WHERE e.household_id=? AND e.archived_at IS NULL AND (? IS NULL OR e.id=?) ORDER BY e.event_date DESC,e.id LIMIT 100`,[id(a),id(h),key?id(key):null,key??null]);
 if(key&&!rows.length)throw fail(404,'not_found');
 return key?output(rows[0]):rows.map(output);
}
async function checkMenu(conn:PoolConnection,h:string,menu:ReturnType<typeof eventFields>['plan']['menu']){
 for(const m of menu){if(!m.recipe_id)continue;const [rows]=await conn.execute<RowDataPacket[]>('SELECT title FROM recipes WHERE household_id=? AND id=? AND archived_at IS NULL FOR UPDATE',[h,m.recipe_id]);if(!rows.length)throw fail(409,'event_recipe_unavailable');m.title=rows[0].title;}
}
export async function saveEvent(db:Pool,a:string,h:string,key:string|undefined,input:unknown){
 const v=eventFields(input,!!key);
 return locked(db,a,h,async conn=>{
 if(key){const [rows]=await conn.execute<RowDataPacket[]>('SELECT version FROM kitchen_events WHERE household_id=? AND id=? AND archived_at IS NULL FOR UPDATE',[h,id(key)]);if(!rows.length)throw fail(404,'not_found');if(rows[0].version!==v.version)throw fail(409,'version_conflict');}
 else{const [rows]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM kitchen_events WHERE household_id=? AND archived_at IS NULL',[h]);if(Number(rows[0].n)>=100)throw fail(409,'event_limit');}
 await checkMenu(conn,h,v.plan.menu);
 const eventId=key??randomUUID(),values=[v.title,v.event_date,v.serving_time,v.guest_count,v.budget_ore,v.contribution_ore,JSON.stringify(v.plan)];
 if(key)await conn.execute('UPDATE kitchen_events SET title=?,event_date=?,serving_time=?,guest_count=?,budget_ore=?,contribution_ore=?,plan=?,version=version+1,updated_by=?,updated_at=UTC_TIMESTAMP(6) WHERE household_id=? AND id=?',[...values,a,h,key]);
 else await conn.execute('INSERT INTO kitchen_events(id,household_id,title,event_date,serving_time,guest_count,budget_ore,contribution_ore,plan,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[eventId,h,...values,a,a]);
 return {id:eventId,version:key?v.version!+1:1};
 });
}
export async function archiveEvent(db:Pool,a:string,h:string,key:string,input:unknown){
 const version=integer(obj(input,['version']).version,1,2147483646);
 return locked(db,a,h,async conn=>{
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT version FROM kitchen_events WHERE household_id=? AND id=? AND archived_at IS NULL FOR UPDATE',[h,id(key)]);if(!rows.length)throw fail(404,'not_found');if(rows[0].version!==version)throw fail(409,'version_conflict');
 await conn.execute('UPDATE kitchen_events SET archived_at=UTC_TIMESTAMP(6),updated_at=UTC_TIMESTAMP(6),updated_by=?,version=version+1 WHERE household_id=? AND id=?',[a,h,key]);return {id:key,archived:true};
 });
}
