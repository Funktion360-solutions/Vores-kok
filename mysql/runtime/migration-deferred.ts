import {createHash} from 'node:crypto';
import {openSync,fstatSync,readFileSync,closeSync,constants} from 'node:fs';
import {join} from 'node:path';
import {identify,MAX_MEDIA_BYTES} from './media-service.ts';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
type Row=Record<string,unknown>;
function object(v:unknown):Row{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid_object');return v as Row;}
function rows(v:unknown){if(!Array.isArray(v)||v.length>10000)throw Error('invalid_rows');return v.map(object);}
function id(v:unknown):string{if(typeof v!=='string'||!uuid.test(v))throw Error('invalid_id');return v;}
function exact(v:Row,keys:string[]){if(Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw Error('unexpected_fields');}
function utc(v:unknown){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,19)!==v.slice(0,19))throw Error('invalid_timestamp');return v.slice(0,-1).replace('T',' ');}
function sha(bytes:Buffer|string){return createHash('sha256').update(bytes).digest('hex');}
export function readPrivate(path:string,max:number){
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{const st=fstatSync(fd);if(!st.isFile()||st.nlink!==1||st.uid!==process.getuid?.()||(st.mode&0o077)!==0||st.size>max)throw Error('unsafe_private_file');const bytes=readFileSync(fd);if(bytes.length>max)throw Error('file_too_large');return bytes;}finally{closeSync(fd);}
}
export function validateMediaBytes(bytes:Buffer,record:Row){
 if(bytes.length<1||bytes.length>MAX_MEDIA_BYTES||bytes.length!==record.byte_size||bytes.length!==record.storage_bytes)throw Error('media_size_mismatch');
 const mime=identify(bytes);if(!mime||mime!==record.mime_type||mime==='application/pdf'&&record.is_cover===true)throw Error('media_type_mismatch');
 const digest=sha(bytes);return {sha256:digest,storage_path:'local-v1/'+id(record.id)+'-'+digest,byte_size:bytes.length};
}
export function inspectDeferred(raw:unknown,mapping:unknown,coreRaw:unknown,readFile:(id:string)=>Buffer){
 const x=object(raw),m=object(mapping),core=object(coreRaw);
 exact(x,['format','household_id','captured_at','media','versions']);exact(m,['format','source_household','target_household','source_owner','target_owner']);
 if(x.format!=='vk-deferred-export-v1'||m.format!=='vk-core-mapping-v1'||x.household_id!==m.source_household||object(core.household).id!==m.source_household||core.format!=='vk-core-export-v1')throw Error('scope_mismatch');
 const source=id(m.source_household),target=id(m.target_household),owner=id(m.source_owner),newOwner=id(m.target_owner);
 if(typeof x.captured_at!=='string'||!Number.isFinite(Date.parse(x.captured_at)))throw Error('invalid_capture');
 const recipeRows=rows(object(core.tables).recipes),recipeVersions=new Map(recipeRows.map(r=>[id(r.id),r.version]));
 const media=rows(x.media),versions=rows(x.versions),issues:{table:string;row:number;code:string}[]=[],verified:Row[]=[],history:Row[]=[];
 const seen=new Set<string>(),versionKeys=new Set<string>(),covers=new Set<string>();
 const actor=(v:unknown)=>v===null?null:v===owner?newOwner:(()=>{throw Error('unmapped_user_reference');})();
 const scope=(r:Row)=>{id(r.id);if(r.household_id!==source||!recipeVersions.has(id(r.recipe_id)))throw Error('scope_or_recipe_mismatch');if(seen.has(String(r.id)))throw Error('duplicate_id');seen.add(String(r.id));};
 for(const [i,r] of media.entries())try{
  exact(r,['id','recipe_id','household_id','story_id','kind','storage_path','mime_type','byte_size','width','height','caption','approx_year','is_cover','position','legacy_path','created_by','created_at','storage_exists','storage_bytes']);
  scope(r);if(r.story_id!==null)throw Error('story_mapping_required');
  if(r.storage_exists!==true||typeof r.storage_path!=='string'||!r.storage_path||r.storage_path.length>500)throw Error('missing_storage_object');
  if(!['photo','original_scan','historical_photo','document'].includes(String(r.kind))||typeof r.is_cover!=='boolean'||!Number.isInteger(r.position)||Number(r.position)<0)throw Error('invalid_media_metadata');
  if(r.is_cover&&covers.has(String(r.recipe_id)))throw Error('duplicate_cover');
  const created_by=actor(r.created_by),created_at=utc(r.created_at),file=validateMediaBytes(readFile(String(r.id)),r);
  if(r.is_cover)covers.add(String(r.recipe_id));
  // Preserve old metadata; future import needs separate approved file write and transaction.
  verified.push({id:r.id,recipe_id:r.recipe_id,household_id:target,created_by,created_at,...file});
 }catch(e){issues.push({table:'recipe_media',row:i,code:e instanceof Error&&/^[a-z_]+$/.test(e.message)?e.message:'media_file_unavailable'});}
 seen.clear();
 for(const [i,r] of versions.entries())try{
  exact(r,['id','recipe_id','household_id','version','snapshot','created_by','created_at']);scope(r);
  if(!Number.isInteger(r.version)||Number(r.version)<1||Number(r.version)>Number(recipeVersions.get(String(r.recipe_id))))throw Error('invalid_version');
  const key=String(r.recipe_id)+':'+String(r.version);if(versionKeys.has(key))throw Error('duplicate_version');versionKeys.add(key);
  const snapshot=object(r.snapshot);if(snapshot.id!==r.recipe_id||snapshot.household_id!==source||snapshot.version!==r.version)throw Error('snapshot_identity_mismatch');
  const bytes=JSON.stringify(snapshot);if(Buffer.byteLength(bytes)>2*1024*1024)throw Error('snapshot_too_large');
  actor(r.created_by);utc(r.created_at);
  // Preserve immutable old snapshot as archive evidence only; never restore/display in new tenant automatically.
  history.push({id:r.id,recipe_id:r.recipe_id,version:r.version,sha256:sha(bytes)});
 }catch(e){issues.push({table:'recipe_versions',row:i,code:e instanceof Error?e.message:'invalid_version'});}
 const counts=object(core.deferred_counts);if(counts.recipe_media!==media.length||counts.recipe_versions!==versions.length)issues.push({table:'export',row:-1,code:'deferred_count_mismatch'});
 return {format:'vk-deferred-inspection-v1',media_count:media.length,media_verified:verified.length,media_bytes:verified.reduce((n,r)=>n+Number(r.byte_size),0),version_count:versions.length,versions_archivable:history.length,issues,ready_for_import:false,blockers:['private_source_archive_and_recovery','snapshot_nested_reference_review','approved_media_write_and_import','akselsmad_and_legacy_books_separate']};
}
export function inspectDeferredFiles(core:string,mapping:string,deferred:string,dir:string){
 const parse=(path:string,max:number)=>JSON.parse(readPrivate(path,max).toString('utf8'));
 return inspectDeferred(parse(deferred,16*1024*1024),parse(mapping,4096),parse(core,16*1024*1024),id=>readPrivate(join(dir,id+'.bin'),MAX_MEDIA_BYTES));
}
