// Read-only synthetic catalog. No upstream fetch, keychain, import or writes.
import type {Pool,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
import {normalizeProviderRecipe} from './common-recipe.ts';
import {FIXTURES} from './provider-fixtures.ts';
import {previewServings,previewFixturePortions} from './catalog-portion-preview.mjs';
import {cookingPreview} from './catalog-cooking-preview.mjs';
import {discoverFixtures} from './catalog-discovery.mjs';
import {demoShoppingFields,demoShoppingPreview} from './catalog-shopping-preview.mjs';
import {shoppingPreview} from './shopping-calculation.ts';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const invalid=()=>new RecipeError(400,'invalid_catalog_query');
export function catalogFilters(params:URLSearchParams){
 const keys=['q','ingredient','category','max_minutes','sort','page','page_size'];
 for(const key of params.keys())if(!keys.includes(key)||params.getAll(key).length!==1)throw invalid();
 const str=(key:string,max:number)=>{const s=(params.get(key)??'').trim();if(s.length>max||/[\u0000-\u001f\u007f]/.test(s))throw invalid();return s;};
 const int=(key:string,min:number,max:number,def:number|null)=>{const s=params.get(key);if(s===null||s==='')return def;if(!/^\d{1,5}$/.test(s)||Number(s)<min||Number(s)>max)throw invalid();return Number(s);};
 const sort=params.get('sort')??'title',category=str('category',10);
 if(!['title','time','recent'].includes(sort)||category&&!/^[1-9]\d{0,9}$/.test(category))throw invalid();
 return {q:str('q',100),ingredient:str('ingredient',100),category,max_minutes:int('max_minutes',1,40320,null),sort,page:int('page',1,1000,1)!,page_size:int('page_size',1,24,12)!};
}
function records(){return FIXTURES.map(raw=>normalizeProviderRecipe(raw,'fixture'));}
export function demoCatalog(params:URLSearchParams){
 return {format:'vk-catalog-demo-v1',source:'fixture',synthetic:true,live_integration_enabled:false,...discoverFixtures(records(),catalogFilters(params))};
}
export function demoDetail(key:string){
 if(!/^fixture:[1-9]\d{0,9}$/.test(key))throw invalid();
 const recipe=records().find(r=>r.key===key);if(!recipe)throw new RecipeError(404,'not_found');
 return {format:'vk-catalog-demo-detail-v1',synthetic:true,live_integration_enabled:false,recipe};
}
async function assertCatalogOwner(db:Pool,actor:string,h:string){
  if(!uuid.test(actor)||!uuid.test(h))throw invalid();
  const [rows]=await db.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE user_id=? AND household_id=?',[actor,h]);
  if(!rows.length)throw new RecipeError(404,'not_found');
  if(rows[0].role!=='owner')throw new RecipeError(403,'forbidden');
}
export function createDemoCatalog(db:Pool){
 return async(actor:string,h:string,params:URLSearchParams,key?:string)=>{
  await assertCatalogOwner(db,actor,h);
  if(key!==undefined){
   let target:number|null;try{target=previewServings(params);}catch{throw invalid();}
   const detail=demoDetail(key);if(target===null)return {...detail,cooking_preview:cookingPreview(detail.recipe)};
   try{return {...detail,portion_preview:previewFixturePortions(detail.recipe,target),cooking_preview:cookingPreview(detail.recipe,target)};}catch(e){if(e instanceof Error&&e.message==='preview_servings_unknown')throw new RecipeError(409,'servings_unknown');throw e;}
  }
  return demoCatalog(params);
 };
}

export function createDemoShopping(db:Pool){
 return async(actor:string,h:string,input:unknown)=>{
  await assertCatalogOwner(db,actor,h);
  let fields;try{fields=demoShoppingFields(input);}catch{throw invalid();}
  const catalog=new Map(records().map(recipe=>[recipe.key,recipe]));
  return demoShoppingPreview(fields,(key:string)=>{const recipe=catalog.get(key);return recipe?{recipe,cooking_preview:cookingPreview(recipe)}:null;},shoppingPreview);
 };
}
