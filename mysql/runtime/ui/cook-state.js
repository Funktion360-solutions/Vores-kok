// Pure timer state; absolute deadlines avoid accumulating interval drift.
export const MAX_SECONDS=172800;
export function newTimer(id,label,seconds,now){
 if(!Number.isInteger(seconds)||seconds<1||seconds>MAX_SECONDS||!Number.isFinite(now))throw new RangeError('timer_duration');
 return {id,label:String(label).slice(0,100),total:seconds,remaining:seconds,endsAt:now+seconds*1000,done:false};
}
export function tickTimer(t,now){
 if(t.done||t.endsAt===null)return t;
 const remaining=Math.max(0,Math.min(t.total,Math.ceil((t.endsAt-now)/1000)));
 if(remaining===0)return {...t,remaining:0,endsAt:null,done:true};
 return remaining===t.remaining?t:{...t,remaining};
}
export function toggleTimer(t,now){
 const next=tickTimer(t,now);if(next.done)return next;
 return next.endsAt===null?{...next,endsAt:now+next.remaining*1000}:{...next,endsAt:null};
}
export function formatClock(seconds){
 const s=Math.max(0,Math.ceil(seconds)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),r=String(s%60).padStart(2,'0');
 return h?h+':'+String(m).padStart(2,'0')+':'+r:m+':'+r;
}
export function moveStep(index,delta,length){return Math.max(0,Math.min(length,index+delta));}
export function timerSuggestions(step){
 if(!step)return [];
 const values=new Set();
 if(Number.isInteger(step.timer_seconds)&&step.timer_seconds>0&&step.timer_seconds<=MAX_SECONDS)values.add(step.timer_seconds);
 // Only explicit numeric durations; suggestions require a manual start.
 const pattern=/(?:^|[^\p{L}\p{N}.,])(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|til)\s*(\d+(?:[.,]\d+)?))?\s*(timer|time|minutter|minut|min\.?|sekunder|sekund|sek\.?)(?![\p{L}\p{N}])/giu;
 for(const m of step.body.matchAll(pattern)){
  const a=Number(m[1].replace(',','.')),b=m[2]?Number(m[2].replace(',','.')):a;
  const unit=m[3].toLowerCase(),s=Math.round(Math.max(a,b)*(unit.startsWith('t')?3600:unit.startsWith('m')?60:1));
  if(Number.isInteger(s)&&s>=1&&s<=MAX_SECONDS)values.add(s);
 }
 return [...values].slice(0,8);
}
