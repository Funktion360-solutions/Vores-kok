// Read-only synthetic catalog. No upstream fetch, keychain, import or writes.
import type {Pool,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
import {normalizeProviderRecipe} from './common-recipe.ts';
import {FIXTURES} from './provider-fixtures.ts';
import {previewServings,previewFixturePortions} from './catalog-portion-preview.mjs';
import {cookingPreview} from './catalog-cooking-preview.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const invalid=()=>new RecipeError(400,'invalid_catalog_query');
const fold=(s:string)=>s.normalize('NFC').toLocaleLowerCase('da-DK');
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
 const f=catalogFilters(params),all=records(),categories=[...new Map(all.flatMap(r=>r.categories).map(c=>[c.id,c])).values()];
 const matches=all.filter(r=>(!f.q||[r.title,r.description??'',...r.categories.map(c=>c.name)].some(t=>fold(t).includes(fold(f.q))))&&
 (!f.ingredient||r.ingredients.some(i=>fold(i.name).includes(fold(f.ingredient))))&&(!f.category||r.categories.some(c=>c.id===f.category))&&
 (f.max_minutes===null||r.timing.total_minutes!==null&&r.timing.total_minutes<=f.max_minutes));
 const title=(a:typeof all[number],b:typeof all[number])=>a.title.localeCompare(b.title,'da-DK')||a.key.localeCompare(b.key);
 matches.sort((a,b)=>f.sort==='time'?((a.timing.total_minutes??Infinity)-(b.timing.total_minutes??Infinity)||title(a,b)):f.sort==='recent'?((b.source_modified_at??'').localeCompare(a.source_modified_at??'')||title(a,b)):title(a,b));
 const offset=(f.page-1)*f.page_size;
 return {format:'vk-catalog-demo-v1',source:'fixture',synthetic:true,live_integration_enabled:false,categories,total:matches.length,page:f.page,page_size:f.page_size,
  has_more:offset+f.page_size<matches.length,items:matches.slice(offset,offset+f.page_size).map(r=>({key:r.key,title:r.title,description:r.description,servings:r.servings,total_minutes:r.timing.total_minutes,category:r.primary_category?.name??null,access:r.access}))};
}
export function demoDetail(key:string){
 if(!/^fixture:[1-9]\d{0,9}$/.test(key))throw invalid();
 const recipe=records().find(r=>r.key===key);if(!recipe)throw new RecipeError(404,'not_found');
 return {format:'vk-catalog-demo-detail-v1',synthetic:true,live_integration_enabled:false,recipe};
}
export function createDemoCatalog(db:Pool){
 return async(actor:string,h:string,params:URLSearchParams,key?:string)=>{
  if(!uuid.test(actor)||!uuid.test(h))throw invalid();
  const [rows]=await db.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE user_id=? AND household_id=?',[actor,h]);
  if(!rows.length)throw new RecipeError(404,'not_found');
  if(rows[0].role!=='owner')throw new RecipeError(403,'forbidden');
  if(key!==undefined){
   let target:number|null;try{target=previewServings(params);}catch{throw invalid();}
   const detail=demoDetail(key);if(target===null)return {...detail,cooking_preview:cookingPreview(detail.recipe)};
   try{return {...detail,portion_preview:previewFixturePortions(detail.recipe,target),cooking_preview:cookingPreview(detail.recipe,target)};}catch(e){if(e instanceof Error&&e.message==='preview_servings_unknown')throw new RecipeError(409,'servings_unknown');throw e;}
  }
  return demoCatalog(params);
 };
}
