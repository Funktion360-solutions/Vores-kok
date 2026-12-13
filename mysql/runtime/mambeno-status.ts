import type {Pool,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
import {readMambenoServiceKey} from './mambeno-keychain.ts';
import {probeEmptyMambeno} from './mambeno-empty-probe.ts';

type Status={state:'verified_empty'|'unavailable_or_blocked';checked_at:string;source:'mambeno';live_integration_enabled:false;content_imported:0;recipes:0|null;categories:0|null};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
// Only the allowlisted empty-catalog probe is reachable. No content search or import.
export function createMambenoStatus(db:Pool,readKey=readMambenoServiceKey,probe=probeEmptyMambeno,now=Date.now){
 let cached:{at:number;value:Status}|undefined,pending:Promise<Status>|undefined;
 async function check():Promise<Status>{
  let ok=false;
  try{const report=await probe(await readKey());ok=report.status==='verified'&&report.recipes===0&&report.categories===0&&report.administration==='denied'&&report.live_integration_enabled===false;}catch{/* never expose upstream response or key */}
  const at=now(),value:Status={state:ok?'verified_empty':'unavailable_or_blocked',checked_at:new Date(at).toISOString(),source:'mambeno',live_integration_enabled:false,content_imported:0,recipes:ok?0:null,categories:ok?0:null};
  cached={at,value};return value;
 }
 return async (actor:string,h:string):Promise<Status>=>{
  if(!uuid.test(actor)||!uuid.test(h))throw new RecipeError(400,'invalid_request');
  const [rows]=await db.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE user_id=? AND household_id=?',[actor,h]);
  if(!rows.length)throw new RecipeError(404,'not_found');
  if(rows[0].role!=='owner')throw new RecipeError(403,'forbidden');
  if(cached&&now()-cached.at>=0&&now()-cached.at<30000)return cached.value;
  if(!pending)pending=check().finally(()=>{pending=undefined;});
  return pending;
 };
}
