import test from 'node:test';
import assert from 'node:assert/strict';
import {publicConfig,renderAgent,LABEL} from '../../scripts/dev/macos-service.ts';
const env={MYSQL_HOST:'mysql.example.test',MYSQL_PORT:'3306',MYSQL_USER:'user&name',MYSQL_DATABASE:'test_voreskok_staging',F360_ID_ISSUER:'https://example.test/auth/v1',F360_ID_CLIENT_ID:'00000000-0000-4000-8000-000000000001',MYSQL_PASSWORD:'never-include-this',F360_ID_CLIENT_SECRET:'never-include-this-either',VK_AI_MODE:'external',VK_MOBILE_PILOT:'yes',NODE_OPTIONS:'--unsafe'};
test('launch agent only includes approved non-secret staging configuration',()=>{
 const c=publicConfig(env);assert.equal(c.VK_AI_MODE,'local');assert.equal(c.VK_MOBILE_PILOT,'no');
 const p=renderAgent('/usr/local/bin/node','/Users/Test & Co/service.ts','/Users/Test & Co/runtime','/Users/Test/logs',env);
 assert.match(p,new RegExp(LABEL));assert.match(p,/Test &amp; Co/);assert.match(p,/user&amp;name/);assert.match(p,/<key>KeepAlive<\/key><true\/>/);
 assert.ok(!p.includes('never-include'));assert.ok(!p.includes('NODE_OPTIONS'));assert.ok(!p.includes('MYSQL_PASSWORD'));
 assert.throws(()=>publicConfig({...env,MYSQL_DATABASE:'production'}));assert.throws(()=>publicConfig({...env,F360_ID_ISSUER:'http://example.test'}));assert.throws(()=>renderAgent('node','/service','/runtime','/logs',env));
});
