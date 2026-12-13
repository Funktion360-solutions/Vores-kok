import test from 'node:test';
import assert from 'node:assert/strict';
import { stagingOptions } from './config.ts';

const fixture = { MYSQL_HOST:'db.example.invalid',MYSQL_USER:'fixture',MYSQL_PASSWORD:'fixture-only',MYSQL_DATABASE:'test_voreskok_staging' };
test('staging config uses bounded pool and strict TLS', () => {
  const options = stagingOptions(fixture);
  assert.equal(options.connectionLimit,3);
  assert.equal(options.queueLimit,10);
  assert.equal(options.multipleStatements,false);
  assert.equal(options.timezone,'Z');
  assert.equal(options.dateStrings,true);
  assert.equal(typeof options.ssl,'object');
  if (typeof options.ssl !== 'object') throw new Error('missing TLS');
  assert.equal(options.ssl.rejectUnauthorized,true);
  assert.equal(options.ssl.verifyIdentity,true);
  assert.equal(options.ssl.minVersion,'TLSv1.2');
});
test('refuses production, missing password and invalid port', () => {
  assert.throws(() => stagingOptions({...fixture,MYSQL_DATABASE:'production'}));
  assert.throws(() => stagingOptions({...fixture,MYSQL_PASSWORD:''}));
  assert.throws(() => stagingOptions({...fixture,MYSQL_PORT:'no'}));
});
