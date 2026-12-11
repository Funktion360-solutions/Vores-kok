import test from 'node:test';
import assert from 'node:assert/strict';
import {manualOffer,compareOffers} from './offer-service.ts';
const base={store:'Test',name:'Mel',quantity:'500',unit:'g',price_ore:900,valid_from:'2026-12-10',valid_to:'2026-12-14',membership:false};
const offer={...manualOffer(base),document_id:'test',line_id:'test'};
const item={id:'i',name:' Mel ',quantity:'1.2',unit:'kg',unit_code:'kg',checked:false};
test('pack comparison uses exact integer arithmetic, expiry, member flag and known compatible units',()=>{
 const input=[offer,{...offer,line_id:'member',price_ore:700,membership:true},{...offer,line_id:'wrong',name:'Mandelmel',price_ore:100},{...offer,line_id:'volume',unit:'ml',price_ore:100}];
 const r=compareOffers([item,{...item,id:'unknown',quantity:null},{...item,id:'checked',checked:true}],input,'2026-12-11',false);
 assert.equal(r.matched_count,1);assert.equal(r.unmatched_count,1);assert.equal(r.estimated_total_ore,2700);assert.equal(r.rows[0].candidates[0].packs,3);assert.equal(r.rows[0].candidates.length,1);
 assert.equal(compareOffers([item],input,'2026-12-11',true).estimated_total_ore,2100);
 assert.equal(compareOffers([item],input,'2026-12-15',true).matched_count,0);
 assert.equal(compareOffers([{...item,unit:'l',unit_code:'kg'}],input,'2026-12-11',true).matched_count,0);
});
test('manual offers require bounded quantities, dates, prices and known units',()=>{
 for(const patch of [{quantity:'0'},{unit:'unknown'},{valid_to:'2026-02-31'},{price_ore:1.5},{membership:'yes'},{valid_to:'2027-01-30'}])assert.throws(()=>manualOffer({...base,...patch}),{status:400});
});
