// Local owner-only administration. Only fixed synthetic scenarios; no upstream access.
import {exampleManifest,reconcileSyntheticCatalog,syncAvailability} from './catalog-sync-rehearsal.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const scenarios=['initial','changes','partial','conflict'];
function scenario(name){
 const before=exampleManifest(name==='initial'?[]:[1,2]);
 const after=exampleManifest(name==='initial'||name==='changes'?[1,2,3]:name==='partial'?[1]:[1,2]);
 if(name==='changes'){after.items[0].modified_at='2026-12-02T00:00:00.000Z';after.items[0].digest='a'.repeat(64);}
 if(name==='partial'){after.complete=false;after.expected_count=2;}
 if(name==='conflict')after.items[0].digest='b'.repeat(64);
 return reconcileSyntheticCatalog(before,after);
}
export function createProviderAdmin(db,error){
 return async(actor,household,params)=>{
  if(typeof actor!=='string'||typeof household!=='string'||!uuid.test(actor)||!uuid.test(household))throw error(400,'invalid_request');
  for(const key of params.keys())if(key!=='scenario'||params.getAll(key).length!==1)throw error(400,'invalid_request');
  const selected=params.get('scenario');
  if(selected!==null&&!scenarios.includes(selected))throw error(400,'invalid_request');
  const [rows]=await db.execute('SELECT role FROM household_members WHERE user_id=? AND household_id=?',[actor,household]);
  if(!rows.length)throw error(404,'not_found');
  if(rows.length!==1||rows[0].role!=='owner')throw error(403,'forbidden');
  return {format:'vk-provider-admin-v1',source:'mambeno',...syncAvailability(),authorization:'unverified',
   connection:'not_checked',scheduler:'not_enabled_by_this_application',history:'not_persisted',
   requirements:['active_paid_membership','authorized_access_method','permitted_copy_and_retention','private_noncommercial_scope','revocation_and_attribution'],
   scenarios:[...scenarios],scenario:selected,rehearsal:selected===null?null:scenario(selected)};
 };
}
