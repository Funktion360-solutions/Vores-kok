import test from 'node:test';
import assert from 'node:assert/strict';
import {shortcutOptions,defaultShortcuts,maxShortcuts,normalizeShortcuts,addShortcut,removeShortcut,moveShortcut} from './ui/shortcut-state.js';

test('defaults preserve previous dashboard tools; empty selection is intentional',()=>{
 assert.deepEqual(normalizeShortcuts(undefined),['plan','shopping','pantry','books']);
 assert.deepEqual(normalizeShortcuts([]),[]);
 assert.notEqual(normalizeShortcuts(null),defaultShortcuts);
});
test('only allowlisted unique navigation destinations are retained, up to six',()=>{
 assert.deepEqual(normalizeShortcuts(['plan','plan','management','personal-catalog','https://example.test','__proto__',null,'recipes']),['plan','recipes']);
 assert.equal(normalizeShortcuts(shortcutOptions).length,maxShortcuts);
});
test('adding or removing a shortcut does not mutate prior preference',()=>{
 const original=['plan'];
 assert.deepEqual(addShortcut(original,'recipes'),['plan','recipes']);
 assert.deepEqual(addShortcut(original,'plan'),['plan']);
 assert.deepEqual(addShortcut(original,'management'),['plan']);
 assert.deepEqual(addShortcut(shortcutOptions.slice(0,6),'media'),shortcutOptions.slice(0,6));
 assert.deepEqual(removeShortcut(original,'plan'),[]);
 assert.deepEqual(original,['plan']);
});
test('reordering is bounded and deterministic',()=>{
 const original=['plan','recipes','books'];
 assert.deepEqual(moveShortcut(original,'recipes',-1),['recipes','plan','books']);
 assert.deepEqual(moveShortcut(original,'recipes',1),['plan','books','recipes']);
 for(const [id,delta] of [['plan',-1],['books',1],['missing',1],['plan',2]])assert.deepEqual(moveShortcut(original,id,delta),original);
 assert.deepEqual(original,['plan','recipes','books']);
});
