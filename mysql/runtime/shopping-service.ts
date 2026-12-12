import {mergeSuggestions,type MergeRow} from './shopping-merge.ts';
import {randomUUID,createHash} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
import {dateValue} from './meal-plan-service.ts';
import {parseQuantity,shoppingPreview} from './shopping-calculation.ts';
import {categorizeIngredient,SHOPPING_CATEGORIES} from '../../packages/domain/src/shopping-classification.ts';
const fail=(s:number,c:string)=>new RecipeError(s,c);
const invalid=()=>fail(400,'invalid_shopping_request');
const missing=()=>fail(404,'not_found');
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function id(v:unknown):string{if(typeof v!=='string'||!uuid.test(v))throw invalid();return v;}
function obj(v:unknown,keys:string[]):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw invalid();return v as Record<string,unknown>;}
function text(v:unknown,max:number,required=false):string|null{
 if(v==null){if(required)throw invalid();return null;}if(typeof v!=='string'||v.includes('\u0000'))throw invalid();const s=v.trim();if((required&&!s)||[...s].length>max)throw invalid();return s||null;
}
function flag(v:unknown,fallback=false){if(v===undefined)return fallback;if(typeof v!=='boolean')throw invalid();return v;}
function nameKey(v:string){const s=v.trim().toLowerCase().replace(/\s+/g,' ');if([...s].length>200)throw invalid();return s;}
function itemFields(input:unknown){
 const v=obj(input,['name','quantity','unit','unit_code','category','note']);const name=text(v.name,200,true)!;
 parseQuantity(v.quantity);
 const category=v.category??categorizeIngredient(name);if(typeof category!=='string'||!SHOPPING_CATEGORIES.some(c=>c===category))throw invalid();
 return {name,quantity:v.quantity==null?null:v.quantity as string,unit:text(v.unit,40),unit_code:text(v.unit_code,20),category,note:text(v.note,500),name_normalized:nameKey(name)};
}
function generationFields(input:unknown,create:boolean){
 const v=obj(input,['from','to','include_optional','subtract_pantry',...(create?['name','id','allow_partial','expected_preview']:[])]);
 if(v.expected_preview!==undefined&&(typeof v.expected_preview!=='string'||!/^v1:[a-f0-9]{64}$/.test(v.expected_preview)))throw invalid();
 const from=dateValue(v.from),to=dateValue(v.to);if(to<from||to-from>6*86400000)throw invalid();
 return {from:v.from as string,to:v.to as string,include_optional:flag(v.include_optional),subtract_pantry:flag(v.subtract_pantry),id:create?id(v.id):null,name:create?text(v.name,100,true):null,allow_partial:create?flag(v.allow_partial):false,expected_preview:create?v.expected_preview:undefined};
}
async function locked<T>(db:Pool,a:string,h:string,write:boolean,fn:(conn:PoolConnection)=>Promise<T>){
 id(a);id(h);const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [hh]=await conn.execute<RowDataPacket[]>('SELECT id FROM households WHERE id=? FOR UPDATE',[h]);
  if(!hh.length)throw missing();
  const [m]=await conn.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE household_id=? AND user_id=? FOR UPDATE',[h,a]);
  if(!m.length)throw missing();if(write&&m[0].role==='viewer')throw fail(403,'forbidden');
  const result=await fn(conn);await conn.commit();return result;
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}
async function listExists(conn:PoolConnection,h:string,l:string){
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM shopping_lists WHERE household_id=? AND id=? AND archived_at IS NULL FOR UPDATE',[h,id(l)]);if(!rows.length)throw missing();
}
async function itemExists(conn:PoolConnection,h:string,l:string,i:string){
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT id,checked FROM shopping_list_items WHERE household_id=? AND list_id=? AND id=? FOR UPDATE',[h,l,id(i)]);if(!rows.length)throw missing();return rows[0];
}
async function touch(conn:PoolConnection,h:string,l:string){await conn.execute('UPDATE shopping_lists SET updated_at=UTC_TIMESTAMP(6) WHERE household_id=? AND id=?',[h,l]);}
async function createListRow(conn:PoolConnection,a:string,h:string,l:string,name:string){
 const [existing]=await conn.execute<RowDataPacket[]>('SELECT id FROM shopping_lists WHERE id=?',[l]);if(existing.length)throw fail(409,'list_id_exists');
 const [count]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM shopping_lists WHERE household_id=? AND archived_at IS NULL',[h]);if(Number(count[0].n)>=100)throw fail(409,'list_limit');
 await conn.execute('INSERT INTO shopping_lists(id,household_id,name,created_by,created_at,updated_at) VALUES (?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[l,h,name,a]);
}
export async function createList(db:Pool,a:string,h:string,input:unknown){
 const v=obj(input,['name','id']),name=text(v.name,100,true)!,l=v.id===undefined?randomUUID():id(v.id);
 return locked(db,a,h,true,async conn=>{await createListRow(conn,a,h,l,name);return {id:l,name};});
}
export async function changeList(db:Pool,a:string,h:string,l:string,input:unknown){
 const v=obj(input,['name']),name=text(v.name,100,true)!;
 return locked(db,a,h,true,async conn=>{await listExists(conn,h,l);await conn.execute('UPDATE shopping_lists SET name=?,updated_at=UTC_TIMESTAMP(6) WHERE household_id=? AND id=?',[name,h,l]);return {id:l,name};});
}
export async function archiveList(db:Pool,a:string,h:string,l:string){
 return locked(db,a,h,true,async conn=>{await listExists(conn,h,l);await conn.execute('UPDATE shopping_lists SET archived_at=UTC_TIMESTAMP(6),updated_at=UTC_TIMESTAMP(6) WHERE household_id=? AND id=?',[h,l]);return {id:l,archived:true};});
}
async function unitExists(conn:PoolConnection,code:string|null){if(code===null)return;const [r]=await conn.execute<RowDataPacket[]>('SELECT code FROM units WHERE code=?',[code]);if(!r.length)throw invalid();}
async function insertItem(conn:PoolConnection,a:string,h:string,l:string,i:string,v:{name:string;quantity:string|null;unit:string|null;unit_code:string|null;category:string;note?:string|null;source_recipe_ids?:string[]},position:number){
 await conn.execute('INSERT INTO shopping_list_items(id,list_id,household_id,name,name_normalized,quantity,unit,unit_code,category,note,position,source_recipe_ids,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[i,l,h,v.name,nameKey(v.name),v.quantity,v.unit,v.unit_code,v.category,v.note??null,position,JSON.stringify(v.source_recipe_ids??[]),a]);
}
export async function addItem(db:Pool,a:string,h:string,l:string,input:unknown){
 const v=itemFields(input);
 return locked(db,a,h,true,async conn=>{
  await listExists(conn,h,l);await unitExists(conn,v.unit_code);
  const [rows]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n,COALESCE(MAX(position),-1) AS last_position FROM shopping_list_items WHERE list_id=? AND household_id=?',[l,h]);
  if(Number(rows[0].n)>=500)throw fail(409,'item_limit');
  const i=randomUUID();await insertItem(conn,a,h,l,i,v,Number(rows[0].last_position)+1);await touch(conn,h,l);return {id:i,...v,checked:false};
 });
}
export async function editItem(db:Pool,a:string,h:string,l:string,i:string,input:unknown){
 const v=itemFields(input);
 return locked(db,a,h,true,async conn=>{
  await listExists(conn,h,l);const old=await itemExists(conn,h,l,i);if(old.checked)throw fail(409,'item_already_checked');await unitExists(conn,v.unit_code);
  await conn.execute('UPDATE shopping_list_items SET name=?,name_normalized=?,quantity=?,unit=?,unit_code=?,category=?,note=?,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND list_id=? AND household_id=?',[v.name,v.name_normalized,v.quantity,v.unit,v.unit_code,v.category,v.note,i,l,h]);
  await conn.execute('DELETE FROM vk_shopping_prices WHERE item_id=? AND household_id=?',[i,h]);await touch(conn,h,l);return {id:i,...v};
 });
}
export async function removeItem(db:Pool,a:string,h:string,l:string,i:string){
 return locked(db,a,h,true,async conn=>{await listExists(conn,h,l);await itemExists(conn,h,l,i);await conn.execute('DELETE FROM shopping_list_items WHERE id=? AND list_id=? AND household_id=?',[i,l,h]);await touch(conn,h,l);return {id:i,deleted:true};});
}
export async function checkItem(db:Pool,a:string,h:string,l:string,i:string,input:unknown){
 const v=obj(input,['checked']);if(typeof v.checked!=='boolean')throw invalid();const checked=v.checked;
 return locked(db,a,h,false,async conn=>{
  await listExists(conn,h,l);const old=await itemExists(conn,h,l,i);
  if(Boolean(old.checked)!==checked){
   await conn.execute('UPDATE shopping_list_items SET checked=?,checked_at=IF(?,UTC_TIMESTAMP(6),NULL),checked_by=?,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND list_id=? AND household_id=?',[checked?1:0,checked?1:0,checked?a:null,i,l,h]);await touch(conn,h,l);
  }
  return {id:i,checked};
 });
}
async function calculate(conn:PoolConnection,h:string,v:ReturnType<typeof generationFields>){
 const [rows]=await conn.execute<RowDataPacket[]>(`SELECT p.id AS meal_id,p.recipe_id,p.servings,r.servings AS base_servings,r.archived_at,i.id AS ingredient_id,i.name,i.quantity,i.quantity_max,i.unit,i.unit_code,i.is_scalable,i.is_optional
 FROM meal_plan_entries p LEFT JOIN recipes r ON r.id=p.recipe_id AND r.household_id=p.household_id
 LEFT JOIN recipe_ingredients i ON i.recipe_id=r.id AND i.household_id=r.household_id
 WHERE p.household_id=? AND p.plan_date BETWEEN ? AND ? ORDER BY p.plan_date,p.slot,p.position,p.id,i.position,i.id LIMIT 10001`,[h,v.from,v.to]);
 if(rows.length>10000)throw fail(409,'generation_limit');
 const warnings=new Map<string,string>(),demand:Parameters<typeof shoppingPreview>[0]=[];let optional_skipped=0;
 for(const r of rows){
  const reason=!r.recipe_id?'manual_meal':r.archived_at!==null?'archived_recipe':!r.ingredient_id?'missing_ingredients':r.servings!==null&&r.base_servings===null?'unknown_base_servings':null;
  if(reason){warnings.set(r.meal_id,reason);continue;}
  if(r.is_optional&&!v.include_optional){optional_skipped++;continue;}
  demand.push({name:r.name,quantity:r.quantity,quantity_max:r.quantity_max,unit:r.unit,unit_code:r.unit_code,recipe_id:r.recipe_id,servings:r.servings,base_servings:r.base_servings,is_scalable:r.is_scalable});
 }
 let stock:Parameters<typeof shoppingPreview>[1]=[];
 if(v.subtract_pantry){
  const [p]=await conn.execute<RowDataPacket[]>('SELECT name,quantity,unit,unit_code FROM pantry_items WHERE household_id=? AND quantity IS NOT NULL AND (best_before IS NULL OR best_before>=?) LIMIT 10001',[h,v.to]);
  if(p.length>10000)throw fail(409,'generation_limit');stock=p.map(x=>({name:x.name,quantity:x.quantity,unit:x.unit,unit_code:x.unit_code}));
 }
 const result=shoppingPreview(demand,stock);
 if(result.items.length>500)throw fail(409,'item_limit');
 return {...result,optional_skipped,warnings:[...warnings].map(([meal_id,reason])=>({meal_id,reason}))};
}
function previewSignature(v:ReturnType<typeof generationFields>,result:Awaited<ReturnType<typeof calculate>>){return 'v1:'+createHash('sha256').update(JSON.stringify([v.from,v.to,v.include_optional,v.subtract_pantry,result])).digest('hex');}
export async function previewPlan(db:Pool,a:string,h:string,input:unknown){
 const v=generationFields(input,false);return locked(db,a,h,false,async conn=>{const result=await calculate(conn,h,v);return {...result,signature:previewSignature(v,result)};});
}
export async function generateList(db:Pool,a:string,h:string,input:unknown){
 const v=generationFields(input,true);
 return locked(db,a,h,true,async conn=>{
  const result=await calculate(conn,h,v);
  if(v.expected_preview!==undefined&&v.expected_preview!==previewSignature(v,result))throw fail(409,'shopping_preview_changed');
  if(result.warnings.length&&!v.allow_partial)throw fail(409,'partial_plan_requires_confirmation');
  if(!result.items.length)throw fail(409,'empty_generated_list');
  const l=v.id!;await createListRow(conn,a,h,l,v.name!);
  for(const [position,item] of result.items.entries())await insertItem(conn,a,h,l,randomUUID(),item,position);
  return {id:l,name:v.name,...result};
 });
}

export function recipeShoppingFields(input:unknown,create=false){
 const v=obj(input,['version','servings','as_of','include_optional','subtract_pantry',...(create?['id','name','expected_preview','allow_unknown']:[])]);
 if(!Number.isInteger(v.version)||Number(v.version)<1||Number(v.version)>2147483647)throw invalid();
 if(v.servings!==null&&(!Number.isInteger(v.servings)||Number(v.servings)<1||Number(v.servings)>1000))throw invalid();
 dateValue(v.as_of);
 if(create&&(typeof v.expected_preview!=='string'||!/^v1:[a-f0-9]{64}$/.test(v.expected_preview)))throw invalid();
 return {version:Number(v.version),servings:v.servings as number|null,as_of:v.as_of as string,include_optional:flag(v.include_optional),subtract_pantry:flag(v.subtract_pantry),id:create?id(v.id):null,name:create?text(v.name,100,true):null,expected_preview:create?v.expected_preview:undefined,allow_unknown:create?flag(v.allow_unknown):false};
}
async function calculateRecipe(conn:PoolConnection,h:string,r:string,v:ReturnType<typeof recipeShoppingFields>){
 const [recipes]=await conn.execute<RowDataPacket[]>('SELECT version,servings FROM recipes WHERE household_id=? AND id=? AND archived_at IS NULL FOR UPDATE',[h,id(r)]);
 if(!recipes.length)throw missing();
 const recipe=recipes[0];
 if(Number(recipe.version)!==v.version)throw fail(409,'recipe_changed');
 if(v.servings!==null&&recipe.servings===null)throw fail(409,'servings_unknown');
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT name,quantity,quantity_max,unit,unit_code,is_scalable,is_optional FROM recipe_ingredients WHERE household_id=? AND recipe_id=? ORDER BY position,id LIMIT 201',[h,r]);
 if(rows.length>200)throw fail(409,'generation_limit');
 let optional_skipped=0;
 const demand:Parameters<typeof shoppingPreview>[0]=[];
 for(const row of rows){
  if(row.is_optional&&!v.include_optional){optional_skipped++;continue;}
  demand.push({name:row.name,quantity:row.quantity,quantity_max:row.quantity_max,unit:row.unit,unit_code:row.unit_code,recipe_id:r,servings:v.servings,base_servings:recipe.servings,is_scalable:row.is_scalable});
 }
 let stock:Parameters<typeof shoppingPreview>[1]=[];
 if(v.subtract_pantry){
  const [p]=await conn.execute<RowDataPacket[]>('SELECT name,quantity,unit,unit_code FROM pantry_items WHERE household_id=? AND quantity IS NOT NULL AND (best_before IS NULL OR best_before>=?) ORDER BY id LIMIT 10001',[h,v.as_of]);
  if(p.length>10000)throw fail(409,'generation_limit');
  stock=p.map(x=>({name:x.name,quantity:x.quantity,unit:x.unit,unit_code:x.unit_code}));
 }
 const total=shoppingPreview(demand),net=shoppingPreview(demand,stock);
 const unknown_count=net.items.filter(i=>i.quantity===null).length;
 return {recipe_id:r,version:v.version,servings:v.servings??recipe.servings,as_of:v.as_of,required:total.items,items:net.items,covered:net.covered,optional_skipped,unknown_count,ingredient_count:demand.length,subtract_pantry:v.subtract_pantry};
}
function recipeSignature(h:string,r:string,v:ReturnType<typeof recipeShoppingFields>,result:Awaited<ReturnType<typeof calculateRecipe>>){
 return 'v1:'+createHash('sha256').update(JSON.stringify(['recipe',h,r,v.version,v.servings,v.as_of,v.include_optional,v.subtract_pantry,result])).digest('hex');
}
export async function previewRecipeShopping(db:Pool,a:string,h:string,r:string,input:unknown){
 const v=recipeShoppingFields(input);
 return locked(db,a,h,false,async conn=>{const result=await calculateRecipe(conn,h,r,v);return {...result,signature:recipeSignature(h,r,v,result)};});
}
export async function generateRecipeShopping(db:Pool,a:string,h:string,r:string,input:unknown){
 const v=recipeShoppingFields(input,true);
 return locked(db,a,h,true,async conn=>{
  const result=await calculateRecipe(conn,h,r,v);
  if(v.expected_preview!==recipeSignature(h,r,v,result))throw fail(409,'shopping_preview_changed');
  if(result.unknown_count&&!v.allow_unknown)throw fail(409,'unknown_quantity_requires_confirmation');
  if(!result.items.length)throw fail(409,'empty_generated_list');
  const l=v.id!;await createListRow(conn,a,h,l,v.name!);
  for(const [position,item] of result.items.entries())await insertItem(conn,a,h,l,randomUUID(),item,position);
  return {id:l,name:v.name,...result};
 });
}

export function recipeAppendFields(input:unknown){
 const v=obj(input,['version','servings','as_of','include_optional','subtract_pantry','list_id','operation_id','expected_preview','allow_unknown']);
 const {list_id,operation_id,...options}=v;
 const validated=recipeShoppingFields({...options,id:operation_id,name:'Append'},true);
 return {...validated,list_id:id(list_id),operation_id:id(operation_id)};
}
/** Deterministic row identifiers make a retry of the same append reject existing rows. */
export function recipeAppendItemId(h:string,l:string,op:string,position:number){
 id(h);id(l);id(op);
 if(!Number.isInteger(position)||position<0||position>=500)throw invalid();
 const s=createHash('sha256').update(JSON.stringify(['recipe-append-v1',h,l,op,position])).digest('hex').slice(0,32);
 return s.slice(0,8)+'-'+s.slice(8,12)+'-5'+s.slice(13,16)+'-8'+s.slice(17,20)+'-'+s.slice(20);
}
export async function appendRecipeShopping(db:Pool,a:string,h:string,r:string,input:unknown){
 const v=recipeAppendFields(input);
 return locked(db,a,h,true,async conn=>{
  const l=v.list_id;await listExists(conn,h,l);
  const result=await calculateRecipe(conn,h,r,v);
  if(v.expected_preview!==recipeSignature(h,r,v,result))throw fail(409,'shopping_preview_changed');
  if(result.unknown_count&&!v.allow_unknown)throw fail(409,'unknown_quantity_requires_confirmation');
  if(!result.items.length)throw fail(409,'empty_generated_list');
  const ids=result.items.map((_,i)=>recipeAppendItemId(h,l,v.operation_id,i));
  const [existing]=await conn.execute<RowDataPacket[]>('SELECT id FROM shopping_list_items WHERE id IN ('+ids.map(()=>'?').join(',')+') LIMIT 1',ids);
  if(existing.length)throw fail(409,'append_operation_exists');
  const [counts]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n,COALESCE(MAX(position),-1) AS last_position FROM shopping_list_items WHERE list_id=? AND household_id=?',[l,h]);
  if(Number(counts[0].n)+result.items.length>500)throw fail(409,'item_limit');
  const start=Number(counts[0].last_position)+1;
  if(!Number.isSafeInteger(start)||start<0||start+result.items.length>2147483647)throw fail(409,'item_limit');
  for(const [index,item] of result.items.entries())await insertItem(conn,a,h,l,ids[index],item,start+index);
  await touch(conn,h,l);
  return {id:l,added:result.items.length,operation_id:v.operation_id,items:result.items};
 });
}

async function mergePreview(conn:PoolConnection,h:string,l:string){
 await listExists(conn,h,l);
 const [rows]=await conn.execute<RowDataPacket[]>(`SELECT i.id,i.name,i.quantity,i.unit,i.unit_code,i.category,i.note,i.checked,i.position,i.source_recipe_ids,
 DATE_FORMAT(i.updated_at,'%Y-%m-%d %H:%i:%s.%f') AS updated_at,
 EXISTS(SELECT 1 FROM vk_shopping_prices p WHERE p.item_id=i.id AND p.household_id=i.household_id) AS priced
 FROM shopping_list_items i WHERE i.household_id=? AND i.list_id=? ORDER BY i.position,i.id LIMIT 501`,[h,l]);
 if(rows.length>500)throw fail(409,'item_limit');
 const groups=mergeSuggestions(rows as MergeRow[]);
 const signature='v1:'+createHash('sha256').update(JSON.stringify(['merge-v1',h,l,rows,groups])).digest('hex');
 return {groups,signature,original_count:rows.length};
}
export async function previewShoppingMerge(db:Pool,a:string,h:string,l:string,input:unknown){
 obj(input,[]);return locked(db,a,h,false,conn=>mergePreview(conn,h,l));
}
export function mergeApproval(input:unknown){
 const v=obj(input,['expected_preview','keep_ids','confirm']);
 if(v.confirm!==true||typeof v.expected_preview!=='string'||!/^v1:[a-f0-9]{64}$/.test(v.expected_preview)||!Array.isArray(v.keep_ids)||v.keep_ids.length<1||v.keep_ids.length>250)throw invalid();
 const keep_ids=v.keep_ids.map(id);if(new Set(keep_ids).size!==keep_ids.length)throw invalid();
 return {expected_preview:v.expected_preview,keep_ids};
}
export async function approveShoppingMerge(db:Pool,a:string,h:string,l:string,input:unknown){
 const v=mergeApproval(input);
 return locked(db,a,h,true,async conn=>{
  const preview=await mergePreview(conn,h,l);
  if(preview.signature!==v.expected_preview)throw fail(409,'shopping_preview_changed');
  const groups=preview.groups.filter(g=>v.keep_ids.includes(g.keep_id));
  if(groups.length!==v.keep_ids.length)throw invalid();
  let removed=0;
  for(const g of groups){
   await unitExists(conn,g.unit_code);
   await conn.execute('UPDATE shopping_list_items SET quantity=?,unit=?,unit_code=?,source_recipe_ids=?,updated_at=UTC_TIMESTAMP(6) WHERE household_id=? AND list_id=? AND id=?',[g.quantity,g.unit,g.unit_code,JSON.stringify(g.source_recipe_ids),h,l,g.keep_id]);
   for(const i of g.remove_ids){await conn.execute('DELETE FROM shopping_list_items WHERE household_id=? AND list_id=? AND id=?',[h,l,i]);removed++;}
  }
  await touch(conn,h,l);return {id:l,merged:groups.length,removed};
 });
}
