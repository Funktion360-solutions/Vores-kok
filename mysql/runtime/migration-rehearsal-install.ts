import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import type {Pool,RowDataPacket} from 'mysql2/promise';
import {TARGET,targetTables} from './migration-preflight.ts';
const names=['001_identity_households.sql','002_recipes.sql','003_kitchen.sql','004_commerce.sql','005_sessions.sql','006_collections.sql','007_events.sql','008_account_shortcuts.sql'];
export function schemaStatements(){
 const statements=names.flatMap(name=>readFileSync(new URL('../drafts/'+name,import.meta.url),'utf8').split('\n').filter(line=>!line.trim().startsWith('--')).join('\n').split(';').map(s=>s.trim()).filter(Boolean));
 const creates=statements.filter(s=>/^CREATE TABLE [a-z_]+ \(/.test(s));
 const tables=creates.map(s=>s.match(/^CREATE TABLE ([a-z_]+) /)![1]);
 if(statements.length!==32||creates.length!==30||targetTables(tables).length!==30||statements.filter(s=>/^INSERT INTO units \(/.test(s)).length!==1)throw Error('unexpected_draft_statements');
 return statements;
}
export async function installRehearsal(db:Pool,expected:string){
 if(!/^[a-zA-Z0-9_]+_voreskok_rehearsal$/.test(expected))throw Error('rehearsal_only');
 const statements=schemaStatements(),conn=await db.getConnection();let locked=false;
 const lock='vk-rehearsal-'+createHash('sha256').update(expected).digest('hex').slice(0,40);
 try{
 const [info]=await conn.query<RowDataPacket[]>('SELECT DATABASE() AS db,@@session.foreign_key_checks AS fk,@@session.unique_checks AS uq,@@session.sql_mode AS mode');
 if(info[0]?.db!==expected||Number(info[0].fk)!==1||Number(info[0].uq)!==1||!String(info[0].mode).split(',').some(s=>['STRICT_ALL_TABLES','STRICT_TRANS_TABLES'].includes(s)))throw Error('unsafe_database_session');
 const [tls]=await conn.query<RowDataPacket[]>("SHOW SESSION STATUS LIKE 'Ssl_cipher'");if(!tls[0]?.Value)throw Error('tls_required');
 const [l]=await conn.execute<RowDataPacket[]>('SELECT GET_LOCK(?,5) AS acquired',[lock]);if(Number(l[0]?.acquired)!==1)throw Error('rehearsal_busy');locked=true;
 for(const [table,column] of [['TABLES','TABLE_SCHEMA'],['ROUTINES','ROUTINE_SCHEMA'],['TRIGGERS','TRIGGER_SCHEMA'],['EVENTS','EVENT_SCHEMA']]){
  const [r]=await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM information_schema.'+table+' WHERE '+column+'=DATABASE()');if(Number(r[0].n)!==0)throw Error('rehearsal_schema_not_empty');
 }
 for(const s of statements)await conn.query(s);
 const [tables]=await conn.query<RowDataPacket[]>("SELECT TABLE_NAME AS name,ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
 if(targetTables(tables.map(t=>t.name)).length!==TARGET.length||tables.some(t=>t.engine!=='InnoDB'))throw Error('schema_verification_failed');
 const [u]=await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM units');if(Number(u[0].n)!==23)throw Error('unit_count_mismatch');
 return {status:'installed',tables:tables.length,units:23,staging_changed:false};
 }finally{if(locked)try{await conn.execute('SELECT RELEASE_LOCK(?)',[lock]);}catch{conn.destroy();}conn.release();}
}
