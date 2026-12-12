import {readFileSync,writeFileSync} from 'node:fs';
import {unwrapExport} from './migration-export-input.ts';
try{if(process.argv.length!==3)throw Error();process.umask(0o077);const raw=readFileSync(0,'utf8');if(Buffer.byteLength(raw)>16*1024*1024)throw Error();const v=unwrapExport(JSON.parse(raw));writeFileSync(process.argv[2],JSON.stringify(v),{mode:0o600,flag:'wx'});console.log('Private export saved.');}
catch{console.error('Export could not be saved. Expected JSON export or a single migration_export row; existing files are not overwritten.');process.exitCode=1;}
