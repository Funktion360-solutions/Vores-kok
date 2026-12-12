import {getStagingPool,closeStagingPool} from './database.ts';
import type {RowDataPacket} from 'mysql2/promise';
import {providerMode} from './provider-service.ts';
import {releaseReadiness} from './release-readiness.ts';
try{
 if(process.argv.length!==2)throw Error('invalid_arguments');
 const db=getStagingPool();
 const conn=await db.getConnection();let tables:string[],tls:boolean,units:number;
 try{
  const [info]=await conn.query<RowDataPacket[]>('SELECT DATABASE() AS db');
  if(info[0]?.db!==process.env.MYSQL_DATABASE)throw Error('unexpected_database');
  const [rows]=await conn.query<RowDataPacket[]>("SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
  tables=rows.map(r=>String(r.name));
  const [secure]=await conn.query<RowDataPacket[]>("SHOW SESSION STATUS LIKE 'Ssl_cipher'");tls=Boolean(secure[0]?.Value);
  const [u]=await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM units');units=Number(u[0]?.n);
 }finally{conn.release();}
 let health='unknown';try{const r=await fetch('http://127.0.0.1:3100/health/local',{redirect:'error',signal:AbortSignal.timeout(3000)});if(r.ok){const v=await r.json();health=v.status==='ok'||v.data?.status==='ok'?'ok':'unknown';}}catch{}
 console.log(JSON.stringify({captured_at:new Date().toISOString(),...releaseReadiness({tables,tls,units,health,mode:providerMode()})},null,2));
 process.exitCode=2; // deliberately non-green until separate production approval workflow exists
}catch{console.error('Readiness inspection failed. Verify local staging configuration. No data changed.');process.exitCode=1;}finally{await closeStagingPool();}
