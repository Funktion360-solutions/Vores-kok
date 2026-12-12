// Fixture-only adapter for the existing Cooking Center. Never creates a saved recipe.
import {createHash} from 'node:crypto';
import {previewFixturePortions} from './catalog-portion-preview.mjs';
export function cookingPreview(recipe,target=null){
 if(recipe?.format!=='vk-common-recipe-v1'||recipe.source!=='fixture'||recipe.access!=='synthetic_only'||!/^fixture:[1-9]\d{0,9}$/.test(recipe.key))throw Error('invalid_cooking_source');
 const base=recipe.servings,servings=target??base;
 if(base===null&&target!==null)throw Error('preview_servings_unknown');
 const preview=servings===null?null:previewFixturePortions(recipe,servings);
 // Stable within this canonical source snapshot, independent of target portions.
 const version=createHash('sha256').update(JSON.stringify(recipe)).digest('hex');
 const ingredients=recipe.ingredients.map((i,n)=>{
  const p=preview?.items[n],manual=p?p.status==='manual_review':true;
  return {id:recipe.key+':ingredient:'+n,name:i.name,section:i.section,preparation:i.preparation,is_optional:i.is_optional,unit:i.unit,unit_code:i.unit_code,quantity:manual?null:p.quantity,quantity_max:manual?null:p.quantity_max,manual_review:manual,original_amount:i.original_amount};
 });
 return {format:'vk-catalog-cooking-preview-v1',source:'fixture',synthetic:true,live_integration_enabled:false,id:recipe.key,version,title:recipe.title,servings,total_minutes:recipe.timing.total_minutes,timing:{...recipe.timing},ingredients,steps:recipe.steps.map((s,n)=>({id:recipe.key+':step:'+n,body:s.body,section:s.section,timer_seconds:s.timer_seconds}))};
}
