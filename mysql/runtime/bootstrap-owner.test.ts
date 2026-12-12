import test from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapOptions} from './bootstrap-owner.ts';
const env={VK_BOOTSTRAP_CONFIRM:'CREATE_FIRST_STAGING_OWNER',F360_ID_ISSUER:'https://issuer.example.invalid',VK_BOOTSTRAP_SUBJECT:'00000000-0000-4000-8000-000000000001',VK_BOOTSTRAP_NAME:'Test',VK_BOOTSTRAP_HOUSEHOLD:'Testkøkken'};
test('bootstrap requires explicit confirmation, HTTPS issuer and dashboard UID',()=>{
 assert.equal(bootstrapOptions(env).displayName,'Test');
 assert.throws(()=>bootstrapOptions({...env,VK_BOOTSTRAP_CONFIRM:''}));
 assert.throws(()=>bootstrapOptions({...env,F360_ID_ISSUER:'http://issuer.example.invalid'}));
 assert.throws(()=>bootstrapOptions({...env,VK_BOOTSTRAP_SUBJECT:'not-a-uuid'}));
 assert.throws(()=>bootstrapOptions({...env,VK_BOOTSTRAP_HOUSEHOLD:''}));
});
