import test from 'node:test';
import assert from 'node:assert/strict';
import {mealFields,weekFields} from './meal-plan-service.ts';
test('meal plan validates dates, portions, references and nonoverlapping Monday weeks',()=>{
 assert.equal(mealFields({plan_date:'2028-02-29',title:'Rester'}).slot,'dinner');
 for(const bad of [{plan_date:'2026-02-29',title:'x'},{plan_date:'2026-12-14'},{plan_date:'2026-12-14',title:'x',servings:0},{plan_date:'2026-12-14',title:'x',actor:'forged'}])assert.throws(()=>mealFields(bad),{status:400});
 assert.equal(weekFields({source_start:'2026-12-14',target_start:'2026-12-21'}).targetTo,'2026-12-27');
 assert.throws(()=>weekFields({source_start:'2026-12-14',target_start:'2026-12-14'}),{status:400});
 assert.throws(()=>weekFields({source_start:'2026-12-15',target_start:'2026-12-21'}),{status:400});
});
