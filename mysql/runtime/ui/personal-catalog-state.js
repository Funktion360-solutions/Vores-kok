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
// Edit or copy a reference only after checking the current source revision.
export function editPersonalMeal(entries,id,detail,date,slot,target,copy=false){
 if(!Array.isArray(entries)||typeof copy!=='boolean')invalid();
 const old=entries.find(e=>e.id===id);
 if(!old)invalid();
 const r=personalCatalogDetail(detail,old.key);
 if(revision(r)!==old.revision)throw Error('personal_recipe_changed');
 if(copy)return addPersonalMeal(entries,r,date,slot,target);
 const rest=entries.filter(e=>e.id!==id);
 const next=addPersonalMeal(rest,r,date,slot,target).at(-1);
 return entries.map(e=>e.id===id?next:e);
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
// Active filter labels never include provider content; each removal resets both result pages.
export function unifiedLibraryActiveFilters(input,categoryLabel=''){
 unifiedLibraryQueries(input);
 const x=input??{},rows=[];
 for(const [key,label] of [['q','Søgning'],['ingredient','Ingrediens'],['max_minutes','Højst minutter']]){
  const value=(x[key]??'').trim();
  if(value)rows.push({key,label:label+': '+value,reset:''});
 }
 if(x.category)rows.push({key:'category',label:'Kategori: '+(categoryLabel||'Valgt kategori'),reset:''});
 if(x.source&&x.source!=='all')rows.push({key:'source',label:'Gemt kilde',reset:'all'});
 if(x.favorite===true)rows.push({key:'favorite',label:'Kun gemte favoritter',reset:false});
 return rows;
}
export function unifiedLibraryQueries(input,pages={saved:1,mambeno:1}){
 const x=input??{},tab=x.tab??'all',source=x.source??'all',category=x.category??'',favorite=x.favorite===true;
 if(!['all','saved','mambeno'].includes(tab)||!['all','manual','legacy','demo','other'].includes(source)||typeof category!=='string')invalid();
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


// Private reference collections. No title, ingredients or provider content stored in the collection.
export const emptyPersonalCollections=()=>({favorites:[],books:[]});
function bookName(v){
 if(typeof v!=='string'||!v.trim()||[...v.trim()].length>80||/[\u0000-\u001f\u007f]/.test(v))invalid();return v.trim().normalize('NFC');
}
function bookId(v){if(typeof v!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v))invalid();return v;}
export function createPersonalBook(state,id,name){
 bookId(id);name=bookName(name);
 if(state.books.length>=20||state.books.some(b=>b.id===id||b.name.toLocaleLowerCase('da-DK')===name.toLocaleLowerCase('da-DK')))throw Error('personal_book_limit_or_duplicate');
 return {...state,books:[...state.books,{id,name,keys:[]}]};
}
export function renamePersonalBook(state,id,name){
 bookId(id);name=bookName(name);
 const book=state.books.find(b=>b.id===id);
 if(!book)invalid();
 if(state.books.some(b=>b.id!==id&&b.name.toLocaleLowerCase('da-DK')===name.toLocaleLowerCase('da-DK')))throw Error('personal_book_limit_or_duplicate');
 return book.name===name?state:{...state,books:state.books.map(b=>b.id===id?{...b,name}:b)};
}
export function removePersonalBook(state,id){bookId(id);return {...state,books:state.books.filter(b=>b.id!==id)};}
export function togglePersonalFavorite(state,detail){
 const r=personalCatalogDetail(detail,detail?.key);
 if(state.favorites.includes(r.key))return {...state,favorites:state.favorites.filter(k=>k!==r.key)};
 if(state.favorites.length>=200)throw Error('personal_favorite_limit');
 return {...state,favorites:[...state.favorites,r.key]};
}
export function addPersonalBookRecipe(state,id,detail){
 bookId(id);const r=personalCatalogDetail(detail,detail?.key),book=state.books.find(b=>b.id===id);
 if(!book)invalid();if(book.keys.includes(r.key))return state;
 if(book.keys.length>=100)throw Error('personal_book_limit');
 return {...state,books:state.books.map(b=>b.id===id?{...b,keys:[...b.keys,r.key]}:b)};
}
export function removePersonalReference(state,id,recipeKey){
 if(!key(recipeKey))invalid();
 if(id===null)return {...state,favorites:state.favorites.filter(k=>k!==recipeKey)};
 bookId(id);return {...state,books:state.books.map(b=>b.id===id?{...b,keys:b.keys.filter(k=>k!==recipeKey)}:b)};
}
export function personalCollectionPage(keys,page,details){
 if(!Array.isArray(keys)||keys.length>200||new Set(keys).size!==keys.length||keys.some(k=>!key(k))||!Number.isInteger(page)||page<1||page>Math.max(1,Math.ceil(keys.length/12)))invalid();
 return {page,pages:Math.max(1,Math.ceil(keys.length/12)),total:keys.length,items:keys.slice((page-1)*12,page*12).map(k=>{
  try{const r=personalCatalogDetail(details.get(k),k);return {key:k,title:r.title,servings:r.servings,total_minutes:r.timing.total_minutes,status:'ready'};}
  catch{return {key:k,title:null,servings:null,total_minutes:null,status:'unavailable'};}
 })};
}

// Deterministic local recommendation ranking of an explicitly bounded search result set.
// This is not a generative AI model and never sends content to an AI service.
export const personalRecommendationModes=Object.freeze({
 balanced:{label:'Tilpasset dine ønsker',minutes:30,sort:'title'},
 quick:{label:'Hurtig hverdagsmad',minutes:25,sort:'time'},
 weekend:{label:'Weekendinspiration',minutes:120,sort:'title'},
 collections:{label:'Mine favoritter og kogebøger',minutes:null,sort:'title'}
});
export function personalRecommendationReferences(collections){
 const keys=[...new Set([...collections.favorites,...collections.books.flatMap(b=>b.keys)])];
 if(keys.some(k=>!key(k)))invalid();
 return keys.slice(0,36);
}
export function rankPersonalRecommendations(candidates,{maxMinutes=null,servings=4,excludeKeys=[],favoriteKeys=[],mode='balanced',collectionKeys=[]}={}){
 targetServings(servings);
 if(!Object.hasOwn(personalRecommendationModes,mode)||!Array.isArray(collectionKeys)||collectionKeys.length>36||collectionKeys.some(k=>!key(k)))invalid();
 if(maxMinutes!==null&&(!Number.isInteger(maxMinutes)||maxMinutes<1||maxMinutes>40320)||!Array.isArray(candidates)||candidates.length>36||![excludeKeys,favoriteKeys].every(a=>Array.isArray(a)&&a.length<=200&&a.every(key)))invalid();
 const seen=new Set(),exclude=new Set(excludeKeys),favorites=new Set(favoriteKeys),collections=new Set(collectionKeys),rows=[];
 for(const raw of candidates){
  const r=recipe(raw);if(seen.has(r.key))continue;seen.add(r.key);
  const t=r.timing.total_minutes;
  if(exclude.has(r.key)||mode==='collections'&&!collections.has(r.key)||maxMinutes!==null&&(!Number.isInteger(t)||t<0||t>maxMinutes))continue;
  const same=r.servings===servings,known=Number.isInteger(r.servings)&&r.servings>0&&r.servings<=1000;
  let score=(favorites.has(r.key)?30:0)+(same?20:known?10:0);
  if(Number.isInteger(t)&&t>=0){score+=Math.max(0,20-Math.floor(t/5));if(mode==='quick')score+=Math.max(0,50-t);if(mode==='weekend'&&t>=40&&t<=120)score+=30;}
  if(mode==='collections'&&collections.has(r.key))score+=20;
  rows.push({key:r.key,title:r.title,servings:r.servings,total_minutes:t,score,reasons:[favorites.has(r.key)?'Din favorit':null,mode==='collections'&&collections.has(r.key)?'Fra dine samlinger':null,mode==='weekend'&&Number.isInteger(t)&&t>=40&&t<=120?'God tid til weekendmad':null,same?'Passer til portionsvalget':known?'Kendt portionsgrundlag':null,Number.isInteger(t)&&t>=0?t+' min. i alt':null].filter(Boolean)});
 }
 return rows.sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title,'da-DK')||a.key.localeCompare(b.key)).slice(0,12);
}


// Private durable workspace accepts references and user-created book names, never recipe bodies.
export const personalWorkspacePath='/api/account/integrations/mambeno/workspace';
const exactFields=(v,fields)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k));
export const emptyPersonalWorkspace=()=>({meals:[],collections:emptyPersonalCollections()});
export function validatePersonalWorkspace(v){
 if(!exactFields(v,['meals','collections'])||!Array.isArray(v.meals)||v.meals.length>84||!exactFields(v.collections,['favorites','books']))invalid();
 const ids=new Set(),counts=new Map();
 const meals=v.meals.map(m=>{
  if(!exactFields(m,['id','date','slot','key','revision','servings'])||!key(m.key)||!mealSlots.includes(m.slot)||m.id!==[m.date,m.slot,m.key].join('|')||ids.has(m.id))invalid();
  mealDate(m.date);targetServings(m.servings);revision({source_modified_at:m.revision});ids.add(m.id);
  const k=m.date+'|'+m.slot,n=(counts.get(k)??0)+1;if(n>12)invalid();counts.set(k,n);
  return {id:m.id,date:m.date,slot:m.slot,key:m.key,revision:m.revision,servings:m.servings};
 });
 const keys=(rows,max)=>{if(!Array.isArray(rows)||rows.length>max||rows.some(k=>!key(k))||new Set(rows).size!==rows.length)invalid();return [...rows];};
 const favorites=keys(v.collections.favorites,200),bookIds=new Set(),names=new Set();
 if(!Array.isArray(v.collections.books)||v.collections.books.length>20)invalid();
 const books=v.collections.books.map(b=>{
  if(!exactFields(b,['id','name','keys']))invalid();
  bookId(b.id);const name=bookName(b.name),fold=name.toLocaleLowerCase('da-DK');
  if(bookIds.has(b.id)||names.has(fold))invalid();bookIds.add(b.id);names.add(fold);
  return {id:b.id,name,keys:keys(b.keys,100)};
 });
 return {meals,collections:{favorites,books}};
}
export function personalWorkspaceSnapshot(v){
 if(!exactFields(v,['format','version','workspace'])||v.format!=='vk-personal-workspace-v1'||!Number.isSafeInteger(v.version)||v.version<0)invalid();
 return {format:v.format,version:v.version,workspace:validatePersonalWorkspace(v.workspace)};
}

// Display-only recipe facts; absent durations stay unknown, never fabricated.
export function personalRecipeFacts(detail){
 const r=personalCatalogDetail(detail,detail?.key);
 const valid=n=>Number.isInteger(n)&&n>=0;
 return [
  {label:'Originale portioner',value:Number.isInteger(r.servings)&&r.servings>0?r.servings:null,unit:'portioner'},
  {label:'Køkkentid',value:valid(r.timing.first_minutes)?r.timing.first_minutes:null,unit:'min.'},
  {label:'Ventetid',value:valid(r.timing.second_minutes)?r.timing.second_minutes:null,unit:'min.'},
  {label:'Samlet tid',value:valid(r.timing.total_minutes)?r.timing.total_minutes:null,unit:'min.'}
 ];
}
export function personalPortionInput(value){
 if(typeof value!=='string'||!/^\d{1,4}$/.test(value))return null;
 const n=Number(value);return n>=1&&n<=1000?n:null;
}

// Display-only summary of already authorized weekly references; never recover hidden titles.
export function personalWeekSummary(planned){
 if(!Array.isArray(planned))invalid();
 const ready=planned.filter(e=>e.status==='ready');
 return {total:planned.length,ready:ready.length,unavailable:planned.length-ready.length,portions:ready.reduce((sum,e)=>sum+targetServings(e.servings),0),days:new Set(ready.map(e=>mealDate(e.date))).size};
}
// A week must fit entirely inside the personal meal date domain.
export function personalWeekStart(value){
 const d=new Date(mealDate(value)+'T00:00:00Z');
 d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));
 const end=new Date(d);end.setUTCDate(end.getUTCDate()+6);
 return {from:mealDate(d.toISOString().slice(0,10)),to:mealDate(end.toISOString().slice(0,10))};
}
