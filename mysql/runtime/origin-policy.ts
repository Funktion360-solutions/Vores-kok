// Fixed origins only. No runtime switch to a public hostname.
export const LOCAL_ORIGIN='http://127.0.0.1:3100';
export const HTTPS_REHEARSAL_ORIGIN='https://voreskok.test:3443';
export type AppOrigin=typeof LOCAL_ORIGIN|typeof HTTPS_REHEARSAL_ORIGIN;
export function originPolicy(origin:AppOrigin){
 if(origin!==LOCAL_ORIGIN&&origin!==HTTPS_REHEARSAL_ORIGIN)throw Error('unsupported_origin');
 const secure=origin===HTTPS_REHEARSAL_ORIGIN;
 return Object.freeze({origin,secure,host:new URL(origin).host,callback:origin+'/auth/callback',session:secure?'__Host-vk_rehearsal_session':'vk_local_session',transaction:secure?'__Host-vk_rehearsal_tx':'vk_local_tx'});
}
export function sessionCookie(name:string,value:string,maxAge:number,secure:boolean){
 if(!/^(?:vk_local_(?:session|tx)|__Host-vk_rehearsal_(?:session|tx))$/.test(name)||!/^(?:[A-Za-z0-9_-]{43})?$/.test(value)||!Number.isInteger(maxAge)||maxAge<0||maxAge>28800||name.startsWith('__Host-')!==secure)throw Error('invalid_cookie');
 return name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+maxAge+(secure?'; Secure':'');
}
export function trustedRequest(policy:ReturnType<typeof originPolicy>,input:{remote:string|undefined;encrypted:boolean;host:string|undefined;origin:string|undefined;url:string|undefined;forwarded:boolean}){
 return input.remote==='127.0.0.1'&&input.encrypted===policy.secure&&!input.forwarded&&input.host===policy.host&&(!input.origin||input.origin===policy.origin)&&!!input.url&&input.url.startsWith('/')&&!input.url.startsWith('//')&&input.url.length<=8192&&!input.url.includes('\\');
}
