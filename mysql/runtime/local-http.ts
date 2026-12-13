import {readFileSync} from 'node:fs';
import {createServer,type IncomingMessage,type ServerResponse} from 'node:http';
import {createServer as createHttpsServer} from 'node:https';
import {TLSSocket} from 'node:tls';
import {HTTPS_REHEARSAL_ORIGIN,originPolicy,sessionCookie,trustedRequest} from './origin-policy.ts';
import {inviteIntent,inviteTransactions,type InviteIntent} from './invite-intent.ts';
import {mobilePairing} from './mobile-pairing.ts';
import {MAX_MEDIA_BODY} from './media-service.ts';
import {RecipeError} from './recipe-service.ts';
import type {VerifiedIdentity} from './sessions.ts';
import {LOCAL_ORIGIN,type LoginProvider} from './oidc-local.ts';

const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const uuidPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
type Route='households'|'recipes'|'meal-plan'|'shopping-lists'|'shopping-items'|'pantry'|'shopping-prices'|'documents';
export type HouseholdAction='members'|'rename'|'invites'|'invite-create'|'invite-revoke'|'invite-accept'|'member-role'|'member-remove'|'transfer';
export type CookbookAction='list'|'create'|'update'|'delete'|'items'|'item-add'|'item-remove'|'favorites'|'favorite-add'|'favorite-remove';
export type HeritageAction='people'|'person-save'|'person-delete'|'stories'|'story-save'|'story-delete'|'notes'|'note-save'|'note-delete';
export type MealAction='create'|'update'|'delete'|'copy-week';
export type ShoppingAction='create-list'|'rename-list'|'archive-list'|'add-item'|'edit-item'|'delete-item'|'check-item'|'preview-plan'|'generate-list'|'preview-merge'|'approve-merge';
export type PantryAction='locations'|'location-save'|'location-delete'|'item-create'|'item-update'|'item-consume'|'item-delete'|'expiry';
export type CommerceAction='save-document'|'get-document'|'spending'|'price-overview'|'save-price';
export type ProviderAction='search'|'preview'|'import';
export type AccountAction='profile'|'update-profile'|'sessions'|'revoke-session'|'revoke-others'|'shortcuts'|'update-shortcuts';
export interface LocalDependencies {
  recipeShopping?(actor:string,h:string,r:string,action:'preview'|'generate'|'append',input:unknown):Promise<unknown>;
  recipeCollectionState?(actor:string,h:string,r:string):Promise<unknown>;
  recipeLibrary?(actor:string,h:string,params:URLSearchParams):Promise<unknown>;
  mambenoStatus?(actor:string,h:string):Promise<unknown>;
  providerAdmin?(actor:string,h:string,params:URLSearchParams):Promise<unknown>;
  providerHistory?(actor:string,h:string,method:'GET'|'POST',input?:unknown):Promise<unknown>;
  demoCatalog?(actor:string,h:string,params:URLSearchParams,key?:string):Promise<unknown>;
  demoShopping?(actor:string,h:string,input:unknown):Promise<unknown>;
  homey?(actor:string,h:string,action:'status'|'emit',input?:unknown):Promise<unknown>;
  smartScan?(actor:string,h:string,action:'scan'|'approve',input:unknown):Promise<unknown>;
  planner?(actor:string,h:string,action:'propose'|'approve',input:unknown):Promise<unknown>;
  offers?(actor:string,h:string,action:'list'|'register'|'compare',target:string|undefined,input:unknown):Promise<unknown>;
  events?(actor:string,action:'list'|'get'|'save'|'archive',h:string,key:string|undefined,input:unknown):Promise<unknown>;
  media?(actor:string,action:'list'|'upload'|'update',h:string,r:string|undefined,m:string|undefined,body:unknown):Promise<unknown>;
  mediaFile?(actor:string,h:string,r:string,m:string):Promise<{bytes:Buffer;mime:string}>;
  onboard?(identity:VerifiedIdentity,intent:InviteIntent):Promise<string>;
  account?(actor:string,token:string,action:AccountAction,input:unknown):Promise<unknown>;
  personalWorkspace?(actor:string,token:string,method:'GET'|'PUT',input?:unknown):Promise<unknown>;
  personalCatalog?(actor:string,token:string,selector:string|undefined,params:URLSearchParams):Promise<unknown>;
  membershipAccount?(actor:string,token:string,method:'GET'|'POST'|'DELETE',input?:unknown):Promise<unknown>;
  membershipAdmin?(actor:string,token:string,params:URLSearchParams):Promise<unknown>;
  membershipReview?(actor:string,token:string,method:'GET'|'POST',target:string,input?:unknown):Promise<unknown>;
  health?():{status:string};
  mobilePilot?:boolean;
  provider:LoginProvider;
  issue(identity:VerifiedIdentity):Promise<string|null>;
  resolve(token:string|undefined):Promise<string|null>;
  revoke(token:string|undefined):Promise<void>;
  read(actor:string,route:Route,args:string[]):Promise<unknown>;
  assistant?(actor:string,h:string,body:unknown):Promise<unknown>;
  recipeProvider?(actor:string,action:ProviderAction,h:string,target:number|undefined,query:string):Promise<unknown>;
  commerce?(actor:string,action:CommerceAction,h:string,target:string|undefined,item:string|undefined,body:unknown):Promise<unknown>;
  pantry?(actor:string,action:PantryAction,h:string,target:string|undefined,body:unknown):Promise<unknown>;
  shopping?(actor:string,action:ShoppingAction,h:string,l:string|undefined,i:string|undefined,body:unknown):Promise<unknown>;
  meal?(actor:string,action:MealAction,h:string,target:string|undefined,body:unknown):Promise<unknown>;
  heritage?(actor:string,action:HeritageAction,h:string,r:string|undefined,target:string|undefined,body:unknown):Promise<unknown>;
  cookbook?(actor:string,action:CookbookAction,h:string,c:string|undefined,r:string|undefined,body:unknown):Promise<unknown>;
  household?(actor:string,action:HouseholdAction,h:string,target:string|undefined,body:unknown):Promise<unknown>;
  recipe?(actor:string,method:'GET'|'POST'|'PUT'|'ARCHIVE'|'VERSIONS',household:string,recipe:string|undefined,body:unknown):Promise<unknown>;
}
function cookie(req:IncomingMessage,name:string):string|undefined {
  const values=(req.headers.cookie??'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'=')).map(x=>x.slice(name.length+1));
  return values.length===1&&tokenPattern.test(values[0])?values[0]:undefined;
}
function json(res:ServerResponse,status:number,value:unknown){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));}
function redirect(res:ServerResponse,url:string,cookies:string[]=[]){res.writeHead(303,{'Location':url,'Set-Cookie':cookies});res.end();}
function query(url:URL,key:string):string {
  const v=url.searchParams.getAll(key);if(v.length!==1||!v[0])throw new Error('Invalid query');return v[0];
}
function uuid(s:string){if(!uuidPattern.test(s))throw new Error('Invalid UUID');return s;}
function date(s:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<'2000-01-01'||s>'2100-12-31')throw new Error('Invalid date');const t=Date.parse(s+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s)throw new Error('Invalid date');return t;}
function routeFor(url:URL):{route:Route;args:string[]} | null {
  if(url.pathname==='/api/households')return {route:'households',args:[]};
  const match=/^\/api\/households\/([^/]+)\/(recipes|meal-plan|shopping-lists|shopping-items|pantry|shopping-prices|documents)$/.exec(url.pathname);
  if(!match)return null;
  const h=uuid(match[1]),route=match[2] as Route;
  if(route==='meal-plan'){const from=query(url,'from'),to=query(url,'to');const span=date(to)-date(from);if(span<0||span>31*86400000)throw new Error('Invalid date range');return {route,args:[h,from,to]};}
  if(route==='shopping-items'||route==='shopping-prices')return {route,args:[h,uuid(query(url,'list'))]};
  if(route==='documents'){const kind=query(url,'kind');if(kind!=='receipt'&&kind!=='flyer')throw new Error('Invalid kind');return {route,args:[h,kind]};}
  return {route,args:[h]};
}
async function body(req:IncomingMessage,limit=65536):Promise<unknown>{
 if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')throw new RecipeError(415,'json_required');
 const parts:Buffer[]=[];let size=0;
 for await(const chunk of req){const b=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);size+=b.length;if(size>limit)throw new RecipeError(413,'body_too_large');parts.push(b);}
 try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw new RecipeError(400,'invalid_json');}
}
const uiAssets=new Map([
 ['/assets/homey-panel.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/homey-panel.js',import.meta.url))}],
 ['/assets/receipt-editor.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/receipt-editor.js',import.meta.url))}],
 ['/assets/receipt-parser.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/receipt-parser.js',import.meta.url))}],
 ['/assets/event-editor.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/event-editor.js',import.meta.url))}],
 ['/assets/cook-workspace.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/cook-workspace.js',import.meta.url))}],
 ['/assets/cook-workspace-state.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/cook-workspace-state.js',import.meta.url))}],
 ['/assets/recipe-editor.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/recipe-editor.js',import.meta.url))}],
 ['/join',{type:'text/html; charset=utf-8',body:readFileSync(new URL('./ui/join.html',import.meta.url))}],
 ['/assets/join.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/join.js',import.meta.url))}],
 ['/app',{type:'text/html; charset=utf-8',body:readFileSync(new URL('./ui/index.html',import.meta.url))}],
 ['/assets/kitchen.css',{type:'text/css; charset=utf-8',body:readFileSync(new URL('./ui/kitchen.css',import.meta.url))}],
 ['/assets/catalog-plan.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/catalog-plan.js',import.meta.url))}],
 ['/assets/personal-catalog-state.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/personal-catalog-state.js',import.meta.url))}],
 ['/assets/management-state.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/management-state.js',import.meta.url))}],
 ['/assets/brand-mark.svg',{type:'image/svg+xml',body:readFileSync(new URL('./ui/brand-mark.svg',import.meta.url))}],
 ['/assets/kitchen.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/kitchen.js',import.meta.url))}],
 ['/assets/navigation-icons.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/navigation-icons.js',import.meta.url))}],
 ['/assets/shortcut-state.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/shortcut-state.js',import.meta.url))}],
 ['/assets/cook-center.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/cook-center.js',import.meta.url))}],
 ['/assets/cook-timing.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/cook-timing.js',import.meta.url))}],
 ['/assets/cook-state.js',{type:'text/javascript; charset=utf-8',body:readFileSync(new URL('./ui/cook-state.js',import.meta.url))}],
 ['/assets/tokens.css',{type:'text/css; charset=utf-8',body:readFileSync(new URL('../../packages/ui/tokens.css',import.meta.url))}]
]);
export function localServer(deps:LocalDependencies,rehearsal?:{key:Buffer;cert:Buffer}) {
  const policy=originPolicy(rehearsal?HTTPS_REHEARSAL_ORIGIN:LOCAL_ORIGIN);
  const origin=policy.origin,SESSION=policy.session,TX=policy.transaction;
  const setCookie=(name:string,value:string,maxAge:number)=>sessionCookie(name,value,maxAge,policy.secure);
  const pairing=mobilePairing(deps.resolve);
  const invitations=inviteTransactions();
  let mediaUploads=0;
  const handler=async(req:IncomingMessage,res:ServerResponse)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'");
    const forwarded=Object.keys(req.headers).some(k=>k==='forwarded'||k.startsWith('x-forwarded-')||k.startsWith('cf-')||k==='x-real-ip');
    if(!trustedRequest(policy,{remote:req.socket.remoteAddress,encrypted:req.socket instanceof TLSSocket&&req.socket.encrypted,host:req.headers.host,origin:req.headers.origin,url:req.url,forwarded}))return json(res,403,{error:'forbidden'});
    if(policy.secure)res.setHeader('Strict-Transport-Security','max-age=300');
    let url:URL;try{url=new URL(req.url,origin);}catch{return json(res,400,{error:'invalid_request'});}
    if(url.origin!==origin)return json(res,403,{error:'forbidden'});
    try {
      // A rehearsal is not a trusted proxy and never exposes local diagnostics or simulator endpoints.
      if(policy.secure&&(url.pathname==='/health/local'||url.pathname.startsWith('/api/mobile/')||url.pathname.includes('/recipe-provider/')||url.pathname.endsWith('/assistant')))return json(res,404,{error:'not_found'});
      if(req.method==='GET'&&url.pathname==='/health/local'&&deps.health){
        const health=deps.health();return json(res,health.status==='ok'?200:503,health);
      }
      // Separate read-only simulator API. Existing browser cookie and mutation routes unchanged.
      if(url.pathname.startsWith('/api/mobile/')){
        if(!deps.mobilePilot)return json(res,403,{error:'mobile_pilot_disabled'});
        if(url.pathname==='/api/mobile/pair'&&req.method==='POST'){
          if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          const parent=cookie(req,SESSION),actor=await deps.resolve(parent);
          if(!actor)return json(res,401,{error:'authentication_required'});
          return json(res,201,{data:pairing.issue(parent,actor)});
        }
        // Native transport only, never accept ambient browser credentials.
        if(req.headers.origin||req.headers.cookie)return json(res,403,{error:'forbidden'});
        if(url.pathname==='/api/mobile/exchange'&&req.method==='POST'){
          const input=await body(req);
          if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==1||!Object.hasOwn(input,'code'))return json(res,400,{error:'invalid_request'});
          return json(res,200,{data:await pairing.exchange((input as {code:unknown}).code)});
        }
        const bearer=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization??'')?.[1];
        const actor=await pairing.resolve(bearer);
        if(url.pathname==='/api/mobile/logout'&&req.method==='POST'){pairing.revoke(bearer);return json(res,200,{data:{ok:true}});}
        if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'});
        const detail=/^\/api\/mobile\/households\/([^/]+)\/recipes\/([^/]+)$/.exec(url.pathname);
        if(detail&&deps.recipe){
          if(!uuidPattern.test(detail[1])||!uuidPattern.test(detail[2]))return json(res,400,{error:'invalid_request'});
          const values=url.searchParams.getAll('servings');
          if([...url.searchParams.keys()].some(k=>k!=='servings')||values.length>1||values.length===1&&(!/^[1-9]\d{0,3}$/.test(values[0])||Number(values[0])>1000))return json(res,400,{error:'invalid_request'});
          return json(res,200,{data:await deps.recipe(actor,'GET',detail[1],detail[2],values.length?Number(values[0]):undefined)});
        }
        const mapped=new URL('/api/'+url.pathname.slice('/api/mobile/'.length)+url.search,origin);
        let route;try{route=routeFor(mapped);}catch{return json(res,400,{error:'invalid_request'});}
        if(!route||!['households','recipes','meal-plan','shopping-lists','shopping-items','pantry'].includes(route.route))return json(res,404,{error:'not_found'});
        return json(res,200,{data:await deps.read(actor,route.route,route.args)});
      }
      if(req.method==='GET'&&uiAssets.has(url.pathname)){
        const asset=uiAssets.get(url.pathname)!;
        res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
        res.writeHead(200,{'Content-Type':asset.type});return res.end(asset.body);
      }
      if(req.method==='GET'&&url.pathname==='/')return json(res,200,{service:'Vores Kok local staging',login:'/auth/start',app:'/app',households:'/api/households'});
      if(req.method==='POST'&&url.pathname==='/auth/invite/start'){
        if(!deps.onboard)return json(res,403,{error:'onboarding_disabled'});
        if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
        const intent=inviteIntent(await body(req));
        const tx=await deps.provider.start();invitations.put(tx.binding,intent);
        res.setHeader('Set-Cookie',setCookie(TX,tx.binding,300));
        return json(res,200,{data:{url:tx.url}});
      }
      if(req.method==='GET'&&url.pathname==='/auth/start'){
        const tx=await deps.provider.start();return redirect(res,tx.url,[setCookie(TX,tx.binding,300)]);
      }
      if(req.method==='GET'&&url.pathname==='/auth/callback'){
        const binding=cookie(req,TX);res.setHeader('Set-Cookie',setCookie(TX,'',0));
        if(!binding)return json(res,401,{error:'login_failed'});
        const pending=invitations.take(binding);
        // Never downgrade an expired invitation callback into ordinary login.
        if(pending?.expired)return redirect(res,'/join?status=failed',[setCookie(TX,'',0)]);
        let identity:VerifiedIdentity;try{identity=await deps.provider.finish(binding,url);}catch{return pending?redirect(res,'/join?status=failed',[setCookie(TX,'',0)]):json(res,401,{error:'login_failed'});}
        let token:string|null;
        if(pending){
          if(!deps.onboard)return json(res,403,{error:'onboarding_disabled'});
          try{token=await deps.onboard(identity,pending.intent);}catch{return redirect(res,'/join?status=failed',[setCookie(TX,'',0)]);}
        }else token=await deps.issue(identity);
        if(!token)return json(res,403,{error:'identity_not_linked'});
        pairing.revokeParent(cookie(req,SESSION));await deps.revoke(cookie(req,SESSION));
        return redirect(res,'/app',[setCookie(TX,'',0),setCookie(SESSION,token,28800)]);
      }
      if(req.method==='POST'&&url.pathname==='/auth/logout'){
        if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
        pairing.revokeParent(cookie(req,SESSION));await deps.revoke(cookie(req,SESSION));res.setHeader('Set-Cookie',setCookie(SESSION,'',0));return json(res,200,{ok:true});
      }
      const actor=await deps.resolve(cookie(req,SESSION));
      if(!actor)return json(res,401,{error:'authentication_required'});
      if(deps.events){
        const m=/^\/api\/households\/([^/]+)\/events(?:\/([^/]+)(\/archive)?)?$/.exec(url.pathname);
        if(m){
          const [,h,key,archive]=m;if(!uuidPattern.test(h)||(key&&!uuidPattern.test(key)))return json(res,400,{error:'invalid_request'});
          let action:'list'|'get'|'save'|'archive'|undefined;
          if(req.method==='GET'&&!archive)action=key?'get':'list';
          if(req.method==='POST'&&!key||req.method==='PUT'&&key&&!archive)action='save';
          if(req.method==='POST'&&key&&archive)action='archive';
          if(!action)return json(res,405,{error:'method_not_allowed'});
          if(req.method!=='GET'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          return json(res,req.method==='POST'&&!key?201:200,{data:await deps.events(actor,action,h,key,req.method==='GET'?undefined:await body(req))});
        }
      }
      if(deps.media){
        const library=/^\/api\/households\/([^/]+)\/media$/.exec(url.pathname);
        const m=/^\/api\/households\/([^/]+)\/recipes\/([^/]+)\/media(?:\/([^/]+)(\/file)?)?$/.exec(url.pathname);
        if(library||m){
          const h=(library??m)![1],r=m?.[2],key=m?.[3],file=m?.[4];
          if(!uuidPattern.test(h)||(r&&!uuidPattern.test(r))||(key&&!uuidPattern.test(key)))return json(res,400,{error:'invalid_request'});
          if(req.method==='GET'&&!key)return json(res,200,{data:await deps.media(actor,'list',h,r,undefined,undefined)});
          if(req.method==='GET'&&r&&key&&file&&deps.mediaFile){
            const result=await deps.mediaFile(actor,h,r,key);
            const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'} as Record<string,string>)[result.mime];
            if(!ext)throw new RecipeError(415,'unsupported_media');
            res.setHeader('Cross-Origin-Resource-Policy','same-origin');
            res.writeHead(200,{'Content-Type':result.mime,'Content-Length':result.bytes.length,'Content-Disposition':(ext==='pdf'?'attachment':'inline')+'; filename="vores-kok-'+key+'.'+ext+'"'});
            return res.end(result.bytes);
          }
          if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          if(req.method==='POST'&&r&&!key){
            if(mediaUploads>=2)return json(res,429,{error:'media_busy'});
            mediaUploads++;try{return json(res,201,{data:await deps.media(actor,'upload',h,r,undefined,await body(req,MAX_MEDIA_BODY))});}finally{mediaUploads--;}
          }
          if(req.method==='PATCH'&&r&&key&&!file)return json(res,200,{data:await deps.media(actor,'update',h,r,key,await body(req))});
          return json(res,405,{error:'method_not_allowed'});
        }
      }
      if(deps.homey){
        const m=/^\/api\/households\/([^/]+)\/homey(?:\/(emit))?$/.exec(url.pathname);
        if(m){
          if(policy.secure)return json(res,404,{error:'not_found'});
          if(!uuidPattern.test(m[1]))return json(res,400,{error:'invalid_request'});
          if(req.method==='GET'&&!m[2])return json(res,200,{data:await deps.homey(actor,m[1],'status')});
          if(req.method==='POST'&&m[2]){
            if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
            return json(res,200,{data:await deps.homey(actor,m[1],'emit',await body(req))});
          }
          return json(res,405,{error:'method_not_allowed'});
        }
      }
      {
        const m=/^\/api\/account\/integrations\/mambeno\/admin\/cases\/([^/]+)$/.exec(url.pathname);
        if(m){
          if(policy.secure||!deps.membershipReview)return json(res,404,{error:'not_found'});
          if(req.method!=='GET'&&req.method!=='POST')return json(res,405,{error:'method_not_allowed'});
          if(url.search||!uuidPattern.test(m[1]))return json(res,400,{error:'invalid_request'});
          if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          const token=cookie(req,SESSION);if(!token)return json(res,401,{error:'authentication_required'});
          return json(res,200,{data:await deps.membershipReview(actor,token,req.method,m[1],req.method==='POST'?await body(req,2048):undefined)});
        }
      }
      {
        const base='/api/account/integrations/mambeno/catalog';
        if(url.pathname===base||url.pathname.startsWith(base+'/')){
          // Personal catalog is independent of household membership and admin roles.
          // Production must explicitly supply the trusted personal catalog dependency.
          if(policy.secure||!deps.personalCatalog)return json(res,404,{error:'not_found'});
          if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'});
          const selector=url.pathname===base?undefined:url.pathname.slice(base.length+1);
          if(selector!==undefined&&selector!=='categories'&&!/^mambeno:[1-9][0-9]{0,9}$/.test(selector))return json(res,400,{error:'invalid_request'});
          if(selector!==undefined&&url.search)return json(res,400,{error:'invalid_request'});
          for(const k of url.searchParams.keys())if(!['q','ingredient','category','max_minutes','sort','page','page_size'].includes(k)||url.searchParams.getAll(k).length!==1)return json(res,400,{error:'invalid_request'});
          const token=cookie(req,SESSION);if(!token)return json(res,401,{error:'authentication_required'});
          const result=await deps.personalCatalog(actor,token,selector,url.searchParams);
          if(await deps.resolve(token)!==actor)return json(res,401,{error:'authentication_required'});
          return json(res,200,{data:result});
        }
      }
      if(url.pathname==='/api/account/integrations/mambeno/workspace'){
        if(policy.secure||!deps.personalWorkspace)return json(res,404,{error:'not_found'});
        if(req.method!=='GET'&&req.method!=='PUT')return json(res,405,{error:'method_not_allowed'});
        if(url.search)return json(res,400,{error:'invalid_request'});
        if(req.method==='PUT'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
        const token=cookie(req,SESSION);if(!token)return json(res,401,{error:'authentication_required'});
        const result=await deps.personalWorkspace(actor,token,req.method,req.method==='PUT'?await body(req,65536):undefined);
        if(await deps.resolve(token)!==actor)return json(res,401,{error:'authentication_required'});
        return json(res,200,{data:result});
      }
      if(url.pathname==='/api/account/integrations/mambeno/admin'){
        if(policy.secure||!deps.membershipAdmin)return json(res,404,{error:'not_found'});
        if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'});
        const token=cookie(req,SESSION);if(!token)return json(res,401,{error:'authentication_required'});
        return json(res,200,{data:await deps.membershipAdmin(actor,token,url.searchParams)});
      }
      if(url.pathname==='/api/account/integrations/mambeno'){
        if(policy.secure||!deps.membershipAccount)return json(res,404,{error:'not_found'});
        if(req.method!=='GET'&&req.method!=='POST'&&req.method!=='DELETE')return json(res,405,{error:'method_not_allowed'});
        if(url.search)return json(res,400,{error:'invalid_request'});
        if(req.method!=='GET'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
        const token=cookie(req,SESSION);if(!token)return json(res,401,{error:'authentication_required'});
        return json(res,200,{data:await deps.membershipAccount(actor,token,req.method,req.method!=='GET'?await body(req,1024):undefined)});
      }
      if(deps.account&&url.pathname==='/api/account/shortcuts'){
        if(url.search)return json(res,400,{error:'invalid_request'});
        if(req.method!=='GET'&&req.method!=='PUT')return json(res,405,{error:'method_not_allowed'});
        if(req.method==='PUT'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
        const token=cookie(req,SESSION);if(!token)return json(res,401,{error:'authentication_required'});
        return json(res,200,{data:await deps.account(actor,token,req.method==='GET'?'shortcuts':'update-shortcuts',req.method==='PUT'?await body(req):undefined)});
      }
      if(deps.account){
        const m=/^\/api\/account(?:\/(sessions)(?:\/([a-f0-9]{64}|others))?)?$/.exec(url.pathname);
        if(m){
          let action:AccountAction|undefined;
          if(!m[1]&&req.method==='GET')action='profile';
          if(!m[1]&&req.method==='PATCH')action='update-profile';
          if(m[1]&&!m[2]&&req.method==='GET')action='sessions';
          if(m[2]==='others'&&req.method==='DELETE')action='revoke-others';
          if(m[2]&&m[2]!=='others'&&req.method==='DELETE')action='revoke-session';
          if(!action)return json(res,405,{error:'method_not_allowed'});
          if(req.method!=='GET'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          const token=cookie(req,SESSION);if(!token)return json(res,401,{error:'authentication_required'});
          const payload=action==='update-profile'?await body(req):action==='revoke-session'?m[2]:undefined;
          return json(res,200,{data:await deps.account(actor,token,action,payload)});
        }
      }
      if(deps.assistant){
        const m=/^\/api\/households\/([^/]+)\/assistant$/.exec(url.pathname);
        if(m&&req.method==='POST'){
          if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          if(!uuidPattern.test(m[1]))return json(res,400,{error:'invalid_request'});
          return json(res,200,{data:await deps.assistant(actor,m[1],await body(req))});
        }
      }
      {
        const m=/^\/api\/households\/([^/]+)\/recipe-provider\/mambeno\/status$/.exec(url.pathname);
        if(m){
          if(policy.secure||!deps.mambenoStatus)return json(res,404,{error:'not_found'});
          if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'});
          if(!uuidPattern.test(m[1])||url.search)return json(res,400,{error:'invalid_request'});
          return json(res,200,{data:await deps.mambenoStatus(actor,m[1])});
        }
      }
      {
        const m=/^\/api\/households\/([^/]+)\/recipe-library$/.exec(url.pathname);
        if(m){
          if(!deps.recipeLibrary)return json(res,404,{error:'not_found'});
          if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'});
          return json(res,200,{data:await deps.recipeLibrary(actor,m[1],url.searchParams)});
        }
      }
      {
        const m=/^\/api\/households\/([^/]+)\/recipe-provider\/catalog-demo\/shopping-preview$/.exec(url.pathname);
        if(m){
          if(policy.secure||!deps.demoShopping)return json(res,404,{error:'not_found'});
          if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'});
          if(!uuidPattern.test(m[1])||url.search)return json(res,400,{error:'invalid_request'});
          if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          return json(res,200,{data:await deps.demoShopping(actor,m[1],await body(req,32768))});
        }
      }
      {
        const m=/^\/api\/households\/([^/]+)\/recipe-provider\/catalog-demo(?:\/(fixture:[1-9][0-9]{0,9}))?$/.exec(url.pathname);
        if(m){
          if(policy.secure||!deps.demoCatalog)return json(res,404,{error:'not_found'});
          if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'});
          if(!uuidPattern.test(m[1]))return json(res,400,{error:'invalid_request'});
          return json(res,200,{data:await deps.demoCatalog(actor,m[1],url.searchParams,m[2])});
        }
      }
      {
        const m=/^\/api\/households\/([^/]+)\/recipe-provider\/administration$/.exec(url.pathname);
        if(m){
          if(policy.secure||!deps.providerAdmin)return json(res,404,{error:'not_found'});
          if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'});
          if(!uuidPattern.test(m[1]))return json(res,400,{error:'invalid_request'});
          for(const k of url.searchParams.keys())if(k!=='scenario'||url.searchParams.getAll(k).length!==1)return json(res,400,{error:'invalid_request'});
          return json(res,200,{data:await deps.providerAdmin(actor,m[1],url.searchParams)});
        }
      }
      {
        const m=/^\/api\/households\/([^/]+)\/recipe-provider\/history$/.exec(url.pathname);
        if(m){
          if(policy.secure||!deps.providerHistory)return json(res,404,{error:'not_found'});
          if(req.method!=='GET'&&req.method!=='POST')return json(res,405,{error:'method_not_allowed'});
          if(!uuidPattern.test(m[1])||url.search)return json(res,400,{error:'invalid_request'});
          if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          return json(res,200,{data:await deps.providerHistory(actor,m[1],req.method,req.method==='POST'?await body(req):undefined)});
        }
      }
      if(deps.recipeProvider){
        const m=/^\/api\/households\/([^/]+)\/recipe-provider\/(fixture|mambeno)(?:\/([0-9]+)(\/import)?)?$/.exec(url.pathname);
        if(m){
          const [,h,provider,target,importPath]=m;
          if(!uuidPattern.test(h))return json(res,400,{error:'invalid_request'});
          if(provider!=='fixture')return json(res,403,{error:'live_provider_not_authorized'});
          let action:ProviderAction|undefined;
          if(!target&&req.method==='GET')action='search';
          if(target&&!importPath&&req.method==='GET')action='preview';
          if(target&&importPath&&req.method==='POST')action='import';
          if(action){
            if(action==='import'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
            const q=url.searchParams.getAll('q');if(q.length>1)return json(res,400,{error:'invalid_request'});
            const value=target?Number(target):undefined;
            if(value!==undefined&&(!Number.isInteger(value)||value<1||value>2147483647))return json(res,400,{error:'invalid_request'});
            if(action==='import'){const input=await body(req);if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length)return json(res,400,{error:'invalid_request'});}
            return json(res,200,{data:await deps.recipeProvider(actor,action,h,value,q[0]??'')});
          }
        }
      }
      if(deps.offers){
        const m=/^\/api\/households\/([^/]+)\/offers(?:\/compare\/([^/]+))?$/.exec(url.pathname);
        if(m){
          const [,h,target]=m;if(!uuidPattern.test(h)||(target&&!uuidPattern.test(target)))return json(res,400,{error:'invalid_request'});
          if(req.method==='GET'&&!target){let date;try{date=query(url,'as_of');}catch{return json(res,400,{error:'invalid_request'});}return json(res,200,{data:await deps.offers(actor,h,'list',undefined,date)});}
          if(req.method==='POST'){
            if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
            return json(res,target?200:201,{data:await deps.offers(actor,h,target?'compare':'register',target,await body(req))});
          }
          return json(res,405,{error:'method_not_allowed'});
        }
      }
      if(deps.smartScan){
        const m=/^\/api\/households\/([^/]+)\/smartscan\/(scan|approve)$/.exec(url.pathname);
        if(m){if(policy.secure)return json(res,404,{error:'not_found'});if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'});if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});if(!uuidPattern.test(m[1]))return json(res,400,{error:'invalid_request'});
         if(m[2]==='scan'){if(mediaUploads>=2)return json(res,429,{error:'media_busy'});mediaUploads++;try{return json(res,200,{data:await deps.smartScan(actor,m[1],'scan',await body(req,MAX_MEDIA_BODY))});}finally{mediaUploads--;}}
         return json(res,201,{data:await deps.smartScan(actor,m[1],'approve',await body(req))});
        }
      }
      if(deps.commerce){
        const m=/^\/api\/households\/([^/]+)\/(documents|spending|shopping-lists)(?:\/([^/]+)(?:\/prices(?:\/([^/]+))?)?)?$/.exec(url.pathname);
        if(m){
          const [,h,section,target,item]=m;let action:CommerceAction|undefined;
          if(section==='documents'&&!target&&req.method==='POST')action='save-document';
          if(section==='documents'&&target&&url.pathname.endsWith('/documents/'+target)&&req.method==='GET')action='get-document';
          if(section==='spending'&&!target&&req.method==='GET')action='spending';
          if(section==='shopping-lists'&&target&&url.pathname.includes('/prices')){
            if(!item&&req.method==='GET')action='price-overview';
            if(item&&req.method==='PUT')action='save-price';
          }
          if(action){
            if(req.method!=='GET'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
            if(!uuidPattern.test(h)||(target&&!uuidPattern.test(target))||(item&&!uuidPattern.test(item)))return json(res,400,{error:'invalid_request'});
            let payload:unknown;
            if(action==='spending'){try{payload={from:query(url,'from'),to:query(url,'to')};}catch{return json(res,400,{error:'invalid_request'});}}
            else if(req.method!=='GET')payload=await body(req);
            return json(res,action==='save-document'?201:200,{data:await deps.commerce(actor,action,h,target,item,payload)});
          }
        }
      }
      if(deps.pantry){
        const m=/^\/api\/households\/([^/]+)\/pantry\/(locations|items|expiry)(?:\/([^/]+)(\/consume)?)?$/.exec(url.pathname);
        if(m){
          const [,h,section,target,consume]=m;let action:PantryAction|undefined;
          if(section==='locations'&&!consume){
            if(!target&&req.method==='GET')action='locations';
            if((!target&&req.method==='POST')||(target&&req.method==='PUT'))action='location-save';
            if(target&&req.method==='DELETE')action='location-delete';
          }
          if(section==='items'){
            if(!target&&req.method==='POST')action='item-create';
            if(target&&!consume&&req.method==='PUT')action='item-update';
            if(target&&!consume&&req.method==='DELETE')action='item-delete';
            if(target&&consume&&req.method==='POST')action='item-consume';
          }
          if(section==='expiry'&&!target&&req.method==='GET')action='expiry';
          if(action){
            if(req.method!=='GET'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
            if(!uuidPattern.test(h)||(target&&!uuidPattern.test(target)))return json(res,400,{error:'invalid_request'});
            let payload:unknown;
            if(action==='expiry'){try{payload=query(url,'as_of');date(payload as string);}catch{return json(res,400,{error:'invalid_request'});}}
            else if(req.method!=='GET'&&action!=='location-delete')payload=await body(req);
            return json(res,req.method==='POST'&&!target?201:200,{data:await deps.pantry(actor,action,h,target,payload)});
          }
        }
      }
      if(deps.shopping){
        const merge=/^\/api\/households\/([^/]+)\/shopping-lists\/([^/]+)\/merge\/(preview|approve)$/.exec(url.pathname);
        if(merge){
          if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'});
          if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          if(!uuidPattern.test(merge[1])||!uuidPattern.test(merge[2])||url.search)return json(res,400,{error:'invalid_request'});
          return json(res,200,{data:await deps.shopping(actor,merge[3]==='preview'?'preview-merge':'approve-merge',merge[1],merge[2],undefined,await body(req))});
        }
        const m=/^\/api\/households\/([^/]+)\/shopping-lists(?:\/([^/]+)(?:\/items(?:\/([^/]+)(\/checked)?)?)?)?$/.exec(url.pathname);
        if(m){
          const [,h,l,i,checked]=m,items=l&&url.pathname.startsWith('/api/households/'+h+'/shopping-lists/'+l+'/items');
          let action:ShoppingAction|undefined;
          if(!l&&req.method==='POST')action='create-list';
          if(l==='preview-plan'&&!items&&req.method==='POST')action='preview-plan';
          if(l==='generate'&&!items&&req.method==='POST')action='generate-list';
          if(l&&!items&&req.method==='PATCH')action='rename-list';
          if(l&&!items&&req.method==='DELETE')action='archive-list';
          if(items&&!i&&req.method==='POST')action='add-item';
          if(items&&i&&!checked&&req.method==='PUT')action='edit-item';
          if(items&&i&&!checked&&req.method==='DELETE')action='delete-item';
          if(items&&i&&checked&&req.method==='PATCH')action='check-item';
          if(action){
            if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
            if(!uuidPattern.test(h)||(l&&!['preview-plan','generate'].includes(l)&&!uuidPattern.test(l))||(i&&!uuidPattern.test(i)))return json(res,400,{error:'invalid_request'});
            const payload=req.method==='DELETE'?undefined:await body(req);
            return json(res,['create-list','generate-list','add-item'].includes(action)?201:200,{data:await deps.shopping(actor,action,h,l,i,payload)});
          }
        }
      }
      if(deps.planner){
        const m=/^\/api\/households\/([^/]+)\/planner\/(propose|approve)$/.exec(url.pathname);
        if(m){
          if(policy.secure)return json(res,404,{error:'not_found'});
          if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'});
          if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          if(!uuidPattern.test(m[1]))return json(res,400,{error:'invalid_request'});
          return json(res,m[2]==='approve'?201:200,{data:await deps.planner(actor,m[1],m[2] as 'propose'|'approve',await body(req))});
        }
      }
      if(deps.meal){
        const m=/^\/api\/households\/([^/]+)\/meal-plan(?:\/([^/]+))?$/.exec(url.pathname);
        if(m){
          const [,h,target]=m;
          let action:MealAction|undefined;
          if(!target&&req.method==='POST')action='create';
          if(target==='copy-week'&&req.method==='POST')action='copy-week';
          if(target&&target!=='copy-week'&&req.method==='PUT')action='update';
          if(target&&target!=='copy-week'&&req.method==='DELETE')action='delete';
          if(action){
            if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
            if(!uuidPattern.test(h)||(target&&target!=='copy-week'&&!uuidPattern.test(target)))return json(res,400,{error:'invalid_request'});
            return json(res,action==='create'||action==='copy-week'?201:200,{data:await deps.meal(actor,action,h,target,await body(req))});
          }
        }
      }
      if(deps.heritage){
        const person=/^\/api\/households\/([^/]+)\/people(?:\/([^/]+))?$/.exec(url.pathname);
        const child=/^\/api\/households\/([^/]+)\/recipes\/([^/]+)\/(stories|notes)(?:\/([^/]+))?$/.exec(url.pathname);
        let action:HeritageAction|undefined,h='',r:string|undefined,target:string|undefined;
        if(person){h=person[1];target=person[2];
          if(!target&&req.method==='GET')action='people';
          if((!target&&req.method==='POST')||(target&&req.method==='PUT'))action='person-save';
          if(target&&req.method==='DELETE')action='person-delete';
        }else if(child){h=child[1];r=child[2];target=child[4];const story=child[3]==='stories';
          if(!target&&req.method==='GET')action=story?'stories':'notes';
          if((!target&&req.method==='POST')||(target&&req.method==='PUT'))action=story?'story-save':'note-save';
          if(target&&req.method==='DELETE')action=story?'story-delete':'note-delete';
        }
        if(action){
          if(req.method!=='GET'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          if(!uuidPattern.test(h)||(r&&!uuidPattern.test(r))||(target&&!uuidPattern.test(target)))return json(res,400,{error:'invalid_request'});
          const payload=req.method==='POST'||req.method==='PUT'?await body(req):undefined;
          return json(res,req.method==='POST'?201:200,{data:await deps.heritage(actor,action,h,r,target,payload)});
        }
      }
      if(deps.cookbook){
        const m=/^\/api\/households\/([^/]+)\/(collections|favorites)(?:\/([^/]+)(?:\/items(?:\/([^/]+))?)?)?$/.exec(url.pathname);
        if(m){
          const [,h,section,c,r]=m;
          const items=section==='collections'&&c&&url.pathname.startsWith('/api/households/'+h+'/collections/'+c+'/items');
          let action:CookbookAction|undefined;
          if(section==='collections'){
            if(!c&&req.method==='GET')action='list';
            if(!c&&req.method==='POST')action='create';
            if(c&&!items&&req.method==='PATCH')action='update';
            if(c&&!items&&req.method==='DELETE')action='delete';
            if(items&&!r&&req.method==='GET')action='items';
            if(items&&r&&req.method==='PUT')action='item-add';
            if(items&&r&&req.method==='DELETE')action='item-remove';
          }else if(!url.pathname.includes('/items')){
            if(!c&&req.method==='GET')action='favorites';
            if(c&&req.method==='PUT')action='favorite-add';
            if(c&&req.method==='DELETE')action='favorite-remove';
          }
          if(action){
            if(req.method!=='GET'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
            if(!uuidPattern.test(h)||(c&&!uuidPattern.test(c))||(r&&!uuidPattern.test(r)))return json(res,400,{error:'invalid_request'});
            const payload=req.method==='POST'||req.method==='PATCH'?await body(req):undefined;
            return json(res,action==='create'?201:200,{data:await deps.cookbook(actor,action,h,c,r,payload)});
          }
        }
      }
      if(deps.household){
        let action:HouseholdAction|undefined,h='',target:string|undefined;
        const match=/^\/api\/households\/([^/]+)(?:\/(members|invites|transfer)(?:\/([^/]+))?)?$/.exec(url.pathname);
        if(url.pathname==='/api/invites/accept'&&req.method==='POST')action='invite-accept';
        else if(match){
          h=match[1];const section=match[2];target=match[3];
          if(!section&&req.method==='PATCH')action='rename';
          if(section==='members'&&!target&&req.method==='GET')action='members';
          if(section==='members'&&target&&req.method==='PATCH')action='member-role';
          if(section==='members'&&target&&req.method==='DELETE')action='member-remove';
          if(section==='invites'&&!target&&req.method==='GET')action='invites';
          if(section==='invites'&&!target&&req.method==='POST')action='invite-create';
          if(section==='invites'&&target&&req.method==='DELETE')action='invite-revoke';
          if(section==='transfer'&&!target&&req.method==='POST')action='transfer';
        }
        if(action){
          if(req.method!=='GET'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          if((action!=='invite-accept'&&!uuidPattern.test(h))||(target&&!uuidPattern.test(target)))return json(res,400,{error:'invalid_request'});
          const payload=req.method==='POST'||req.method==='PATCH'?await body(req):undefined;
          return json(res,action==='invite-create'?201:200,{data:await deps.household(actor,action,h,target,payload)});
        }
      }
      {
        const m=/^\/api\/households\/([^/]+)\/recipes\/([^/]+)\/personal-state$/.exec(url.pathname);
        if(m){
          if(!deps.recipeCollectionState)return json(res,404,{error:'not_found'});
          if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'});
          if(!uuidPattern.test(m[1])||!uuidPattern.test(m[2])||url.search)return json(res,400,{error:'invalid_request'});
          return json(res,200,{data:await deps.recipeCollectionState(actor,m[1],m[2])});
        }
      }
      {
        const m=/^\/api\/households\/([^/]+)\/recipes\/([^/]+)\/shopping\/(preview|generate|append)$/.exec(url.pathname);
        if(m){
          if(!deps.recipeShopping)return json(res,404,{error:'not_found'});
          if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'});
          if(req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          if(!uuidPattern.test(m[1])||!uuidPattern.test(m[2])||url.search)return json(res,400,{error:'invalid_request'});
          const action=m[3] as 'preview'|'generate'|'append';
          return json(res,action==='preview'?200:201,{data:await deps.recipeShopping(actor,m[1],m[2],action,await body(req))});
        }
      }
      const versionsMatch=/^\/api\/households\/([^/]+)\/recipes\/([^/]+)\/versions$/.exec(url.pathname);
      if(deps.recipe&&versionsMatch&&req.method==='GET'){
        const [,h,r]=versionsMatch;if(!uuidPattern.test(h)||!uuidPattern.test(r))return json(res,400,{error:'invalid_request'});
        return json(res,200,{data:await deps.recipe(actor,'VERSIONS',h,r,undefined)});
      }
      const recipeMatch=/^\/api\/households\/([^/]+)\/recipes(?:\/([^/]+)(\/archive)?)?$/.exec(url.pathname);
      if(deps.recipe&&recipeMatch){
        const [,h,r,archive]=recipeMatch;
        const method=req.method;
        if((method==='POST'&&!r)||(method==='GET'&&r&&!archive)||(method==='PUT'&&r&&!archive)||(method==='POST'&&r&&archive)){
          if(method!=='GET'&&req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
          if(!uuidPattern.test(h)||(r&&!uuidPattern.test(r)))return json(res,400,{error:'invalid_request'});
          let payload:unknown;
          if(method==='GET'){
            const values=url.searchParams.getAll('servings');
            if(values.length>1||(values.length===1&&!/^[1-9]\d{0,3}$/.test(values[0])))return json(res,400,{error:'invalid_request'});
            payload=values.length?Number(values[0]):undefined;
          }else payload=await body(req);
          const result=await deps.recipe(actor,archive?'ARCHIVE':method,h,r,payload);
          return json(res,method==='POST'&&!r?201:200,{data:result});
        }
      }
      if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'});
      let parsed:ReturnType<typeof routeFor>;try{parsed=routeFor(url);}catch{return json(res,400,{error:'invalid_request'});}
      if(!parsed)return json(res,404,{error:'not_found'});
      return json(res,200,{data:await deps.read(actor,parsed.route,parsed.args)});
    }catch(error){if(!res.headersSent){if(error instanceof RecipeError)json(res,error.status,{error:error.message});else json(res,503,{error:'service_unavailable'});}else res.end();}
  };
  const server=rehearsal?createHttpsServer({key:rehearsal.key,cert:rehearsal.cert,minVersion:'TLSv1.2'},handler):createServer(handler);
  server.requestTimeout=15000;server.headersTimeout=10000;server.maxConnections=20;
  return server;
}
