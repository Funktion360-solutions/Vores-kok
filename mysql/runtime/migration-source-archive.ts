import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {readPrivate,inspectDeferred,validateMediaBytes} from './migration-deferred.ts';
import {convertCore} from './migration-core.ts';
import {MAX_MEDIA_BYTES} from './media-service.ts';
type Row=Record<string,unknown>;
function object(v:unknown):Row{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid_source_archive');return v as Row;}
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export function makeSourceArchive(core:unknown,mapping:unknown,deferred:unknown,readFile:(id:string)=>Buffer){
 const media=object(deferred).media;if(!Array.isArray(media)||media.length>100)throw Error('source_media_limit');
 const files:Record<string,string>={};
 for(const value of media){const r=object(value);if(typeof r.id!=='string'||!uuid.test(r.id)||Object.hasOwn(files,r.id))throw Error('invalid_media_id');const b=readFile(r.id);validateMediaBytes(b,r);files[r.id]=b.toString('base64');}
 const a={format:'vk-source-archive-v1',core,mapping,deferred,files};validateSourceArchive(a);return a;
}
export function validateSourceArchive(raw:unknown){
 const a=object(raw);if(a.format!=='vk-source-archive-v1'||Object.keys(a).sort().join(',')!=='core,deferred,files,format,mapping'||Buffer.byteLength(JSON.stringify(a))>16*1024*1024)throw Error('invalid_source_archive');
 const result=convertCore(a.core,a.mapping);if(result.issues.length)throw Error('core_conversion_blocked');
 const files=object(a.files),deferred=object(a.deferred),media=deferred.media;if(!Array.isArray(media)||media.length>100||Object.keys(files).length!==media.length)throw Error('source_media_limit');
 const read=(id:string)=>{const s=files[id];if(typeof s!=='string'||s.length>4*Math.ceil(MAX_MEDIA_BYTES/3))throw Error('invalid_media_bytes');const b=Buffer.from(s,'base64');if(b.toString('base64')!==s)throw Error('invalid_media_bytes');return b;};
 const report=inspectDeferred(a.deferred,a.mapping,a.core,read);if(report.issues.length||report.media_verified!==report.media_count||report.versions_archivable!==report.version_count)throw Error('deferred_inspection_blocked');
 return {core:a.core,mapping:a.mapping,media:media.map(v=>{const r=object(v),bytes=read(String(r.id)),file=validateMediaBytes(bytes,r);return {row:{id:r.id,recipe_id:r.recipe_id,household_id:result.target_household,story_id:null,kind:r.kind,storage_path:file.storage_path,mime_type:r.mime_type,byte_size:r.byte_size,width:r.width,height:r.height,caption:r.caption,approx_year:r.approx_year,is_cover:r.is_cover?1:0,position:r.position,legacy_path:r.legacy_path,created_by:r.created_by===null?null:result.target_owner,created_at:String(r.created_at).slice(0,-1).replace('T',' ')},bytes};}),summary:{format:'vk-source-archive-v1',sha256:sha(a),source_counts:result.source_counts,media_count:report.media_count,media_bytes:report.media_bytes,versions_archived:report.version_count}};
}
export function sourceArchiveFromFiles(core:string,mapping:string,deferred:string,dir:string){
 const parse=(path:string,max:number)=>JSON.parse(readPrivate(path,max).toString('utf8'));
 return makeSourceArchive(parse(core,16*1024*1024),parse(mapping,4096),parse(deferred,16*1024*1024),id=>readPrivate(join(dir,id+'.bin'),MAX_MEDIA_BYTES));
}
