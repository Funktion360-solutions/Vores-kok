import test from 'node:test';
import assert from 'node:assert/strict';
import {personalCatalogQuery,personalCatalogPage,personalCatalogDetail,personalCatalogCategories,personalSourceUrl,personalCatalogError} from './ui/personal-catalog-state.js';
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
