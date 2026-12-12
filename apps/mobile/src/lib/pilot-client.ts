// Explicit local simulator transport; never reuse legacy Supabase sessions.
export const PILOT_ORIGIN = 'http://127.0.0.1:3100';
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
function id(value: string) { if (!UUID.test(value)) throw new Error('invalid_id'); return value; }
export type PilotHousehold = { id: string; name: string; role: 'owner'|'admin'|'member'|'viewer' };
export type PilotRecipe = { id:string; title:string; servings:number|null; total_minutes:number|null; source_name?:string|null };
export type PilotDetail = PilotRecipe & { description:string|null; version:number; scaled_servings?:number; ingredients:{id:string;name:string;quantity:string|null;quantity_max:string|null;unit:string|null;unit_code:string|null}[];steps:{id:string;body:string;timer_seconds:number|null}[] };
export type PilotMeal = {id:string;title:string;plan_date:string;slot:string;servings:number|null};
export type PilotStock = {id:string;name:string;quantity:string|null;unit:string|null;unit_code:string|null;location_name:string;best_before:string|null};
export type PilotList = {id:string;name:string};
export type PilotItem = {id:string;name:string;quantity:string|null;unit:string|null;unit_code:string|null;checked:number|boolean};
export class PilotError extends Error { constructor(readonly status:number){super('pilot_request_failed');} }
type Fetcher = typeof fetch;
export class PilotClient {
 private token: string|null = null;
 private expires = 0;
 private generation = 0;
 constructor(private readonly request:Fetcher=fetch,private readonly now=()=>Date.now()) {}
 get connected(){return this.token!==null&&this.expires>this.now();}
 clear(){this.generation++;this.token=null;this.expires=0;}
 private async call<T>(path:string,method:'GET'|'POST'='GET',body?:unknown,auth=true):Promise<T>{
  if(auth&&!this.connected){this.clear();throw new PilotError(401);}
  const generation=this.generation;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  try{
   const res=await this.request(PILOT_ORIGIN+'/api/mobile/'+path,{method,signal:controller.signal,credentials:'omit',redirect:'error',headers:{Accept:'application/json',...(auth?{Authorization:'Bearer '+this.token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
   if(generation!==this.generation)throw new Error('pilot_session_changed');
   if(!res.ok){if(res.status===401)this.clear();throw new PilotError(res.status);}
   const raw:unknown=await res.json();if(generation!==this.generation)throw new Error('pilot_session_changed');if(!raw||typeof raw!=='object'||!('data' in raw))throw new Error('invalid_response');return raw.data as T;
  }finally{clearTimeout(timer);}
 }
 async pair(code:string){
  this.clear();const c=code.trim();if(!TOKEN.test(c))throw new PilotError(400);
  const generation=this.generation;
  const r=await this.call<{token:string;expires_in:number}>('exchange','POST',{code:c},false);
  if(generation!==this.generation)throw new Error('pilot_session_changed');
  if(!TOKEN.test(r.token)||r.expires_in!==900)throw new Error('invalid_session');
  this.token=r.token;this.expires=this.now()+r.expires_in*1000;
 }
 async logout(){const generation=this.generation;try{if(this.connected)await this.call('logout','POST');}finally{if(generation===this.generation)this.clear();}}
 households(){return this.call<PilotHousehold[]>('households');}
 recipes(h:string){return this.call<PilotRecipe[]>('households/'+id(h)+'/recipes');}
 recipe(h:string,r:string,servings?:number){if(servings!==undefined&&(!Number.isInteger(servings)||servings<1||servings>1000))throw new Error('invalid_servings');return this.call<PilotDetail>('households/'+id(h)+'/recipes/'+id(r)+(servings===undefined?'':'?servings='+servings));}
 plan(h:string,from:string,to:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to))throw new Error('invalid_date');return this.call<PilotMeal[]>('households/'+id(h)+'/meal-plan?from='+from+'&to='+to);}
 pantry(h:string){return this.call<PilotStock[]>('households/'+id(h)+'/pantry');}
 lists(h:string){return this.call<PilotList[]>('households/'+id(h)+'/shopping-lists');}
 items(h:string,l:string){return this.call<PilotItem[]>('households/'+id(h)+'/shopping-items?list='+id(l));}
}
