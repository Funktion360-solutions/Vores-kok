// Recipe estimates are descriptive, never automatic timer durations.
const minutes=v=>Number.isInteger(v)&&v>=0&&v<=40320?v:null;
export function timingOverview(timing){
 if(!timing||!['kitchen_and_waiting','prep_and_cook'].includes(timing.semantics))return null;
 const labels=timing.semantics==='kitchen_and_waiting'?['Køkkentid','Ventetid']:['Forberedelse','Tilberedning'];
 return [{label:labels[0],minutes:minutes(timing.first_minutes)},{label:labels[1],minutes:minutes(timing.second_minutes)},{label:'Samlet tid',minutes:minutes(timing.total_minutes)}];
}
export function timerProgress(timer){
 if(!Number.isInteger(timer?.total)||timer.total<1||!Number.isInteger(timer.remaining)||timer.remaining<0||timer.remaining>timer.total)return null;
 return {max:timer.total,value:timer.total-timer.remaining};
}
export function finishedTimerMessage(labels){
 if(!labels.length)return '';
 return labels.length===1?'Timer færdig: '+labels[0]:'Timere færdige: '+labels.join(' · ');
}
