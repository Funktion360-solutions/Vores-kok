import test from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {captureBundle,validateBundle} from './backup-bundle.ts';
import {encryptSnapshot,decryptSnapshot} from './backup.ts';
import {reconcileImport} from './migration-reconciliation.ts';
import {makeSourceArchive} from './migration-source-archive.ts';
import {createMediaStore} from './media-service.ts';
import {rehearseCore,rehearsalOptions} from './migration-rehearsal.ts';
import {captureStaging} from './backup.ts';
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

test('existing staging rehearsal preserves complete backup-covered values',async()=>{
 assert.equal(process.env.CI,'true');assert.ok(process.env.VK_TEST_CA);
 const schema='vk_voreskok_staging',port=Number(process.env.VK_TEST_PORT);
 const db=mysql.createPool({host:'127.0.0.1',port,user:'root',password:'fixture-only',database:schema,dateStrings:true,connectionLimit:1,ssl:{ca:readFileSync(process.env.VK_TEST_CA),rejectUnauthorized:true,verifyIdentity:false,minVersion:'TLSv1.2'}});
 try{
 const f=migrationFixture(),a=f.mapping.target_owner,h=f.mapping.target_household;
 await db.execute("INSERT INTO profiles(id,display_name,created_at,updated_at) VALUES (?,'Owner',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",[a]);
 await db.execute("INSERT INTO identity_links(issuer,subject,user_id,linked_at) VALUES ('https://issuer.invalid','fixture',?,UTC_TIMESTAMP(6))",[a]);
 await db.execute("INSERT INTO households(id,name,created_by,created_at,updated_at) VALUES (?,'Existing',?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",[h,a]);
 await db.execute("INSERT INTO household_members(household_id,user_id,role,joined_at) VALUES (?,?,'owner',UTC_TIMESTAMP(6))",[h,a]);
 await db.execute("INSERT INTO pantry_locations(id,household_id,name,kind,position,created_at) VALUES ('00000000-0000-4000-8000-000000000099',?,'Køleskab','fridge',0,UTC_TIMESTAMP(6))",[h]);
 // Reproduce Simply's non-strict session defaults, without changing global SQL mode.
 await db.query("SET SESSION sql_mode='IGNORE_SPACE,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
 const [initialMode]=await db.query("SELECT @@session.sql_mode AS mode");
 const backup=await captureStaging(db,schema),opt={confirm:'ROLLBACK_ONLY_EXISTING_STAGING',backup};
 const r=await rehearseCore(db,schema,f.raw,f.mapping,opt);assert.equal(r.status,'rolled_back',JSON.stringify(r));assert.equal(r.backup_match_after_rollback,true);assert.equal(r.locations_reused,1);
 const [restoredMode]=await db.query("SELECT @@session.sql_mode AS mode");assert.deepEqual(restoredMode,initialMode);
 const bad=migrationFixture();bad.raw.tables.recipes[0].servings=0;assert.equal((await rehearseCore(db,schema,bad.raw,bad.mapping,opt)).status,'blocked');
 const [afterFailure]=await db.query("SELECT @@session.sql_mode AS mode");assert.deepEqual(afterFailure,initialMode);
 // FK checks must still fail closed.
 await db.query("SET SESSION foreign_key_checks=0");
 try{const unsafe=await rehearseCore(db,schema,f.raw,f.mapping,opt);assert.equal(unsafe.code,'unsafe_database_session');}finally{await db.query("SET SESSION foreign_key_checks=1");}
 const after=await captureStaging(db,schema);assert.deepEqual(after.tables,backup.tables);
 await db.execute("UPDATE households SET name='Changed' WHERE id=?",[h]);
 const stale=await rehearseCore(db,schema,f.raw,f.mapping,opt);assert.equal(stale.status,'blocked');assert.equal(stale.code,'backup_differs_from_current_data');
 const fresh=await captureStaging(db,schema);
 const bytes=Buffer.from('%PDF-1.4\n%%EOF','ascii'),date=f.raw.captured_at,mediaId='00000000-0000-4000-8000-000000000098',versionId='00000000-0000-4000-8000-000000000097',recipeId=f.raw.tables.recipes[0].id;
 f.raw.deferred_counts.recipe_media=1;f.raw.deferred_counts.recipe_versions=1;
 const deferred={format:'vk-deferred-export-v1',household_id:f.mapping.source_household,captured_at:date,media:[{id:mediaId,recipe_id:recipeId,household_id:f.mapping.source_household,story_id:null,kind:'document',storage_path:'old/file',mime_type:'application/pdf',byte_size:bytes.length,width:null,height:null,caption:null,approx_year:null,is_cover:false,position:0,legacy_path:null,created_by:f.mapping.source_owner,created_at:date,storage_exists:true,storage_bytes:bytes.length}],versions:[{id:versionId,recipe_id:recipeId,household_id:f.mapping.source_household,version:1,snapshot:{id:recipeId,household_id:f.mapping.source_household,version:1},created_by:f.mapping.source_owner,created_at:date}]};
 const archive=makeSourceArchive(f.raw,f.mapping,deferred,()=>bytes),root=mkdtempSync(join(tmpdir(),'vk-import-fixture-')),store=createMediaStore(root);
 try{
 const permanent={confirm:'COMMIT_VERIFIED_STAGING_IMPORT',backup:fresh,permanent:{archive,store}};
 await assert.rejects(rehearseCore(db,schema,f.raw,f.mapping,{...permanent,confirm:'ROLLBACK_ONLY_EXISTING_STAGING'}),/rehearsal_only/);
 const imported=await rehearseCore(db,schema,f.raw,f.mapping,permanent);assert.equal(imported.status,'committed',JSON.stringify(imported));assert.equal(imported.media_imported,1);
 const [media]=await db.execute("SELECT id,storage_path,byte_size,mime_type FROM recipe_media WHERE id=?",[mediaId]);assert.equal(media.length,1);assert.deepEqual(await store.read(media[0].storage_path,mediaId,bytes.length,'application/pdf'),bytes);
 const [recipes]=await db.query('SELECT COUNT(*) AS n FROM recipes');assert.equal(recipes[0].n,1);
 const [history]=await db.query('SELECT COUNT(*) AS n FROM recipe_versions');assert.equal(history[0].n,0);
 const replay=await rehearseCore(db,schema,f.raw,f.mapping,permanent);assert.equal(replay.status,'blocked');assert.equal(replay.code,'backup_differs_from_current_data');
 const audit=await reconcileImport(db,schema,archive,fresh,store);assert.equal(audit.status,'verified',JSON.stringify(audit));assert.equal(audit.media_verified,1);assert.equal(audit.locations_reused,1);
 const bundle=await captureBundle(db,schema,store),bundleReport=validateBundle(bundle);
 assert.equal(bundleReport.media_files,1);assert.equal(bundleReport.media_bytes,bytes.length);
 const encrypted=encryptSnapshot(bundle,'fixture-only long backup passphrase');
 assert.deepEqual(validateBundle(decryptSnapshot(encrypted,'fixture-only long backup passphrase')),bundleReport);
 const tampered=structuredClone(bundle);tampered.files[mediaId]=Buffer.from('%PDF-1.4\n%%EOF!').toString('base64');assert.throws(()=>validateBundle(tampered),/media_integrity_mismatch/);

 await db.execute("UPDATE recipes SET title='Changed after import' WHERE id=?",[recipeId]);
 const changed=await reconcileImport(db,schema,archive,fresh,store);assert.equal(changed.status,'differences_found');assert.ok(changed.issues.some(x=>x.table==='recipes'&&x.code==='imported_row_changed_or_missing'));

 }finally{rmSync(root,{recursive:true,force:true});}

 }finally{await db.end();}
});
