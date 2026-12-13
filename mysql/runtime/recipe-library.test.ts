import test from 'node:test';
import assert from 'node:assert/strict';
import {libraryFilters,libraryQuery,searchLibrary} from './recipe-library.ts';
import type {Pool} from 'mysql2/promise';
const a='00000000-0000-4000-8000-000000000001',h='00000000-0000-4000-8000-000000000010';
test('validates filters, pagination and rejects unknown providers or injected keys',()=>{
 const f=libraryFilters(new URLSearchParams('q=tomat&ingredient=mel&source=legacy&favorite=1&max_minutes=40&sort=time&page=2'));
 assert.equal(f.page,2);assert.equal(f.favorite,true);
 const q=libraryQuery(a,h,f);assert.deepEqual(q.args,[a,a,h,'tomat','tomat','mel','legacy',40,25,24]);assert.match(q.sql,/m.user_id=\?/);assert.match(q.sql,/i.household_id=r.household_id/);assert.match(q.sql,/f.user_id=\?/);
 for(const s of ['source=mambeno','q=x&q=y','actor=abc','sort=bad','page=0','page=1001','max_minutes=-1','favorite=true','category=x'])assert.throws(()=>libraryFilters(new URLSearchParams(s)),{status:400});
 const attack="' OR 1=1 --";const p=new URLSearchParams({q:attack});const bound=libraryQuery(a,h,libraryFilters(p));assert.ok(!bound.sql.includes(attack));assert.ok(bound.args.includes(attack));
});
test('nonmember denied before recipe data and results projected to safe page',async()=>{
 let calls=0;const denied={execute:async()=>{calls++;return [[]];}} as unknown as Pool;
 await assert.rejects(searchLibrary(denied,a,h,new URLSearchParams()),{status:404});assert.equal(calls,1);
 const db={execute:async(sql:string)=>sql.startsWith('SELECT role')?[[{role:'viewer'}]]:sql.startsWith('SELECT c.id')?[[{id:h,name:'Test'}]]:[Array.from({length:25},()=>({id:a,title:'Test',source:'manual',favorite:1,secret:'never'}))]} as unknown as Pool;
 const r=await searchLibrary(db,a,h,new URLSearchParams());assert.equal(r.items.length,24);assert.equal(r.has_more,true);assert.equal(r.items[0].favorite,true);assert.ok(!JSON.stringify(r).includes('secret'));
});
