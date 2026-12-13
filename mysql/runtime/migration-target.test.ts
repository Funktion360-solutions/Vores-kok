import test from 'node:test';
import assert from 'node:assert/strict';
import {planLocations} from './migration-target.ts';
test('reuse only identical normalized location name and kind',()=>{
 const old=[{id:'a',name:'Køleskab',kind:'fridge'},{id:'b',name:'Fryser',kind:'freezer'},{id:'c',name:'Skab',kind:'other'}];
 const current=[{id:'x',name:'Køleskab',name_key:'køleskab',kind:'fridge'},{id:'y',name:'Skab',name_key:'skab',kind:'cupboard'}];
 const p=planLocations(old,current);assert.equal(p.reuse.get('a'),'x');assert.equal(p.reuse.has('b'),false);assert.equal(p.issues[0].code,'location_kind_conflict');
 assert.equal(planLocations([old[0],{...old[0],id:'d',name:' KØLESKAB '}],current).issues[0].code,'duplicate_or_empty_source_name');
});
