import test from 'node:test';
import assert from 'node:assert/strict';
import {accountFields,shortcutFields} from './account-service.ts';
test('local profile accepts only a bounded display name',()=>{
 assert.deepEqual(accountFields({display_name:'  Aksel  '}),{display_name:'Aksel'});
 for(const input of [{display_name:''},{display_name:'x'.repeat(81)},{display_name:'a\nb'},{display_name:'x',role:'owner'},{display_name:'x',email:'x@example.invalid'},{display_name:'x',user_id:'other'}])assert.throws(()=>accountFields(input),{status:400});
});

test('shortcut payload is ordered, bounded, and rejects forged or unknown fields',()=>{
 assert.deepEqual(shortcutFields({shortcuts:[],expected:['plan']}),{shortcuts:[],expected:['plan']});
 assert.deepEqual(shortcutFields({shortcuts:['books','plan'],expected:[]}).shortcuts,['books','plan']);
 for(const v of [{shortcuts:['plan','plan'],expected:[]},{shortcuts:['management'],expected:[]},{shortcuts:[],expected:[],actor:'other'},{shortcuts:[]},{shortcuts:['recipes','plan','shopping','pantry','books','workspace','events'],expected:[]},{shortcuts:[null],expected:[]},{shortcuts:[],expected:['bad']}])assert.throws(()=>shortcutFields(v),{status:400});
});
