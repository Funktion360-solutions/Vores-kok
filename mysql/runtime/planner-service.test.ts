import test from 'node:test';
import assert from 'node:assert/strict';
import {plannerFields,rankCandidates,parseAiOrder} from './planner-service.ts';
const prefs={week_start:'2027-01-04',servings:4,max_minutes:40,prefer_pantry:true,cuisine:null,external_consent:false};
const r={id:'a',title:'Pasta',cuisine:'Italiensk',servings:4,total_minutes:30,version:1,ingredients:['Pasta',' pasta ','Tomat'],pantry_matches:0,source_name:null};
test('planner filters time, known servings and ranks unique ingredient name overlaps',()=>{
 const v=plannerFields(prefs);
 assert.deepEqual(rankCandidates([{...r,id:'b',ingredients:['Mel']},r,{...r,id:'c',total_minutes:null},{...r,id:'d',servings:null}],v,[' PASTA ']).map(x=>[x.id,x.pantry_matches]),[['a',1],['b',0]]);
 assert.throws(()=>plannerFields({...prefs,week_start:'2027-01-05'}),{status:400});assert.throws(()=>plannerFields({...prefs,external_consent:'yes'}),{status:400});
});
test('AI output must be exact JSON permutation subset',()=>{
 assert.deepEqual(parseAiOrder('[2,0,1]',3),[2,0,1]);
 for(const x of ['[0,0,1]','[0,1,3]','[0,1]','{"meals":[0,1,2]}','[0,1,2] extra'])assert.throws(()=>parseAiOrder(x,3),{status:502});
});
