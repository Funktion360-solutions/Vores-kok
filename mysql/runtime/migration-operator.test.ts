import test from 'node:test';
import assert from 'node:assert/strict';
import {schemaStatements} from './migration-rehearsal-install.ts';
import {unwrapExport} from './migration-export-input.ts';
test('exact seven drafts produce 30 tables and one reference seed',()=>{assert.equal(schemaStatements().length,31);});
test('single-row dashboard exports normalize without modifying content',()=>{const v={format:'vk-core-export-v1',tables:{}};assert.deepEqual(unwrapExport(v),v);assert.deepEqual(unwrapExport([{migration_export:v}]),v);assert.deepEqual(unwrapExport([{migration_export:JSON.stringify(v)}]),v);assert.throws(()=>unwrapExport([v,v]));assert.throws(()=>unwrapExport({format:'other'}));});
