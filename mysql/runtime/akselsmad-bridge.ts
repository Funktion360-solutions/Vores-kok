import type {Pool,RowDataPacket} from 'mysql2/promise';
import {RecipeError,recipeFields,importAkselsMadRecipe} from './recipe-service.ts';
const ORIGIN='https://akselsmad.dk',PATH='/api/kitchen-bridge';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const slug=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const unavailable=()=>new RecipeError(503,'akselsmad_unavailable');
const invalid=()=>new RecipeError(400,'invalid_akselsmad_request');
function obj(x:unknown){if(!x||typeof x!=='object'||Array.isArray(x))throw unavailable();return x as Record<string,unknown>;}
function str(x:unknown,max:number,required=false){if(typeof x!=='string'||x.length>max||required&&!x.trim())throw unavailable();return x;}
function rev(x:unknown){if(typeof x!=='number'||!Number.isInteger(x)||x<1||x>2147483647)throw unavailable();return x;}
function key(x:unknown){if(typeof x!=='string'||!uuid.test(x))throw invalid();return x;}
function link(s:unknown,section:string){const value=str(s,160,true);if(!slug.test(value))throw unavailable();return ORIGIN+'/'+section+'/'+value;}
function list(x:unknown,max:number){if(!Array.isArray(x)||x.length>max)throw unavailable();return x;}
function summary(x:unknown){const r=obj(x);return {id:key(r.id),revision:rev(r.revision),title:str(r.title,200,true),category:str(r.category,100),description:str(r.description,12000),url:link(r.slug,'opskrifter')};}
export function catalog(x:unknown){
 const r=obj(x);if(r.format!=='akselsmad-catalog-v1')throw unavailable();
 return {recipes:list(r.recipes,50).map(summary),articles:list(r.articles,50).map(raw=>{const a=obj(raw);if(a.kind!=='blog'&&a.kind!=='guide')throw unavailable();return {kind:a.kind,title:str(a.title,250,true),excerpt:str(a.excerpt,4000),category:str(a.category,100),url:link(a.slug,a.kind==='blog'?'blog':'guides')};})};
}
export function publishedRecipe(x:unknown,expected:string){
 const envelope=obj(x);if(envelope.format!=='akselsmad-recipe-v1')throw unavailable();const r=obj(envelope.recipe),s=summary(r);if(s.id!==expected)throw unavailable();
 const ingredients=list(r.ingredients,200).map(raw=>{const i=obj(raw);if(i.quantity!==null&&(typeof i.quantity!=='number'||!Number.isFinite(i.quantity)))throw unavailable();return {name:i.name,quantity:i.quantity===null?null:String(i.quantity),unit:i.unit,preparation:i.preparation};});
 const steps=list(r.steps,100).map(raw=>{const s=obj(raw);return {body:s.body,timer_seconds:s.timer_seconds};});
 const input={title:s.title,description:s.description,category_name:s.category,cuisine:r.cuisine,servings:r.servings,yield_unit:r.yield_unit,prep_minutes:r.prep_minutes,cook_minutes:r.cook_minutes,difficulty:r.difficulty===''?null:r.difficulty,tag_names:r.tags,ingredients,steps};
 // Fail closed rather than silently truncate, round quantities or convert unsupported values.
 const validated=recipeFields(input);
 return {summary:s,input,preview:{...validated,ingredients:validated.ingredients??[],steps:validated.steps??[]}};
}
export function akselsmadBridge(db:Pool,request:typeof fetch=fetch){
 let active=0;
 async function get(id?:string){
  if(active>=2)throw new RecipeError(429,'akselsmad_busy');active++;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
   const url=new URL(PATH,ORIGIN);if(id)url.searchParams.set('id',key(id));
   const res=await request(url,{redirect:'error',signal:controller.signal,headers:{Accept:'application/json'},cache:'no-store',credentials:'omit'});
   if(res.status===404)throw new RecipeError(404,'akselsmad_not_found');
   if(!res.ok||!res.body||!res.headers.get('content-type')?.includes('application/json'))throw unavailable();
   const reader=res.body.getReader(),parts:Uint8Array[]=[];let size=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2*1024*1024){await reader.cancel();throw unavailable();}parts.push(value);}}finally{reader.releaseLock();}
   return JSON.parse(Buffer.concat(parts).toString('utf8'));
  }catch(e){if(e instanceof RecipeError)throw e;throw unavailable();}finally{clearTimeout(timer);active--;}
 }
 return async(a:string,h:string,action:'catalog'|'preview'|'import',id?:string,input?:unknown)=>{
  const [m]=await db.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE user_id=? AND household_id=?',[key(a),key(h)]);
  if(!m.length)throw new RecipeError(404,'not_found');
  if(action==='import'&&!['owner','admin','member'].includes(m[0].role))throw new RecipeError(403,'forbidden');
  if(action==='catalog')return catalog(await get());
  const recipe=publishedRecipe(await get(key(id)),key(id));
  if(action==='preview')return {summary:recipe.summary,recipe:recipe.preview};
  const v=obj(input);if(Object.keys(v).length!==2||v.confirm!==true||!Number.isInteger(v.revision))throw invalid();
  if(v.revision!==recipe.summary.revision)throw new RecipeError(409,'publication_changed');
  return importAkselsMadRecipe(db,a,h,recipe.summary.id,recipe.summary.revision,recipe.input);
 };
}
