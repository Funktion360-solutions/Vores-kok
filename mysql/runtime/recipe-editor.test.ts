import test from 'node:test';
import assert from 'node:assert/strict';
import {decimalInput,moveRow} from './ui/recipe-editor.js';
import {recipeFields} from './recipe-service.ts';
test('editor decimal and reorder preserve exact text and input array',()=>{
 assert.equal(decimalInput('1,2500'),'1.2500');assert.equal(decimalInput(''),null);
 for(const v of ['0','-1','1e3','1/2','1.12345'])assert.throws(()=>decimalInput(v));
 const rows=['a','b','c'];assert.deepEqual(moveRow(rows,1,-1),['b','a','c']);assert.deepEqual(rows,['a','b','c']);assert.deepEqual(moveRow(rows,0,-1),rows);
});
test('classification fields are optional and bounded',()=>{
 const r=recipeFields({title:'Test',category_name:' Brød ',tag_names:[' Jul ']});assert.equal(r.category_name,'Brød');assert.deepEqual(r.tag_names,['Jul']);assert.equal(recipeFields({title:'Test'}).category_name,undefined);assert.throws(()=>recipeFields({title:'Test',tag_names:Array(31).fill('x')}),{status:400});
});
