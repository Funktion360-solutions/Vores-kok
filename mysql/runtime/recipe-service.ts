import {randomUUID} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket} from 'mysql2/promise';

export class RecipeError extends Error {
  constructor(publicStatus:number,code:string){super(code);this.status=publicStatus;}
  status:number;
}
const invalid=()=>new RecipeError(400,'invalid_recipe');
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function id(v:string){if(typeof v!=='string'||!uuid.test(v))throw invalid();return v;}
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
function quantity(v:unknown):string|null{
 if(v===null||v===undefined)return null;
 // Decimal strings only: no exponent, floating point or silent rounding.
 if(typeof v!=='string'||!/^\d{1,8}(?:\.\d{1,4})?$/.test(v)||decimal(v)===0n)throw invalid();
 return formatDecimal(decimal(v));
}
function decimal(s:string):bigint{const [whole,fraction='']=s.split('.');return BigInt(whole)*10000n+BigInt(fraction.padEnd(4,'0'));}
function formatDecimal(n:bigint):string{return (n/10000n).toString()+'.'+(n%10000n).toString().padStart(4,'0');}
function flag(v:unknown,defaultValue:boolean){if(v===undefined)return defaultValue;if(typeof v!=='boolean')throw invalid();return v;}
function array(v:unknown,max:number):unknown[]{if(!Array.isArray(v)||v.length>max)throw invalid();return v;}
export function ingredientFields(input:unknown){
 const v=object(input,['name','section','quantity','quantity_max','unit','unit_code','preparation','original_text','is_optional','is_scalable']);
 const name=text(v.name,200,true)!;
 const normalized=name.toLowerCase().replace(/\s+/g,' ');
 if([...normalized].length>200)throw invalid();
 const q=quantity(v.quantity),max=quantity(v.quantity_max);
 if(max!==null&&(q===null||decimal(max)<decimal(q)))throw invalid();
 return {name,name_normalized:normalized,section:text(v.section,120),quantity:q,quantity_max:max,unit:text(v.unit,40),unit_code:text(v.unit_code,20),preparation:text(v.preparation,200),original_text:text(v.original_text,500),is_optional:flag(v.is_optional,false),is_scalable:flag(v.is_scalable,true)};
}
export function stepFields(input:unknown){
 const v=object(input,['body','section','timer_seconds']);
 return {body:text(v.body,5000,true)!,section:text(v.section,120),timer_seconds:integer(v.timer_seconds,1,172800)};
}
export function recipeFields(input:unknown,editing=false){
 const v=object(input,['title','description','cuisine','servings','yield_unit','prep_minutes','cook_minutes','difficulty','notes','ingredients','steps','origin',...(editing?['version']:[])]);
 const prep=integer(v.prep_minutes,0,20160),cook=integer(v.cook_minutes,0,20160);
 const difficulty=v.difficulty??null;
 if(difficulty!==null&&difficulty!=='easy'&&difficulty!=='medium'&&difficulty!=='hard')throw invalid();
 const version=editing?integer(v.version,1,2147483646):null;
 if(editing&&version===null)throw invalid();
 const o=v.origin===undefined?undefined:object(v.origin,['person_id','text','year','approximate']);
 const origin=o===undefined?undefined:{person_id:o.person_id==null?null:id(o.person_id as string),text:text(o.text,300),year:integer(o.year,1500,2200),approximate:flag(o.approximate,true)};
 return {origin,title:text(v.title,200,true)!,description:text(v.description,12000),cuisine:text(v.cuisine,80),servings:integer(v.servings,1,1000),yield_unit:text(v.yield_unit,40),prep_minutes:prep,cook_minutes:cook,total_minutes:prep===null&&cook===null?null:(prep??0)+(cook??0),difficulty,notes:text(v.notes,20000),version,ingredients:v.ingredients===undefined?undefined:array(v.ingredients,200).map(ingredientFields),steps:v.steps===undefined?undefined:array(v.steps,100).map(stepFields)};
}
interface RecipeRow extends RowDataPacket {id:string;title:string;version:number;archived_at:string|null}
const fields='id,title,description,cuisine,servings,yield_unit,prep_minutes,cook_minutes,total_minutes,difficulty,notes,source_type,source_name,source_url,origin_person_id,origin_text,origin_year,origin_year_approx,version,archived_at,created_at,updated_at';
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
interface IngredientRow extends RowDataPacket {id:string;quantity:string|null;quantity_max:string|null;is_scalable:number;is_optional:number}
interface StepRow extends RowDataPacket {id:string}
async function children(conn:PoolConnection,h:string,r:string){
 const [ingredients]=await conn.execute<IngredientRow[]>('SELECT id,position,section,quantity,quantity_max,unit,unit_code,name,preparation,original_text,is_optional,is_scalable FROM recipe_ingredients WHERE household_id=? AND recipe_id=? ORDER BY position',[h,r]);
 const [steps]=await conn.execute<StepRow[]>('SELECT id,position,section,body,timer_seconds FROM recipe_steps WHERE household_id=? AND recipe_id=? ORDER BY position',[h,r]);
 return {ingredients,steps};
}
async function replaceChildren(conn:PoolConnection,h:string,r:string,v:ReturnType<typeof recipeFields>){
 if(v.origin!==undefined){
  const o=v.origin;
  if(o.person_id!==null){
   const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM people WHERE id=? AND household_id=? FOR UPDATE',[o.person_id,h]);
   if(!rows.length)throw invalid();
  }
  await conn.execute('UPDATE recipes SET origin_person_id=?,origin_text=?,origin_year=?,origin_year_approx=? WHERE id=? AND household_id=?',[o.person_id,o.text,o.year,o.approximate?1:0,r,h]);
 }
 if(v.ingredients!==undefined){
  const codes=[...new Set(v.ingredients.map(i=>i.unit_code).filter((c):c is string=>c!==null))];
  if(codes.length){
   const [rows]=await conn.execute<RowDataPacket[]>('SELECT code FROM units WHERE code IN ('+codes.map(()=>'?').join(',')+')',codes);
   if(rows.length!==codes.length)throw invalid();
  }
  await conn.execute('DELETE FROM recipe_ingredients WHERE household_id=? AND recipe_id=?',[h,r]);
  for(const [position,i] of v.ingredients.entries())await conn.execute('INSERT INTO recipe_ingredients(id,recipe_id,household_id,position,section,quantity,quantity_max,unit,unit_code,name,name_normalized,preparation,original_text,is_optional,is_scalable) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[randomUUID(),r,h,position,i.section,i.quantity,i.quantity_max,i.unit,i.unit_code,i.name,i.name_normalized,i.preparation,i.original_text,i.is_optional?1:0,i.is_scalable?1:0]);
 }
 if(v.steps!==undefined){
  await conn.execute('DELETE FROM recipe_steps WHERE household_id=? AND recipe_id=?',[h,r]);
  for(const [position,i] of v.steps.entries())await conn.execute('INSERT INTO recipe_steps(id,recipe_id,household_id,position,section,body,timer_seconds) VALUES (?,?,?,?,?,?,?)',[randomUUID(),r,h,position,i.section,i.body,i.timer_seconds]);
 }
}
async function snapshot(conn:PoolConnection,h:string,r:string,actor:string){
 const [rows]=await conn.execute<RecipeRow[]>('SELECT '+fields+' FROM recipes WHERE household_id=? AND id=?',[h,r]);
 const row={...rows[0],...await children(conn,h,r)};
 await conn.execute('INSERT INTO recipe_versions(id,recipe_id,household_id,version,snapshot,created_by,created_at) VALUES (?,?,?,?,?,?,UTC_TIMESTAMP(6))',[randomUUID(),r,h,row.version,JSON.stringify({scope:'recipe_core',recipe:row}),actor]);
 return row;
}
const values=(v:ReturnType<typeof recipeFields>)=>[v.title,v.description,v.cuisine,v.servings,v.yield_unit,v.prep_minutes,v.cook_minutes,v.total_minutes,v.difficulty,v.notes];
async function insertRecipe(conn:PoolConnection,actor:string,h:string,v:ReturnType<typeof recipeFields>,source?:{name:string;key:string}){
 const r=randomUUID();
 await conn.execute('INSERT INTO recipes(id,household_id,title,description,cuisine,servings,yield_unit,prep_minutes,cook_minutes,total_minutes,difficulty,notes,meal_types,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,JSON_ARRAY(),?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[r,h,...values(v),actor,actor]);
 if(source)await conn.execute("UPDATE recipes SET source_type='other',source_name=?,source_text=? WHERE household_id=? AND id=?",[source.name,source.key,h,r]);
 await replaceChildren(conn,h,r,v);return snapshot(conn,h,r,actor);
}
export async function createRecipe(db:Pool,actor:string,h:string,input:unknown){
 const v=recipeFields(input);
 return transaction(db,actor,h,conn=>insertRecipe(conn,actor,h,v));
}
/** Internal synthetic-only import. Call exclusively with server-owned fixture input. */
export async function importSyntheticRecipe(db:Pool,actor:string,h:string,externalId:number,input:unknown){
 if(!Number.isInteger(externalId)||externalId<1||externalId>2147483647)throw invalid();
 const v=recipeFields(input),source={name:'Vores Kok synthetic provider',key:'fixture:v1:'+externalId};
 return transaction(db,actor,h,async conn=>{
  const [existing]=await conn.execute<RecipeRow[]>('SELECT id,archived_at FROM recipes WHERE household_id=? AND source_type=? AND source_name=? AND source_text=? LIMIT 2 FOR UPDATE',[h,'other',source.name,source.key]);
  if(existing.length>1)throw new RecipeError(409,'duplicate_provider_source');
  if(existing.length){
   if(existing[0].archived_at!==null)throw new RecipeError(409,'provider_recipe_archived');
   return {id:existing[0].id,replayed:true,synthetic:true};
  }
  const created=await insertRecipe(conn,actor,h,v,source);
  return {id:created.id,replayed:false,synthetic:true};
 });
}
export async function updateRecipe(db:Pool,actor:string,h:string,r:string,input:unknown){
 const v=recipeFields(input,true);
 return transaction(db,actor,h,async conn=>{
  await lockedRecipe(conn,h,r,v.version!);
  await conn.execute('UPDATE recipes SET title=?,description=?,cuisine=?,servings=?,yield_unit=?,prep_minutes=?,cook_minutes=?,total_minutes=?,difficulty=?,notes=?,updated_by=?,updated_at=UTC_TIMESTAMP(6),version=version+1 WHERE id=? AND household_id=?',[...values(v),actor,r,h]);
  await replaceChildren(conn,h,r,v);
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
export function scaleQuantity(value:string|null,base:number,target:number,scalable:boolean):string|null{
 if(value===null||!scalable)return value;
 if(!Number.isInteger(base)||base<1||base>1000||!Number.isInteger(target)||target<1||target>1000)throw invalid();
 // Round half up to four decimal places; preview only, never persisted.
 return formatDecimal((decimal(value)*BigInt(target)+BigInt(Math.floor(base/2)))/BigInt(base));
}
export async function getRecipe(db:Pool,actor:string,h:string,r:string,target?:number){
 id(actor);id(h);id(r);
 if(target!==undefined&&(!Number.isInteger(target)||target<1||target>1000))throw invalid();
 const conn=await db.getConnection();
 try{
  await conn.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  await conn.query('START TRANSACTION READ ONLY');
  const [rows]=await conn.execute<RecipeRow[]>('SELECT '+fields.split(',').map(f=>'r.'+f).join(',')+' FROM recipes r JOIN household_members m ON m.household_id=r.household_id AND m.user_id=? WHERE r.household_id=? AND r.id=? AND r.archived_at IS NULL',[actor,h,r]);
  if(!rows.length)throw new RecipeError(404,'not_found');
  const row=rows[0],detail=await children(conn,h,r);
  if(target!==undefined){
   if(row.servings===null)throw new RecipeError(409,'servings_unknown');
   const scaled=detail.ingredients.map(i=>({...i,quantity:scaleQuantity(i.quantity,row.servings,target,Boolean(i.is_scalable)),quantity_max:scaleQuantity(i.quantity_max,row.servings,target,Boolean(i.is_scalable))}));
   await conn.commit();
   return {...row,...detail,ingredients:scaled,scaled_servings:target};
  }
  await conn.commit();return {...row,...detail};
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}
