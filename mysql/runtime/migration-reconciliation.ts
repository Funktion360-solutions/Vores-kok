import type {Pool} from 'mysql2/promise';
import {captureStaging,validateSnapshot} from './backup.ts';
import {convertCore,FIELDS} from './migration-core.ts';
import {planLocations} from './migration-target.ts';
import {validateSourceArchive} from './migration-source-archive.ts';
import type {createMediaStore} from './media-service.ts';
type Row=Record<string,unknown>;
function normalized(k:string,v:unknown){
 if(v===null)return null;
 if(['meal_types','source_recipe_ids'].includes(k))return JSON.stringify(typeof v==='string'?JSON.parse(v):v);
 if(['quantity','quantity_max'].includes(k)){const [w,f='']=String(v).split('.');return w.replace(/^0+(?=\d)/,'')+'.'+f.replace(/0+$/,'');}
 return String(v);
}
export async function reconcileImport(db:Pool,name:string,rawArchive:unknown,rawBackup:unknown,store:ReturnType<typeof createMediaStore>){
 const archive=validateSourceArchive(rawArchive),converted=convertCore(archive.core,archive.mapping),baseline=validateSnapshot(rawBackup);
 if(baseline.database!==name||baseline.tables.length!==27||converted.issues.length)throw Error('reconciliation_input_mismatch');
 const current=await captureStaging(db,name);
 const issues:{table:string;row:number;code:string}[]=[],counts:Record<string,{before:number;expected:number;actual:number;imported_verified:number}>={};
 const before=new Map(baseline.tables.map(t=>[t.name,t])),after=new Map(current.tables.map(t=>[t.name,t]));
 const objects=(t:typeof current.tables[number])=>t.rows.map(row=>Object.fromEntries(t.columns.map((c,i)=>[c.name,row[i]])));
 const h=converted.target_household;
 const previousLocations=objects(before.get('pantry_locations')!).filter(r=>r.household_id===h).map(r=>({id:String(r.id),name:String(r.name),kind:String(r.kind),name_key:String(r.name).trim().toLowerCase()}));
 const plan=planLocations(converted.tables.pantry_locations,previousLocations);issues.push(...plan.issues);
 const expected=new Map<string,Row[]>();
 for(const t of Object.keys(FIELDS) as (keyof typeof FIELDS)[]){
  expected.set(t,converted.tables[t].filter(r=>t!=='pantry_locations'||!plan.reuse.has(String(r.id))).map(r=>t==='pantry_items'&&plan.reuse.has(String(r.location_id))?{...r,location_id:plan.reuse.get(String(r.location_id))}:r));
 }
 expected.set('recipe_media',archive.media.map(m=>m.row));
 for(const b of baseline.tables){
  const t=after.get(b.name);if(!t||JSON.stringify(t.columns)!==JSON.stringify(b.columns)||JSON.stringify(t.primary)!==JSON.stringify(b.primary)){issues.push({table:b.name,row:-1,code:'schema_mismatch'});continue;}
  const rows=objects(t),key=(r:Row)=>JSON.stringify(t.primary.map(k=>String(r[k]))),byId=new Map(rows.map(r=>[key(r),r])),newRows=expected.get(b.name)??[];
  const result={before:b.rows.length,expected:b.rows.length+newRows.length,actual:rows.length,imported_verified:0};counts[b.name]=result;
  if(result.actual!==result.expected)issues.push({table:b.name,row:-1,code:'count_mismatch'});
  for(const [i,r] of objects(b).entries()){const found=byId.get(key(r));if(!found||b.columns.some(c=>found[c.name]!==r[c.name]))issues.push({table:b.name,row:i,code:'baseline_row_changed_or_missing'});}
  for(const [i,r] of newRows.entries()){const found=byId.get(key(r));if(!found||Object.keys(r).some(k=>normalized(k,r[k])!==normalized(k,found[k])))issues.push({table:b.name,row:i,code:'imported_row_changed_or_missing'});else result.imported_verified++;}
 }
 let mediaVerified=0;
 for(const [i,m] of archive.media.entries())try{const bytes=await store.read(String(m.row.storage_path),String(m.row.id),m.bytes.length,m.row.mime_type as 'image/jpeg'|'image/png'|'image/webp'|'application/pdf');if(!bytes.equals(m.bytes))throw Error();mediaVerified++;}catch{issues.push({table:'recipe_media',row:i,code:'media_bytes_mismatch'});}
 return {format:'vk-import-reconciliation-v1',status:issues.length?'differences_found':'verified',tables:counts,imported_core_verified:Object.keys(FIELDS).reduce((n,t)=>n+(counts[t]?.imported_verified??0),0),locations_reused:plan.reuse.size,media_verified:mediaVerified,versions_archived:archive.summary.versions_archived,source_archive_sha256:archive.summary.sha256,excluded:baseline.excluded,issues};
}
