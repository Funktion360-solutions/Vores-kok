// Read-only local staging acceptance probe. No credentials, writes, or upstream calls.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const ORIGIN='http://127.0.0.1:3100';
const PREFIX='/api/households/00000000-0000-4000-8000-000000000001/recipe-provider';
const routes=[PREFIX+'/catalog-demo',PREFIX+'/catalog-demo/fixture:1',PREFIX+'/mambeno',PREFIX+'/mambeno/status',PREFIX+'/history','/api/account/integrations/mambeno','/api/account/integrations/mambeno/admin','/api/account/integrations/mambeno/admin/cases/00000000-0000-4000-8000-000000000001'];
routes.push('/api/account/integrations/mambeno/workspace','/api/account/integrations/mambeno/catalog','/api/account/integrations/mambeno/catalog/categories','/api/account/integrations/mambeno/catalog/mambeno:1');
const assets=[['kitchen.js','javascript','Åbn testkatalog','catalog_asset_mismatch'],['management-state.js','javascript','managementSummary','management_asset_mismatch'],['kitchen.css','text/css','.management-tabs','stylesheet_asset_mismatch'],['catalog-plan.js','javascript','addDemoMeal','catalog_plan_asset_mismatch'],['cook-center.js','javascript','mountCooking','cook_center_asset_mismatch'],['cook-timing.js','javascript','timingOverview','cook_timing_asset_mismatch']];
assets.push(['personal-catalog-state.js','javascript','personalCatalogQuery','personal_catalog_asset_mismatch'],['navigation-icons.js','javascript','navigationIcon','navigation_icon_asset_mismatch'],['shortcut-state.js','javascript','normalizeShortcuts','shortcut_asset_mismatch'],['brand-mark.svg','image/svg+xml','viewBox="0 0 64 64"','brand_asset_mismatch']);
routes.push('/api/account/shortcuts');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function requireCheck(ok,code){if(!ok)throw Error(code);}
async function bounded(response,max){
 const reader=response.body?.getReader();requireCheck(reader,'missing_response_body');
 const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;requireCheck(size<=max,'response_too_large');chunks.push(value);}return Buffer.concat(chunks);}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function verifyCatalogDeployment(expectedAssets,request=fetch){
 for(const [name,,,code] of assets)requireCheck(Buffer.isBuffer(expectedAssets?.[name]),code);
 const get=path=>request(ORIGIN+path,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000)});
 async function json(path,status){const r=await get(path);if(r.status!==status||!r.headers.get('content-type')?.toLowerCase().includes('application/json')){await r.body?.cancel();throw Error('unexpected_http_contract');}return JSON.parse((await bounded(r,65536)).toString('utf8'));}
 const health=await json('/health/local',200);
 requireCheck(health.status==='ok'&&health.database==='ok'&&health.identity_discovery==='verified_at_startup','health_not_ready');
 const hashes={};
 for(const [name,type,marker,code] of assets){
  const r=await get('/assets/'+name);
  if(r.status!==200||!r.headers.get('content-type')?.toLowerCase().includes(type)){await r.body?.cancel();throw Error('unexpected_asset_response');}
  const served=await bounded(r,2*1024*1024),expected=expectedAssets[name];
  requireCheck(expected.includes(marker)&&sha(served)===sha(expected),code);hashes[name]=sha(served);
 }
 for(const path of routes){const denied=await json(path,401);requireCheck(denied.error==='authentication_required','anonymous_access_not_denied');}
 return {format:'vk-catalog-deployment-check-v1',status:'verified',health:'ok',database:'ok',asset_sha256:hashes['kitchen.js'],management_asset_sha256:hashes['management-state.js'],stylesheet_sha256:hashes['kitchen.css'],catalog_plan_asset_sha256:hashes['catalog-plan.js'],cook_center_asset_sha256:hashes['cook-center.js'],cook_timing_asset_sha256:hashes['cook-timing.js'],personal_catalog_asset_sha256:hashes['personal-catalog-state.js'],navigation_icon_asset_sha256:hashes['navigation-icons.js'],shortcut_asset_sha256:hashes['shortcut-state.js'],brand_asset_sha256:hashes['brand-mark.svg'],anonymous_routes_denied:routes.length,scope:'local_health_assets_and_anonymous_access_only',authenticated_browser_acceptance:'pending'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{const expected=Object.fromEntries(assets.map(([name])=>[name,readFileSync(new URL('./ui/'+name,import.meta.url))]));console.log(JSON.stringify(await verifyCatalogDeployment(expected),null,2));}
 catch{console.error('Catalog deployment check failed. Verify service, database health, served assets and anonymous denial locally.');process.exitCode=1;}
}
