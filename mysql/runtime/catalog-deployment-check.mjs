// Read-only local staging acceptance probe. No credentials, writes, or upstream calls.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const ORIGIN='http://127.0.0.1:3100';
const PREFIX='/api/households/00000000-0000-4000-8000-000000000001/recipe-provider';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function requireCheck(ok,code){if(!ok)throw Error(code);}
async function bounded(response,max){
 const reader=response.body?.getReader();requireCheck(reader,'missing_response_body');
 const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;requireCheck(size<=max,'response_too_large');chunks.push(value);}return Buffer.concat(chunks);}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function verifyCatalogDeployment(expectedAsset,request=fetch){
 const get=path=>request(ORIGIN+path,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000)});
 async function json(path,status){const r=await get(path);if(r.status!==status||!r.headers.get('content-type')?.toLowerCase().includes('application/json')){await r.body?.cancel();throw Error('unexpected_http_contract');}return JSON.parse((await bounded(r,65536)).toString('utf8'));}
 const health=await json('/health/local',200);
 requireCheck(health.status==='ok'&&health.database==='ok'&&health.identity_discovery==='verified_at_startup','health_not_ready');
 const asset=await get('/assets/kitchen.js');
 if(asset.status!==200||!asset.headers.get('content-type')?.toLowerCase().includes('javascript')){await asset.body?.cancel();throw Error('unexpected_asset_response');}
 const served=await bounded(asset,2*1024*1024);
 requireCheck(expectedAsset.includes('Åbn testkatalog')&&sha(served)===sha(expectedAsset),'catalog_asset_mismatch');
 for(const path of [PREFIX+'/catalog-demo',PREFIX+'/catalog-demo/fixture:1',PREFIX+'/mambeno',PREFIX+'/mambeno/status',PREFIX+'/history','/api/account/integrations/mambeno','/api/account/integrations/mambeno/admin']){
  const denied=await json(path,401);requireCheck(denied.error==='authentication_required','anonymous_access_not_denied');
 }
 return {format:'vk-catalog-deployment-check-v1',status:'verified',health:'ok',database:'ok',asset_sha256:sha(served),anonymous_routes_denied:7,scope:'local_health_asset_and_anonymous_access_only',authenticated_browser_acceptance:'pending'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{console.log(JSON.stringify(await verifyCatalogDeployment(readFileSync(new URL('./ui/kitchen.js',import.meta.url))),null,2));}
 catch{console.error('Catalog deployment check failed. Verify service, database health, served asset and anonymous denial locally.');process.exitCode=1;}
}
