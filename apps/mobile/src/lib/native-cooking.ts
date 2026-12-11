export type CookTimer={id:number;label:string;remaining:number;deadline:number|null;done:boolean};
export function startTimer(id:number,label:string,seconds:number,now:number):CookTimer{
 if(!Number.isInteger(seconds)||seconds<1||seconds>172800||!Number.isFinite(now))throw new Error('invalid_timer');
 return {id,label:label.slice(0,100),remaining:seconds,deadline:now+seconds*1000,done:false};
}
export function tickTimer(t:CookTimer,now:number):CookTimer{
 if(t.deadline===null||t.done)return t;
 const remaining=Math.max(0,Math.min(t.remaining,Math.ceil((t.deadline-now)/1000)));
 return remaining===0?{...t,remaining:0,deadline:null,done:true}:remaining===t.remaining?t:{...t,remaining};
}
export function toggleTimer(t:CookTimer,now:number):CookTimer{
 const next=tickTimer(t,now);if(next.done)return next;
 return {...next,deadline:next.deadline===null?now+next.remaining*1000:null};
}
export function clock(seconds:number){return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');}
export function recipeSearch<T extends {title:string;source_name?:string|null}>(rows:T[],query:string){const q=query.trim().normalize('NFC').toLowerCase();return rows.filter(r=>(r.title+' '+(r.source_name??'')).normalize('NFC').toLowerCase().includes(q));}
