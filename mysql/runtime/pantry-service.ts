import {randomUUID} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
import {dateValue} from './meal-plan-service.ts';
import {parseQuantity} from './shopping-calculation.ts';
const fail=(s:number,c:string)=>new RecipeError(s,c);
const invalid=()=>fail(400,'invalid_pantry_request');
const missing=()=>fail(404,'not_found');
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function id(v:unknown):string{if(typeof v!=='string'||!uuid.test(v))throw invalid();return v;}
function obj(v:unknown,keys:string[]):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw invalid();return v as Record<string,unknown>;}
function text(v:unknown,max:number,required=false):string|null{
 if(v==null){if(required)throw invalid();return null;}
 if(typeof v!=='string'||v.includes('\u0000'))throw invalid();const s=v.trim();if((required&&!s)||[...s].length>max)throw invalid();return s||null;
}
function date(v:unknown):string|null{if(v==null)return null;dateValue(v);return v as string;}
function stamp(v:unknown):string{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{6}$/.test(v))throw invalid();return v;}
function normalized(n:string){const s=n.toLowerCase().replace(/\s+/g,' ');if([...s].length>200)throw invalid();return s;}
function fmt(v:bigint){return (v/10000n).toString()+'.'+(v%10000n).toString().padStart(4,'0');}
export function locationFields(input:unknown){
 const v=obj(input,['name','kind']),kind=v.kind??'other';
 if(typeof kind!=='string'||!['fridge','freezer','cupboard','pantry','spices','other'].includes(kind))throw invalid();
 return {name:text(v.name,60,true)!,kind};
}
export function itemFields(input:unknown,editing=false){
 const v=obj(input,['name','location_id','quantity','unit','unit_code','best_before','opened_on','notes',...(editing?['expected_updated_at']:[])]);
 const name=text(v.name,200,true)!;parseQuantity(v.quantity);
 return {name,name_normalized:normalized(name),location_id:id(v.location_id),quantity:v.quantity==null?null:v.quantity as string,unit:text(v.unit,40),unit_code:text(v.unit_code,20),best_before:date(v.best_before),opened_on:date(v.opened_on),notes:text(v.notes,1000),expected_updated_at:editing?stamp(v.expected_updated_at):null};
}
export function remainingQuantity(current:string|null,used:unknown){
 const q=parseQuantity(current),amount=parseQuantity(used);
 if(q===null)throw fail(409,'quantity_unknown');
 if(amount===null)throw invalid();
 if(amount>q)throw fail(409,'insufficient_stock');
 return amount===q?null:fmt(q-amount);
}
async function locked<T>(db:Pool,a:string,h:string,fn:(conn:PoolConnection)=>Promise<T>):Promise<T>{
 id(a);id(h);const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [hh]=await conn.execute<RowDataPacket[]>('SELECT id FROM households WHERE id=? FOR UPDATE',[h]);if(!hh.length)throw missing();
  const [m]=await conn.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE household_id=? AND user_id=? FOR UPDATE',[h,a]);
  if(!m.length)throw missing();if(!['owner','admin','member'].includes(m[0].role))throw fail(403,'forbidden');
  const result=await fn(conn);await conn.commit();return result;
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}
async function location(conn:PoolConnection,h:string,l:string){
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM pantry_locations WHERE household_id=? AND id=? FOR UPDATE',[h,id(l)]);if(!rows.length)throw missing();
}
async function checkUnit(conn:PoolConnection,code:string|null){
 if(code===null)return;
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT code FROM units WHERE code=?',[code]);if(!rows.length)throw invalid();
}
const projection="i.id,i.name,i.quantity,i.unit,i.unit_code,i.location_id,l.name AS location_name,DATE_FORMAT(i.best_before,'%Y-%m-%d') AS best_before,DATE_FORMAT(i.opened_on,'%Y-%m-%d') AS opened_on,i.notes,DATE_FORMAT(i.updated_at,'%Y-%m-%d %H:%i:%s.%f') AS updated_at";
async function getItem(conn:PoolConnection,h:string,i:string){
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT '+projection+' FROM pantry_items i JOIN pantry_locations l ON l.id=i.location_id AND l.household_id=i.household_id WHERE i.household_id=? AND i.id=? FOR UPDATE',[h,id(i)]);
 if(!rows.length)throw missing();return rows[0];
}
function checkVersion(row:RowDataPacket,expected:string){if(row.updated_at!==expected)throw fail(409,'version_conflict');}
export async function listLocations(db:Pool,a:string,h:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT l.id,l.name,l.kind,l.position,(SELECT COUNT(*) FROM pantry_items i WHERE i.household_id=l.household_id AND i.location_id=l.id) AS item_count
 FROM pantry_locations l JOIN household_members m ON m.household_id=l.household_id AND m.user_id=?
 WHERE l.household_id=? ORDER BY l.position,l.id LIMIT 100`,[id(a),id(h)]);return rows;
}
export async function saveLocation(db:Pool,a:string,h:string,l:string|undefined,input:unknown){
 const v=locationFields(input);
 return locked(db,a,h,async conn=>{
  if(l)await location(conn,h,l);
  const [duplicate]=await conn.execute<RowDataPacket[]>('SELECT id FROM pantry_locations WHERE household_id=? AND name_key=LOWER(TRIM(?)) COLLATE utf8mb4_bin AND (? IS NULL OR id<>?)',[h,v.name,l??null,l??null]);
  if(duplicate.length)throw fail(409,'location_name_exists');
  if(l)await conn.execute('UPDATE pantry_locations SET name=?,kind=? WHERE household_id=? AND id=?',[v.name,v.kind,h,l]);
  else{
   const [rows]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n,COALESCE(MAX(position),-1) AS last_position FROM pantry_locations WHERE household_id=?',[h]);
   if(Number(rows[0].n)>=100)throw fail(409,'location_limit');
   l=randomUUID();await conn.execute('INSERT INTO pantry_locations(id,household_id,name,kind,position,created_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(6))',[l,h,v.name,v.kind,Number(rows[0].last_position)+1]);
  }
  return {id:l,...v};
 });
}
export async function deleteLocation(db:Pool,a:string,h:string,l:string){
 return locked(db,a,h,async conn=>{
  await location(conn,h,l);
  const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM pantry_items WHERE household_id=? AND location_id=? LIMIT 1',[h,l]);
  if(rows.length)throw fail(409,'location_not_empty');
  await conn.execute('DELETE FROM pantry_locations WHERE household_id=? AND id=?',[h,l]);return {id:l,deleted:true};
 });
}
export async function createItem(db:Pool,a:string,h:string,input:unknown){
 const v=itemFields(input);
 return locked(db,a,h,async conn=>{
  await location(conn,h,v.location_id);await checkUnit(conn,v.unit_code);
  const [rows]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM pantry_items WHERE household_id=?',[h]);if(Number(rows[0].n)>=500)throw fail(409,'pantry_limit');
  const i=randomUUID();
  await conn.execute('INSERT INTO pantry_items(id,household_id,location_id,name,name_normalized,quantity,unit,unit_code,best_before,opened_on,notes,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[i,h,v.location_id,v.name,v.name_normalized,v.quantity,v.unit,v.unit_code,v.best_before,v.opened_on,v.notes,a]);
  return getItem(conn,h,i);
 });
}
export async function updateItem(db:Pool,a:string,h:string,i:string,input:unknown){
 const v=itemFields(input,true);
 return locked(db,a,h,async conn=>{
  const old=await getItem(conn,h,i);checkVersion(old,v.expected_updated_at!);await location(conn,h,v.location_id);await checkUnit(conn,v.unit_code);
  await conn.execute('UPDATE pantry_items SET location_id=?,name=?,name_normalized=?,quantity=?,unit=?,unit_code=?,best_before=?,opened_on=?,notes=?,updated_at=GREATEST(UTC_TIMESTAMP(6),updated_at+INTERVAL 1 MICROSECOND) WHERE household_id=? AND id=?',[v.location_id,v.name,v.name_normalized,v.quantity,v.unit,v.unit_code,v.best_before,v.opened_on,v.notes,h,i]);
  return getItem(conn,h,i);
 });
}
export async function consumeItem(db:Pool,a:string,h:string,i:string,input:unknown){
 const v=obj(input,['quantity','expected_updated_at']),expected=stamp(v.expected_updated_at);
 return locked(db,a,h,async conn=>{
  const old=await getItem(conn,h,i);checkVersion(old,expected);
  // Quantity expressed in the exact currently recorded unit. No guessed conversions.
  const remaining=remainingQuantity(old.quantity,v.quantity);
  if(remaining===null){await conn.execute('DELETE FROM pantry_items WHERE household_id=? AND id=?',[h,i]);return {id:i,quantity:'0.0000',depleted:true};}
  await conn.execute('UPDATE pantry_items SET quantity=?,updated_at=GREATEST(UTC_TIMESTAMP(6),updated_at+INTERVAL 1 MICROSECOND) WHERE household_id=? AND id=?',[remaining,h,i]);return {...await getItem(conn,h,i),depleted:false};
 });
}
export async function deleteItem(db:Pool,a:string,h:string,i:string,input:unknown){
 const expected=stamp(obj(input,['expected_updated_at']).expected_updated_at);
 return locked(db,a,h,async conn=>{const old=await getItem(conn,h,i);checkVersion(old,expected);await conn.execute('DELETE FROM pantry_items WHERE household_id=? AND id=?',[h,i]);return {id:i,deleted:true};});
}
export async function expirySummary(db:Pool,a:string,h:string,asOf:unknown){
 const start=dateValue(asOf),end=new Date(start+7*86400000).toISOString().slice(0,10);
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT
 COALESCE(SUM(i.best_before<?),0) AS past_date,
 COALESCE(SUM(i.best_before BETWEEN ? AND ?),0) AS due_within_7_days,
 COALESCE(SUM(i.best_before>?),0) AS later,
 COALESCE(SUM(i.best_before IS NULL),0) AS no_date,
 COUNT(*) AS total
 FROM pantry_items i JOIN household_members m ON m.household_id=i.household_id AND m.user_id=? WHERE i.household_id=?`,[asOf,asOf,end,end,id(a),id(h)]);
 const r=rows[0];return {as_of:asOf,through:end,past_date:Number(r.past_date),due_within_7_days:Number(r.due_within_7_days),later:Number(r.later),no_date:Number(r.no_date),total:Number(r.total)};
}
