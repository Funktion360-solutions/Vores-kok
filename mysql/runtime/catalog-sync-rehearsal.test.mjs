import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleManifest,reconcileSyntheticCatalog,syncAvailability} from './catalog-sync-rehearsal.mjs';
const m=(...ids)=>exampleManifest(ids);
const run=reconcileSyntheticCatalog;
test('live sync is unavailable, initial synthetic catalog reports additions without writes',()=>{
 const r=run(m(),m(1,2));assert.equal(syncAvailability().live_sync_enabled,false);assert.equal(r.status,'rehearsed');assert.equal(r.counts.added,2);assert.equal(r.writes,0);assert.equal(r.content_imported,0);
});
test('unchanged catalog is idempotent and deterministic',()=>{
 const r=run(m(2,1),m(1,2));assert.equal(r.counts.unchanged,2);assert.deepEqual(r,run(m(1,2),m(2,1)));
});
test('newer revision is classified as updated',()=>{
 const next=m(1);next.items[0].modified_at='2026-12-02T00:00:00.000Z';next.items[0].digest='a'.repeat(64);assert.equal(run(m(1),next).counts.updated,1);
});
test('older revision and same-time different digest are conflicts',()=>{
 for(const date of ['2026-11-30T00:00:00.000Z','2026-12-01T00:00:00.000Z']){const next=m(1);next.items[0].modified_at=date;next.items[0].digest='b'.repeat(64);const r=run(m(1),next);assert.equal(r.status,'review_required');assert.equal(r.counts.conflicts,1);}
});
test('incomplete or missing catalog never schedules deletions',()=>{
 const next=m(1);next.complete=false;next.expected_count=2;const r=run(m(1,2),next);assert.equal(r.status,'review_required');assert.equal(r.counts.missing,1);assert.equal(r.deletions,0);assert.equal(run(m(1,2),m()).status,'review_required');assert.equal(run(m(1,2),m()).deletions,0);
});
test('rejects duplicate IDs, real source, invalid timestamps, mismatched totals, extra content and incomplete baseline',()=>{
 const date=m(1);date.items[0].modified_at='2026-02-30T00:00:00.000Z';const extra=m(1);extra.items[0].title='not metadata';const id=m(1);id.items[0].key='mambeno:1';
 for(const bad of [m(1,1),{...m(1),source:'mambeno'},date,extra,id,{...m(1),expected_count:2},{...m(),expected_count:10001}])assert.throws(()=>run(m(),bad),/invalid_sync_manifest/);
 assert.throws(()=>run({...m(1),complete:false},m(1)),/invalid_sync_manifest/);
});
test('rehearsal does not mutate caller manifests',()=>{
 const a=m(1),b=m(1,2);const before=JSON.stringify([a,b]);run(a,b);assert.equal(JSON.stringify([a,b]),before);
});
