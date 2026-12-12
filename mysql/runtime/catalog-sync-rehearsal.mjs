// Metadata-only synthetic sync rehearsal. No network, persistence or live activation.
import {createHash} from 'node:crypto';
const fail=()=>{throw Error('invalid_sync_manifest');};
const max=10000;
function record(x,keys){if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))fail();return x;}
function stamp(x){if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x))fail();const d=new Date(x);if(!Number.isFinite(d.getTime())||d.toISOString()!==x)fail();return x;}
export function syncAvailability(){return {mode:'synthetic_rehearsal',live_sync_enabled:false,reason:'provider_permission_not_verified'};}
function manifest(raw){
 const r=record(raw,['format','source','complete','expected_count','items']);
 if(r.format!=='vk-sync-manifest-v1'||r.source!=='fixture'||typeof r.complete!=='boolean'||!Number.isInteger(r.expected_count)||r.expected_count<0||r.expected_count>max||!Array.isArray(r.items)||r.items.length>r.expected_count||r.complete&&r.items.length!==r.expected_count)fail();
 const items=new Map();
 for(const row of r.items){
  const i=record(row,['key','modified_at','digest']);
  if(typeof i.key!=='string'||!/^fixture:[1-9]\d{0,9}$/.test(i.key)||Number(i.key.slice(8))>2147483647||typeof i.digest!=='string'||!/^[a-f0-9]{64}$/.test(i.digest)||items.has(i.key))fail();
  items.set(i.key,{key:i.key,modified_at:stamp(i.modified_at),digest:i.digest});
 }
 return {items,complete:r.complete};
}
export function reconcileSyntheticCatalog(previous,incoming){
 const before=manifest(previous),next=manifest(incoming);if(!before.complete)fail();
 const counts={added:0,updated:0,unchanged:0,conflicts:0,missing:0};const actions=[];
 for(const key of [...new Set([...before.items.keys(),...next.items.keys()])].sort()){
  const a=before.items.get(key),b=next.items.get(key);let kind;
  if(!b)kind='missing';else if(!a)kind='added';else if(b.modified_at<a.modified_at||b.modified_at===a.modified_at&&b.digest!==a.digest)kind='conflicts';else if(a.digest===b.digest&&a.modified_at===b.modified_at)kind='unchanged';else kind='updated';
  counts[kind]++;actions.push({key,kind});
 }
 const blocked=!next.complete||counts.conflicts>0||counts.missing>0;
 return {format:'vk-sync-rehearsal-v1',...syncAvailability(),status:blocked?'review_required':'rehearsed',complete:next.complete,counts,actions,deletions:0,writes:0,content_imported:0};
}
// Only synthetic metadata generated locally. No recipe bodies are used.
export function exampleManifest(ids){return {format:'vk-sync-manifest-v1',source:'fixture',complete:true,expected_count:ids.length,items:ids.map(id=>({key:'fixture:'+id,modified_at:'2026-12-01T00:00:00.000Z',digest:createHash('sha256').update('synthetic-metadata:'+id).digest('hex')}))};}
