import test from 'node:test';
import assert from 'node:assert/strict';
import {accountFields} from './account-service.ts';
test('local profile accepts only a bounded display name',()=>{
 assert.deepEqual(accountFields({display_name:'  Aksel  '}),{display_name:'Aksel'});
 for(const input of [{display_name:''},{display_name:'x'.repeat(81)},{display_name:'a\nb'},{display_name:'x',role:'owner'},{display_name:'x',email:'x@example.invalid'},{display_name:'x',user_id:'other'}])assert.throws(()=>accountFields(input),{status:400});
});
