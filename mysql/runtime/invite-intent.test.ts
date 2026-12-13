import test from 'node:test';
import assert from 'node:assert/strict';
import {inviteIntent,inviteTransactions} from './invite-intent.ts';
test('invite intent stores only digest and validated name; transaction single-use and expiry',()=>{
 const token='I'.repeat(43),intent=inviteIntent({token,display_name:' Test '});
 assert.equal(intent.display_name,'Test');assert.match(intent.digest,/^[a-f0-9]{64}$/);assert.ok(!JSON.stringify(intent).includes(token));
 assert.throws(()=>inviteIntent({token,display_name:'Test',role:'owner'}),{status:400});
 let time=0;const store=inviteTransactions(()=>time);
 store.put('a',intent);assert.deepEqual(store.take('a'),{expired:false,intent});assert.equal(store.take('a'),null);
 store.put('b',intent);time=300000;assert.deepEqual(store.take('b'),{expired:true});
});
