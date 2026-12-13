import type {Pool,RowDataPacket} from 'mysql2/promise';
import {RecipeError,recipeFields,importSyntheticRecipe} from './recipe-service.ts';
import {resolveUnit} from '../../packages/domain/src/units.ts';
import {FIXTURES} from './provider-fixtures.ts';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const fail=(s:number,c:string)=>new RecipeError(s,c);
export function providerMode(env:NodeJS.ProcessEnv=process.env):'disabled'|'fixture'{
 const mode=env.VK_RECIPE_PROVIDER_MODE??'disabled';
 if(mode!=='disabled'&&mode!=='fixture')throw fail(503,'live_provider_not_authorized');
 return mode;
}
function enabled(mode:string){if(mode!=='fixture')throw fail(403,'provider_disabled');}
function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw fail(400,'invalid_provider_record');return v as Record<string,unknown>;}
function txt(v:unknown,max:number):string{if(typeof v!=='string'||[...v].length>max||v.includes('\u0000'))throw fail(400,'invalid_provider_record');return v;}
function num(v:unknown,max:number){if(typeof v!=='number'||!Number.isInteger(v)||v<0||v>max)throw fail(400,'invalid_provider_record');return v;}
export function mapFixtureDto(raw:unknown){
 const r=record(raw),externalId=num(r.id,2147483647);
 if(externalId===0||r.imageUrl!==null||r.difficulty!==null||r.sourceUrl!=='')throw fail(400,'invalid_provider_record');
 if(!Array.isArray(r.ingredients)||r.ingredients.length>200||!Array.isArray(r.steps)||r.steps.length>100)throw fail(400,'invalid_provider_record');
 const warnings:string[]=[];
 const ingredients=r.ingredients.map(raw=>{
  const i=record(raw),name=txt(i.name,200),amount=txt(i.amount,80),unit=txt(i.unit,40),group=i.group==null?null:txt(i.group,120);
  if(i.linkedRecipeId!=null)warnings.push('linked_recipe_not_resolved');
  let q:string|null=null;
  if(i.quantity!==null&&i.quantity!==undefined){
   if(typeof i.quantity!=='number'||!Number.isFinite(i.quantity)||i.quantity<=0||i.quantity>=100000000||!/^\d+(?:\.\d{1,4})?$/.test(String(i.quantity)))warnings.push('quantity_requires_review');
   else q=String(i.quantity);
  }
  return {name,section:group,quantity:q,unit:unit||null,unit_code:resolveUnit(unit)?.code??null,original_text:[amount,unit,name].filter(Boolean).join(' ')};
 });
 const prep=num(r.prepTimeMinutes,20160),cook=num(r.cookTimeMinutes,20160),servings=num(r.servings,1000);
 // Upstream semantics: kitchen time + waiting time, not necessarily heat/cook time.
 const input={title:txt(r.title,200),description:txt(r.description,12000),servings:servings||null,prep_minutes:prep||null,cook_minutes:cook||null,difficulty:null,notes:txt(r.notes,20000),ingredients,steps:r.steps.map(s=>({body:txt(s,5000)}))};
 recipeFields(input);
 return {externalId,input,warnings:[...new Set(warnings)],timing_semantics:'kitchen_and_waiting_minutes',source_name:'Vores Kok synthetic provider'};
}
function findFixture(id:unknown){if(typeof id!=='number'||!Number.isInteger(id))throw fail(400,'invalid_provider_id');const r=FIXTURES.find(f=>f.id===id);if(!r)throw fail(404,'not_found');return r;}
async function member(db:Pool,a:string,h:string){
 if(!uuid.test(a)||!uuid.test(h))throw fail(400,'invalid_request');
 const [r]=await db.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE user_id=? AND household_id=?',[a,h]);if(!r.length)throw fail(404,'not_found');
}
export async function searchFixtures(db:Pool,a:string,h:string,mode:string,q:unknown){
 enabled(mode);await member(db,a,h);
 if(typeof q!=='string'||q.length>100)throw fail(400,'invalid_request');
 const query=q.trim().toLowerCase();
 return {mode:'fixture',items:FIXTURES.filter(r=>!query||[r.title,r.description,...r.ingredients.map(i=>i.name)].some(t=>t.toLowerCase().includes(query))).map(r=>({id:r.id,title:r.title,total_minutes:r.totalTimeMinutes,servings:r.servings,synthetic:true}))};
}
export async function previewFixture(db:Pool,a:string,h:string,mode:string,id:unknown){
 enabled(mode);await member(db,a,h);return {...mapFixtureDto(findFixture(id)),synthetic:true};
}
export async function importFixture(db:Pool,a:string,h:string,mode:string,id:unknown){
 enabled(mode);const r=mapFixtureDto(findFixture(id));
 if(r.warnings.length)throw fail(409,'provider_review_required');
 return importSyntheticRecipe(db,a,h,r.externalId,r.input);
}
