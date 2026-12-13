import {createHash} from 'node:crypto';
import {validateSnapshot,summary,captureStaging} from './backup.ts';
import {identify,MAX_MEDIA_BYTES} from './media-service.ts';
import type {createMediaStore} from './media-service.ts';
import type {Pool} from 'mysql2/promise';
type Store=ReturnType<typeof createMediaStore>;
type Mime=NonNullable<ReturnType<typeof identify>>;
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const max=16*1024*1024;
function object(v:unknown){if(!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid_bundle');return v as Record<string,unknown>;}
function references(raw:unknown){
 const snapshot=validateSnapshot(raw),table=snapshot.tables.find(t=>t.name==='recipe_media')!;
 if(snapshot.tables.length!==27||!snapshot.database.endsWith('_voreskok_staging'))throw Error('full_staging_schema_required');
 return table.rows.map(row=>{
  const r=Object.fromEntries(table.columns.map((c,i)=>[c.name,row[i]])),id=r.id,path=r.storage_path,size=Number(r.byte_size),mime=r.mime_type as Mime;
  if(!id||!path||!/^local-v1\/[a-f0-9-]{36}-[a-f0-9]{64}$/.test(path)||!path.startsWith('local-v1/'+id+'-')||!Number.isInteger(size)||size<1||size>MAX_MEDIA_BYTES||!['image/jpeg','image/png','image/webp','application/pdf'].includes(mime))throw Error('unsupported_media_reference');
  return {id,path,size,mime};
 });
}
export function validateBundle(raw:unknown){
 const b=object(raw);if(b.format!=='vk-staging-bundle-v1'||Object.keys(b).sort().join(',')!=='files,format,snapshot'||Buffer.byteLength(JSON.stringify(b))>max)throw Error('invalid_bundle');
 const refs=references(b.snapshot),files=object(b.files);
 if(Object.keys(files).length!==refs.length||new Set(refs.map(r=>r.id)).size!==refs.length)throw Error('media_count_mismatch');
 for(const r of refs){
  const s=files[r.id];if(typeof s!=='string'||s.length>4*Math.ceil(MAX_MEDIA_BYTES/3))throw Error('invalid_media_bytes');
  const bytes=Buffer.from(s,'base64');
  if(bytes.toString('base64')!==s||bytes.length!==r.size||identify(bytes)!==r.mime||sha(bytes)!==r.path.slice(-64))throw Error('media_integrity_mismatch');
 }
 return {format:'vk-staging-bundle-v1',database:summary(validateSnapshot(b.snapshot)),media_files:refs.length,media_bytes:refs.reduce((n,r)=>n+r.size,0),bundle_sha256:sha(JSON.stringify(b))};
}
export async function makeBundle(snapshot:unknown,store:Store){
 const refs=references(snapshot),files:Record<string,string>={};
 // Fail before allocating unbounded base64 data.
 if(Buffer.byteLength(JSON.stringify(snapshot))+refs.reduce((n,r)=>n+4*Math.ceil(r.size/3)+128,0)>max)throw Error('bundle_size_limit');
 for(const r of refs)files[r.id]=(await store.read(r.path,r.id,r.size,r.mime)).toString('base64');
 const bundle={format:'vk-staging-bundle-v1',snapshot,files};validateBundle(bundle);return bundle;
}
export async function captureBundle(db:Pool,name:string,store:Store){
 const snapshot=await captureStaging(db,name),bundle=await makeBundle(snapshot,store);
 // Local media is immutable. A second consistent database capture detects
 // concurrent changes to the covered rows during file collection.
 const after=await captureStaging(db,name);
 if(JSON.stringify(snapshot.tables)!==JSON.stringify(after.tables))throw Error('database_changed_during_backup');
 return bundle;
}
