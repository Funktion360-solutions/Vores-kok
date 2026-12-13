import {createHash} from 'node:crypto';
import {RecipeError} from './recipe-service.ts';
import {accountFields} from './account-service.ts';
export type InviteIntent={digest:string;display_name:string};
export function inviteIntent(input:unknown):InviteIntent{
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['token','display_name'].includes(k)))throw new RecipeError(400,'invalid_invitation');
 const {token,display_name}=input as {token:unknown;display_name:unknown};
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new RecipeError(400,'invalid_invitation');
 return {digest:createHash('sha256').update(token,'ascii').digest('hex'),...accountFields({display_name})};
}
export function inviteTransactions(now=()=>Date.now()){
 const pending=new Map<string,{intent:InviteIntent;expires:number}>();
 function prune(){for(const [k,v] of pending)if(v.expires<=now())pending.delete(k);}
 return {
  put(binding:string,intent:InviteIntent){prune();if(pending.size>=128||pending.has(binding))throw new RecipeError(429,'invitation_login_limit');pending.set(binding,{intent,expires:now()+300000});},
  take(binding:string){const entry=pending.get(binding);pending.delete(binding);if(!entry)return null;return entry.expires<=now()?{expired:true as const}:{expired:false as const,intent:entry.intent};}
 };
}
