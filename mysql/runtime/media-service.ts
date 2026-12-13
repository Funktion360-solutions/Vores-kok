import {randomUUID,createHash} from 'node:crypto';
import {mkdir,lstat,open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {homedir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import type {Pool,PoolConnection,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
export const MAX_MEDIA_BYTES=5*1024*1024;
export const MAX_MEDIA_BODY=4*Math.ceil(MAX_MEDIA_BYTES/3)+16384;
const mimeTypes=['image/jpeg','image/png','image/webp','application/pdf'] as const;
type Mime=typeof mimeTypes[number];
const kinds=['photo','original_scan','historical_photo','document'];
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const pathPattern=/^local-v1\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})-([a-f0-9]{64})$/;
const fail=(s:number,c:string)=>new RecipeError(s,c);
const invalid=()=>fail(400,'invalid_media');
const missing=()=>fail(404,'not_found');
function id(v:string){if(typeof v!=='string'||!uuid.test(v))throw invalid();return v;}
function obj(v:unknown,keys:string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw invalid();return v as Record<string,unknown>;}
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
export function metadata(input:unknown){
 const v=obj(input,['kind','caption','approx_year','is_cover']);
 if(typeof v.kind!=='string'||!kinds.includes(v.kind))throw invalid();
 if(v.caption!=null&&(typeof v.caption!=='string'||[...v.caption].length>1000||v.caption.includes('\u0000')))throw invalid();
 if(v.approx_year!=null&&(typeof v.approx_year!=='number'||!Number.isInteger(v.approx_year)||v.approx_year<1500||v.approx_year>2200))throw invalid();
 if(v.is_cover!==undefined&&typeof v.is_cover!=='boolean')throw invalid();
 return {kind:v.kind,caption:typeof v.caption==='string'?v.caption.trim()||null:null,approx_year:v.approx_year??null,is_cover:v.is_cover===true};
}
export function identify(bytes:Buffer):Mime|null{
 if(bytes.length<12)return null;
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217)return 'image/jpeg';
 if(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&bytes.subarray(12,16).toString('ascii')==='IHDR'&&bytes.subarray(-8,-4).toString('ascii')==='IEND')return 'image/png';
 if(bytes.subarray(0,4).toString('ascii')==='RIFF'&&bytes.subarray(8,12).toString('ascii')==='WEBP'&&bytes.readUInt32LE(4)===bytes.length-8)return 'image/webp';
 if(/^%PDF-[12]\.\d/.test(bytes.subarray(0,8).toString('ascii'))&&bytes.subarray(-1024).toString('latin1').trimEnd().endsWith('%%EOF'))return 'application/pdf';
 return null;
}
export function uploadFields(input:unknown){
 const v=obj(input,['kind','caption','approx_year','is_cover','mime_type','base64']);
 const m=metadata({kind:v.kind,caption:v.caption,approx_year:v.approx_year,is_cover:v.is_cover});
 if(typeof v.base64!=='string'||!v.base64.length||v.base64.length>4*Math.ceil(MAX_MEDIA_BYTES/3)||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(v.base64))throw invalid();
 const bytes=Buffer.from(v.base64,'base64');
 if(bytes.length>MAX_MEDIA_BYTES||bytes.toString('base64')!==v.base64)throw invalid();
 const mime=identify(bytes);if(!mime||mime!==v.mime_type||!mimeTypes.includes(mime)||mime==='application/pdf'&&m.is_cover)throw fail(415,'unsupported_media');
 return {...m,mime_type:mime,bytes};
}
export function localMediaRoot(){return join(homedir(),'Library','Application Support','dk.funktion360.voreskok.staging','media-v1');}
export function createMediaStore(root:string){
 if(!isAbsolute(root))throw Error('absolute_media_root_required');
 async function rootCheck(create=false){
  if(create)await mkdir(root,{recursive:true,mode:0o700});
  const st=await lstat(root);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid?.()||(st.mode&0o077)!==0)throw fail(503,'unsafe_media_directory');
 }
 function filename(path:string,key:string){const m=pathPattern.exec(path);if(!m||m[1]!==id(key))throw missing();return {name:join(root,path.slice(9)),digest:m[2]};}
 return {
  async put(key:string,bytes:Buffer){
   await rootCheck(true);if(bytes.length<1||bytes.length>MAX_MEDIA_BYTES)throw invalid();
   const path='local-v1/'+id(key)+'-'+hash(bytes),{name}=filename(path,key);
   const file=await open(name,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
   try{await file.writeFile(bytes);await file.sync();}finally{await file.close();}
   // File is immutable; retain on uncertain DB commit/failure for manual reconciliation.
   return path;
  },
  async read(path:string,key:string,expected:number,mime:Mime){
   const {name,digest}=filename(path,key);
   try{
    await rootCheck();const file=await open(name,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    try{
     const st=await file.stat();if(!st.isFile()||st.nlink!==1||st.uid!==process.getuid?.()||(st.mode&0o077)!==0||st.size!==expected||st.size<1||st.size>MAX_MEDIA_BYTES)throw Error('unsafe_media');
     const bytes=await file.readFile();if(bytes.length!==expected||hash(bytes)!==digest||identify(bytes)!==mime)throw Error('invalid_media');
     return bytes;
    }finally{await file.close();}
   }catch{throw fail(404,'media_file_unavailable');}
  }
 };
}
type Store=ReturnType<typeof createMediaStore>;
async function locked<T>(db:Pool,a:string,h:string,r:string,fn:(conn:PoolConnection)=>Promise<T>){
 id(a);id(h);id(r);const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [hh]=await conn.execute<RowDataPacket[]>('SELECT id FROM households WHERE id=? FOR UPDATE',[h]);if(!hh.length)throw missing();
  const [m]=await conn.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE household_id=? AND user_id=? FOR UPDATE',[h,a]);if(!m.length)throw missing();
  if(!['owner','admin','member'].includes(m[0].role))throw fail(403,'forbidden');
  const [rr]=await conn.execute<RowDataPacket[]>('SELECT id FROM recipes WHERE household_id=? AND id=? AND archived_at IS NULL FOR UPDATE',[h,r]);if(!rr.length)throw missing();
  const result=await fn(conn);await conn.commit();return result;
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
const fields='m.id,m.recipe_id,r.title AS recipe_title,m.kind,m.mime_type,m.byte_size,m.caption,m.approx_year,m.is_cover,m.position,m.storage_path';
function publicRow(r:RowDataPacket){const {storage_path,...rest}=r;const match=pathPattern.exec(storage_path??'');return {...rest,is_cover:Boolean(r.is_cover),local_file:!!match&&match[1]===r.id};}
export async function listMedia(db:Pool,a:string,h:string,r?:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT ${fields} FROM recipe_media m JOIN recipes r ON r.id=m.recipe_id AND r.household_id=m.household_id JOIN household_members hm ON hm.household_id=m.household_id AND hm.user_id=? WHERE m.household_id=? AND r.archived_at IS NULL AND (? IS NULL OR m.recipe_id=?) ORDER BY m.is_cover DESC,r.title,m.position,m.id LIMIT 200`,[id(a),id(h),r?id(r):null,r??null]);
 return rows.map(publicRow);
}
export async function createMedia(db:Pool,store:Store,a:string,h:string,r:string,input:unknown){
 const v=uploadFields(input);
 return locked(db,a,h,r,async conn=>{
  const [counts]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n,COALESCE(MAX(position),-1) AS last_position FROM recipe_media WHERE household_id=? AND recipe_id=?',[h,r]);
  const [size]=await conn.execute<RowDataPacket[]>("SELECT COALESCE(SUM(byte_size),0) AS bytes FROM recipe_media WHERE household_id=? AND storage_path LIKE 'local-v1/%'",[h]);
  if(Number(counts[0].n)>=100||Number(size[0].bytes)+v.bytes.length>100*1024*1024)throw fail(409,'media_limit');
  const key=randomUUID(),path=await store.put(key,v.bytes);
  if(v.is_cover)await conn.execute('UPDATE recipe_media SET is_cover=0 WHERE household_id=? AND recipe_id=? AND is_cover=1',[h,r]);
  await conn.execute('INSERT INTO recipe_media(id,recipe_id,household_id,kind,storage_path,mime_type,byte_size,caption,approx_year,is_cover,position,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))',[key,r,h,v.kind,path,v.mime_type,v.bytes.length,v.caption,v.approx_year,v.is_cover?1:0,Number(counts[0].last_position)+1,a]);
  return {id:key};
 });
}
export async function updateMedia(db:Pool,a:string,h:string,r:string,m:string,input:unknown){
 const v=metadata(input);
 return locked(db,a,h,r,async conn=>{
  const [rows]=await conn.execute<RowDataPacket[]>('SELECT mime_type,storage_path FROM recipe_media WHERE household_id=? AND recipe_id=? AND id=? FOR UPDATE',[h,r,id(m)]);
  if(!rows.length)throw missing();
  if(v.is_cover&&(rows[0].mime_type==='application/pdf'||!pathPattern.test(rows[0].storage_path)))throw invalid();
  if(v.is_cover)await conn.execute('UPDATE recipe_media SET is_cover=0 WHERE household_id=? AND recipe_id=? AND is_cover=1',[h,r]);
  await conn.execute('UPDATE recipe_media SET kind=?,caption=?,approx_year=?,is_cover=? WHERE household_id=? AND recipe_id=? AND id=?',[v.kind,v.caption,v.approx_year,v.is_cover?1:0,h,r,m]);return {id:m};
 });
}
export async function downloadMedia(db:Pool,store:Store,a:string,h:string,r:string,m:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT m.storage_path,m.mime_type,m.byte_size FROM recipe_media m JOIN recipes r ON r.id=m.recipe_id AND r.household_id=m.household_id JOIN household_members hm ON hm.household_id=m.household_id AND hm.user_id=? WHERE m.household_id=? AND m.recipe_id=? AND m.id=? AND r.archived_at IS NULL`,[id(a),id(h),id(r),id(m)]);
 if(!rows.length||!mimeTypes.includes(rows[0].mime_type)||!pathPattern.test(rows[0].storage_path))throw missing();
 const row=rows[0],bytes=await store.read(row.storage_path,m,Number(row.byte_size),row.mime_type);
 return {bytes,mime:row.mime_type as Mime};
}
