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
