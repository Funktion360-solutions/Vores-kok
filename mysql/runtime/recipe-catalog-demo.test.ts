import test from 'node:test';
import assert from 'node:assert/strict';
import type {Pool} from 'mysql2/promise';
import {catalogFilters,demoCatalog,demoDetail,createDemoCatalog,createDemoShopping} from './recipe-catalog-demo.ts';
const p=(s='')=>new URLSearchParams(s);
const a='00000000-0000-4000-8000-000000000001',h='00000000-0000-4000-8000-000000000002';
test('catalog is synthetic and provides bounded deterministic pages',()=>{
 const first=demoCatalog(p('page_size=1')),second=demoCatalog(p('page_size=1&page=2'));
 assert.equal(first.synthetic,true);assert.equal(first.live_integration_enabled,false);assert.equal(first.total,2);
 assert.equal(first.has_more,true);assert.equal(second.has_more,false);assert.notEqual(first.items[0].key,second.items[0].key);
 assert.equal(demoCatalog(p('page=3')).items.length,0);
});
test('filters search title, category, ingredient and maximum time; sort by time',()=>{
 assert.equal(demoCatalog(p('q=CITRON')).items[0].key,'fixture:1');
 assert.equal(demoCatalog(p('ingredient=tomater')).items[0].key,'fixture:2');
 assert.equal(demoCatalog(p('max_minutes=10&sort=time')).total,1);
 assert.equal(demoCatalog(p('sort=time')).items[0].key,'fixture:2');
 assert.equal(demoCatalog(p('category=1')).total,2);assert.equal(demoCatalog(p('category=9')).total,0);
});
test('rejects unknown, repeated and out-of-range filters',()=>{
 for(const s of ['actor=forged','q=a&q=b','page=0','page_size=25','max_minutes=-1','sort=bad','category=abc','q=%00'])assert.throws(()=>catalogFilters(p(s)),{status:400});
});
test('detail is canonical fixture only, cannot address live catalog',()=>{
 const r=demoDetail('fixture:1');assert.equal(r.recipe.ingredients[0].quantity,'400.0000');assert.equal(r.recipe.access,'synthetic_only');
 assert.throws(()=>demoDetail('mambeno:1'),{status:400});assert.throws(()=>demoDetail('fixture:999'),{status:404});
});
test('membership and owner check are server side; no writes or upstream calls',async()=>{
 let role:string|null='owner',calls=0;
 const db={async execute(sql:string,values:unknown[]){calls++;assert.match(sql,/^SELECT role FROM household_members/);assert.deepEqual(values,[a,h]);return [role?[{role}]:[]];}} as unknown as Pool;
 const run=createDemoCatalog(db);
 assert.equal((await run(a,h,p())).synthetic,true);
 for(const r of ['admin','member','viewer']){role=r;await assert.rejects(run(a,h,p()),{status:403});}
 role=null;await assert.rejects(run(a,h,p()),{status:404});
 await assert.rejects(run('forged',h,p()),{status:400});assert.equal(calls,5);
 role='owner';await assert.rejects(run(a,h,p('q=x'),'fixture:1'),{status:400});
});


test('owner-only detail portion preview does not mutate base recipe or allow live source',async()=>{
 let role='owner';const db={async execute(){return [[{role}]];}} as unknown as Pool;const run=createDemoCatalog(db);
 const result=await run(a,h,p('servings=6'),'fixture:1') as ReturnType<typeof demoDetail>&{portion_preview:{items:{quantity:string}[],target_servings:number}};
 assert.equal(result.recipe.ingredients[0].quantity,'400.0000');assert.equal(result.portion_preview.items[0].quantity,'600.0000');assert.equal(result.portion_preview.target_servings,6);assert.equal(result.live_integration_enabled,false);
 await assert.rejects(run(a,h,p('servings=6&servings=4'),'fixture:1'),{status:400});await assert.rejects(run(a,h,p('servings=6'),'mambeno:1'),{status:400});role='member';await assert.rejects(run(a,h,p('servings=6'),'fixture:1'),{status:403});
});


test('catalog cooking preview remains owner-scoped and preserves source identity on portion changes',async()=>{
 let role='owner';const db={async execute(){return [[{role}]];}} as unknown as Pool;const run=createDemoCatalog(db);
 const first=await run(a,h,p(),'fixture:1') as {cooking_preview:{id:string,version:string,ingredients:{id:string,quantity:string}[],servings:number,synthetic:boolean}};
 const scaled=await run(a,h,p('servings=6'),'fixture:1') as typeof first;
 assert.equal(first.cooking_preview.synthetic,true);assert.equal(first.cooking_preview.id,'fixture:1');assert.equal(scaled.cooking_preview.version,first.cooking_preview.version);assert.equal(scaled.cooking_preview.ingredients[0].id,first.cooking_preview.ingredients[0].id);assert.equal(scaled.cooking_preview.ingredients[0].quantity,'600.0000');assert.equal(scaled.cooking_preview.servings,6);role='viewer';await assert.rejects(run(a,h,p(),'fixture:1'),{status:403});
});


test('expanded catalog search and facet counts remain synthetic and owner scoped',async()=>{
 let role='owner';const db={async execute(){return [[{role}]];}} as unknown as Pool;const run=createDemoCatalog(db);
 const result=demoCatalog(p('q=citron+syntetisk&ingredient=pasta+citron'));
 assert.equal(result.total,1);assert.equal(result.total_available,2);assert.equal(result.categories[0].count,1);assert.equal(result.items[0].key,'fixture:1');
 assert.equal(demoCatalog(p('max_minutes=1')).categories[0].count,0);
 assert.equal((await run(a,h,p('ingredient=tomater'))).synthetic,true);role='viewer';await assert.rejects(run(a,h,p('ingredient=tomater')),{status:403});
});

test('synthetic shopping service uses real calculation and fresh owner-scoped fixture snapshots',async()=>{
 let role='owner';const db={async execute(sql:string,values:unknown[]){assert.match(sql,/^SELECT role FROM household_members/);assert.deepEqual(values,[a,h]);return [[{role}]];}} as unknown as Pool;
 const run=createDemoShopping(db),detail=await createDemoCatalog(db)(a,h,p(),'fixture:1') as {cooking_preview:{version:string}};
 const first={key:'fixture:1',version:detail.cooking_preview.version,date:'2026-12-14',slot:'dinner',servings:6};
 const input={meals:[first,{...first,date:'2026-12-15',servings:4}],include_optional:false};
 const result=await run(a,h,input);
 assert.equal(result.synthetic,true);assert.equal(result.complete,true);assert.equal(result.meal_count,2);assert.equal(result.items.find(i=>i.name==='Pasta')?.quantity,'1.0000');assert.equal(result.items.find(i=>i.name==='Pasta')?.unit_code,'kg');assert.equal(result.items.find(i=>i.name==='Citron')?.quantity,'2.5000');
 const stale=await run(a,h,{...input,meals:[{...first,version:'f'.repeat(64)}]});assert.equal(stale.complete,false);assert.equal(stale.items.length,0);assert.equal(stale.unavailable_meals[0].reason,'changed');
 await assert.rejects(run(a,h,{...input,meals:[{...first,key:'mambeno:1'}]}),{status:400});role='viewer';await assert.rejects(run(a,h,input),{status:403});
});
