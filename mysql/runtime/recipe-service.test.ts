import test from 'node:test';
import assert from 'node:assert/strict';
import {recipeFields} from './recipe-service.ts';
test('recipe header validation and computed minutes',()=>{
 assert.equal(recipeFields({title:' Pasta ',prep_minutes:10,cook_minutes:20}).total_minutes,30);
 assert.equal(recipeFields({title:' Pasta '}).title,'Pasta');
 for(const bad of [{title:''},{title:'x',servings:0},{title:'x',actor:'forged'},{title:'x',difficulty:'unknown'},{title:'x',prep_minutes:1.5}])assert.throws(()=>recipeFields(bad),{status:400});
 assert.throws(()=>recipeFields({title:'x'},true),{status:400});
});
