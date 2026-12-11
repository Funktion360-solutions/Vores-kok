import {randomUUID} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket} from 'mysql2/promise';

export class RecipeError extends Error {
  constructor(publicStatus:number,code:string){super(code);this.status=publicStatus;}
  status:number;
}
const invalid=()=>new RecipeError(400,'invalid_recipe');
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function id(v:string){if(!uuid.test(v))throw invalid();return v;}
function object(v:unknown,keys:string[]):Record<string,unknown>{
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw invalid();
 return v as Record<string,unknown>;
}
function text(v:unknown,max:number,required=false):string|null{
 if(v===undefined||v===null||v===''){if(required)throw invalid();return null;}
 if(typeof v!=='string')throw invalid();
 const s=v.trim();if((required&&!s)||[...s].length>max||s.includes('\u0000'))throw invalid();return s||null;
}
function integer(v:unknown,min:number,max:number):number|null{
 if(v===undefined||v===null)return null;
 if(typeof v!=='number'||!Number.isInteger(v)||v<min||v>max)throw invalid();return v;
}
export function recipeFields(input:unknown,editing=false){
 const v=object(input,['title','description','cuisine','servings','yield_unit','prep_minutes','cook_minutes','difficulty','notes',...(editing?['version']:[])]);
 const prep=integer(v.prep_minutes,0,20160),cook=integer(v.cook_minutes,0,20160);
 const difficulty=v.difficulty??null;
 if(difficulty!==null&&difficulty!=='easy'&&difficulty!=='medium'&&difficulty!=='hard')throw invalid();
 const version=editing?integer(v.version,1,2147483646):null;
 if(editing&&version===null)throw invalid();
 return {title:text(v.title,200,true)!,description:text(v.description,12000),cuisine:text(v.cuisine,80),servings:integer(v.servings,1,1000),yield_unit:text(v.yield_unit,40),prep_minutes:prep,cook_minutes:cook,total_minutes:prep===null&&cook===null?null:(prep??0)+(cook??0),difficulty,notes:text(v.notes,20000),version};
}
interface RecipeRow extends RowDataPacket {id:string;title:string;version:number;archived_at:string|null}
const fields='id,title,description,cuisine,servings,yield_unit,prep_minutes,cook_minutes,total_minutes,difficulty,notes,version,archived_at,created_at,updated_at';
async function transaction<T>(db:Pool,actor:string,household:string,fn:(conn:PoolConnection)=>Promise<T>):Promise<T>{
 id(actor);id(household);const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  // Shared lock order with all future membership mutations: household, membership, recipe.
  const [h]=await conn.execute<RowDataPacket[]>('SELECT id FROM households WHERE id=? FOR UPDATE',[household]);
  if(!h.length)throw new RecipeError(404,'not_found');
  const [m]=await conn.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE household_id=? AND user_id=? FOR UPDATE',[household,actor]);
  if(!m.length)throw new RecipeError(404,'not_found');
  if(!['owner','admin','member'].includes(m[0].role))throw new RecipeError(403,'forbidden');
  const result=await fn(conn);await conn.commit();return result;
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}
async function lockedRecipe(conn:PoolConnection,h:string,r:string,version:number){
 const [rows]=await conn.execute<RecipeRow[]>('SELECT '+fields+' FROM recipes WHERE household_id=? AND id=? FOR UPDATE',[h,id(r)]);
 if(!rows.length||rows[0].archived_at!==null)throw new RecipeError(404,'not_found');
 if(rows[0].version!==version)throw new RecipeError(409,'version_conflict');return rows[0];
}
async function snapshot(conn:PoolConnection,h:string,r:string,actor:string){
 // Header-only snapshot, explicitly tagged; ingredients and steps will be versioned in F2.02.
 const [rows]=await conn.execute<RecipeRow[]>('SELECT '+fields+' FROM recipes WHERE household_id=? AND id=?',[h,r]);
 const row=rows[0];
 await conn.execute('INSERT INTO recipe_versions(id,recipe_id,household_id,version,snapshot,created_by,created_at) VALUES (?,?,?,?,?,?,UTC_TIMESTAMP(6))',[randomUUID(),r,h,row.version,JSON.stringify({scope:'header',recipe:row}),actor]);
 return row;
}
const values=(v:ReturnType<typeof recipeFields>)=>[v.title,v.description,v.cuisine,v.servings,v.yield_unit,v.prep_minutes,v.cook_minutes,v.total_minutes,v.difficulty,v.notes];
export async function createRecipe(db:Pool,actor:string,h:string,input:unknown){
 const v=recipeFields(input);
 return transaction(db,actor,h,async conn=>{
  const r=randomUUID();
  await conn.execute('INSERT INTO recipes(id,household_id,title,description,cuisine,servings,yield_unit,prep_minutes,cook_minutes,total_minutes,difficulty,notes,meal_types,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,JSON_ARRAY(),?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[r,h,...values(v),actor,actor]);
  return snapshot(conn,h,r,actor);
 });
}
export async function updateRecipe(db:Pool,actor:string,h:string,r:string,input:unknown){
 const v=recipeFields(input,true);
 return transaction(db,actor,h,async conn=>{
  await lockedRecipe(conn,h,r,v.version!);
  await conn.execute('UPDATE recipes SET title=?,description=?,cuisine=?,servings=?,yield_unit=?,prep_minutes=?,cook_minutes=?,total_minutes=?,difficulty=?,notes=?,updated_by=?,updated_at=UTC_TIMESTAMP(6),version=version+1 WHERE id=? AND household_id=?',[...values(v),actor,r,h]);
  return snapshot(conn,h,r,actor);
 });
}
export async function archiveRecipe(db:Pool,actor:string,h:string,r:string,input:unknown){
 const v=object(input,['version']);const version=integer(v.version,1,2147483646);if(version===null)throw invalid();
 return transaction(db,actor,h,async conn=>{
  await lockedRecipe(conn,h,r,version);
  await conn.execute('UPDATE recipes SET archived_at=UTC_TIMESTAMP(6),updated_at=UTC_TIMESTAMP(6),updated_by=?,version=version+1 WHERE id=? AND household_id=?',[actor,r,h]);
  return snapshot(conn,h,r,actor);
 });
}
export async function getRecipe(db:Pool,actor:string,h:string,r:string){
 const [rows]=await db.execute<RecipeRow[]>('SELECT '+fields.split(',').map(f=>'r.'+f).join(',')+' FROM recipes r JOIN household_members m ON m.household_id=r.household_id AND m.user_id=? WHERE r.household_id=? AND r.id=? AND r.archived_at IS NULL',[id(actor),id(h),id(r)]);
 if(!rows.length)throw new RecipeError(404,'not_found');return rows[0];
}
