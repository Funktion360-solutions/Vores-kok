// Browser-side personal catalog navigation and response checks. No storage or credential handling.
export const personalCatalogPath='/api/account/integrations/mambeno/catalog';
export const personalCatalogDefaults=()=>({q:'',ingredient:'',category:'',max_minutes:'',sort:'title',page:1});
const invalid=()=>{throw Error('invalid_personal_catalog');};
const id=v=>Number.isInteger(v)&&v>0&&v<=2147483647;
const key=v=>typeof v==='string'&&/^mambeno:[1-9]\d{0,9}$/.test(v)&&id(Number(v.slice(8)));
export function personalCatalogQuery(input={}){
 const x={...personalCatalogDefaults(),...input};
 const q=new URLSearchParams({page:String(x.page),page_size:'12',sort:x.sort});
 if(!Number.isInteger(x.page)||x.page<1||x.page>1000||!['title','time','recent'].includes(x.sort))invalid();
 for(const k of ['q','ingredient']){
  if(typeof x[k]!=='string'||x[k].length>100||/[\u0000-\u001f\u007f]/.test(x[k]))invalid();
  if(x[k].trim())q.set(k,x[k].trim());
 }
 for(const [k,max] of [['category',2147483647],['max_minutes',40320]]){
  if(typeof x[k]!=='string'||x[k]!==''&&(!/^[1-9]\d{0,9}$/.test(x[k])||Number(x[k])>max))invalid();
  if(x[k])q.set(k,x[k]);
 }
 return q;
}
export function personalSourceUrl(value){
 try{const u=new URL(value);return u.protocol==='https:'&&['mambeno.dk','www.mambeno.dk'].includes(u.hostname)&&!u.username&&!u.password&&!u.port?u.href:null;}catch{return null;}
}
function recipe(r){
 if(!r||!key(r.key)||typeof r.title!=='string'||!r.title.trim()||r.access!=='rights_required'||!r.timing||r.timing.semantics!=='kitchen_and_waiting'||!personalSourceUrl(r.source_url))invalid();
 return r;
}
export function personalCatalogPage(data,requested){
 if(!data||data.format!=='vk-companion-catalog-page-v1'||data.source!=='mambeno'||data.page!==requested||data.page_size!==12||!Number.isInteger(data.total_count)||data.total_count<0||data.total_pages!==Math.ceil(data.total_count/12)||!Array.isArray(data.items)||data.items.length!==Math.min(12,Math.max(0,data.total_count-(requested-1)*12)))invalid();
 data.items.forEach(recipe);if(new Set(data.items.map(r=>r.key)).size!==data.items.length)invalid();
 return {items:data.items,page:data.page,total:data.total_count,pages:data.total_pages,hasMore:data.page<data.total_pages&&data.page<1000};
}
export function personalCatalogDetail(data,expected){
 if(!key(expected)||data?.format!=='vk-common-recipe-v1'||data.source!=='mambeno'||data.key!==expected||!Array.isArray(data.ingredients)||!Array.isArray(data.steps)||!Array.isArray(data.categories))invalid();
 return recipe(data);
}
export function personalCatalogCategories(data){
 if(!Array.isArray(data)||data.length>5000)invalid();
 const seen=new Set();
 return data.map(c=>{
  if(!c||!id(c.id)||seen.has(c.id)||typeof c.name!=='string'||!c.name.trim()||!Number.isInteger(c.recipe_count)||c.recipe_count<0||c.parent_id!==null&&!id(c.parent_id))invalid();
  seen.add(c.id);return {id:String(c.id),label:c.name+' ('+c.recipe_count+')',parent:c.parent_id===null?null:String(c.parent_id)};
 });
}
export function personalCatalogError(status){
 return status===403||status===404?'Din personlige katalogadgang er ikke aktiveret eller er udløbet.':status===503?'Kataloget er midlertidigt utilgængeligt. Prøv igen senere.':'Kataloget kunne ikke hentes.';
}


// Private browser-memory meal references, never persisted or sent to a household API.
// Details must be loaded again through the personal authenticated catalog on every view.
const mealSlots=['breakfast','lunch','dinner','snack'];
function mealDate(v){
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'2000-01-01'||v>'2100-12-31')invalid();
 const time=Date.parse(v+'T00:00:00Z');if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==v)invalid();return v;
}
function targetServings(n){if(!Number.isInteger(n)||n<1||n>1000)invalid();return n;}
function revision(r){if(typeof r.source_modified_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?Z$/.test(r.source_modified_at)||!Number.isFinite(Date.parse(r.source_modified_at)))invalid();return r.source_modified_at;}
export function addPersonalMeal(entries,detail,date,slot,target){
 const r=personalCatalogDetail(detail,detail?.key);
 mealDate(date);targetServings(target);
 if(!mealSlots.includes(slot)||!Number.isInteger(r.servings)||r.servings<1||r.servings>1000||!Array.isArray(entries))invalid();
 const id=[date,slot,r.key].join('|');
 if(entries.some(e=>e.id===id))throw Error('duplicate_personal_meal');
 if(entries.length>=84||entries.filter(e=>e.date===date&&e.slot===slot).length>=12)throw Error('personal_meal_limit');
 return [...entries,{id,date,slot,key:r.key,revision:revision(r),servings:target}];
}
export function removePersonalMeal(entries,id){return entries.filter(e=>e.id!==id);}
export function personalWeek(entries,from,to,details){
 mealDate(from);mealDate(to);if(Date.parse(to)-Date.parse(from)!==6*86400000||new Date(from+'T00:00:00Z').getUTCDay()!==1)invalid();
 return entries.filter(e=>e.date>=from&&e.date<=to).slice().sort((a,b)=>a.date.localeCompare(b.date)||mealSlots.indexOf(a.slot)-mealSlots.indexOf(b.slot)||a.key.localeCompare(b.key)).map(e=>{
  try{
   const r=personalCatalogDetail(details.get(e.key),e.key);
   if(revision(r)!==e.revision)return {...e,title:null,status:'changed'};
   return {...e,title:r.title,status:'ready'};
  }catch{return {...e,title:null,status:'unavailable'};}
 });
}
function scaledDecimal(v,base,target){
 if(typeof v!=='string'||!/^\d{1,8}\.\d{4}$/.test(v)||Number(v)<=0)invalid();
 const [whole,fraction]=v.split('.'),q=((BigInt(whole)*10000n+BigInt(fraction))*BigInt(target)+BigInt(Math.floor(base/2)))/BigInt(base);
 if(q===0n||q>=1000000000000n)return null;
 return (q/10000n).toString()+'.'+(q%10000n).toString().padStart(4,'0');
}
export function personalPortions(detail,target){
 const r=personalCatalogDetail(detail,detail?.key);targetServings(target);
 const base=r.servings;if(!Number.isInteger(base)||base<1||base>1000)invalid();
 return r.ingredients.map(i=>{
  if(!i||typeof i.name!=='string'||!i.name.trim())invalid();
  const original={...i};
  if(i.linked_recipe_key!==null||!i.unit_code||i.quantity===null)return {...original,status:'manual_review'};
  if(i.is_scalable!==true)return {...original,status:'fixed'};
  const quantity=scaledDecimal(i.quantity,base,target),max=i.quantity_max===null?null:scaledDecimal(i.quantity_max,base,target);
  if(quantity===null||i.quantity_max!==null&&max===null)return {...original,status:'manual_review'};
  return {...original,quantity,quantity_max:max,status:'scaled'};
 });
}


// Shared library filters route only the compatible source-specific selectors.
// Separate pagination avoids false global ordering or incomplete merged results.
export function unifiedLibraryQueries(input,pages={saved:1,mambeno:1}){
 const x=input??{},tab=x.tab??'all',source=x.source??'all',category=x.category??'',favorite=x.favorite===true;
 if(!['all','saved','mambeno'].includes(tab)||!['all','manual','legacy','akselsmad','demo','other'].includes(source)||typeof category!=='string')invalid();
 const common={q:x.q??'',ingredient:x.ingredient??'',max_minutes:x.max_minutes??'',sort:x.sort??'title'};
 const savedPage=pages.saved??1,mambenoPage=pages.mambeno??1;
 if(![savedPage,mambenoPage].every(n=>Number.isInteger(n)&&n>=1&&n<=1000))invalid();
 const catSaved=category.startsWith('saved:'),catMambeno=category.startsWith('mambeno:');
 if(category&&!catSaved&&!catMambeno)invalid();
 if(catSaved&&!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(category.slice(6)))invalid();
 if(catMambeno&&(!/^[1-9]\d{0,9}$/.test(category.slice(8))||!id(Number(category.slice(8)))))invalid();
 const validated=personalCatalogQuery({...common,page:mambenoPage,category:catMambeno?category.slice(8):''});
 const saved=tab!=='mambeno'&&!catMambeno;
 const mambeno=tab!=='saved'&&!catSaved&&!favorite&&source==='all';
 return {saved:saved?new URLSearchParams({q:common.q.trim(),ingredient:common.ingredient.trim(),max_minutes:common.max_minutes,sort:common.sort,source,category:catSaved?category.slice(6):'',favorite:favorite?'1':'0',page:String(savedPage)}):null,mambeno:mambeno?validated:null};
}


// Private projections of freshly authorized details. No recipe import, storage or shared list writes.
export function personalCookingPreview(detail,target=null,expectedRevision=null){
 const r=personalCatalogDetail(detail,detail?.key),version=revision(r);
 if(expectedRevision!==null&&version!==expectedRevision)throw Error('personal_recipe_changed');
 const servings=target??r.servings;
 if(servings!==null)targetServings(servings);
 if(r.servings===null&&target!==null)invalid();
 const preview=servings===null?null:personalPortions(r,servings);
 return {id:r.key,version,source:'mambeno',title:r.title,servings,timing:{...r.timing},total_minutes:r.timing.total_minutes,
  ingredients:r.ingredients.map((i,n)=>{
   const p=preview?.[n],manual=!p||p.status==='manual_review';
   return {id:r.key+':ingredient:'+n,name:i.name,section:i.section,preparation:i.preparation,is_optional:i.is_optional,unit:i.unit,unit_code:i.unit_code,quantity:manual?null:p.quantity,quantity_max:manual?null:p.quantity_max,manual_review:manual,original_amount:i.original_amount};
  }),
  steps:r.steps.map((s,n)=>{if(typeof s.body!=='string'||!s.body.trim())invalid();return {id:r.key+':step:'+n,body:s.body,section:s.section,timer_seconds:s.timer_seconds};})};
}
const metricUnits={g:['g',1n],kg:['g',1000n],ml:['ml',1n],cl:['ml',10n],dl:['ml',100n],l:['ml',1000n],tsk:['ml',5n],spsk:['ml',15n]};
const countUnits=new Set(['stk','fed','skive']);
function exactAmount(s){
 if(typeof s!=='string'||!/^\d{1,8}\.\d{4}$/.test(s)||Number(s)<=0)invalid();
 const [w,f]=s.split('.');return BigInt(w)*10000n+BigInt(f);
}
function displayAmount(n){return (n/10000n).toString()+'.'+(n%10000n).toString().padStart(4,'0');}
export function personalShoppingPreview(entries,from,to,details,includeOptional=false){
 if(typeof includeOptional!=='boolean')invalid();
 const planned=personalWeek(entries,from,to,details),items=new Map(),manual=[],unavailable=[];let calculated=0,optionalSkipped=0;
 for(const meal of planned){
  if(meal.status!=='ready'){unavailable.push({id:meal.id,date:meal.date,reason:meal.status});continue;}
  const r=details.get(meal.key);
  let ingredients;try{ingredients=personalPortions(r,meal.servings);}catch{unavailable.push({id:meal.id,date:meal.date,reason:'missing_basis'});continue;}
  if(!ingredients.length){unavailable.push({id:meal.id,date:meal.date,reason:'missing_basis'});continue;}
  calculated++;
  for(const [index,i] of ingredients.entries()){
   if(i.is_optional&&!includeOptional){optionalSkipped++;continue;}
   const metric=Object.hasOwn(metricUnits,i.unit_code)?metricUnits[i.unit_code]:null;
   const unit=metric?.[0]??i.unit_code;
   // Unknown quantities, linked recipes and variable package sizes remain explicit manual rows.
   if(i.status==='manual_review'||!metric&&!countUnits.has(unit)){
    manual.push({id:meal.id+'|'+index,name:i.name,date:meal.date,original_amount:i.original_amount,unit:i.unit,reason:i.linked_recipe_key?'linked_recipe':'manual_quantity_or_unit'});continue;
   }
   const amount=exactAmount(i.quantity_max??i.quantity)*(metric?.[1]??1n);
   const name=i.name.normalize('NFC').trim(),group=JSON.stringify([name.toLocaleLowerCase('da-DK'),unit]);
   const old=items.get(group)??{id:group,name,unit,amount:0n,mealIds:new Set(),range:false};
   old.amount+=amount;old.mealIds.add(meal.id);old.range ||= i.quantity_max!==null;items.set(group,old);
  }
 }
 return {items:[...items.values()].map(i=>({id:i.id,name:i.name,unit:i.unit,quantity:displayAmount(i.amount),meal_count:i.mealIds.size,upper_bound:i.range})).sort((a,b)=>a.name.localeCompare(b.name,'da-DK')||a.unit.localeCompare(b.unit)),manual,unavailable,meal_count:planned.length,calculated_meals:calculated,optional_skipped:optionalSkipped,complete:manual.length===0&&unavailable.length===0};
}
