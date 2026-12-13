import test from 'node:test';
import assert from 'node:assert/strict';
import {personalWeekSummary,personalWeekStart,personalRecipeFacts,personalPortionInput,personalCatalogQuery,personalCatalogPage,personalCatalogDetail,personalCatalogCategories,personalSourceUrl,personalCatalogError,addPersonalMeal,editPersonalMeal,removePersonalMeal,personalWeek,personalPortions,unifiedLibraryQueries,unifiedLibraryActiveFilters,personalCookingPreview,personalShoppingPreview,emptyPersonalCollections,createPersonalBook,renamePersonalBook,removePersonalBook,togglePersonalFavorite,addPersonalBookRecipe,removePersonalReference,personalCollectionPage,rankPersonalRecommendations,personalRecommendationReferences,personalRecommendationModes} from './ui/personal-catalog-state.js';
const recipe={key:'mambeno:1',title:'Syntetisk test',access:'rights_required',timing:{semantics:'kitchen_and_waiting'},source_url:'https://mambeno.dk/synthetic-test-only/'};
const page={format:'vk-companion-catalog-page-v1',source:'mambeno',page:1,page_size:12,total_count:1,total_pages:1,items:[recipe]};
test('personal catalog query omits blank filters and allows only the intended selectors',()=>{
 assert.equal(personalCatalogQuery().toString(),'page=1&page_size=12&sort=title');
 const q=personalCatalogQuery({q:' citron ',ingredient:'pasta',category:'1',max_minutes:'30',sort:'time',page:2,actor:'forged',credential:'forged'});
 assert.equal(q.get('q'),'citron');assert.equal(q.get('category'),'1');assert.equal(q.has('actor'),false);assert.equal(q.has('credential'),false);
 for(const x of [{page:0},{sort:'bad'},{category:'0'},{max_minutes:'x'},{q:'a\n'}])assert.throws(()=>personalCatalogQuery(x),/invalid_personal_catalog/);
});
test('page checks source, pagination, recipe identities and empty results without demo fallback',()=>{
 assert.equal(personalCatalogPage(page,1).total,1);
 assert.equal(personalCatalogPage({...page,total_count:0,total_pages:0,items:[]},1).hasMore,false);
 for(const x of [{...page,source:'fixture'},{...page,total_pages:2},{...page,items:[{...recipe,key:'fixture:1'}]},{...page,items:[{...recipe,access:'synthetic_only'}]},{...page,total_count:2,items:[recipe,recipe]}])assert.throws(()=>personalCatalogPage(x,1),/invalid_personal_catalog/);
});
test('detail identity and links are checked; no external arbitrary URL or synthetic record',()=>{
 const detail={...recipe,format:'vk-common-recipe-v1',source:'mambeno',ingredients:[],steps:[],categories:[]};
 assert.equal(personalCatalogDetail(detail,'mambeno:1').title,recipe.title);
 assert.throws(()=>personalCatalogDetail(detail,'mambeno:2'),/invalid_personal_catalog/);
 for(const v of ['javascript:alert(1)','https://mambeno.dk.example.invalid','https://user@mambeno.dk','http://mambeno.dk'])assert.equal(personalSourceUrl(v),null);
 assert.equal(personalSourceUrl(recipe.source_url),recipe.source_url);
});
test('category counts and parent identifiers validated; unavailable state is distinct from empty catalog',()=>{
 assert.deepEqual(personalCatalogCategories([{id:1,name:'Test',recipe_count:2,parent_id:null},{id:2,name:'Underkategori',recipe_count:1,parent_id:1}]),[{id:'1',label:'Test (2)',parent:null},{id:'2',label:'Underkategori (1)',parent:'1'}]);
 assert.throws(()=>personalCatalogCategories([{id:1,name:'Test',recipe_count:-1,parent_id:null}]),/invalid_personal_catalog/);
 assert.match(personalCatalogError(403),/ikke aktiveret/);assert.match(personalCatalogError(503),/utilgængeligt/);
});

const detail={...recipe,format:'vk-common-recipe-v1',source:'mambeno',source_modified_at:'2026-01-01T12:00:00.000Z',servings:2,categories:[],steps:[],ingredients:[{name:'Fixture',position:0,quantity:'100.0000',quantity_max:null,unit:'g',unit_code:'g',linked_recipe_key:null,is_scalable:true},{name:'Manual',position:1,quantity:null,quantity_max:null,unit:null,unit_code:null,linked_recipe_key:null,is_scalable:false},{name:'Linked',position:2,quantity:'1.0000',quantity_max:null,unit:'g',unit_code:'g',linked_recipe_key:'mambeno:2',is_scalable:false}]};
test('personal plan keeps only references and portions; refuses duplicate and invalid sources',()=>{
 const rows=addPersonalMeal([],detail,'2026-12-14','dinner',4);
 assert.deepEqual(rows,[{id:'2026-12-14|dinner|mambeno:1',date:'2026-12-14',slot:'dinner',key:'mambeno:1',revision:detail.source_modified_at,servings:4}]);
 assert.throws(()=>addPersonalMeal(rows,detail,'2026-12-14','dinner',4),/duplicate/);
 for(const args of [[detail,'2026-02-30','dinner',4],[detail,'2026-12-14','bad',4],[detail,'2026-12-14','dinner',0],[{...detail,source:'fixture'},'2026-12-14','dinner',4],[{...detail,servings:null},'2026-12-14','dinner',4]])assert.throws(()=>addPersonalMeal([],...args));
 assert.deepEqual(removePersonalMeal(rows,rows[0].id),[]);
});
test('weekly plan requires a fresh detail and hides title on unavailable or changed revision',()=>{
 const rows=addPersonalMeal([],detail,'2026-12-14','dinner',4),week=map=>personalWeek(rows,'2026-12-14','2026-12-20',map);
 assert.equal(week(new Map([[detail.key,detail]]))[0].title,detail.title);
 assert.equal(week(new Map())[0].title,null);
 const changed=week(new Map([[detail.key,{...detail,source_modified_at:'2026-01-02T12:00:00Z'}]]))[0];
 assert.equal(changed.status,'changed');assert.equal(changed.title,null);
 assert.throws(()=>personalWeek(rows,'2026-12-15','2026-12-21',new Map()));
});
test('portion preview scales from original quantities and preserves manual and linked items',()=>{
 const p=personalPortions(detail,4);
 assert.equal(p[0].quantity,'200.0000');assert.equal(p[0].status,'scaled');
 assert.equal(p[1].status,'manual_review');assert.equal(p[2].status,'manual_review');
 assert.equal(detail.ingredients[0].quantity,'100.0000');
 assert.equal(personalPortions(detail,1)[0].quantity,'50.0000');
 assert.throws(()=>personalPortions({...detail,servings:null},4));
 assert.throws(()=>personalPortions(detail,1001));
});
test('portion preview retains fixed amounts and ranges; does not invent underflow',()=>{
 const row={...detail.ingredients[0],quantity:'0.0001',quantity_max:'0.0002'};
 const d={...detail,servings:1000,ingredients:[row,{...row,quantity:'2.0000',quantity_max:'3.0000',is_scalable:false}]};
 const p=personalPortions(d,1);
 assert.equal(p[0].status,'manual_review');assert.equal(p[1].quantity,'2.0000');assert.equal(p[1].status,'fixed');
});

test('unified library routes common search with independent pagination and source specific parameters',()=>{
 const q=unifiedLibraryQueries({tab:'all',q:' pasta ',ingredient:'tomat',max_minutes:'30',sort:'time'},{saved:2,mambeno:3});
 assert.equal(q.saved.get('q'),'pasta');assert.equal(q.mambeno.get('q'),'pasta');
 assert.equal(q.saved.get('page'),'2');assert.equal(q.mambeno.get('page'),'3');
 assert.equal(q.saved.get('favorite'),'0');assert.equal(q.mambeno.has('favorite'),false);
 assert.equal(q.mambeno.has('source'),false);assert.equal(q.mambeno.get('max_minutes'),'30');
});
test('unified source filters never send household categories or favorites to Mambeno',()=>{
 const h='00000000-0000-4000-8000-000000000001';
 const s=unifiedLibraryQueries({category:'saved:'+h});assert.equal(s.saved.get('category'),h);assert.equal(s.mambeno,null);
 const m=unifiedLibraryQueries({category:'mambeno:42'});assert.equal(m.saved,null);assert.equal(m.mambeno.get('category'),'42');
 assert.equal(unifiedLibraryQueries({favorite:true}).mambeno,null);
 assert.equal(unifiedLibraryQueries({source:'manual'}).mambeno,null);
 assert.equal(unifiedLibraryQueries({tab:'saved'}).mambeno,null);
 assert.equal(unifiedLibraryQueries({tab:'mambeno'}).saved,null);
 for(const x of [{tab:'bad'},{category:'42'},{category:'mambeno:0'},{category:'saved:bad'},{sort:'bad'}])assert.throws(()=>unifiedLibraryQueries(x));
});

test('personal cooking adapts fresh details with stable step and ingredient IDs, portion scaling and source revision',()=>{
 const r={...detail,steps:[{body:'Fixture step',section:null,timer_seconds:60}]};
 const a=personalCookingPreview(r,4),b=personalCookingPreview(r,1);
 assert.equal(a.id,r.key);assert.equal(a.version,r.source_modified_at);
 assert.equal(a.ingredients[0].quantity,'200.0000');assert.equal(b.ingredients[0].quantity,'50.0000');
 assert.equal(a.ingredients[0].id,b.ingredients[0].id);
 assert.equal(a.ingredients[1].manual_review,true);assert.equal(a.ingredients[1].quantity,null);
 assert.equal(a.steps[0].timer_seconds,60);assert.equal(a.timing.semantics,'kitchen_and_waiting');
 assert.throws(()=>personalCookingPreview(r,4,'2026-01-02T00:00:00Z'),/personal_recipe_changed/);
 assert.throws(()=>personalCookingPreview({...r,source:'fixture'}));
 assert.equal(personalCookingPreview({...r,servings:null}).servings,null);
});
test('private shopping groups metric units and scales each meal once, leaving uncertain ingredients separate',()=>{
 const r={...detail,ingredients:[...detail.ingredients,{...detail.ingredients[0],name:'Fixture',unit:'kg',unit_code:'kg',quantity:'0.2000',quantity_max:'0.3000'}]};
 const a=addPersonalMeal([],r,'2026-12-14','dinner',4),b=addPersonalMeal(a,r,'2026-12-15','lunch',2);
 const report=personalShoppingPreview(b,'2026-12-14','2026-12-20',new Map([[r.key,r]]));
 assert.equal(report.items.length,1);assert.equal(report.items[0].quantity,'1200.0000');assert.equal(report.items[0].unit,'g');
 assert.equal(report.items[0].meal_count,2);assert.equal(report.items[0].upper_bound,true);assert.equal(report.manual.length,4);assert.equal(report.complete,false);
 assert.equal(r.ingredients[0].quantity,'100.0000');
});
test('private shopping never includes changed or absent recipes and handles optional and pack quantities conservatively',()=>{
 const r={...detail,ingredients:[{...detail.ingredients[0],is_optional:true},{...detail.ingredients[0],name:'Package',unit:'pakke',unit_code:'pakke'}]};
 const rows=addPersonalMeal([],r,'2026-12-14','dinner',2);
 const preview=(d,optional=false)=>personalShoppingPreview(rows,'2026-12-14','2026-12-20',d,optional);
 assert.equal(preview(new Map()).unavailable[0].reason,'unavailable');
 const changed=preview(new Map([[r.key,{...r,source_modified_at:'2026-01-02T00:00:00Z'}]]));assert.equal(changed.items.length,0);assert.equal(changed.unavailable[0].reason,'changed');
 const valid=preview(new Map([[r.key,r]]));assert.equal(valid.items.length,0);assert.equal(valid.optional_skipped,1);assert.equal(valid.manual.length,1);
 assert.equal(preview(new Map([[r.key,r]]),true).items.length,1);
});

test('personal collections keep only references; creation, favorite toggle, idempotent book add and removal',()=>{
 const id='00000000-0000-4000-8000-000000000001',original=emptyPersonalCollections();
 const a=createPersonalBook(original,id,' Testbog '),b=togglePersonalFavorite(a,detail),c=addPersonalBookRecipe(b,id,detail);
 assert.deepEqual(c,{favorites:[detail.key],books:[{id,name:'Testbog',keys:[detail.key]}]});
 assert.deepEqual(original,emptyPersonalCollections());assert.equal(addPersonalBookRecipe(c,id,detail),c);
 assert.deepEqual(togglePersonalFavorite(c,detail).favorites,[]);
 assert.deepEqual(removePersonalReference(c,id,detail.key).books[0].keys,[]);
 assert.deepEqual(removePersonalBook(c,id).books,[]);
 assert.throws(()=>createPersonalBook(c,'00000000-0000-4000-8000-000000000002','testbog'));
 assert.throws(()=>togglePersonalFavorite(c,{...detail,source:'fixture'}));
});
test('collection projections never expose unavailable title; page only rehydrates supplied fresh details',()=>{
 const result=personalCollectionPage([detail.key,'mambeno:2'],1,new Map([[detail.key,detail]]));
 assert.equal(result.items[0].title,detail.title);assert.equal(result.items[1].title,null);assert.equal(result.items[1].status,'unavailable');
 assert.throws(()=>personalCollectionPage([detail.key,detail.key],1,new Map()));
 assert.throws(()=>personalCollectionPage([detail.key],2,new Map()));
});
test('local recommendations favor matching portions and favorites, exclude planned recipes and unknown or excessive time',()=>{
 const candidates=[
  {...recipe,key:'mambeno:1',servings:4,timing:{semantics:'kitchen_and_waiting',total_minutes:20}},
  {...recipe,key:'mambeno:2',servings:2,timing:{semantics:'kitchen_and_waiting',total_minutes:25}},
  {...recipe,key:'mambeno:3',servings:4,timing:{semantics:'kitchen_and_waiting',total_minutes:80}},
  {...recipe,key:'mambeno:4',servings:4,timing:{semantics:'kitchen_and_waiting',total_minutes:null}}
 ];
 const report=rankPersonalRecommendations(candidates,{maxMinutes:30,servings:4,favoriteKeys:['mambeno:2']});
 assert.deepEqual(report.map(r=>r.key),['mambeno:2','mambeno:1']);
 assert.deepEqual(rankPersonalRecommendations(candidates,{maxMinutes:30,excludeKeys:['mambeno:1']}).map(r=>r.key),['mambeno:2']);
 assert.throws(()=>rankPersonalRecommendations(Array(37).fill(candidates[0])));
 assert.throws(()=>rankPersonalRecommendations([{...candidates[0],key:'fixture:1'}]));
});

test('rename personal cookbook preserves identity, references and favorites without mutating input',()=>{
 const id='00000000-0000-4000-8000-000000000001';
 const original=addPersonalBookRecipe(togglePersonalFavorite(createPersonalBook(emptyPersonalCollections(),id,'Pasta'),detail),id,detail);
 const renamed=renamePersonalBook(original,id,' Italiensk ');
 assert.deepEqual(renamed,{favorites:[detail.key],books:[{id,name:'Italiensk',keys:[detail.key]}]});
 assert.equal(original.books[0].name,'Pasta');
 assert.equal(renamePersonalBook(renamed,id,'Italiensk'),renamed);
});
test('rename rejects duplicate names, absent books and invalid names',()=>{
 const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
 const state=createPersonalBook(createPersonalBook(emptyPersonalCollections(),id,'Pasta'),other,'Salater');
 for(const name of ['salater',' ', 'x'.repeat(81),'a\nb'])assert.throws(()=>renamePersonalBook(state,id,name));
 assert.throws(()=>renamePersonalBook(state,'00000000-0000-4000-8000-000000000003','Ny'));
 assert.equal(renamePersonalBook(state,id,'PASTA').books[0].name,'PASTA');
});

test('personal meal editing moves dates and slots, changes servings, and copies only references',()=>{
 const rows=addPersonalMeal([],detail,'2026-12-14','dinner',4);
 const moved=editPersonalMeal(rows,rows[0].id,detail,'2026-12-15','lunch',2);
 assert.deepEqual(moved,addPersonalMeal([],detail,'2026-12-15','lunch',2));
 assert.equal(rows[0].servings,4);
 const copied=editPersonalMeal(moved,moved[0].id,detail,'2026-12-16','dinner',6,true);
 assert.equal(copied.length,2);
 assert.deepEqual(copied[0],moved[0]);
 assert.equal(copied[1].servings,6);
 assert.equal(personalShoppingPreview(copied,'2026-12-14','2026-12-20',new Map([[detail.key,detail]])).items[0].quantity,'400.0000');
});
test('meal edits reject duplicate targets, stale source revisions and invalid quantities',()=>{
 const a=addPersonalMeal([],detail,'2026-12-14','dinner',4);
 const rows=addPersonalMeal(a,detail,'2026-12-15','lunch',2);
 assert.throws(()=>editPersonalMeal(rows,rows[0].id,detail,'2026-12-15','lunch',4),/duplicate/);
 assert.throws(()=>editPersonalMeal(rows,rows[0].id,detail,'2026-12-14','dinner',4,true),/duplicate/);
 assert.throws(()=>editPersonalMeal(rows,rows[0].id,{...detail,source_modified_at:'2026-01-02T12:00:00Z'},'2026-12-14','dinner',2),/personal_recipe_changed/);
 assert.throws(()=>editPersonalMeal(rows,rows[0].id,detail,'2026-02-30','dinner',2));
 assert.throws(()=>editPersonalMeal(rows,rows[0].id,detail,'2026-12-14','dinner',0));
 assert.throws(()=>editPersonalMeal(rows,'absent',detail,'2026-12-14','dinner',2));
});

test('unified library active filters expose individually removable selectors',()=>{
 const input={q:' pasta ',ingredient:'tomat',max_minutes:'30',category:'mambeno:2'};
 const rows=unifiedLibraryActiveFilters(input,'Salater');
 assert.deepEqual(rows.map(x=>x.key),['q','ingredient','max_minutes','category']);
 assert.equal(rows[3].label,'Kategori: Salater');
 const next={...input,[rows[0].key]:rows[0].reset};
 assert.equal(unifiedLibraryQueries(next).mambeno.has('q'),false);
 assert.equal(unifiedLibraryQueries(next).mambeno.get('ingredient'),'tomat');
 assert.equal(input.q,' pasta ');
});
test('unified filter chips omit defaults and reject invalid filters',()=>{
 assert.deepEqual(unifiedLibraryActiveFilters({}),[]);
 assert.deepEqual(unifiedLibraryActiveFilters({source:'manual',favorite:true}).map(x=>[x.key,x.reset]),[['source','all'],['favorite',false]]);
 assert.throws(()=>unifiedLibraryActiveFilters({category:'invalid'}));
});

test('recommendation modes prioritize quick meals or weekend preparation without overriding explicit limits',()=>{
 const rows=[{...recipe,key:'mambeno:1',servings:4,timing:{semantics:'kitchen_and_waiting',total_minutes:15}},{...recipe,key:'mambeno:2',servings:4,timing:{semantics:'kitchen_and_waiting',total_minutes:60}}];
 assert.equal(rankPersonalRecommendations(rows,{mode:'quick'})[0].key,'mambeno:1');
 assert.equal(rankPersonalRecommendations(rows,{mode:'weekend'})[0].key,'mambeno:2');
 assert.deepEqual(rankPersonalRecommendations(rows,{mode:'weekend',maxMinutes:25}).map(x=>x.key),['mambeno:1']);
 assert.equal(personalRecommendationModes.quick.sort,'time');
 assert.throws(()=>rankPersonalRecommendations(rows,{mode:'invalid'}));
});
test('collection recommendations deduplicate and bound personal references and respect exclusions',()=>{
 const keys=personalRecommendationReferences({favorites:['mambeno:2'],books:[{keys:['mambeno:2','mambeno:1',...Array.from({length:40},(_,i)=>'mambeno:'+(i+3))]}]});
 assert.equal(keys.length,36);assert.deepEqual(keys.slice(0,2),['mambeno:2','mambeno:1']);
 const rows=[{...recipe,key:'mambeno:1'},{...recipe,key:'mambeno:2'},{...recipe,key:'mambeno:99'}];
 const ranked=rankPersonalRecommendations(rows,{mode:'collections',collectionKeys:keys,excludeKeys:['mambeno:1']});
 assert.deepEqual(ranked.map(x=>x.key),['mambeno:2']);
 assert.ok(ranked[0].reasons.includes('Fra dine samlinger'));
});


test('personal recipe facts keep zero and unknown durations distinct',()=>{
 const facts=personalRecipeFacts({...detail,timing:{semantics:'kitchen_and_waiting',first_minutes:0,second_minutes:null,total_minutes:25}});
 assert.deepEqual(facts.map(f=>f.value),[2,0,null,25]);
 assert.equal(personalRecipeFacts({...detail,servings:null})[0].value,null);
 assert.throws(()=>personalRecipeFacts({...detail,source:'fixture'}));
});
test('personal portion input rejects empty, fractional, exponential and out-of-range values',()=>{
 for(const value of ['', '0','1001','1.5','2e2','-1',' 4 ',null])assert.equal(personalPortionInput(value),null);
 for(const value of ['1','4','1000'])assert.equal(personalPortionInput(value),Number(value));
});


test('weekly summary counts only ready portions and days, and includes unavailable references',()=>{
 const rows=[{date:'2026-12-14',status:'ready',servings:4},{date:'2026-12-14',status:'ready',servings:2},{date:'2026-12-15',status:'changed',servings:8},{date:'2026-12-16',status:'unavailable',servings:6}];
 assert.deepEqual(personalWeekSummary(rows),{total:4,ready:2,unavailable:2,portions:6,days:1});
 assert.deepEqual(personalWeekSummary([]),{total:0,ready:0,unavailable:0,portions:0,days:0});
});
test('date jump uses Monday and Sunday across year boundaries and rejects out-of-domain weeks',()=>{
 assert.deepEqual(personalWeekStart('2027-01-01'),{from:'2026-12-28',to:'2027-01-03'});
 assert.deepEqual(personalWeekStart('2026-12-14'),{from:'2026-12-14',to:'2026-12-20'});
 for(const value of ['2000-01-01','2100-12-31','2026-02-30',''])assert.throws(()=>personalWeekStart(value));
});
