import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,publishedRecipe} from './akselsmad-bridge.ts';
const id='00000000-0000-4000-8000-000000000091';
const r={id,slug:'citronpasta',revision:1,title:'Citronpasta',description:'En test',category:'Pasta',cuisine:'Italiensk',servings:4,yield_unit:'portioner',prep_minutes:10,cook_minutes:15,difficulty:'easy',tags:[],ingredients:[{name:'Pasta',quantity:1.5,unit:'dl',preparation:null}],steps:[{body:'Kog pasta',timer_seconds:600}],private_note:'never copied'};
test('public bridge projects only approved fields and rejects unsafe paths or unsupported quantities',()=>{
 const x=publishedRecipe({format:'akselsmad-recipe-v1',recipe:r},id);
 assert.equal(x.summary.url,'https://akselsmad.dk/opskrifter/citronpasta');assert.equal(x.preview.ingredients[0].quantity,'1.5000');assert.ok(!JSON.stringify(x).includes('never copied'));
 assert.throws(()=>publishedRecipe({format:'akselsmad-recipe-v1',recipe:{...r,slug:'//evil.test'}},id));
 assert.throws(()=>publishedRecipe({format:'akselsmad-recipe-v1',recipe:{...r,ingredients:[{name:'Pasta',quantity:0.123456,unit:'g'}]}},id));
 assert.deepEqual(catalog({format:'akselsmad-catalog-v1',recipes:[],articles:[{kind:'blog',slug:'madglaede',title:'Madglæde',excerpt:'Test',category:'Mad'}]}).articles[0].url,'https://akselsmad.dk/blog/madglaede');
});
