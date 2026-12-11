// Pure multi-dish planning helpers. Estimates are not food-safety advice.
export const MAX_DISHES=8;
export function servingTimeline(dishes,serveAt){
 if(!Number.isFinite(serveAt)||!Array.isArray(dishes)||dishes.length>MAX_DISHES)throw new RangeError('invalid_plan');
 const ids=new Set();
 return dishes.map(d=>{
  if(typeof d.id!=='string'||ids.has(d.id))throw new RangeError('invalid_dish');
  ids.add(d.id);
  if(!Number.isInteger(d.offset)||d.offset< -720||d.offset>720||d.minutes!==null&&(!Number.isInteger(d.minutes)||d.minutes<0||d.minutes>40320))throw new RangeError('invalid_duration');
  const readyAt=serveAt+d.offset*60000;
  return {id:d.id,title:d.title,readyAt,startAt:d.minutes===null?null:readyAt-d.minutes*60000,minutes:d.minutes};
 }).sort((a,b)=>(a.startAt??Infinity)-(b.startAt??Infinity)||a.readyAt-b.readyAt||a.id.localeCompare(b.id));
}
export function completion(dishes){
 return dishes.reduce((acc,d)=>({ingredients:acc.ingredients+d.recipe.ingredients.length,prepared:acc.prepared+d.recipe.ingredients.filter(i=>d.checked.has(i.id)).length,steps:acc.steps+d.recipe.steps.length,completed:acc.completed+d.recipe.steps.filter(s=>d.completed.has(s.id)).length}),{ingredients:0,prepared:0,steps:0,completed:0});
}
export function localDateTimeValue(time){
 const d=new Date(time);if(!Number.isFinite(d.getTime()))throw new RangeError('invalid_date');
 const pad=n=>String(n).padStart(2,'0');
 return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());
}
export function parseLocalDateTime(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return null;
 const n=new Date(value).getTime();return Number.isFinite(n)&&localDateTimeValue(n)===value?n:null;
}
