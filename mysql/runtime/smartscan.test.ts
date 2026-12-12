import test from 'node:test';
import assert from 'node:assert/strict';
import {ore,parseReceipt} from './ui/receipt-parser.js';
import {documentFields,receiptFingerprint} from './commerce-service.ts';
test('conservative receipt parsing retains unknown lines and does not infer quantity',()=>{
 const p=parseReceipt('Testbutik\n11.12.2026\nMel 12,95\nPant 1,00\nRabat -2,00\nMoms 2,50\nI alt 11,95');
 assert.equal(p.store,'Testbutik');assert.equal(p.date,'2026-12-11');assert.equal(p.total_ore,1195);assert.deepEqual(p.lines.map(x=>[x.kind,x.price_ore,x.quantity]),[['product',1295,null],['deposit',100,null],['discount',-200,null]]);assert.deepEqual(p.unparsed,['Moms 2,50']);assert.equal(ore('-1,25'),-125);assert.throws(()=>ore(''));
});
test('receipt duplicate fingerprint ignores IDs, quantity and stock destinations',()=>{
 const id='00000000-0000-4000-8000-000000000101',l={id,name:'Mel',price_ore:1295,kind:'product'};
 const d=documentFields({id,kind:'receipt',payload:{store:'Test',date:'2026-12-11',currency:'DKK',total_ore:1295,lines:[l]}});
 const e=documentFields({id,kind:'receipt',payload:{...d.payload,lines:[{...l,id:'00000000-0000-4000-8000-000000000102',quantity:1,unit:'kg'}]}});
 assert.equal(receiptFingerprint(d.payload),receiptFingerprint(e.payload));
});
