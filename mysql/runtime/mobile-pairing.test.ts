import test from 'node:test';
import assert from 'node:assert/strict';
import {mobilePairing} from './mobile-pairing.ts';
test('pairing is single use, expires, and follows parent session revocation',async()=>{
 let time=10000,active=true;const parent='P'.repeat(43),pair=mobilePairing(async p=>active&&p===parent?'actor':null,()=>time);
 const a=pair.issue(parent,'actor');const s=await pair.exchange(a.code);
 await assert.rejects(pair.exchange(a.code),{status:401});
 assert.equal(await pair.resolve(s.token),'actor');
 const b=pair.issue(parent,'actor');time+=120000;await assert.rejects(pair.exchange(b.code),{status:401});
 active=false;await assert.rejects(pair.resolve(s.token),{status:401});
 active=true;const c=pair.issue(parent,'actor'),t=await pair.exchange(c.code);
 time+=900000;await assert.rejects(pair.resolve(t.token),{status:401});
 const d=pair.issue(parent,'actor'),u=await pair.exchange(d.code);
 pair.revokeParent(parent);await assert.rejects(pair.resolve(u.token),{status:401});
});
