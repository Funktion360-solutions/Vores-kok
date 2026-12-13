import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,chmodSync,unlinkSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPrivateCatalogResolver,readPrivateCatalogPermit,validatePrivateCatalogPermit} from './provider-private-catalog-access.mjs';
import {verifyCompanionInstallation,verifyCompanionPersonalKey} from './provider-companion-key-status.mjs';
import {personalKeyLabel} from './provider-key-inventory.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=uid(1),installation=uid(2),operation=uid(3),expiry='2026-12-20T10:00:00.000Z',now=()=>Date.parse('2026-12-13T10:00:00.000Z');
const credential='ak_'+'a'.repeat(64),master='m'.repeat(32);
const permit={format:'vk-private-catalog-permit-v1',actor,installation,membership_revision:2,valid_until:expiry,evidence_ref:uid(4),scope:'private_catalog_read'};
const review={state:'approved',membership_review:'manually_approved',revision:2,valid_until:'2026-12-22T10:00:00.000Z'};
const binding={actor,installation,operation,membership_revision:2,expires_at:expiry,key_id:7,state:'recorded'};
const proof={format:'vk-companion-personal-key-v1',installation,keyId:7,name:personalKeyLabel(actor),operation,expiresAt:'2026-12-20T10:00:00Z',scope:'catalog_read'};
const response=(x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{'content-type':'application/json'}});
const resolver=(extra={})=>createPrivateCatalogResolver({readOwner:()=>actor,readPermit:()=>permit,readReview:()=>review,readBinding:()=>binding,readCredential:async()=>credential,verifyKey:async()=>true,now,...extra});
test('private permit must be exact, bounded and restricted to private scope',()=>{
 assert.deepEqual(validatePrivateCatalogPermit(permit,now()),permit);
 for(const p of [{...permit,scope:'central_service'},{...permit,valid_until:new Date(now()).toISOString()},{...permit,valid_until:'2027-01-20T10:00:00.000Z'},{...permit,evidence_ref:null},{...permit,credential}])assert.throws(()=>validatePrivateCatalogPermit(p,now()),/private_catalog_permit_invalid/);
});
test('private permit refuses missing, unsafe permissions and symlink; no implicit write',t=>{
 const dir=mkdtempSync(join(tmpdir(),'vk-permit-')),p=join(dir,'personal-catalog-permit.json');
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 assert.throws(()=>readPrivateCatalogPermit(dir,now()));
 writeFileSync(p,JSON.stringify(permit),{mode:0o600});assert.deepEqual(readPrivateCatalogPermit(dir,now()),permit);
 chmodSync(p,0o644);assert.throws(()=>readPrivateCatalogPermit(dir,now()),/private_catalog_permit_invalid/);
 unlinkSync(p);symlinkSync('/dev/null',p);assert.throws(()=>readPrivateCatalogPermit(dir,now()));
});
test('owner, permit, review, binding, credential and companion proof must all match',async()=>{
 assert.deepEqual(await resolver()(actor),{actor,installation,operation,revision:2,expires_at:expiry,credential,scope:'catalog_read'});
 let reads=0;const readCredential=async()=>{reads++;return credential;};
 for(const extra of [{readOwner:()=>uid(9)},{readPermit:()=>({...permit,actor:uid(9)})},{readReview:()=>({...review,state:'revoked'})},{readReview:()=>({...review,revision:3})},{readBinding:()=>({...binding,state:'uncertain'})},{readBinding:()=>({...binding,installation:uid(9)})},{readPermit:()=>({...permit,valid_until:'2026-12-19T10:00:00.000Z'})}]){
  assert.equal(await resolver({...extra,readCredential})(actor),null);
 }
 assert.equal(reads,0);assert.equal(await resolver()(uid(9)),null);
 assert.equal(await resolver({verifyKey:async()=>false})(actor),null);
});
test('permit removal or binding change during proof prevents grant',async()=>{
 let active=true;
 const a=resolver({readPermit:()=>{if(!active)throw Error('removed');return permit;},verifyKey:async()=>{active=false;return true;}});
 assert.equal(await a(actor),null);
 let b={...binding};
 assert.equal(await resolver({readBinding:()=>b,verifyKey:async()=>{b={...b,state:'uncertain'};return true;}})(actor),null);
});
test('companion installation and personal status use distinct credentials and fixed local GET',async()=>{
 const paths=[];
 const mock=async(url,o)=>{paths.push(url);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.credentials,'omit');
  if(url.endsWith('/Installation')){assert.equal(o.headers['x-api-key'],master);return response({format:'vk-companion-installation-v1',installation});}
  assert.equal(o.headers['x-api-key'],credential);return response(proof);
 };
 assert.equal(await verifyCompanionInstallation(master,installation,mock),true);
 assert.equal(await verifyCompanionPersonalKey(credential,binding,mock,now),true);
 assert.deepEqual(paths,['http://127.0.0.1:5105/Keys/Installation','http://127.0.0.1:5105/api/v1/key-status']);
});
test('foreign proof, ambiguous UTC, wrong status and raw credential field denied',async()=>{
 for(const r of [{...proof,installation:uid(9)},{...proof,keyId:8},{...proof,operation:uid(9)},{...proof,expiresAt:'2026-12-20T10:00:00'},{...proof,scope:'admin'},{...proof,key:credential}])assert.equal(await verifyCompanionPersonalKey(credential,binding,async()=>response(r),now),false);
 assert.equal(await verifyCompanionPersonalKey(credential,binding,async()=>response({},401),now),false);
 assert.equal(await verifyCompanionPersonalKey(master,binding,async()=>assert.fail('unexpected request'),now),false);
 assert.equal(await verifyCompanionInstallation(master,installation,async()=>response({format:'vk-companion-installation-v1',installation:uid(9)})),false);
});
