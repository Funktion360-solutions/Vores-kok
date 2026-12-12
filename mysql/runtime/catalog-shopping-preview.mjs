// Fixture-only read-only shopping projection. The trusted caller supplies the existing shopping engine.
const keyPattern=/^fixture:[1-9]\d{0,9}$/;
const versionPattern=/^[a-f0-9]{64}$/;
const slots=['breakfast','lunch','dinner','snack'];
function exact(value,keys){return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));}
function validDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'2000-01-01'||v>'2100-12-31')return false;const t=Date.parse(v+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v;}
export function demoShoppingFields(input){
 if(!exact(input,['meals','include_optional'])||typeof input.include_optional!=='boolean'||!Array.isArray(input.meals)||input.meals.length<1||input.meals.length>84)throw Error('invalid_demo_shopping');
 const seen=new Set(),counts=new Map();
 const meals=input.meals.map(m=>{
  if(!exact(m,['date','slot','key','version','servings'])||!validDate(m.date)||!slots.includes(m.slot)||typeof m.key!=='string'||!keyPattern.test(m.key)||typeof m.version!=='string'||!versionPattern.test(m.version)||!Number.isInteger(m.servings)||m.servings<1||m.servings>1000)throw Error('invalid_demo_shopping');
  const slot=m.date+'|'+m.slot,id=slot+'|'+m.key,n=(counts.get(slot)??0)+1;
  if(seen.has(id)||n>12)throw Error('invalid_demo_shopping');seen.add(id);counts.set(slot,n);
  return {...m};
 });
 const dates=meals.map(m=>m.date).sort();if(Date.parse(dates.at(-1))-Date.parse(dates[0])>6*86400000)throw Error('invalid_demo_shopping');
 return {meals,include_optional:input.include_optional};
}
export function demoShoppingPreview(fields,lookup,calculate){
 const demand=[],manual_review=[],unavailable_meals=[];let optional_skipped=0,calculated_meals=0;
 for(const m of fields.meals){
  const found=lookup(m.key),r=found?.recipe,c=found?.cooking_preview;
  if(!r||!c){unavailable_meals.push({date:m.date,slot:m.slot,key:m.key,reason:'unavailable'});continue;}
  if(r.format!=='vk-common-recipe-v1'||r.source!=='fixture'||r.access!=='synthetic_only'||r.key!==m.key||c.format!=='vk-catalog-cooking-preview-v1'||c.source!=='fixture'||c.synthetic!==true||c.live_integration_enabled!==false||c.id!==m.key)throw Error('invalid_demo_shopping_source');
  if(c.version!==m.version){unavailable_meals.push({date:m.date,slot:m.slot,key:m.key,reason:'changed'});continue;}
  if(!Number.isInteger(r.servings)||r.servings<1||r.servings>1000||!r.ingredients.length){unavailable_meals.push({date:m.date,slot:m.slot,key:m.key,reason:'missing_basis'});continue;}
  calculated_meals++;
  for(const i of r.ingredients){
   if(i.is_optional&&!fields.include_optional){optional_skipped++;continue;}
   if(i.quantity===null||!i.unit_code||i.linked_recipe_key!==null){manual_review.push({date:m.date,slot:m.slot,key:m.key,name:i.name,original_amount:i.original_amount,unit:i.unit,reason:i.linked_recipe_key!==null?'linked_recipe':!i.unit_code?'unknown_unit':'unknown_quantity'});continue;}
   // Use original amounts so the existing demand engine scales and rounds only once.
   demand.push({name:i.name,quantity:i.quantity,quantity_max:i.quantity_max,unit:i.unit,unit_code:i.unit_code,recipe_id:m.key,servings:m.servings,base_servings:r.servings,is_scalable:i.is_scalable});
  }
 }
 const {items}=calculate(demand,[]);
 return {format:'vk-catalog-shopping-preview-v1',synthetic:true,live_integration_enabled:false,meal_count:fields.meals.length,calculated_meals,items,manual_review,unavailable_meals,optional_skipped,complete:manual_review.length===0&&unavailable_meals.length===0};
}
