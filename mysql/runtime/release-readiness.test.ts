import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseReadiness} from './release-readiness.ts';
import {BASE_TARGET,TARGET} from './migration-preflight.ts';
test('readiness never certifies public release from a local probe',()=>{
 const full=releaseReadiness({tables:[...TARGET],tls:true,units:23,health:'ok',mode:'disabled'});
 assert.equal(full.ready_for_public_release,false);assert.equal(full.checks.find(c=>c.id==='schema')?.status,'pass');
 assert.equal(full.checks.find(c=>c.id==='mambeno')?.status,'unverified');
 const base=releaseReadiness({tables:[...BASE_TARGET],tls:true,units:23,health:'ok',mode:'fixture'});
 assert.equal(base.checks.find(c=>c.id==='schema')?.status,'blocked');assert.equal(base.checks.find(c=>c.id==='provider')?.status,'blocked');
 const extra=releaseReadiness({tables:[...TARGET,'unknown'],tls:false,units:0,health:'unknown',mode:'disabled'});
 assert.equal(extra.checks.find(c=>c.id==='schema')?.status,'blocked');assert.equal(extra.checks.find(c=>c.id==='tls')?.status,'blocked');
});
