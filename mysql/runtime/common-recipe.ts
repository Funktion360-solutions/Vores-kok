// Read-only common recipe contract. No I/O, rights grant, import or persistence.
import {resolveUnit} from '../../packages/domain/src/units.ts';

type Source = 'household'|'fixture'|'mambeno';
type Category = {id:string|null; name:string; icon:string|null};
type Ingredient = {
 position:number; name:string; section:string|null; quantity:string|null; quantity_max:string|null;
 unit:string|null; unit_code:string|null; original_amount:string|null; original_text:string|null;
 preparation:string|null; linked_recipe_key:string|null; is_optional:boolean; is_scalable:boolean;
};
type Step = {position:number; body:string; section:string|null; timer_seconds:number|null};
export type CommonRecipe = {
 format:'vk-common-recipe-v1'; key:string; source:Source; source_type:string; source_name:string|null;
 source_url:string|null; external_id:string|null; source_modified_at:string|null; version:number|null;
 title:string; description:string|null; notes:string|null; author:string|null; cuisine:string|null;
 difficulty:'easy'|'medium'|'hard'|null; servings:number|null; yield_unit:string|null;
 timing:{semantics:'prep_and_cook'|'kitchen_and_waiting'; first_minutes:number|null; second_minutes:number|null; total_minutes:number|null};
 primary_category:Category|null; categories:Category[]; tags:string[]; ingredients:Ingredient[]; steps:Step[];
 warnings:string[]; access:'stored_household'|'synthetic_only'|'rights_required';
};
const fail=():never=>{throw Error('invalid_common_recipe');};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function obj(x:unknown):Record<string,unknown>{if(!x||typeof x!=='object'||Array.isArray(x))return fail();return x as Record<string,unknown>;}
function str(x:unknown,max:number,required=false):string{
 if(typeof x!=='string'||[...x].length>max||x.includes('\u0000')||required&&!x.trim())return fail();return x;
}
function nullable(x:unknown,max:number){return x==null||x===''?null:str(x,max);}
function int(x:unknown,min:number,max:number):number{if(typeof x!=='number'||!Number.isInteger(x)||x<min||x>max)return fail();return x;}
function nint(x:unknown,min:number,max:number){return x==null?null:int(x,min,max);}
function list(x:unknown,max:number){if(!Array.isArray(x)||x.length>max)return fail();return x as unknown[];}
function decimal(x:unknown):string|null{
 if(x===null||x===undefined)return null;
 if(typeof x!=='string'||!/^\d{1,8}(?:\.\d{1,4})?$/.test(x)||Number(x)<=0)return fail();
 const [w,f='']=x.split('.');return BigInt(w).toString()+'.'+f.padEnd(4,'0');
}
function id(x:unknown){const s=str(x,36,true);if(!uuid.test(s))return fail();return s;}
function bool(x:unknown){if(x===true||x===1)return true;if(x===false||x===0)return false;return fail();}
function stamp(x:unknown){const s=str(x,40,true);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?Z$/.test(s)||!Number.isFinite(Date.parse(s)))return fail();return s;}
function externalUrl(x:unknown){
 const s=str(x,2048,true);let u:URL;try{u=new URL(s);}catch{return fail();}
 if(u.protocol!=='https:'||!['mambeno.dk','www.mambeno.dk'].includes(u.hostname)||u.username||u.password||u.port)return fail();
 return u.href;
}
function category(raw:unknown):Category{
 const c=obj(raw);return {id:String(int(c.id,1,2147483647)),name:str(c.name,100,true),icon:nullable(c.icon,100)};
}
export function normalizeProviderRecipe(raw:unknown,source:'fixture'|'mambeno'):CommonRecipe{
 if(source!=='fixture'&&source!=='mambeno')return fail();
 const r=obj(raw),externalId=String(int(r.id,1,2147483647));
 if(r.imageUrl!==null||r.difficulty!==null)return fail();
 if(source==='fixture'&&r.sourceUrl!=='')return fail();
 const warnings=new Set<string>();
 const categories=list(r.categories,200).map(category);
 if(new Set(categories.map(c=>c.id)).size!==categories.length)return fail();
 const primaryId=nint(r.categoryId,1,2147483647);
 const primary=primaryId===null?null:{id:String(primaryId),name:str(r.category,100,true),icon:nullable(r.categoryIcon,100)};
 if(primary&&!categories.some(c=>c.id===primary.id)){
  if(source==='mambeno')return fail();
  categories.unshift(primary);
 }
 const first=int(r.prepTimeMinutes,0,20160),second=int(r.cookTimeMinutes,0,20160);
 if(int(r.totalTimeMinutes,0,40320)!==first+second)return fail();
 const servings=int(r.servings,0,1000);
 const ingredients=list(r.ingredients,200).map((raw,position):Ingredient=>{
  const i=obj(raw),name=str(i.name,200,true),amount=str(i.amount,80),unit=nullable(i.unit,40),section=nullable(i.group,120);
  const linked=nint(i.linkedRecipeId,1,2147483647);
  let quantity:string|null=null;
  if(i.quantity!=null){
   if(typeof i.quantity!=='number'||!Number.isFinite(i.quantity)||i.quantity<=0||i.quantity>=100000000||!/^\d+(?:\.\d{1,4})?$/.test(String(i.quantity)))warnings.add('quantity_requires_review');
   else quantity=decimal(String(i.quantity));
  }else if(amount.trim())warnings.add('quantity_requires_review');
  const unit_code=resolveUnit(unit)?.code??null;
  if(unit&&!unit_code)warnings.add('unknown_unit');
  if(linked!==null)warnings.add('linked_recipe_not_resolved');
  return {position,name,section,quantity,quantity_max:null,unit,unit_code,original_amount:amount||null,
   original_text:[amount,unit,name].filter(Boolean).join(' '),preparation:null,
   linked_recipe_key:linked===null?null:source+':'+linked,is_optional:false,
   is_scalable:quantity!==null&&unit_code!==null&&linked===null};
 });
 return {format:'vk-common-recipe-v1',key:source+':'+externalId,source,source_type:'other',
  source_name:source==='fixture'?'Vores Kok synthetic provider':'Mambeno',
  source_url:source==='fixture'?null:externalUrl(r.sourceUrl),external_id:externalId,source_modified_at:stamp(r.lastModified),version:null,
  title:str(r.title,200,true),description:nullable(r.description,12000),notes:nullable(r.notes,20000),author:nullable(r.author,200),cuisine:null,
  difficulty:null,servings:servings||null,yield_unit:null,
  timing:{semantics:'kitchen_and_waiting',first_minutes:first||null,second_minutes:second||null,total_minutes:first+second||null},
  primary_category:primary,categories,tags:[],ingredients,
  steps:list(r.steps,100).map((body,position)=>({position,body:str(body,5000,true),section:null,timer_seconds:null})),
  warnings:[...warnings],access:source==='fixture'?'synthetic_only':'rights_required'};
}

// Accept only an already authorized, unscaled recipe-service detail projection.
export function normalizeHouseholdRecipe(raw:unknown):CommonRecipe{
 const r=obj(raw),key=id(r.id);
 if(r.scaled_servings!==undefined)return fail();
 const source_type=str(r.source_type,40,true);
 const difficulty=r.difficulty;
 if(difficulty!==null&&difficulty!=='easy'&&difficulty!=='medium'&&difficulty!=='hard')return fail();
 const categoryName=nullable(r.category_name,100);
 const primary=categoryName===null?null:{id:r.category_id==null?null:id(r.category_id),name:categoryName,icon:null};
 const ingredients=list(r.ingredients,200).map((raw,position):Ingredient=>{
  const i=obj(raw),quantity=decimal(i.quantity),quantity_max=decimal(i.quantity_max);
  if(quantity_max!==null&&(quantity===null||Number(quantity_max)<Number(quantity)))return fail();
  return {position,name:str(i.name,200,true),section:nullable(i.section,120),quantity,quantity_max,
   unit:nullable(i.unit,40),unit_code:nullable(i.unit_code,20),original_amount:null,original_text:nullable(i.original_text,500),
   preparation:nullable(i.preparation,200),linked_recipe_key:null,is_optional:bool(i.is_optional),is_scalable:bool(i.is_scalable)};
 });
 return {format:'vk-common-recipe-v1',key:'household:'+key,source:'household',source_type,source_name:nullable(r.source_name,200),
  source_url:nullable(r.source_url,2048),external_id:null,source_modified_at:null,version:int(r.version,1,2147483647),
  title:str(r.title,200,true),description:nullable(r.description,12000),notes:nullable(r.notes,20000),author:null,cuisine:nullable(r.cuisine,80),
  difficulty,servings:nint(r.servings,1,1000),yield_unit:nullable(r.yield_unit,40),
  timing:{semantics:'prep_and_cook',first_minutes:nint(r.prep_minutes,0,20160),second_minutes:nint(r.cook_minutes,0,20160),total_minutes:nint(r.total_minutes,0,40320)},
  primary_category:primary,categories:primary?[primary]:[],tags:list(r.tags,500).map(t=>str(obj(t).name,60,true)),ingredients,
  steps:list(r.steps,100).map((raw,position)=>{const s=obj(raw);return {position,body:str(s.body,5000,true),section:nullable(s.section,120),timer_seconds:nint(s.timer_seconds,1,172800)};}),
  warnings:[],access:'stored_household'};
}
