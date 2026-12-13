// Temporary fixture references only. Never persist or send to household meal-plan endpoints.
const keyPattern=/^fixture:[1-9]\d{0,9}$/;
const versionPattern=/^[a-f0-9]{64}$/;
const slots=['breakfast','lunch','dinner','snack'];
function day(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'2000-01-01'||value>'2100-12-31')throw Error('invalid_demo_plan_date');
 const time=Date.parse(value+'T00:00:00Z');if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==value)throw Error('invalid_demo_plan_date');return value;
}
function snapshot(report){
 const r=report?.cooking_preview;
 if(report?.format!=='vk-catalog-demo-detail-v1'||report.synthetic!==true||report.live_integration_enabled!==false||r?.format!=='vk-catalog-cooking-preview-v1'||r.source!=='fixture'||r.synthetic!==true||r.live_integration_enabled!==false||typeof r.id!=='string'||!keyPattern.test(r.id)||typeof r.version!=='string'||!versionPattern.test(r.version)||typeof r.title!=='string')throw Error('invalid_demo_plan_source');
 return r;
}
function servings(n){if(!Number.isInteger(n)||n<1||n>1000)throw Error('invalid_demo_plan_servings');return n;}
export function addDemoMeal(entries,report,date,slot,target){
 const r=snapshot(report);day(date);servings(target);
 if(!slots.includes(slot)||r.servings!==target)throw Error('invalid_demo_plan_meal');
 const id=[date,slot,r.id].join('|');
 if(entries.some(e=>e.id===id))throw Error('duplicate_demo_meal');
 if(entries.length>=84||entries.filter(e=>e.date===date&&e.slot===slot).length>=12)throw Error('demo_plan_limit');
 return [...entries,{id,date,slot,key:r.id,version:r.version,servings:target}];
}
export function removeDemoMeal(entries,id){return entries.filter(e=>e.id!==id);}
export function demoWeek(entries,from,to,reports){
 day(from);day(to);if(to<from)throw Error('invalid_demo_plan_date');
 return entries.filter(e=>e.date>=from&&e.date<=to).slice().sort((a,b)=>a.date.localeCompare(b.date)||slots.indexOf(a.slot)-slots.indexOf(b.slot)||a.key.localeCompare(b.key)).map(e=>{
  let r;try{r=snapshot(reports.get(e.key));}catch{return {...e,title:null,status:'unavailable'};}
  if(r.id!==e.key||r.version!==e.version)return {...e,title:null,status:'changed'};
  return {...e,title:r.title,status:'ready'};
 });
}
