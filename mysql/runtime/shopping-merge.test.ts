import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeSuggestions,type MergeRow} from './shopping-merge.ts';
import {mergeApproval} from './shopping-service.ts';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row=(n:number,overrides:Partial<MergeRow>={}):MergeRow=>({id:id(n),name:'Mel',quantity:'500.0000',unit:null,unit_code:'g',category:'other',note:null,checked:false,priced:false,source_recipe_ids:[],position:n,updated_at:'2026-12-12 00:00:00.000000',...overrides});
test('exact metric merge keeps first row and combines provenance',()=>{
 const g=mergeSuggestions([row(1,{source_recipe_ids:[id(9)]}),row(2,{name:' mel ',quantity:'1',unit_code:'kg',source_recipe_ids:[id(8),id(9)]})])[0];
 assert.equal(g.quantity,'1.5000');assert.equal(g.unit_code,'kg');assert.equal(g.keep_id,id(1));assert.deepEqual(g.remove_ids,[id(2)]);assert.deepEqual(g.source_recipe_ids,[id(8),id(9)]);
 const tiny=mergeSuggestions([row(1,{quantity:'0.0001',unit_code:'mg'}),row(2,{quantity:'0.0001',unit_code:'mg'})])[0];assert.equal(tiny.quantity,'0.0002');assert.equal(tiny.unit_code,'mg');
});
test('excludes notes, prices, checked lines, unknown and conflicting units, packages and different categories',()=>{
 const input=[row(1),row(2,{checked:true}),row(3,{priced:true}),row(4,{note:'Special'}),row(5,{quantity:null}),row(6,{unit:'ml'}),row(7,{unit_code:'pakke'}),row(8,{unit_code:'pakke'}),row(9,{category:'produce'}),row(10,{source_recipe_ids:['bad']})];
 assert.deepEqual(mergeSuggestions(input),[]);
 assert.deepEqual(mergeSuggestions([row(1,{quantity:'99999999.9999',unit_code:'kg'}),row(2,{quantity:'99999999.9999',unit_code:'kg'})]),[]);
});
test('approval requires explicit confirmation, signature and unique group ids',()=>{
 const v={confirm:true,expected_preview:'v1:'+'a'.repeat(64),keep_ids:[id(1)]};assert.deepEqual(mergeApproval(v).keep_ids,[id(1)]);
 for(const bad of [{...v,confirm:false},{...v,keep_ids:[]},{...v,keep_ids:[id(1),id(1)]},{...v,expected_preview:'bad'},{...v,rows:[]}])assert.throws(()=>mergeApproval(bad),{status:400});
});
