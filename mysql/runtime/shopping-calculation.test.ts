import test from 'node:test';
import assert from 'node:assert/strict';
import {shoppingPreview,parseQuantity} from './shopping-calculation.ts';
test('shopping uses shared categories, upper ranges, compatible quantities and known stock only',()=>{
 const demand=[{name:'Kartofler',quantity:'500',unit:'g',unit_code:'g',servings:6,base_servings:4,is_scalable:true},{name:'Kartoffel',quantity:'0.5',unit:'kg',unit_code:'kg'},{name:'Kartoffel',quantity:'1',unit:'pose',unit_code:'pose'},{name:'Salt',quantity:null,unit:null,unit_code:null}];
 const stock=[{name:'Kartofler',quantity:'250',unit:'g',unit_code:'g'},{name:'Salt',quantity:null,unit:null,unit_code:null}];
 const result=shoppingPreview(demand,stock);
 assert.equal(result.items[0].quantity,'1.0000');assert.equal(result.items[0].unit_code,'kg');assert.equal(result.items[0].category,'produce');
 assert.equal(result.items[1].unit_code,'pose');assert.equal(result.items[2].quantity,null);
 assert.throws(()=>parseQuantity('0'),{status:400});
 assert.equal(shoppingPreview([{name:'Løg',quantity:'1',quantity_max:'2',unit:'stk',unit_code:'stk'}]).items[0].quantity,'2.0000');
});
