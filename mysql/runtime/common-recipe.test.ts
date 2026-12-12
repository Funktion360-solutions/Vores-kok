import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProviderRecipe,normalizeHouseholdRecipe} from './common-recipe.ts';
import {FIXTURES} from './provider-fixtures.ts';
const demo=()=>structuredClone(FIXTURES[0]);
const external=()=>({...demo(),sourceUrl:'https://mambeno.dk/synthetic-test-only/',categories:[{id:1,name:'Test',icon:'cookie'},{id:2,name:'Demo',icon:''}]});
test('synthetic provider contract retains timing, category, sections and exact quantities',()=>{
 const r=normalizeProviderRecipe(demo(),'fixture');
 assert.equal(r.key,'fixture:1');assert.equal(r.access,'synthetic_only');
 assert.equal(r.ingredients[0].quantity,'400.0000');assert.equal(r.ingredients[1].section,'Sauce');
 assert.equal(r.timing.semantics,'kitchen_and_waiting');assert.equal(r.timing.total_minutes,25);
 assert.equal(r.categories[0].id,'1');assert.equal(r.steps[0].body,'Kog pastaen i 8–10 minutter.');
});
test('Mambeno-shaped synthetic data has separate identity and remains rights-blocked',()=>{
 const r=normalizeProviderRecipe(external(),'mambeno');
 assert.equal(r.key,'mambeno:1');assert.equal(r.access,'rights_required');assert.equal(r.categories.length,2);
 assert.equal(r.external_id,'1');assert.equal(r.difficulty,null);assert.equal(r.source_modified_at,'2026-12-01T00:00:00Z');
});
test('unknown zero timing is not displayed as instant cooking',()=>{
 const r=normalizeProviderRecipe({...external(),prepTimeMinutes:0,cookTimeMinutes:0,totalTimeMinutes:0,servings:0},'mambeno');
 assert.deepEqual(r.timing,{semantics:'kitchen_and_waiting',first_minutes:null,second_minutes:null,total_minutes:null});assert.equal(r.servings,null);
});
test('ambiguous quantity, unit and linked recipe are preserved for review, never rounded',()=>{
 const r=normalizeProviderRecipe({...external(),ingredients:[{name:'DEMO ingrediens',amount:'1/3',quantity:1/3,unit:'ukendt',group:'Dej',linkedRecipeId:9}]},'mambeno');
 assert.equal(r.ingredients[0].quantity,null);assert.equal(r.ingredients[0].original_amount,'1/3');
 assert.equal(r.ingredients[0].linked_recipe_key,'mambeno:9');assert.equal(r.ingredients[0].is_scalable,false);
 assert.deepEqual(r.warnings,['quantity_requires_review','unknown_unit','linked_recipe_not_resolved']);
});
test('malformed DTO, unsupported media and unsafe URLs fail closed',()=>{
 for(const bad of [{id:0},{totalTimeMinutes:99},{imageUrl:'https://example.invalid/x'},{sourceUrl:'https://mambeno.dk.example.invalid/x'},{sourceUrl:'https://user@mambeno.dk/x'},{categories:[]},{lastModified:'unknown'},{steps:[' ']}])
  assert.throws(()=>normalizeProviderRecipe({...external(),...bad},'mambeno'),/invalid_common_recipe/);
 assert.throws(()=>normalizeProviderRecipe(external(),'fixture'),/invalid_common_recipe/);
});
const local=()=>({id:'00000000-0000-4000-8000-000000000001',version:2,source_type:'legacy_import',source_name:'Mors Opskrifter',source_url:null,title:'DEMO lokal',description:null,notes:null,cuisine:null,difficulty:null,servings:4,yield_unit:'personer',prep_minutes:0,cook_minutes:15,total_minutes:15,category_id:null,category_name:null,tags:[{name:'Test'}],ingredients:[{name:'Mel',quantity:'1.2500',quantity_max:'2.0000',unit:'kg',unit_code:'kg',section:'Dej',original_text:'1,25–2 kg mel',preparation:null,is_optional:0,is_scalable:1}],steps:[{body:'Bland',section:'Dej',timer_seconds:60}]});
test('stored household recipe preserves provenance, range, explicit zero and timer',()=>{
 const r=normalizeHouseholdRecipe(local());
 assert.equal(r.key,'household:00000000-0000-4000-8000-000000000001');assert.equal(r.access,'stored_household');
 assert.equal(r.source_type,'legacy_import');assert.equal(r.version,2);assert.equal(r.ingredients[0].quantity_max,'2.0000');
 assert.equal(r.timing.first_minutes,0);assert.equal(r.steps[0].timer_seconds,60);assert.deepEqual(r.tags,['Test']);
});
test('scaled or invalid stored projections cannot become canonical records',()=>{
 assert.throws(()=>normalizeHouseholdRecipe({...local(),scaled_servings:8}),/invalid_common_recipe/);
 assert.throws(()=>normalizeHouseholdRecipe({...local(),ingredients:[{...local().ingredients[0],quantity_max:'1'}]}),/invalid_common_recipe/);
});
