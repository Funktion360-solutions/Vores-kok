import {readFileSync,openSync,fstatSync,closeSync,constants} from 'node:fs';
import {convertCore,summarizeCore} from './migration-core.ts';
function read(path:string,max:number){
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{const s=fstatSync(fd);if(!s.isFile()||s.nlink!==1||s.uid!==process.getuid?.()||(s.mode&0o077)!==0||s.size>max)throw Error('private_file_required');return JSON.parse(readFileSync(fd,'utf8'));}finally{closeSync(fd);}
}
try{
 if(process.argv.length!==4)throw Error('invalid_arguments');
 const result=convertCore(read(process.argv[2],16*1024*1024),read(process.argv[3],4096));
 console.log(JSON.stringify(summarizeCore(result),null,2));process.exitCode=2;
}catch{console.error('Conversion inspection failed. Verify private export and explicit mapping JSON. No data written.');process.exitCode=1;}
