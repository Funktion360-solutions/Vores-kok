import test from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import {readFileSync} from 'node:fs';
import {rehearseCore,rehearsalOptions} from './migration-rehearsal.ts';
import {installRehearsal} from './migration-rehearsal-install.ts';
import {migrationFixture} from './migration-rehearsal-fixture.ts';
test('separate rehearsal guard',()=>{assert.throws(()=>rehearsalOptions({MYSQL_DATABASE:'vk_voreskok_staging',VK_REHEARSAL_DATABASE:'vk_voreskok_staging',VK_REHEARSAL_CONFIRM:'ROLLBACK_ONLY_EMPTY_DATABASE'}));});
test('all core tables round trip, default locations reuse and constraint failure rollback',async()=>{
 assert.equal(process.env.CI,'true');assert.ok(process.env.VK_TEST_CA);
 const port=Number(process.env.VK_TEST_PORT);assert.ok(Number.isInteger(port)&&port>0&&port<65536);
 const db=mysql.createPool({host:'127.0.0.1',port,user:'root',password:'fixture-only',database:'vk_voreskok_rehearsal',dateStrings:true,connectionLimit:1,ssl:{ca:readFileSync(process.env.VK_TEST_CA),rejectUnauthorized:true,verifyIdentity:false,minVersion:'TLSv1.2'}});
 try{
 assert.equal((await installRehearsal(db,'vk_voreskok_rehearsal')).tables,30);
 await assert.rejects(installRehearsal(db,'vk_voreskok_rehearsal'),/rehearsal_schema_not_empty/);
 const f=migrationFixture(),r=await rehearseCore(db,'vk_voreskok_rehearsal',f.raw,f.mapping);assert.equal(r.status,'rolled_back',JSON.stringify(r));assert.equal(r.locations_reused,1);assert.equal(r.inserted?.pantry_locations,1);assert.equal(r.verified?.recipe_ingredients,1);
 const bad=migrationFixture();bad.raw.tables.recipes[0].servings=0;const b=await rehearseCore(db,'vk_voreskok_rehearsal',bad.raw,bad.mapping);assert.equal(b.status,'blocked');assert.equal(b.phase,'recipes');
 const again=await rehearseCore(db,'vk_voreskok_rehearsal',f.raw,f.mapping);assert.equal(again.status,'rolled_back',JSON.stringify(again));
 await assert.rejects(rehearseCore(db,'vk_voreskok_staging',f.raw,f.mapping),/rehearsal_only/);
 }finally{await db.end();}
});
