// Local operator allowlist, independent of household roles. Read-only browser administration.
import {openSync,closeSync,fstatSync,readFileSync,writeFileSync,lstatSync,constants} from 'node:fs';
import {join} from 'node:path';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const states=['all','pending','approved','rejected','revoked','expired'];
function directoryCheck(directory){
 const s=lstatSync(directory);
 if(typeof process.getuid!=='function'||process.getuid()===0||!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('unsafe_admin_path');
}
function readRole(directory,file){
 directoryCheck(directory);let fd;
 try{
  fd=openSync(join(directory,file),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const s=fstatSync(fd);
  if(!s.isFile()||s.nlink!==1||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size!==37)throw Error('unsafe_admin_path');
  const value=readFileSync(fd,'utf8');if(value.length!==37||value[36]!=='\n'||!uuid.test(value.slice(0,36)))throw Error('invalid_operator');
  return value.slice(0,36);
 }catch(e){if(e.code==='ENOENT')return null;throw e;}
 finally{if(fd!==undefined)closeSync(fd);}
}
export const readOperator=directory=>readRole(directory,'operator-id');
export const readReviewer=directory=>readRole(directory,'reviewer-id');
export function configureReviewer(directory,actor){
 if(typeof actor!=='string'||!uuid.test(actor)||readOperator(directory)!==actor)throw Error('invalid_operator');
 writeFileSync(join(directory,'reviewer-id'),actor+'\n',{flag:'wx',mode:0o600});
 return {configured:true,api_access_enabled:false};
}
export function configureOperator(directory,actor){
 if(typeof actor!=='string'||!uuid.test(actor))throw Error('invalid_operator');
 directoryCheck(directory);
 // No overwrite, automatic registration or web-based elevation.
 writeFileSync(join(directory,'operator-id'),actor+'\n',{flag:'wx',mode:0o600});
 return {configured:true,api_access_enabled:false};
}
export function createMembershipAdmin(resolveSession,readAdmin,openRegister,error){
 return async(actor,token,params)=>{
  if(typeof actor!=='string'||!uuid.test(actor)||typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token)||await resolveSession(token)!==actor)throw error(401,'authentication_required');
  let operator;
  try{operator=readAdmin();}catch{throw error(503,'membership_admin_unavailable');}
  if(operator!==actor)throw error(403,'forbidden');
  for(const key of params.keys())if(!['state','page'].includes(key)||params.getAll(key).length!==1)throw error(400,'invalid_request');
  const state=params.get('state')??'pending',raw=params.get('page')??'1';
  if(!states.includes(state)||!/^([1-9]\d{0,2}|1000)$/.test(raw))throw error(400,'invalid_request');
  let register;
  try{
   register=openRegister();const r=register.adminPage(state,Number(raw));
   return {format:'vk-membership-admin-v1',as_of:r.as_of,counts:r.counts,total:r.total,analytics:r.analytics??null,state,page:Number(raw),page_size:20,has_more:r.has_more,items:r.items.map(e=>({actor:e.actor,state:e.state,revision:e.revision,changed_at:e.changed_at,valid_until:e.valid_until})),review_mode:'operator_cli',api_access_enabled:false};
  }catch{throw error(503,'membership_admin_unavailable');}
  finally{register?.close();}
 };
}
