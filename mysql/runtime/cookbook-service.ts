import {randomUUID} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
const invalid=()=>new RecipeError(400,'invalid_collection_request');
const missing=()=>new RecipeError(404,'not_found');
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function id(v:string){if(typeof v!=='string'||!uuid.test(v))throw invalid();return v;}
function fields(input:unknown){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['name','description'].includes(k)))throw invalid();
 const v=input as Record<string,unknown>;
 if(typeof v.name!=='string'||!v.name.trim()||[...v.name.trim()].length>80||v.name.includes('\u0000'))throw invalid();
 if(v.description!==undefined&&v.description!==null&&(typeof v.description!=='string'||[...v.description.trim()].length>1000||v.description.includes('\u0000')))throw invalid();
 return {name:v.name.trim(),description:typeof v.description==='string'?v.description.trim()||null:null};
}
async function locked<T>(db:Pool,a:string,h:string,fn:(conn:PoolConnection)=>Promise<T>){
 id(a);id(h);const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [households]=await conn.execute<RowDataPacket[]>('SELECT id FROM households WHERE id=? FOR UPDATE',[h]);
  if(!households.length)throw missing();
  const [m]=await conn.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE household_id=? AND user_id=? FOR UPDATE',[h,a]);
  if(!m.length)throw missing(); // any current member may manage own collections, including viewer
  const result=await fn(conn);await conn.commit();return result;
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}
async function own(conn:PoolConnection,a:string,h:string,c:string){
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM recipe_collections WHERE id=? AND household_id=? AND user_id=? FOR UPDATE',[id(c),h,a]);
 if(!rows.length)throw missing();
}
async function active(conn:PoolConnection,h:string,r:string){
 const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM recipes WHERE id=? AND household_id=? AND archived_at IS NULL FOR UPDATE',[id(r),h]);
 if(!rows.length)throw missing();
}
export async function listCollections(db:Pool,a:string,h:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT c.id,c.name,c.description,c.created_at,c.updated_at,
 (SELECT COUNT(*) FROM recipe_collection_items i JOIN recipes r ON r.id=i.recipe_id AND r.household_id=i.household_id AND r.archived_at IS NULL WHERE i.collection_id=c.id AND i.household_id=c.household_id AND i.user_id=c.user_id) AS recipe_count
 FROM recipe_collections c JOIN household_members m ON m.household_id=c.household_id AND m.user_id=c.user_id
 WHERE c.user_id=? AND c.household_id=? ORDER BY c.updated_at DESC,c.id LIMIT 100`,[id(a),id(h)]);return rows;
}
export async function listCollectionItems(db:Pool,a:string,h:string,c:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT r.id,r.title,r.servings,r.total_minutes,i.position,i.created_at
 FROM recipe_collection_items i JOIN recipe_collections c ON c.id=i.collection_id AND c.household_id=i.household_id AND c.user_id=i.user_id
 JOIN household_members m ON m.household_id=c.household_id AND m.user_id=c.user_id
 JOIN recipes r ON r.id=i.recipe_id AND r.household_id=i.household_id AND r.archived_at IS NULL
 WHERE c.user_id=? AND c.household_id=? AND c.id=? ORDER BY i.position,r.id LIMIT 500`,[id(a),id(h),id(c)]);return rows;
}
export async function createCollection(db:Pool,a:string,h:string,input:unknown){
 const v=fields(input);
 return locked(db,a,h,async conn=>{
  const [rows]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM recipe_collections WHERE household_id=? AND user_id=?',[h,a]);
  if(Number(rows[0].n)>=100)throw new RecipeError(409,'collection_limit');
  const c=randomUUID();
  await conn.execute('INSERT INTO recipe_collections(id,household_id,user_id,name,description,created_at,updated_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[c,h,a,v.name,v.description]);return {id:c,...v};
 });
}
export async function updateCollection(db:Pool,a:string,h:string,c:string,input:unknown){
 const v=fields(input);
 return locked(db,a,h,async conn=>{await own(conn,a,h,c);await conn.execute('UPDATE recipe_collections SET name=?,description=?,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND household_id=? AND user_id=?',[v.name,v.description,c,h,a]);return {id:c,...v};});
}
export async function deleteCollection(db:Pool,a:string,h:string,c:string){
 return locked(db,a,h,async conn=>{await own(conn,a,h,c);await conn.execute('DELETE FROM recipe_collections WHERE id=? AND household_id=? AND user_id=?',[c,h,a]);return {id:c,deleted:true};});
}
export async function setCollectionItem(db:Pool,a:string,h:string,c:string,r:string,saved:boolean){
 id(r);
 return locked(db,a,h,async conn=>{
  await own(conn,a,h,c);
  if(saved){
   await active(conn,h,r);
   const [existing]=await conn.execute<RowDataPacket[]>('SELECT recipe_id FROM recipe_collection_items WHERE collection_id=? AND recipe_id=?',[c,r]);
   if(existing.length)return {recipe_id:r,saved};
   const [rows]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n,COALESCE(MAX(position),-1) AS last_position FROM recipe_collection_items WHERE collection_id=?',[c]);
   if(Number(rows[0].n)>=500)throw new RecipeError(409,'collection_item_limit');
   await conn.execute('INSERT INTO recipe_collection_items(collection_id,household_id,user_id,recipe_id,position,created_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(6))',[c,h,a,r,Number(rows[0].last_position)+1]);
  }else await conn.execute('DELETE FROM recipe_collection_items WHERE collection_id=? AND household_id=? AND user_id=? AND recipe_id=?',[c,h,a,r]);
  await conn.execute('UPDATE recipe_collections SET updated_at=UTC_TIMESTAMP(6) WHERE id=?',[c]);return {recipe_id:r,saved};
 });
}
export async function listFavorites(db:Pool,a:string,h:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT r.id,r.title,r.servings,r.total_minutes,f.created_at
 FROM favorites f JOIN household_members m ON m.household_id=f.household_id AND m.user_id=f.user_id
 JOIN recipes r ON r.id=f.recipe_id AND r.household_id=f.household_id AND r.archived_at IS NULL
 WHERE f.user_id=? AND f.household_id=? ORDER BY f.created_at DESC,r.id LIMIT 500`,[id(a),id(h)]);return rows;
}
export async function setFavorite(db:Pool,a:string,h:string,r:string,saved:boolean){
 id(r);
 return locked(db,a,h,async conn=>{
  if(saved){
   await active(conn,h,r);
   const [rows]=await conn.execute<RowDataPacket[]>('SELECT recipe_id FROM favorites WHERE user_id=? AND recipe_id=? AND household_id=?',[a,r,h]);
   if(!rows.length)await conn.execute('INSERT INTO favorites(user_id,recipe_id,household_id,created_at) VALUES (?,?,?,UTC_TIMESTAMP(6))',[a,r,h]);
  }else await conn.execute('DELETE FROM favorites WHERE user_id=? AND recipe_id=? AND household_id=?',[a,r,h]);
  return {recipe_id:r,saved};
 });
}

/** Personal state for exactly one active recipe, without the favorites list limit. */
export async function recipeCollectionState(db:Pool,a:string,h:string,r:string){
 id(a);id(h);id(r);
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT EXISTS(SELECT 1 FROM favorites f WHERE f.household_id=r.household_id AND f.recipe_id=r.id AND f.user_id=m.user_id) AS saved
 FROM recipes r JOIN household_members m ON m.household_id=r.household_id AND m.user_id=?
 WHERE r.household_id=? AND r.id=? AND r.archived_at IS NULL`,[a,h,r]);
 if(!rows.length)throw missing();
 const [collections]=await db.execute<RowDataPacket[]>(`SELECT c.id,c.name,EXISTS(SELECT 1 FROM recipe_collection_items i WHERE i.collection_id=c.id AND i.household_id=c.household_id AND i.user_id=c.user_id AND i.recipe_id=r.id) AS saved
 FROM recipe_collections c JOIN household_members m ON m.household_id=c.household_id AND m.user_id=c.user_id
 JOIN recipes r ON r.household_id=c.household_id AND r.id=? AND r.archived_at IS NULL
 WHERE c.user_id=? AND c.household_id=? ORDER BY c.name,c.id LIMIT 100`,[r,a,h]);
 return {favorite:Boolean(rows[0].saved),collections:collections.map(c=>({id:c.id,name:c.name,saved:Boolean(c.saved)}))};
}
