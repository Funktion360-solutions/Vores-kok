import test from 'node:test';
import assert from 'node:assert/strict';
import {SHARED,TARGET,BASE_TARGET,parseSource,compareInventory,inspectTarget} from './migration-preflight.ts';
const counts=(names:readonly string[])=>Object.fromEntries(names.map(k=>[k,k==='units'?23:0]));
const source={format:'vk-source-inventory-v1',captured_at:'2026-12-11T00:00:00Z',counts:counts(SHARED),public_tables:[...SHARED,'am_recipes','unknown_table'],legacy_tables:['runs'],auth_users:2,storage_objects:1};
test('migration preflight preserves staged identity and identifies separate domains',()=>{
 const target={...counts(TARGET),profiles:1,households:1,identity_links:1,pantry_locations:5};
 const r=compareInventory(parseSource(source),target);
 assert.equal(r.ready_for_import,false);
 assert.equal(compareInventory(parseSource(source),counts(BASE_TARGET)).target_only.length,4);
 assert.equal(r.shared_tables.length,25);assert.equal(r.target_only.length,5);
 assert.ok(r.blockers.includes('target_contains_existing_data_do_not_overwrite'));
 assert.ok(r.blockers.includes('storage_migration_required'));
 assert.deepEqual(r.unknown_public_tables,['unknown_table']);
 assert.deepEqual(r.akselsmad_tables,['am_recipes']);
 assert.equal(r.shared_tables.find(x=>x.table==='profiles')?.disposition,'explicit_identity_household_mapping');
});
test('incomplete counts and invalid names fail closed',async()=>{
 assert.throws(()=>parseSource({...source,counts:{}}));
 assert.throws(()=>parseSource({...source,auth_users:-1}));
 assert.throws(()=>parseSource({...source,public_tables:[...SHARED,'bad;sql']}));
 assert.throws(()=>compareInventory(parseSource(source),counts(SHARED)));
 await assert.rejects(inspectTarget({} as never,'production'),/non_staging_target/);
});
