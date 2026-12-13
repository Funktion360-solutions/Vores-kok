import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyCatalogDeployment} from './catalog-deployment-check.mjs';
const assets={'kitchen.js':Buffer.from('// Åbn testkatalog'),'management-state.js':Buffer.from('// managementSummary'),'kitchen.css':Buffer.from('.management-tabs{}'),'catalog-plan.js':Buffer.from('export function addDemoMeal(){}'),'cook-center.js':Buffer.from('export function mountCooking(){}'),'cook-timing.js':Buffer.from('export function timingOverview(){}')};
assets['personal-catalog-state.js']=Buffer.from('export function personalCatalogQuery(){}');
assets['navigation-icons.js']=Buffer.from('export function navigationIcon(){}');
assets['shortcut-state.js']=Buffer.from('export function normalizeShortcuts(){}');
assets['brand-mark.svg']=Buffer.from('<svg viewBox="0 0 64 64"/>');
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
const js=(value=assets['kitchen.js'])=>new Response(value,{headers:{'content-type':'text/javascript'}});
const css=(value=assets['kitchen.css'])=>new Response(value,{headers:{'content-type':'text/css'}});
const healthy=()=>json({status:'ok',database:'ok',identity_discovery:'verified_at_startup'});
function mock(override=()=>undefined){return async(url,options)=>{
 assert.equal(new URL(url).origin,'http://127.0.0.1:3100');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert.equal(options.headers,undefined);
 const path=new URL(url).pathname;
 return override(path)??(path==='/health/local'?healthy():path==='/assets/kitchen.js'?js():path==='/assets/management-state.js'?js(assets['management-state.js']):path==='/assets/kitchen.css'?css():path==='/assets/brand-mark.svg'?new Response(assets['brand-mark.svg'],{headers:{'content-type':'image/svg+xml'}}):Object.hasOwn(assets,path.slice('/assets/'.length))&&path.startsWith('/assets/')?js(assets[path.slice('/assets/'.length)]):json({error:'authentication_required'},401));
};}
test('verifies ten matching assets, ready health and thirteen anonymous denials',async()=>{
 const report=await verifyCatalogDeployment(assets,mock());assert.equal(report.status,'verified');assert.equal(report.anonymous_routes_denied,13);for(const k of ['asset_sha256','management_asset_sha256','stylesheet_sha256','catalog_plan_asset_sha256','cook_center_asset_sha256','cook_timing_asset_sha256','personal_catalog_asset_sha256','navigation_icon_asset_sha256','shortcut_asset_sha256','brand_asset_sha256'])assert.match(report[k],/^[a-f0-9]{64}$/);assert.equal(report.authenticated_browser_acceptance,'pending');
});
test('refuses unhealthy database even with HTTP 200',async()=>{await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p==='/health/local'?json({status:'ok',database:'unavailable'}):undefined)),/health_not_ready/);});
test('refuses old or different served UI',async()=>{await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p==='/assets/kitchen.js'?js('old'):undefined)),/catalog_asset_mismatch/);await assert.rejects(verifyCatalogDeployment({...assets,'kitchen.js':Buffer.from('old')},mock(p=>p==='/assets/kitchen.js'?js('old'):undefined)),/catalog_asset_mismatch/);});
test('refuses unexpected anonymous status or error',async()=>{for(const r of [json({},200),json({error:'other'},401)])await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p.endsWith('/catalog-demo')?r:undefined)));});
test('refuses oversized response and wrong content type',async()=>{await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p==='/assets/kitchen.js'?js(Buffer.alloc(2*1024*1024+1)):undefined)),/response_too_large/);await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p==='/health/local'?new Response('ok'):undefined)),/unexpected_http_contract/);});
test('does not follow a failed or redirected request',async()=>{await assert.rejects(verifyCatalogDeployment(assets,async()=>{throw Error('redirect_or_network_failure');}),/redirect_or_network_failure/);});
test('requires anonymous denial on membership, admin, case and provider history',async()=>{for(const path of ['/api/account/integrations/mambeno','/api/account/integrations/mambeno/admin','/api/account/integrations/mambeno/admin/cases/00000000-0000-4000-8000-000000000001','/api/households/00000000-0000-4000-8000-000000000001/recipe-provider/history'])await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p===path?json({},200):undefined)),/unexpected_http_contract/);});
test('refuses stale or missing management module and stylesheet',async()=>{await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p==='/assets/management-state.js'?js('old'):undefined)),/management_asset_mismatch/);await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p==='/assets/kitchen.css'?css('old'):undefined)),/stylesheet_asset_mismatch/);await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p==='/assets/management-state.js'?json({},404):undefined)),/unexpected_asset_response/);});
test('missing expected asset is refused before making requests',async()=>{await assert.rejects(verifyCatalogDeployment({'kitchen.js':assets['kitchen.js']},async()=>{assert.fail('unexpected request');}),/management_asset_mismatch/);});

test('requires exact D.7 browser modules and rejects missing or stale modules',async()=>{
 for(const [name,code] of [['catalog-plan.js','catalog_plan_asset_mismatch'],['cook-center.js','cook_center_asset_mismatch'],['cook-timing.js','cook_timing_asset_mismatch']]){
  const path='/assets/'+name;
  await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p===path?js('stale'):undefined)),new RegExp(code));
  await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p===path?json({},404):undefined)),/unexpected_asset_response/);
  const missing={...assets};delete missing[name];
  await assert.rejects(verifyCatalogDeployment(missing,async()=>{assert.fail('unexpected request');}),new RegExp(code));
 }
});

test('requires new personal catalog asset and anonymous denial for all personal routes',async()=>{
 await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p==='/assets/personal-catalog-state.js'?js('old'):undefined)),/personal_catalog_asset_mismatch/);
 for(const path of ['/api/account/integrations/mambeno/workspace','/api/account/integrations/mambeno/catalog','/api/account/integrations/mambeno/catalog/categories','/api/account/integrations/mambeno/catalog/mambeno:1'])await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p===path?json({},200):undefined)),/unexpected_http_contract/);
});


test('requires brand, navigation, shortcut assets and anonymous account shortcut denial',async()=>{
 for(const [name,code] of [['navigation-icons.js','navigation_icon_asset_mismatch'],['shortcut-state.js','shortcut_asset_mismatch'],['brand-mark.svg','brand_asset_mismatch']]){
  const missing={...assets};delete missing[name];await assert.rejects(verifyCatalogDeployment(missing,async()=>assert.fail('unexpected request')),new RegExp(code));
 }
 await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p==='/assets/brand-mark.svg'?new Response('<svg/>',{headers:{'content-type':'image/svg+xml'}}):undefined)),/brand_asset_mismatch/);
 await assert.rejects(verifyCatalogDeployment(assets,mock(p=>p==='/api/account/shortcuts'?json({},200):undefined)),/unexpected_http_contract/);
});
