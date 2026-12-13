import test from 'node:test';
import assert from 'node:assert/strict';
import {servingTimeline,completion,localDateTimeValue,parseLocalDateTime} from './ui/cook-workspace-state.js';
test('backward scheduling respects independent dish offsets, zero and unknown durations',()=>{
 const target=Date.UTC(2026,11,24,17);
 const p=servingTimeline([{id:'a',title:'Steg',minutes:120,offset:0},{id:'b',title:'Forret',minutes:30,offset:-30},{id:'c',title:'Dessert',minutes:null,offset:60},{id:'d',title:'Brød',minutes:0,offset:0}],target);
 assert.deepEqual(p.map(x=>x.id),['a','b','d','c']);assert.equal(p[0].startAt,target-120*60000);assert.equal(p[1].readyAt,target-30*60000);assert.equal(p[1].startAt,target-60*60000);assert.equal(p[3].startAt,null);assert.equal(p[2].startAt,target);
 assert.throws(()=>servingTimeline([{id:'a',minutes:-1,offset:0}],target));assert.throws(()=>servingTimeline([{id:'a',minutes:1,offset:0},{id:'a',minutes:1,offset:0}],target));
});
test('completion remains per dish, local time round trips without UTC reinterpretation',()=>{
 const recipe={ingredients:[{id:'i'},{id:'j'}],steps:[{id:'s'}]};
 assert.deepEqual(completion([{recipe,checked:new Set(['i']),completed:new Set(['s'])},{recipe,checked:new Set(),completed:new Set()}]),{ingredients:4,prepared:1,steps:2,completed:1});
 const t=new Date(2026,11,24,18,30).getTime();assert.equal(parseLocalDateTime(localDateTimeValue(t)),t);assert.equal(parseLocalDateTime('2026-02-31T12:00'),null);
});
