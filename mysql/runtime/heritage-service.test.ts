import test from 'node:test';
import assert from 'node:assert/strict';
import {personFields,storyFields,noteFields} from './heritage-service.ts';
test('heritage validation and private note defaults',()=>{
 assert.equal(noteFields({body:'Notat'}).visibility,'private');
 assert.throws(()=>noteFields({body:'x',user_id:'forged'}),{status:400});
 assert.throws(()=>personFields({name:'x',birth_year:2000,death_year:1900}),{status:400});
 assert.throws(()=>storyFields({body:'x',person_id:'invalid'}),{status:400});
 assert.equal(storyFields({body:'Minder',approx_year:1960}).approx_year,1960);
});
