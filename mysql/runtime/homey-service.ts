import {openSync,closeSync,fstatSync,readFileSync,constants} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import type {Pool,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
export const EVENTS=['cooking_started','timer_finished','cooking_finished','dinner_ready'] as const;
type Event=typeof EVENTS[number];
type Config={household_id:string;homey_id:string;events:Record<Event,string>};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const fail=(s:number,c:string)=>new RecipeError(s,c);
function object(v:unknown,keys:readonly string[]){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||Object.keys(v).some(k=>!keys.includes(k)))throw fail(400,'invalid_homey_configuration');
 return v as Record<string,unknown>;
}
export function parseConfig(raw:unknown):Config{
 const v=object(raw,['household_id','homey_id','events']);
 if(typeof v.household_id!=='string'||!uuid.test(v.household_id)||typeof v.homey_id!=='string'||! /^[a-f0-9]{24}$/.test(v.homey_id))throw fail(400,'invalid_homey_configuration');
 const names=object(v.events,EVENTS),events={} as Record<Event,string>;
 for(const e of EVENTS){const name=names[e];if(typeof name!=='string'||!new RegExp('^vk_'+e+'_[a-f0-9]{32}$').test(name))throw fail(400,'invalid_homey_configuration');events[e]=name;}
 return {household_id:v.household_id,homey_id:v.homey_id,events};
}
export function readHomeyConfig():Config|null{
 const path=join(homedir(),'Library','Application Support','dk.funktion360.voreskok.staging','homey.json');
 let fd:number|undefined;
 try{
  fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const st=fstatSync(fd);
  if(!st.isFile()||st.uid!==process.getuid?.()||st.nlink!==1||(st.mode&0o077)!==0||st.size>4096)throw Error();
  return parseConfig(JSON.parse(readFileSync(fd,'utf8')));
 }catch{return null;}finally{if(fd!==undefined)closeSync(fd);}
}
export function eventInput(input:unknown):Event{
 const v=object(input,['event','confirm']);
 if(v.confirm!==true||typeof v.event!=='string'||!EVENTS.includes(v.event as Event))throw fail(400,'invalid_homey_event');
 return v.event as Event;
}
export function createHomeyBridge(db:Pool,config:Config|null,request:typeof fetch=fetch,now=()=>Date.now()){
 let active=false,last:number|null=null,hour=0,count=0;
 return async(actor:string,h:string,action:'status'|'emit',input?:unknown)=>{
  if(!uuid.test(actor)||!uuid.test(h))throw fail(400,'invalid_request');
  const [rows]=await db.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE user_id=? AND household_id=?',[actor,h]);
  if(!rows.length)throw fail(404,'not_found');
  const owner=rows[0].role==='owner',enabled=owner&&config!==null&&config.household_id===h;
  if(action==='status')return {enabled,owner,events:enabled?[...EVENTS]:[],transport:enabled?'cloud_webhook':'disabled',automatic:false};
  if(!owner)throw fail(403,'forbidden');
  if(!enabled||!config)throw fail(503,'homey_disabled');
  const event=eventInput(input),t=now(),window=Math.floor(t/3600000);
  if(window!==hour){hour=window;count=0;}
  if(active||last!==null&&t-last<5000||count>=30)throw fail(429,'homey_rate_limit');
  active=true;last=t;count++;
  // Only fixed destination; no user-supplied URL, tags, recipe, household or personal data.
  const url='https://webhook.homey.app/'+config.homey_id+'/'+config.events[event];
  try{
   const res=await request(url,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(8000)});
   if(res.body)await res.body.cancel().catch(()=>{});
   if(!res.ok)throw fail(502,'homey_delivery_unknown');
   return {event,accepted:true,confirmed_flow_execution:false};
  }catch{throw fail(502,'homey_delivery_unknown');}finally{active=false;}
 };
}
