// Cross-process local operator exclusion. Interrupted operations intentionally leave a hold.
import {lstatSync,openSync,closeSync,fsyncSync,writeFileSync,fstatSync,unlinkSync,constants} from 'node:fs';
import {join} from 'node:path';
const file='personal-catalog-operation.lock';
function checkDir(dir){
 const s=lstatSync(dir);
 if(typeof process.getuid!=='function'||process.getuid()===0||!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('unsafe_operator_directory');
}
export function catalogOperationIdle(dir){
 try{checkDir(dir);try{lstatSync(join(dir,file));return false;}catch(e){return e.code==='ENOENT';}}catch{return false;}
}
export async function withCatalogOperationLock(dir,fn){
 checkDir(dir);
 const path=join(dir,file);
 let fd;
 try{fd=openSync(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);}
 catch{throw Error('operator_operation_locked');}
 try{
  writeFileSync(fd,'operation in progress\n');fsyncSync(fd);
  const own=fstatSync(fd);
  const result=await fn();
  // Uncertain remote outcomes stay blocked; an operator must reconcile before removing the lock.
  if(result?.status==='reconciliation_required')return result;
  const current=lstatSync(path);
  if(current.dev!==own.dev||current.ino!==own.ino||current.nlink!==1)throw Error('operator_lock_changed');
  unlinkSync(path);
  return result;
 }finally{closeSync(fd);}
}
