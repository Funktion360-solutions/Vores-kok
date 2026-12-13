import {randomUUID,createHash} from 'node:crypto';
import type {Pool,RowDataPacket} from 'mysql2/promise';
import {FIELDS,convertCore} from './migration-core.ts';
import {TARGET,targetTables} from './migration-preflight.ts';
import {planLocations} from './migration-target.ts';
import {assertBackupMatches} from './backup.ts';
import {validateSourceArchive} from './migration-source-archive.ts';
import {createMediaStore} from './media-service.ts';
import {stagingOptions} from './config.ts';
type Table=keyof typeof FIELDS;
type Row=Record<string,unknown>;
const ident=(s:string)=>{if(!/^[a-z_][a-z0-9_]*$/.test(s))throw Error('invalid_identifier');return '`'+s+'`';};
export function rehearsalOptions(env:NodeJS.ProcessEnv=process.env){
 const schema=env.VK_REHEARSAL_DATABASE??'';
 if(env.VK_REHEARSAL_CONFIRM!=='ROLLBACK_ONLY_EMPTY_DATABASE'||! /^[a-zA-Z0-9_]+_voreskok_rehearsal$/.test(schema)||schema===env.MYSQL_DATABASE)throw Error('separate_rehearsal_required');
 return {...stagingOptions(env),database:schema,connectionLimit:1};
}
const json=new Set(['meal_types','source_recipe_ids']);
const dec=new Set(['quantity','quantity_max']);
function decimal(v:unknown){const [whole,fraction='']=String(v).split('.');return whole.replace(/^0+(?=\d)/,'')+'.'+fraction.padEnd(4,'0').replace(/0+$/,'');}
function normalize(k:string,v:unknown){
 if(v===null)return null;
 if(json.has(k))return JSON.stringify(typeof v==='string'?JSON.parse(v):v);
 if(dec.has(k))return decimal(v);
 return String(v);
}
export async function rehearseCore(db:Pool,expected:string,raw:unknown,mapping:unknown,staging?:{confirm:string;backup:unknown;permanent?:{archive:unknown;store:ReturnType<typeof createMediaStore>}}){
 const live=staging!==undefined,permanent=staging?.permanent;
 if(live?staging.confirm!==(permanent?'COMMIT_VERIFIED_STAGING_IMPORT':'ROLLBACK_ONLY_EXISTING_STAGING')||! /^[a-zA-Z0-9_]+_voreskok_staging$/.test(expected):! /^[a-zA-Z0-9_]+_voreskok_rehearsal$/.test(expected))throw Error('rehearsal_only');
 const archive=permanent?validateSourceArchive(permanent.archive):undefined;
 if(archive&&(JSON.stringify(raw)!==JSON.stringify(archive.core)||JSON.stringify(mapping)!==JSON.stringify(archive.mapping)))throw Error('archive_mapping_or_core_mismatch');
 const result=convertCore(raw,mapping);if(result.issues.length)return {format:'vk-rehearsal-v1',status:'conversion_blocked',issues:result.issues,ready_for_import:false};
 const conn=await db.getConnection();let locked=false,transaction=false,originalMode:string|undefined;
 let phase='schema',rowIndex=-1;
 const lock='vk-rehearsal-'+createHash('sha256').update(expected).digest('hex').slice(0,40);
 try{
  const [info]=await conn.query<RowDataPacket[]>('SELECT DATABASE() AS db,@@session.foreign_key_checks AS fk,@@session.unique_checks AS uq,@@session.sql_mode AS mode,@@session.autocommit AS ac');
  if(info[0]?.db!==expected||Number(info[0].fk)!==1||Number(info[0].uq)!==1||Number(info[0].ac)!==1||typeof info[0].mode!=='string')throw Error('unsafe_database_session');
  // Hosted MySQL may omit strict mode. Preserve all existing modes; change this
  // checked-out connection only, never global settings or FK/unique checks.
  const modes=String(info[0].mode).split(',').filter(Boolean);
  if(!modes.includes('STRICT_ALL_TABLES')){
   originalMode=String(info[0].mode);
   await conn.execute('SET SESSION sql_mode=?',[[...modes,'STRICT_ALL_TABLES'].join(',')]);
  }
  const [verifiedMode]=await conn.query<RowDataPacket[]>('SELECT @@session.sql_mode AS mode,@@session.foreign_key_checks AS fk,@@session.unique_checks AS uq,@@session.autocommit AS ac');
  if(!String(verifiedMode[0]?.mode).split(',').includes('STRICT_ALL_TABLES')||modes.some(m=>!String(verifiedMode[0]?.mode).split(',').includes(m))||Number(verifiedMode[0]?.fk)!==1||Number(verifiedMode[0]?.uq)!==1||Number(verifiedMode[0]?.ac)!==1)throw Error('unsafe_database_session');
  const [tls]=await conn.query<RowDataPacket[]>("SHOW SESSION STATUS LIKE 'Ssl_cipher'");if(!tls[0]?.Value)throw Error('tls_required');
  const [tables]=await conn.query<RowDataPacket[]>("SELECT TABLE_NAME AS name,ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
  if(targetTables(tables.map(r=>r.name)).length!==TARGET.length||tables.some(r=>r.engine!=='InnoDB'))throw Error('schema_mismatch');
  const [triggers]=await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()");if(Number(triggers[0].n)!==0)throw Error('unexpected_triggers');
  const [l]=await conn.execute<RowDataPacket[]>('SELECT GET_LOCK(?,5) AS acquired',[lock]);if(Number(l[0]?.acquired)!==1)throw Error('rehearsal_busy');locked=true;
  const empty=async()=>{for(const t of TARGET){if(t==='units')continue;const [r]=await conn.query<RowDataPacket[]>('SELECT 1 FROM '+ident(t)+' LIMIT 1');if(r.length)throw Error('rehearsal_database_not_empty');}};
  await conn.beginTransaction();transaction=true;if(!live)await empty();
  const [units]=await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM units');if(Number(units[0].n)!==23)throw Error('unit_count_mismatch');
  phase='fixture_owner';
  const h=result.target_household,a=result.target_owner;
  if(live){
   const [hh]=await conn.execute<RowDataPacket[]>('SELECT id FROM households WHERE id=? FOR UPDATE',[h]);if(hh.length!==1)throw Error('target_household_missing');
   const [members]=await conn.execute<RowDataPacket[]>('SELECT user_id,role FROM household_members WHERE household_id=? FOR UPDATE',[h]);if(members.length!==1||members[0].user_id!==a||members[0].role!=='owner')throw Error('target_owner_or_membership_conflict');
   const [links]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM identity_links WHERE user_id=?',[a]);if(Number(links[0].n)<1)throw Error('target_identity_missing');
   await assertBackupMatches(conn,expected,staging!.backup);
  }else{
  await conn.execute("INSERT INTO profiles(id,display_name,locale,created_at,updated_at) VALUES (?,'Rehearsal owner','da',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",[a]);
  await conn.execute("INSERT INTO households(id,name,created_by,created_at,updated_at) VALUES (?,'Rehearsal household',?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",[h,a]);
  await conn.execute("INSERT INTO household_members(household_id,user_id,role,joined_at) VALUES (?,?,'owner',UTC_TIMESTAMP(6))",[h,a]);
  const defaults=[['Køleskab','fridge'],['Fryser','freezer'],['Køkkenskab','cupboard'],['Spisekammer','pantry'],['Krydderiskuffe','spices']];
  for(const [position,[name,kind]] of defaults.entries())await conn.execute('INSERT INTO pantry_locations(id,household_id,name,kind,position,created_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(6))',[randomUUID(),h,name,kind,position]);
  }
  const [baseline]=await conn.execute<RowDataPacket[]>('SELECT id,name,kind,name_key FROM pantry_locations WHERE household_id=?',[h]);
  const plan=planLocations(result.tables.pantry_locations,baseline as {id:string;name:string;kind:string;name_key:string}[]);
  if(plan.issues.length)throw Error('location_conflict');
  const inserted:Record<string,number>={},verified:Record<string,number>={},before:Record<string,number>={};
  for(const t of Object.keys(FIELDS) as Table[]){const [rows]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM '+ident(t)+' WHERE household_id=?',[h]);before[t]=Number(rows[0].n);}
  for(const t of Object.keys(FIELDS) as Table[]){
   phase=t;rowIndex=-1;inserted[t]=0;verified[t]=0;
   const cols=FIELDS[t].split(' '),sql='INSERT INTO '+ident(t)+' ('+cols.map(ident).join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')';
   const planned:Row[]=[];
   for(const [i,r] of result.tables[t].entries()){
    rowIndex=i;
    if(t==='pantry_locations'&&plan.reuse.has(String(r.id)))continue;
    const out={...r};
    if(t==='pantry_items'&&plan.reuse.has(String(r.location_id)))out.location_id=plan.reuse.get(String(r.location_id));
    const [res]=await conn.execute(sql,cols.map(k=>out[k] as string|number|null));
    if((res as {affectedRows:number;warningStatus:number}).affectedRows!==1||(res as {warningStatus:number}).warningStatus!==0)throw Error('insert_warning_or_mismatch');
    inserted[t]++;planned.push(out);
   }
   for(const [i,r] of planned.entries()){
    rowIndex=i;const pks=t==='recipe_tags'?['recipe_id','tag_id']:['id'];
    const [read]=await conn.execute<RowDataPacket[]>('SELECT '+cols.map(ident).join(',')+' FROM '+ident(t)+' WHERE '+pks.map(k=>ident(k)+'=?').join(' AND '),pks.map(k=>r[k] as string));
    if(read.length!==1||cols.some(k=>normalize(k,r[k])!==normalize(k,read[0][k])))throw Error('readback_mismatch');
    verified[t]++;
   }
   const [counts]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM '+ident(t)+' WHERE household_id=?',[h]);
   if(Number(counts[0].n)!==inserted[t]+before[t])throw Error('row_count_mismatch');
  }
  if(permanent&&archive){
   phase='recipe_media';rowIndex=-1;
   const [size]=await conn.execute<RowDataPacket[]>("SELECT COALESCE(SUM(byte_size),0) AS bytes FROM recipe_media WHERE household_id=? AND storage_path LIKE 'local-v1/%'",[h]);
   if(Number(size[0].bytes)+archive.summary.media_bytes>100*1024*1024)throw Error('media_limit');
   for(const [i,{row,bytes}] of archive.media.entries()){
    rowIndex=i;const cols=Object.keys(row);
    const [existing]=await conn.execute<RowDataPacket[]>('SELECT id FROM recipe_media WHERE id=? OR storage_path=?',[row.id,row.storage_path]);if(existing.length)throw Error('media_conflict');
    // Immutable file write before commit. If a previous attempt left this exact file, verify and reuse.
    let path:string;
    try{path=await permanent.store.put(String(row.id),bytes);}catch(e){if((e as {code?:string}).code!=='EEXIST')throw e;path=String(row.storage_path);}
    if(path!==row.storage_path)throw Error('media_path_mismatch');
    await permanent.store.read(path,String(row.id),bytes.length,row.mime_type as 'image/jpeg'|'image/png'|'image/webp'|'application/pdf');
    const [res]=await conn.execute('INSERT INTO recipe_media ('+cols.map(ident).join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')',cols.map(k=>row[k] as string|number|null));
    if((res as {affectedRows:number;warningStatus:number}).affectedRows!==1||(res as {warningStatus:number}).warningStatus!==0)throw Error('media_insert_warning');
    const [read]=await conn.execute<RowDataPacket[]>('SELECT '+cols.map(ident).join(',')+' FROM recipe_media WHERE id=? AND household_id=?',[row.id,h]);
    if(read.length!==1||cols.some(k=>normalize(k,row[k])!==normalize(k,read[0][k])))throw Error('media_readback_mismatch');
   }
   phase='commit';rowIndex=-1;await conn.commit();transaction=false;
   return {format:'vk-staging-import-v1',status:'committed',inserted,verified,locations_reused:plan.reuse.size,media_imported:archive.summary.media_count,versions_archived:archive.summary.versions_archived,source_archive_sha256:archive.summary.sha256,source_counts:result.source_counts,deferred_counts:result.deferred_counts};
  }
  phase='rollback';rowIndex=-1;await conn.rollback();transaction=false;if(live){await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');transaction=true;await assertBackupMatches(conn,expected,staging!.backup);await conn.rollback();transaction=false;}else await empty();
  return {format:'vk-rehearsal-v1',status:'rolled_back',mode:live?'existing_staging':'isolated',backup_match_after_rollback:live?true:null,inserted,verified,locations_reused:plan.reuse.size,source_counts:result.source_counts,deferred_counts:result.deferred_counts,ready_for_import:false};
 }catch(e){if(transaction){await conn.rollback();transaction=false;}const code=typeof (e as {code?:unknown})?.code==='string'&&/^ER_[A-Z0-9_]+$/.test(String((e as {code?:unknown}).code))?String((e as {code?:unknown}).code):e instanceof Error&&/^[a-z_]+$/.test(e.message)?e.message:'rehearsal_failed';return {format:permanent?'vk-staging-import-v1':'vk-rehearsal-v1',status:phase==='commit'?'commit_outcome_unknown':'blocked',phase,row:rowIndex,code,ready_for_import:false};}
 finally{
  // Discard the connection if cleanup fails; do not leak modified SQL mode.
  try{
   if(transaction)await conn.rollback();
   if(locked)await conn.execute('SELECT RELEASE_LOCK(?)',[lock]);
   if(originalMode!==undefined)await conn.execute('SET SESSION sql_mode=?',[originalMode]);
  }catch{conn.destroy();}
  conn.release();
 }
}
