import {createCipheriv,createDecipheriv,randomBytes,scryptSync,createHash} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket} from 'mysql2/promise';
import {TARGET,targetTables} from './migration-preflight.ts';
const MAX=16*1024*1024, ROWS=10000;
export const EXCLUDED=['app_sessions','household_invites','vk_offer_cache'] as const;
// Foreign-key order, with no disabling of constraints.
export const TABLES=['units','profiles','identity_links','households','household_members','people','categories','tags','recipes','recipe_ingredients','recipe_steps','recipe_tags','recipe_stories','recipe_media','favorites','recipe_notes','recipe_versions','meal_plan_entries','shopping_lists','shopping_list_items','pantry_locations','pantry_items','vk_shopping_prices','vk_commerce_documents','recipe_collections','recipe_collection_items','kitchen_events'] as const;
type Column={name:string;type:string;binary:boolean;nullable:boolean;ordinal:number};
type Table={name:string;columns:Column[];primary:string[];rows:(string|null)[][]};
type Snapshot={format:'vk-logical-backup-v1';database:string;captured_at:string;tables:Table[];excluded:readonly string[]};
const ident=(s:string)=>{if(!/^[a-z_][a-z0-9_]*$/.test(s))throw Error('invalid_identifier');return '`'+s+'`';};
const canonical=(x:unknown)=>JSON.stringify(x);
const digest=(x:unknown)=>createHash('sha256').update(canonical(x)).digest('hex');
function password(p:string){if(typeof p!=='string'||p.length<16||p.length>1024)throw Error('Use a separate backup passphrase of at least 16 characters');return p;}
const header=Buffer.from('VKBACKUP1\n','ascii');
export function encryptSnapshot(snapshot:unknown,passphrase:string){
 const plain=Buffer.from(canonical(snapshot),'utf8');if(plain.length>MAX)throw Error('backup_size_limit');
 const salt=randomBytes(16),iv=randomBytes(12),key=scryptSync(password(passphrase),salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024});
 try{const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(header);const data=Buffer.concat([cipher.update(plain),cipher.final()]);return Buffer.concat([header,salt,iv,cipher.getAuthTag(),data]);}finally{key.fill(0);plain.fill(0);}
}
export function decryptSnapshot(bytes:Buffer,passphrase:string):unknown{
 const h=header.length;if(bytes.length<h+44||bytes.length>MAX+h+44||!bytes.subarray(0,h).equals(header))throw Error('invalid_backup_file');
 const salt=bytes.subarray(h,h+16),iv=bytes.subarray(h+16,h+28),tag=bytes.subarray(h+28,h+44),key=scryptSync(password(passphrase),salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024});
 try{const cipher=createDecipheriv('aes-256-gcm',key,iv);cipher.setAAD(header);cipher.setAuthTag(tag);const plain=Buffer.concat([cipher.update(bytes.subarray(h+44)),cipher.final()]);try{return JSON.parse(plain.toString('utf8'));}finally{plain.fill(0);}}finally{key.fill(0);}
}
function schemaGuard(name:string){if(!/^[a-zA-Z0-9_]+_voreskok_staging$/.test(name))throw Error('staging_only');}
async function checkSchema(conn:PoolConnection,name:string){
 const [db]=await conn.query<RowDataPacket[]>('SELECT DATABASE() AS name');
 if(db[0]?.name!==name)throw Error('unexpected_database');
 const [tls]=await conn.query<RowDataPacket[]>("SHOW SESSION STATUS LIKE 'Ssl_cipher'");if(!tls[0]?.Value)throw Error('tls_required');
 const [tables]=await conn.query<RowDataPacket[]>("SELECT TABLE_NAME AS name,ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
 if(tables.some(t=>t.engine!=='InnoDB'))throw Error('unexpected_schema');
 return targetTables(tables.map(t=>t.name));
}
async function describe(conn:PoolConnection,name:string){
 const [cols]=await conn.execute<RowDataPacket[]>("SELECT COLUMN_NAME AS name,COLUMN_TYPE AS type,DATA_TYPE AS data_type,IS_NULLABLE AS nullable,ORDINAL_POSITION AS ordinal,EXTRA AS extra FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY ORDINAL_POSITION",[name]);
 const columns:Column[]=cols.filter(c=>!String(c.extra).includes('GENERATED')).map(c=>({name:c.name,type:c.type,binary:['binary','varbinary','blob','tinyblob','mediumblob','longblob'].includes(c.data_type),nullable:c.nullable==='YES',ordinal:Number(c.ordinal)}));
 const [pk]=await conn.execute<RowDataPacket[]>("SELECT COLUMN_NAME AS name FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX",[name]);
 const primary=pk.map(r=>String(r.name));if(!columns.length||!primary.length||primary.some(k=>!columns.some(c=>c.name===k)))throw Error('unsupported_table');
 return {name,columns,primary};
}
async function readTable(conn:PoolConnection,name:string):Promise<Table>{
 const spec=await describe(conn,name);
 // All values are strings or NULL; JSON is not parsed into lossy JS numbers, decimals and microseconds preserved.
 const projection=spec.columns.map(c=>(c.binary?'HEX('+ident(c.name)+')':'CAST('+ident(c.name)+' AS CHAR CHARACTER SET utf8mb4)')+' AS '+ident(c.name)).join(',');
 const [rows]=await conn.query<RowDataPacket[]>('SELECT '+projection+' FROM '+ident(name)+' ORDER BY '+spec.primary.map(ident).join(',')+' LIMIT '+(ROWS+1));
 if(rows.length>ROWS)throw Error('backup_row_limit');
 const values=rows.map(r=>spec.columns.map(c=>{const v=r[c.name];if(v!==null&&typeof v!=='string')throw Error('unexpected_value');return v as string|null;}));
 return {...spec,rows:values};
}
export function validateSnapshot(raw:unknown):Snapshot{
 if(!raw||typeof raw!=='object')throw Error('invalid_snapshot');const s=raw as Snapshot;
 if(s.format!=='vk-logical-backup-v1'||typeof s.database!=='string'||!Number.isFinite(Date.parse(s.captured_at))||canonical(s.excluded)!==canonical(EXCLUDED)||!Array.isArray(s.tables)||![TABLES.length,TABLES.length-1].includes(s.tables.length))throw Error('invalid_snapshot');
 for(let i=0;i<s.tables.length;i++){
  const t=s.tables[i];if(t?.name!==TABLES[i]||!Array.isArray(t.columns)||!t.columns.length||!Array.isArray(t.primary)||!t.primary.length||!Array.isArray(t.rows)||t.rows.length>ROWS)throw Error('invalid_table');
  const names=new Set<string>();for(const c of t.columns){ident(c.name);if(names.has(c.name)||typeof c.type!=='string'||typeof c.binary!=='boolean'||typeof c.nullable!=='boolean'||!Number.isInteger(c.ordinal))throw Error('invalid_column');names.add(c.name);}
  if(t.primary.some(k=>!names.has(k)))throw Error('invalid_primary');
  for(const row of t.rows){if(!Array.isArray(row)||row.length!==t.columns.length)throw Error('invalid_row');row.forEach((v,j)=>{if(v===null){if(!t.columns[j].nullable)throw Error('invalid_null');}else if(typeof v!=='string'||(t.columns[j].binary&&!/^(?:[0-9A-F]{2})*$/.test(v)))throw Error('invalid_value');});}
 }
 if(Buffer.byteLength(canonical(s))>MAX)throw Error('backup_size_limit');return s;
}
async function capture(db:Pool,name:string,fixture=false):Promise<Snapshot>{
 if(!fixture)schemaGuard(name);const conn=await db.getConnection();
 try{
  const available=await checkSchema(conn,name);await conn.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
  const tables:Table[]=[];let size=0;
  for(const table of TABLES.filter(t=>(available as readonly string[]).includes(t))){const t=await readTable(conn,table);size+=Buffer.byteLength(canonical(t));if(size>MAX)throw Error('backup_size_limit');tables.push(t);}
  await conn.rollback();return validateSnapshot({format:'vk-logical-backup-v1',database:name,captured_at:new Date().toISOString(),tables,excluded:EXCLUDED});
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
/** Compare every covered table and exact SQL values, excluding ephemeral tables as documented. Caller owns transaction. */
export async function assertBackupMatches(conn:PoolConnection,name:string,raw:unknown){
 const s=validateSnapshot(raw);if(s.database!==name||s.tables.length!==TABLES.length)throw Error('fresh_30_table_backup_required');
 for(const t of s.tables)if(digest(await readTable(conn,t.name))!==digest(t))throw Error('backup_differs_from_current_data');
}
export const captureStaging=(db:Pool,name:string)=>capture(db,name);
export function summary(s:Snapshot){return {format:s.format,captured_at:s.captured_at,table_count:s.tables.length,row_count:s.tables.reduce((n,t)=>n+t.rows.length,0),excluded:s.excluded,content_sha256:digest(s),media_metadata_rows:s.tables.find(t=>t.name==='recipe_media')!.rows.length};}
/** CI only: isolated fixture database already provisioned with the six schema drafts. No user-facing restore command. */
export async function rehearseFixture(source:Pool,target:Pool){
 return restoreFixture(source,target,'vk_test','vk_restore_test');
}
/** CI only: both names fixed, separately provisioned disposable schemas. */
export async function rehearseShortcutUpgradeFixture(source:Pool,target:Pool){
 return restoreFixture(source,target,'vk_upgrade_voreskok_staging','vk_upgrade_restore_voreskok_staging');
}
async function restoreFixture(source:Pool,target:Pool,sourceName:string,targetName:string){
 if(process.env.CI!=='true')throw Error('ci_only');
 const s=await capture(source,sourceName,true),conn=await target.getConnection();
 try{
  const available=await checkSchema(conn,targetName);
  if(available.length!==s.tables.length+EXCLUDED.length)throw Error('restore_schema_mismatch');await conn.beginTransaction();
  for(const name of available){if(name==='units')continue;const [r]=await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM '+ident(name));if(Number(r[0].n)!==0)throw Error('restore_target_not_empty');}
  for(const t of s.tables){
   const spec=await describe(conn,t.name);
   if(digest(spec)!==digest({name:t.name,columns:t.columns,primary:t.primary}))throw Error('schema_mismatch');
   if(t.name==='units'){if(digest(await readTable(conn,t.name))!==digest(t))throw Error('seed_mismatch');continue;}
   const sql='INSERT INTO '+ident(t.name)+' ('+t.columns.map(c=>ident(c.name)).join(',')+') VALUES ('+t.columns.map(()=>'?').join(',')+')';
   for(const row of t.rows)await conn.execute(sql,row.map((v,i)=>v!==null&&t.columns[i].binary?Buffer.from(v,'hex'):v));
  }
  for(const t of s.tables)if(digest(await readTable(conn,t.name))!==digest(t))throw Error('restore_content_mismatch');
  // Exercise actual inserts and integrity, but leave the disposable target empty.
  await conn.rollback();return summary(s);
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
