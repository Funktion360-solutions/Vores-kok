import test from 'node:test';
import assert from 'node:assert/strict';
import {recipeShoppingFields,recipeAppendFields,recipeAppendItemId} from './shopping-service.ts';
const opts={version:1,servings:4,as_of:'2026-12-12',subtract_pantry:true,include_optional:false};
test('recipe shopping requires version, valid dates and explicit bounded portion selection',()=>{
 assert.equal(recipeShoppingFields(opts).servings,4);
 assert.equal(recipeShoppingFields({...opts,servings:null}).servings,null);
 for(const invalid of [{...opts,version:0},{...opts,servings:0},{...opts,servings:undefined},{...opts,as_of:'2026-02-31'},{...opts,subtract_pantry:'true'},{...opts,recipe_id:'forged'}])assert.throws(()=>recipeShoppingFields(invalid),{status:400});
});
test('new list requires an exact preview signature and validates caller supplied id',()=>{
 const create={...opts,id:'00000000-0000-4000-8000-000000000097',name:'Indkøb',expected_preview:'v1:'+'a'.repeat(64)};
 assert.equal(recipeShoppingFields(create,true).allow_unknown,false);
 assert.throws(()=>recipeShoppingFields({...create,expected_preview:undefined},true),{status:400});
 assert.throws(()=>recipeShoppingFields({...create,id:'bad'},true),{status:400});
 assert.throws(()=>recipeShoppingFields({...create,allow_unknown:'yes'},true),{status:400});
});

test('append request binds target and operation without accepting arbitrary rows',()=>{
 const list_id='00000000-0000-4000-8000-000000000097',operation_id='00000000-0000-4000-8000-000000000096';
 const input={...opts,list_id,operation_id,expected_preview:'v1:'+'a'.repeat(64)};
 assert.equal(recipeAppendFields(input).list_id,list_id);
 for(const bad of [{...input,list_id:'bad'},{...input,operation_id:null},{...input,expected_preview:undefined},{...input,items:[]}])assert.throws(()=>recipeAppendFields(bad),{status:400});
 const h='00000000-0000-4000-8000-000000000010',id=recipeAppendItemId(h,list_id,operation_id,0);
 assert.match(id,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
 assert.equal(id,recipeAppendItemId(h,list_id,operation_id,0));
 assert.notEqual(id,recipeAppendItemId(h,list_id,operation_id,1));
 assert.notEqual(id,recipeAppendItemId(h,operation_id,operation_id,0));
 assert.throws(()=>recipeAppendItemId(h,list_id,operation_id,500),{status:400});
});
