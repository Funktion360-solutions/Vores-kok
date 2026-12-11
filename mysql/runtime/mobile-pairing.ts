import {createHash,randomBytes} from 'node:crypto';
import {RecipeError} from './recipe-service.ts';
const valid=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
const hash=(s:string)=>createHash('sha256').update(s,'ascii').digest('hex');
const token=()=>randomBytes(32).toString('base64url');
const denied=()=>new RecipeError(401,'mobile_session_invalid');
type Entry={parent:string;actor:string;expires:number};
/** Local simulator pilot only. Never expose this pairing protocol over a network. */
export function mobilePairing(resolve:(parent:string|undefined)=>Promise<string|null>,now=()=>Date.now()){
 const codes=new Map<string,Entry>(),sessions=new Map<string,Entry>();
 function prune(){const t=now();for(const map of [codes,sessions])for(const [k,v] of map)if(v.expires<=t)map.delete(k);}
 async function check(e:Entry|undefined){if(!e||e.expires<=now()||await resolve(e.parent)!==e.actor||e.expires<=now())throw denied();return e;}
 return {
  issue(parent:string|undefined,actor:string){
   if(!valid(parent))throw denied();prune();
   for(const [k,v] of codes)if(v.parent===parent)codes.delete(k);
   if(codes.size>=64)throw new RecipeError(429,'mobile_pairing_limit');
   const code=token();codes.set(hash(code),{parent,actor,expires:now()+120000});return {code,expires_in:120};
  },
  async exchange(code:unknown){
   prune();if(!valid(code))throw denied();
   const key=hash(code),entry=codes.get(key);codes.delete(key); // single use before await
   const e=await check(entry);prune();
   for(const [k,v] of sessions)if(v.parent===e.parent)sessions.delete(k);
   if(sessions.size>=64)throw new RecipeError(429,'mobile_pairing_limit');
   const bearer=token();sessions.set(hash(bearer),{...e,expires:now()+900000});return {token:bearer,expires_in:900};
  },
  async resolve(bearer:unknown){
   prune();if(!valid(bearer))throw denied();const k=hash(bearer),e=sessions.get(k);
   try{const entry=await check(e);if(sessions.get(k)!==entry)throw denied();return entry.actor;}catch(error){sessions.delete(k);throw error;}
  },
  revoke(bearer:unknown){if(valid(bearer))sessions.delete(hash(bearer));},
  revokeParent(parent:unknown){if(!valid(parent))return;for(const map of [codes,sessions])for(const [k,v] of map)if(v.parent===parent)map.delete(k);}
 };
}
