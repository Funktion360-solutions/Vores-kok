import type {Pool} from 'mysql2/promise';
export type HealthSnapshot={status:'checking'|'ok'|'degraded';database:'unknown'|'ok'|'unavailable';checked_at:string|null;latency_ms:number|null;uptime_seconds:number;rss_bytes:number;heap_used_bytes:number;identity_discovery:'verified_at_startup'};
/** One probe in flight, never queues another probe while the first is outstanding. */
export function createHealth(probe:()=>Promise<unknown>,now=()=>Date.now()){
 const started=now();let database:HealthSnapshot['database']='unknown',checked:number|null=null,latency:number|null=null,inflight=false,attemptStarted:number|null=null;
 async function check(){
  if(inflight)return;inflight=true;attemptStarted=now();
  try{await probe();database='ok';latency=Math.max(0,now()-attemptStarted);}
  catch{database='unavailable';latency=null;}
  finally{checked=now();inflight=false;attemptStarted=null;}
 }
 function snapshot():HealthSnapshot{
  const time=now(),stale=checked!==null&&time-checked>90000,stalled=inflight&&attemptStarted!==null&&time-attemptStarted>10000;
  const effective=stale||stalled?'unavailable':database;
  const memory=process.memoryUsage();
  return {status:effective==='ok'?'ok':effective==='unknown'?'checking':'degraded',database:effective,checked_at:checked===null?null:new Date(checked).toISOString(),latency_ms:effective==='ok'?latency:null,uptime_seconds:Math.max(0,Math.floor((time-started)/1000)),rss_bytes:memory.rss,heap_used_bytes:memory.heapUsed,identity_discovery:'verified_at_startup'};
 }
 return {check,snapshot};
}
export function startHealth(db:Pool){
 const health=createHealth(async()=>{await db.query({sql:'SELECT 1 AS ok',timeout:5000});});
 void health.check();const timer=setInterval(()=>void health.check(),30000);timer.unref();
 return {...health,stop:()=>clearInterval(timer)};
}
