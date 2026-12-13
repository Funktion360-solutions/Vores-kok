import test from 'node:test';
import assert from 'node:assert/strict';
import {remainingQuantity,itemFields,locationFields} from './pantry-service.ts';
test('pantry quantity arithmetic and date validation',()=>{
 assert.equal(remainingQuantity('0.3000','0.1'),'0.2000');
 assert.equal(remainingQuantity('1.0000','1'),null);
 assert.throws(()=>remainingQuantity('1','2'),{status:409});
 assert.throws(()=>remainingQuantity(null,'1'),{status:409});
 assert.throws(()=>remainingQuantity('1','0'),{status:400});
 assert.equal(locationFields({name:' Fryser '}).name,'Fryser');
 assert.throws(()=>itemFields({name:'x',location_id:'00000000-0000-4000-8000-000000000085',best_before:'2026-02-31'}),{status:400});
});
