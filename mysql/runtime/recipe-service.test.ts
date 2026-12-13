import test from 'node:test';
import assert from 'node:assert/strict';
import {recipeFields,ingredientFields,stepFields,scaleQuantity} from './recipe-service.ts';
test('recipe header validation and computed minutes',()=>{
 assert.equal(recipeFields({title:' Pasta ',prep_minutes:10,cook_minutes:20}).total_minutes,30);
 assert.equal(recipeFields({title:' Pasta '}).title,'Pasta');
 for(const bad of [{title:''},{title:'x',servings:0},{title:'x',actor:'forged'},{title:'x',difficulty:'unknown'},{title:'x',prep_minutes:1.5}])assert.throws(()=>recipeFields(bad),{status:400});
 assert.throws(()=>recipeFields({title:'x'},true),{status:400});
});

test('structured recipe validation and exact portion previews',()=>{
 const i=ingredientFields({name:'  RØDE   LØG ',quantity:'1.2500',quantity_max:'2',unit_code:'stk',is_optional:true});
 assert.equal(i.name_normalized,'røde løg');assert.equal(i.quantity_max,'2.0000');
 assert.equal(scaleQuantity('1.2500',4,6,true),'1.8750');
 assert.equal(scaleQuantity('1.0000',3,2,true),'0.6667');
 assert.equal(scaleQuantity('1.0000',3,2,false),'1.0000');
 assert.equal(scaleQuantity(null,4,8,true),null);
 for(const q of ['0','1.00001','1e3','-1',3])assert.throws(()=>ingredientFields({name:'x',quantity:q}),{status:400});
 assert.throws(()=>ingredientFields({name:'x',quantity:'2',quantity_max:'1'}),{status:400});
 assert.throws(()=>stepFields({body:'x',timer_seconds:0}),{status:400});
 assert.equal(stepFields({body:'Kog pasta',timer_seconds:600}).timer_seconds,600);
 assert.equal(recipeFields({title:'x',ingredients:[]}).ingredients?.length,0);
 assert.equal(recipeFields({title:'x'}).ingredients,undefined);
});
