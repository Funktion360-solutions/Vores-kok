// Read-only synthetic preview. No mutation, import, provider calls or access grants.
export function previewServings(params){
 if(params.size===0)return null;
 const value=params.get('servings');
 if(params.size!==1||typeof value!=='string'||!/^[1-9]\d{0,3}$/.test(value)||Number(value)>1000)throw Error('invalid_preview_servings');
 return Number(value);
}
const decimal=/^\d{1,8}\.\d{4}$/;
function scaled(value,base,target){
 if(typeof value!=='string'||!decimal.test(value)||Number(value)<=0)throw Error('invalid_preview_quantity');
 const [w,f]=value.split('.'),n=BigInt(w)*10000n+BigInt(f),q=(n*BigInt(target)+BigInt(Math.floor(base/2)))/BigInt(base);
 if(q===0n)return null;
 return (q/10000n).toString()+'.'+(q%10000n).toString().padStart(4,'0');
}
export function previewFixturePortions(recipe,target){
 if(recipe?.source!=='fixture'||recipe.access!=='synthetic_only'||!/^fixture:[1-9]\d{0,9}$/.test(recipe.key))throw Error('invalid_preview_source');
 if(!Number.isInteger(target)||target<1||target>1000)throw Error('invalid_preview_servings');
 const base=recipe.servings;
 if(!Number.isInteger(base)||base<1||base>1000)throw Error('preview_servings_unknown');
 const items=recipe.ingredients.map(i=>{
  const original={position:i.position,name:i.name,section:i.section,unit:i.unit,original_amount:i.original_amount,quantity:i.quantity,quantity_max:i.quantity_max};
  if(i.linked_recipe_key!==null||!i.unit_code||i.quantity===null)return {...original,status:'manual_review'};
  if(!i.is_scalable)return {...original,status:'fixed'};
  const quantity=scaled(i.quantity,base,target),max=i.quantity_max===null?null:scaled(i.quantity_max,base,target);
  if(quantity===null||i.quantity_max!==null&&max===null)return {...original,status:'manual_review'};
  return {...original,quantity,quantity_max:max,status:'scaled'};
 });
 return {format:'vk-catalog-portion-preview-v1',synthetic:true,base_servings:base,target_servings:target,items,manual_review_count:items.filter(i=>i.status==='manual_review').length,live_integration_enabled:false};
}
