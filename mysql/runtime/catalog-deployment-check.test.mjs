import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyCatalogDeployment} from './catalog-deployment-check.mjs';
const asset=Buffer.from('// Åbn testkatalog');
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
const js=(value=asset)=>new Response(value,{headers:{'content-type':'text/javascript'}});
const healthy=()=>json({status:'ok',database:'ok',identity_discovery:'verified_at_startup'});
function mock(override=()=>undefined){return async(url,options)=>{
 assert.equal(new URL(url).origin,'http://127.0.0.1:3100');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert.equal(options.headers,undefined);
 const path=new URL(url).pathname;
 return override(path)??(path==='/health/local'?healthy():path==='/assets/kitchen.js'?js():json({error:'authentication_required'},401));
};}
test('verifies matching asset, ready health and seven anonymous denials',async()=>{
 const report=await verifyCatalogDeployment(asset,mock());assert.equal(report.status,'verified');assert.equal(report.anonymous_routes_denied,7);assert.match(report.asset_sha256,/^[a-f0-9]{64}$/);assert.equal(report.authenticated_browser_acceptance,'pending');
});
test('refuses unhealthy database even with HTTP 200',async()=>{await assert.rejects(verifyCatalogDeployment(asset,mock(p=>p==='/health/local'?json({status:'ok',database:'unavailable'}):undefined)),/health_not_ready/);});
test('refuses old or different served UI',async()=>{await assert.rejects(verifyCatalogDeployment(asset,mock(p=>p==='/assets/kitchen.js'?js('old'):undefined)),/catalog_asset_mismatch/);await assert.rejects(verifyCatalogDeployment(Buffer.from('old'),mock(p=>p==='/assets/kitchen.js'?js('old'):undefined)),/catalog_asset_mismatch/);});
test('refuses unexpected anonymous status or error',async()=>{for(const r of [json({},200),json({error:'other'},401)])await assert.rejects(verifyCatalogDeployment(asset,mock(p=>p.endsWith('/catalog-demo')?r:undefined)));});
test('refuses oversized response and wrong content type',async()=>{await assert.rejects(verifyCatalogDeployment(asset,mock(p=>p==='/assets/kitchen.js'?js(Buffer.alloc(2*1024*1024+1)):undefined)),/response_too_large/);await assert.rejects(verifyCatalogDeployment(asset,mock(p=>p==='/health/local'?new Response('ok'):undefined)),/unexpected_http_contract/);});
test('does not follow a failed or redirected request',async()=>{await assert.rejects(verifyCatalogDeployment(asset,async()=>{throw Error('redirect_or_network_failure');}),/redirect_or_network_failure/);});

test('requires anonymous denial on personal membership and provider history',async()=>{for(const path of ['/api/account/integrations/mambeno','/api/account/integrations/mambeno/admin','/api/households/00000000-0000-4000-8000-000000000001/recipe-provider/history'])await assert.rejects(verifyCatalogDeployment(asset,mock(p=>p===path?json({},200):undefined)),/unexpected_http_contract/);});
