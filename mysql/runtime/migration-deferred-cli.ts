import {inspectDeferredFiles} from './migration-deferred.ts';
try{if(process.argv.length!==6)throw Error('invalid_arguments');console.log(JSON.stringify(inspectDeferredFiles(process.argv[2],process.argv[3],process.argv[4],process.argv[5]),null,2));process.exitCode=2;}
catch{console.error('Deferred inspection failed. Verify private metadata exports and downloaded files. No database or media store changes.');process.exitCode=1;}
