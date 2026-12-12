import test from 'node:test';
import assert from 'node:assert/strict';
import {eventFields} from './event-service.ts';
import {moneyOre} from './ui/event-editor.js';
test('event validates dates, bounded menu, role-neutral request and exact kroner',()=>{
 const input={title:'Jul',event_date:'2026-12-24',serving_time:'18:00',guest_count:7,menu:[{title:'And',minutes:120,offset:0}],tasks:[{title:'Køb ind',done:false}]};
 assert.equal(eventFields(input).plan.menu[0].minutes,120);
 assert.equal(moneyOre('140,50'),14050);assert.equal(moneyOre(''),null);assert.throws(()=>moneyOre('1.001'));
 for(const patch of [{event_date:'2026-02-31'},{serving_time:'25:00'},{guest_count:0},{menu:Array(9).fill({title:'x'})},{household_id:'x'},{tasks:[{title:'x',done:'yes'}]}])assert.throws(()=>eventFields({...input,...patch}),{status:400});
});
