import type {Pool,RowDataPacket} from 'mysql2/promise';
import {FIELDS,convertCore,summarizeCore} from './migration-core.ts';
import {targetTables,TARGET} from './migration-preflight.ts';
type Converted=ReturnType<typeof convertCore>;
type Table=keyof typeof FIELDS;
type Row=Record<string,unknown>;
type Issue={table:string;row:number;code:string};
const ident=(s:string)=>{if(!/^[a-z_][a-z0-9_]*$/.test(s))throw Error('invalid_identifier');return '`'+s+'`';};
const key=(s:unknown)=>typeof s==='string'?s.trim().toLowerCase():'';
type Location={id:string;name:string;kind:string;name_key:string};
export function planLocations(incoming:Row[],existing:Location[]){
 const issues:Issue[]=[],reuse=new Map<string,string>(),seen=new Set<string>();
 for(const [i,r] of incoming.entries()){
  const name=key(r.name);if(!name||seen.has(name)){issues.push({table:'pantry_locations',row:i,code:'duplicate_or_empty_source_name'});continue;}seen.add(name);
  const match=existing.filter(e=>e.name_key===name);
  if(match.length===1&&match[0].kind===r.kind)reuse.set(String(r.id),match[0].id);
  else if(match.length)issues.push({table:'pantry_locations',row:i,code:'location_kind_conflict'});
 }
 return {reuse,issues};
}
export async function inspectCoreTarget(db:Pool,expectedDatabase:string,result:Converted){
 if(!/^[a-zA-Z0-9_]+_voreskok_staging$/.test(expectedDatabase))throw Error('staging_only');
 const conn=await db.getConnection();const issues:Issue[]=[...result.issues];const add=(table:string,row:number,code:string)=>issues.push({table,row,code});
 try{
  const [info]=await conn.query<RowDataPacket[]>('SELECT DATABASE() AS db');
  if(info[0]?.db!==expectedDatabase)throw Error('unexpected_database');
  const [tls]=await conn.query<RowDataPacket[]>("SHOW SESSION STATUS LIKE 'Ssl_cipher'");if(!tls[0]?.Value)throw Error('tls_required');
  await conn.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');await conn.query('START TRANSACTION READ ONLY');
  const [tables]=await conn.query<RowDataPacket[]>("SELECT TABLE_NAME AS name,ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
  if(targetTables(tables.map(r=>r.name)).length!==TARGET.length||tables.some(r=>r.engine!=='InnoDB'))throw Error('unexpected_target_schema');
  const [members]=await conn.execute<RowDataPacket[]>('SELECT user_id,role FROM household_members WHERE household_id=?',[result.target_household]);
  const [links]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM identity_links WHERE user_id=?',[result.target_owner]);
  if(members.filter(r=>r.role==='owner').length!==1||!members.some(r=>r.user_id===result.target_owner&&r.role==='owner')||Number(links[0]?.n)<1)add('household_members',-1,'target_owner_or_identity_missing');
  if(members.some(r=>r.user_id!==result.target_owner))add('household_members',-1,'existing_members_require_access_review');
  const [locations]=await conn.execute<RowDataPacket[]>('SELECT id,name,kind,name_key FROM pantry_locations WHERE household_id=?',[result.target_household]);
  const plan=planLocations(result.tables.pantry_locations,locations as Location[]);issues.push(...plan.issues);
  const [units]=await conn.query<RowDataPacket[]>('SELECT code FROM units');const unitCodes=new Set(units.map(r=>r.code));if(unitCodes.size!==23)add('units',-1,'reference_unit_count_mismatch');
  const counts:Record<string,number>={};let checked=0;
  for(const t of Object.keys(FIELDS) as Table[]){
   const cols=FIELDS[t].split(' ');
   const [meta]=await conn.execute<RowDataPacket[]>("SELECT COLUMN_NAME AS name,DATA_TYPE AS type,COLUMN_TYPE AS spec,IS_NULLABLE AS nullable,CHARACTER_MAXIMUM_LENGTH AS maxlen,EXTRA AS extra FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?",[t]);
   const writable=meta.filter(c=>!String(c.extra).includes('GENERATED'));
   if(writable.length!==cols.length||cols.some(k=>!writable.some(c=>c.name===k)))throw Error('target_column_mismatch');
   const [count]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM '+ident(t)+' WHERE household_id=?',[result.target_household]);counts[t]=Number(count[0].n);
   const names=new Set<string>(),positions=new Set<string>(),legacy=new Set<unknown>();
   for(const [i,r] of result.tables[t].entries()){
    for(const c of writable){
     const v=r[c.name];
     if(v===null){if(c.nullable!=='YES')add(t,i,'required_'+c.name);continue;}
     if(v===undefined){add(t,i,'missing_'+c.name);continue;}
     if(['varchar','char','text','mediumtext','enum'].includes(c.type)&&typeof v!=='string')add(t,i,'type_'+c.name);
     if(['varchar','char'].includes(c.type)&&typeof v==='string'&&[...v].length>Number(c.maxlen))add(t,i,'length_'+c.name);
     if(c.type==='text'&&typeof v==='string'&&Buffer.byteLength(v)>65535)add(t,i,'length_'+c.name);
     if(c.type==='enum'&&typeof v==='string'&&!String(c.spec).slice(5,-1).split(',').map(s=>s.slice(1,-1)).includes(v))add(t,i,'enum_'+c.name);
     if(['int','tinyint'].includes(c.type)&&!Number.isInteger(v))add(t,i,'type_'+c.name);
     if(c.type==='date'&&(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))add(t,i,'date_'+c.name);
    }
    if(r.unit_code!=null&&!unitCodes.has(r.unit_code))add(t,i,'unknown_unit');
    if(t==='recipe_ingredients'&&r.quantity_max!=null&&(r.quantity==null||Number(r.quantity_max)<Number(r.quantity)))add(t,i,'quantity_range');
    if(t==='recipe_ingredients'||t==='recipe_steps'){const p=String(r.recipe_id)+':'+String(r.position);if(positions.has(p)||Number(r.position)<0)add(t,i,'duplicate_or_invalid_position');positions.add(p);}
    if(t==='recipes'&&r.legacy_id!=null){if(legacy.has(r.legacy_id))add(t,i,'duplicate_source_legacy_id');legacy.add(r.legacy_id);const [rs]=await conn.execute<RowDataPacket[]>('SELECT 1 FROM recipes WHERE household_id=? AND legacy_id=? LIMIT 1',[result.target_household,r.legacy_id]);if(rs.length)add(t,i,'target_legacy_id_conflict');}
    if(t==='categories'||t==='tags'||t==='pantry_locations'){
     const name=key(r.name);if(!name||names.has(name))add(t,i,'duplicate_or_empty_source_name');names.add(name);
     if(t!=='pantry_locations'){const [rs]=await conn.execute<RowDataPacket[]>('SELECT 1 FROM '+ident(t)+' WHERE household_id=? AND name_key=LOWER(TRIM(?)) COLLATE utf8mb4_bin LIMIT 1',[result.target_household,r.name]);if(rs.length)add(t,i,'target_name_conflict');}
    }
    const [existing]=await conn.execute<RowDataPacket[]>(t==='recipe_tags'?'SELECT household_id FROM recipe_tags WHERE recipe_id=? AND tag_id=?':'SELECT household_id FROM '+ident(t)+' WHERE id=?',t==='recipe_tags'?[r.recipe_id,r.tag_id]:[r.id]);
    if(existing.length&&!(t==='pantry_locations'&&existing[0].household_id===result.target_household&&plan.reuse.get(String(r.id))===r.id))add(t,i,'target_primary_key_conflict');
    checked++;
   }
  }
  await conn.rollback();
  return {...summarizeCore(result),format:'vk-target-conversion-report-v1',issues,target_counts:counts,checked_rows:checked,existing_member_count:members.length,location_reuse_count:plan.reuse.size,location_insert_count:result.tables.pantry_locations.length-plan.reuse.size,ready_for_import:false,blockers:['owner_identity_confirmation','deferred_data_and_media','full_sql_constraint_rehearsal','source_and_target_backup_recovery','explicit_import_approval']};
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
