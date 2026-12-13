// Bounded, process-local synthetic journal. No disk, DB writes or upstream calls.
import {randomUUID} from 'node:crypto';
const TTL=24*60*60*1000, PER_SCOPE=20, GLOBAL=256;
export function createProviderHistory(admin,error,now=Date.now){
 let entries=[];
 const prune=time=>{entries=entries.filter(e=>e.time<=time&&time-e.time<TTL);};
 return async(actor,household,method,input)=>{
  if(method!=='GET'&&method!=='POST')throw error(405,'method_not_allowed');
  if(method==='POST'&&(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==1||!['initial','changes','partial','conflict'].includes(input.scenario)))throw error(400,'invalid_request');
  const selected=method==='POST'?input.scenario:null;
  // Reuse owner membership check on every read and write, before accessing journal.
  const params=new URLSearchParams(selected===null?{}:{scenario:selected});
  const report=await admin(actor,household,params);
  const time=now();prune(time);
  const scope=actor+':'+household;
  const scoped=()=>entries.filter(e=>e.scope===scope);
  let rehearsal=null;
  if(selected!==null){
   rehearsal=report.rehearsal;
   if(!rehearsal||rehearsal.live_sync_enabled!==false||rehearsal.writes!==0||rehearsal.deletions!==0||rehearsal.content_imported!==0)throw error(503,'rehearsal_unavailable');
   const entry={id:randomUUID(),checked_at:new Date(time).toISOString(),scenario:selected,status:rehearsal.status,counts:{...rehearsal.counts},issues:[...(!rehearsal.complete?['partial_catalog']:[]),...(rehearsal.counts.conflicts?['version_conflict']:[]),...(rehearsal.counts.missing?['missing_entries']:[])]};
   const old=scoped();if(old.length>=PER_SCOPE)entries=entries.filter(e=>e!==old[0]);
   entries.push({time,scope,entry});if(entries.length>GLOBAL)entries.shift();
  }
  const history=scoped().map(e=>structuredClone(e.entry)).reverse();
  return {format:'vk-provider-history-v1',synthetic:true,live_sync_enabled:false,storage:'process_memory',retention_hours:24,max_entries:PER_SCOPE,history,rehearsal,summary:{runs:history.length,review_required:history.filter(e=>e.status==='review_required').length}};
 };
}
