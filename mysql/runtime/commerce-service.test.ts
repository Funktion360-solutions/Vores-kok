import test from 'node:test';
import assert from 'node:assert/strict';
import {documentFields,priceSignature} from './commerce-service.ts';
const line={id:'00000000-0000-4000-8000-000000000102',name:'Mel',kind:'product',quantity:1.25,price_ore:2495};
const doc={id:'00000000-0000-4000-8000-000000000101',kind:'receipt',payload:{currency:'DKK',lines:[line],total_ore:2495,date:'2026-12-11'}};
test('approved commerce payload validates currency, integer money, distinct lines and decimal quantities',()=>{
 assert.equal(documentFields(doc).payload.lines[0].quantity,1.25);
 for(const p of [{currency:'EUR'},{total_ore:1.2},{lines:[line,line]},{lines:[{...line,quantity:1.12345}]},{date:'2026-02-31'}])assert.throws(()=>documentFields({...doc,payload:{...doc.payload,...p}}),{status:400});
 assert.throws(()=>documentFields({...doc,kind:'flyer',payload:{...doc.payload,lines:[{...line,pantry_location_id:line.id}]}}),{status:400});
 const r={name:'Mel',quantity:'1.0000',unit:'kg',unit_code:'kg'};
 assert.notEqual(priceSignature(r),priceSignature({...r,quantity:'2.0000'}));
});
