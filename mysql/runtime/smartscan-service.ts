import {spawn} from 'node:child_process';
import {lstat} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import type {Pool,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
import {uploadFields} from './media-service.ts';
import {saveDocument,documentFields} from './commerce-service.ts';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const helper=()=>join(homedir(),'Library','Application Support','dk.funktion360.voreskok.staging','receipt-ocr');
const fail=(s:number,c:string)=>new RecipeError(s,c);
export async function nativeOCR(bytes:Buffer):Promise<string>{
 if(process.platform!=='darwin')throw fail(503,'ocr_unavailable');
 const path=helper();
 try{const s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.uid!==process.getuid?.()||s.nlink!==1||(s.mode&0o077)!==0||(s.mode&0o100)===0)throw Error();}catch{throw fail(503,'ocr_unavailable');}
 return new Promise((resolve,reject)=>{
  const child=spawn(path,[],{stdio:['pipe','pipe','ignore'],env:{PATH:'/usr/bin:/bin',HOME:homedir()}});
  const chunks:Buffer[]=[];let size=0,failed=false;
  const timer=setTimeout(()=>{failed=true;child.kill('SIGKILL');},45000);
  child.stdout.on('data',b=>{size+=b.length;if(size>64000){failed=true;child.kill('SIGKILL');}else chunks.push(b);});
  child.stdin.on('error',()=>{failed=true;child.kill('SIGKILL');});
  child.once('error',()=>{clearTimeout(timer);reject(fail(503,'ocr_unavailable'));});
  child.once('close',code=>{clearTimeout(timer);const text=Buffer.concat(chunks).toString('utf8').trim();if(failed||code!==0||!text||text.length>24000)reject(fail(422,'ocr_failed'));else resolve(text);});
  child.stdin.end(bytes);
 });
}
export function createSmartScan(db:Pool,ocr=nativeOCR){
 let active=false;
 return async(a:string,h:string,action:'scan'|'approve',input:unknown)=>{
  if(!uuid.test(a)||!uuid.test(h))throw fail(400,'invalid_request');
  const [m]=await db.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE user_id=? AND household_id=?',[a,h]);
  if(!m.length)throw fail(404,'not_found');if(!['owner','admin','member'].includes(m[0].role))throw fail(403,'forbidden');
  if(!input||typeof input!=='object'||Array.isArray(input))throw fail(400,'invalid_request');
  const v=input as Record<string,unknown>;
  if(action==='approve'){
   if(Object.keys(v).some(k=>!['document','confirm','accept_difference'].includes(k))||v.confirm!==true||typeof v.accept_difference!=='boolean')throw fail(400,'invalid_request');
   const d=documentFields(v.document);if(d.kind!=='receipt'||!d.payload.store||!d.payload.date||d.payload.total_ore===null||d.payload.lines.some(l=>l.price_ore===null||l.pantry_location_id!==null&&(l.quantity===null||!l.unit)))throw fail(400,'receipt_incomplete');
   const sum=d.payload.lines.reduce((a,l)=>a+l.price_ore!,0);
   if(sum!==d.payload.total_ore&&!v.accept_difference)throw fail(409,'receipt_total_mismatch');
   return saveDocument(db,a,h,d,true);
  }
  if(Object.keys(v).some(k=>!['mime_type','base64'].includes(k)))throw fail(400,'invalid_request');
  const file=uploadFields({kind:'photo',mime_type:v.mime_type,base64:v.base64});if(file.mime_type==='application/pdf')throw fail(415,'unsupported_media');
  if(active)throw fail(429,'ocr_busy');active=true;
  try{const text=await ocr(file.bytes);const [live]=await db.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE user_id=? AND household_id=?',[a,h]);if(!live.length||!['owner','admin','member'].includes(live[0].role))throw fail(403,'forbidden');return {text,mode:'local_vision',saved:false};}finally{active=false;}
 };
}
