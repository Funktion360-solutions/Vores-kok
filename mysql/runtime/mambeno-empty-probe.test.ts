import test from 'node:test';
import assert from 'node:assert/strict';
import {probeEmptyMambeno} from './mambeno-empty-probe.ts';
const key='a'.repeat(64),origin='http://127.0.0.1:5105';
const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
function fixture(change?: (path:string,authenticated:boolean)=>Response|undefined){
 const calls:string[]=[];
 const fetcher=async (url:string|URL|Request,init?:RequestInit)=>{
  assert.ok(String(url).startsWith(origin+'/'));assert.equal(init?.method,'GET');assert.equal(init?.redirect,'error');
  const path=String(url).slice(origin.length),headers=new Headers(init?.headers),auth=headers.get('x-api-key')===key;
  calls.push(path);const changed=change?.(path,auth);if(changed)return changed;
  if(path==='/health'){assert.equal(auth,false);return json({status:'Unhealthy',timestampUtc:'2026-12-11T00:00:00Z',dataLastUpdatedUtc:null,message:'No data'},503);}
  if(!auth)return json({},401);
  if(path.startsWith('/api/v1/recipes?'))return json({items:[],totalCount:0,page:1,pageSize:1,totalPages:0});
  if(path==='/api/v1/categories')return json([]);
  if(path==='/Keys/GetAll'||path==='/Log')return json({},403);
  if(path==='/api/v1/recipes/1')return json({},404);
  throw Error('unexpected_path');
 };
 return {calls,fetcher:fetcher as typeof fetch};
}
test('empty unsynced service requires auth and exact pagination without copying content',async()=>{
 const f=fixture(),r=await probeEmptyMambeno(key,f.fetcher);assert.equal(r.status,'verified');assert.equal(r.live_integration_enabled,false);assert.equal(r.content_imported,0);assert.equal(f.calls.length,7);
});
test('refuses healthy/nonempty, unauthorized, malformed and oversized responses',async()=>{
 await assert.rejects(probeEmptyMambeno('short',fixture().fetcher),/invalid_probe_key/);
 const healthy=fixture(p=>p==='/health'?json({status:'Healthy'}):undefined);
 await assert.rejects(probeEmptyMambeno(key,healthy.fetcher),/expected_unsynced_health/);
 const open=fixture((p,a)=>p.includes('?')&&!a?json({}):undefined);
 await assert.rejects(probeEmptyMambeno(key,open.fetcher),/authentication_not_enforced/);
 const populated=fixture((p,a)=>p.includes('?')&&a?json({items:[{id:1}],totalCount:1,page:1,pageSize:1,totalPages:1}):undefined);
 await assert.rejects(probeEmptyMambeno(key,populated.fetcher),/catalog_not_empty/);
 const oversized=fixture((p,a)=>p.includes('?')&&a?json('x'.repeat(70000)):undefined);
 await assert.rejects(probeEmptyMambeno(key,oversized.fetcher),/response_too_large/);
});

test('rejects keys that can access administration',async()=>{
 const f=fixture((p,a)=>p==='/Keys/GetAll'&&a?json([]):undefined);
 await assert.rejects(probeEmptyMambeno(key,f.fetcher),/standard_key_has_admin_access/);
});
