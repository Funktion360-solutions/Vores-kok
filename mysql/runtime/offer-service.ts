import {randomUUID} from 'node:crypto';
import type {Pool,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
import {dateValue} from './meal-plan-service.ts';
import {documentFields,saveDocument,priceSignature} from './commerce-service.ts';
import {parseQuantity} from './shopping-calculation.ts';
import {getUnit,resolveUnit} from '../../packages/domain/src/units.ts';
const invalid=()=>new RecipeError(400,'invalid_offer');
const missing=()=>new RecipeError(404,'not_found');
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const id=(v:unknown)=>{if(typeof v!=='string'||!uuid.test(v))throw invalid();return v;};
const nameKey=(s:string)=>s.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
function obj(v:unknown,keys:string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw invalid();return v as Record<string,unknown>;}
function txt(v:unknown,max:number){if(typeof v!=='string'||!v.trim()||[...v.trim()].length>max||/[\u0000-\u001f]/.test(v))throw invalid();return v.trim();}
function day(v:unknown){dateValue(v);return v as string;}
type Offer={document_id:string;line_id:string;store:string;name:string;quantity:number;unit:string;price_ore:number;valid_from:string;valid_to:string;membership:boolean};
type Item={id:string;name:string;quantity:string|null;unit:string|null;unit_code:string|null;checked:boolean|number};
export function manualOffer(input:unknown){
 const v=obj(input,['store','name','quantity','unit','price_ore','valid_from','valid_to','membership']);
 const unit=txt(v.unit,40),q=parseQuantity(v.quantity);
 if(q===null||q>10000000000n||!resolveUnit(unit)||typeof v.price_ore!=='number'||!Number.isSafeInteger(v.price_ore)||v.price_ore<0||v.price_ore>100000000||typeof v.membership!=='boolean')throw invalid();
 const from=day(v.valid_from),to=day(v.valid_to);if(from>to||dateValue(to)-dateValue(from)>31*86400000)throw invalid();
 return {store:txt(v.store,200),name:txt(v.name,200),quantity:Number(q)/10000,unit,price_ore:v.price_ore,valid_from:from,valid_to:to,membership:v.membership};
}
export async function registerOffer(db:Pool,a:string,h:string,input:unknown){
 const v=manualOffer(input),key=randomUUID();
 return saveDocument(db,a,h,{id:key,kind:'flyer',payload:{store:v.store,date:null,currency:'DKK',total_ore:null,lines:[{id:randomUUID(),name:v.name,quantity:v.quantity,unit:v.unit,price_ore:v.price_ore,kind:'product',valid_from:v.valid_from,valid_to:v.valid_to,membership:v.membership}]}});
}
function base(q:unknown,unit:string|null,code?:string|null){
 try{
 const d=code?getUnit(code):resolveUnit(unit),n=parseQuantity(q);if(!d||n===null||d.kind==='other')return null;
 if(code&&unit&&resolveUnit(unit)?.code!==d.code)return null;
 if(d.kind==='count')return {key:d.code,n:n*10000n};
 if(!d.toBase)return null;return {key:d.kind,n:n*BigInt(Math.round(d.toBase*10000))};
 }catch{return null;}
}
export function compareOffers(items:Item[],offers:Offer[],asOf:string,allowMember:boolean){
 day(asOf);
 const open=items.filter(i=>!i.checked),byName=new Map<string,Offer[]>();
 for(const o of offers){
  if(o.valid_from>asOf||o.valid_to<asOf||o.membership&&!allowMember)continue;
  const k=nameKey(o.name);const found=byName.get(k)??[];found.push(o);byName.set(k,found);
 }
 const rows=open.map(i=>{
  const demand=base(i.quantity,i.unit,i.unit_code),candidates=[];
  if(demand)for(const o of byName.get(nameKey(i.name))??[]){
   const pack=base(String(o.quantity),o.unit);if(!pack||pack.key!==demand.key)continue;
   const packs=(demand.n+pack.n-1n)/pack.n,total=packs*BigInt(o.price_ore);
   if(packs>10000n||total>100000000n)continue;
   candidates.push({...o,packs:Number(packs),total_ore:Number(total)});
  }
  candidates.sort((a,b)=>a.total_ore-b.total_ore||a.store.localeCompare(b.store,'da')||a.line_id.localeCompare(b.line_id));
  return {id:i.id,name:i.name,quantity:i.quantity,unit:i.unit,unit_code:i.unit_code,signature:priceSignature(i),candidates:candidates.slice(0,5),reason:demand?'no_exact_offer':'quantity_or_unit_unknown'};
 });
 const stores=new Map<string,number>(),covered=rows.filter(r=>r.candidates.length);
 for(const r of covered){const best=r.candidates[0];stores.set(best.store,(stores.get(best.store)??0)+best.total_ore);}
 return {as_of:asOf,include_membership:allowMember,rows,open_count:open.length,matched_count:covered.length,unmatched_count:open.length-covered.length,estimated_total_ore:covered.reduce((n,r)=>n+r.candidates[0].total_ore,0),stores:[...stores].map(([store,total_ore])=>({store,total_ore})),source:'household_registered_flyers'};
}
async function membership(db:Pool,a:string,h:string){
 const [rows]=await db.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE user_id=? AND household_id=?',[id(a),id(h)]);if(!rows.length)throw missing();
}
async function readOffers(db:Pool,a:string,h:string,asOf:string){
 await membership(db,a,h);
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT d.id,d.payload FROM vk_commerce_documents d JOIN household_members m ON m.household_id=d.household_id AND m.user_id=? WHERE d.household_id=? AND d.kind='flyer' ORDER BY d.created_at DESC,d.id LIMIT 501`,[a,h]);
 if(rows.length>500)throw new RecipeError(409,'offer_history_limit');
 const offers:Offer[]=[];
 for(const row of rows){
  try{
   const p=documentFields({id:row.id,kind:'flyer',payload:typeof row.payload==='string'?JSON.parse(row.payload):row.payload}).payload;
   if(!p.store||p.warnings.length)continue;
   for(const l of p.lines){
    if(l.kind!=='product'||l.warnings.length||l.quantity===null||!l.unit||l.price_ore===null||!l.valid_from||!l.valid_to||l.valid_from>asOf||l.valid_to<asOf)continue;
    if(offers.length>=5000)throw new RecipeError(409,'offer_limit');
    offers.push({document_id:row.id,line_id:l.id,store:p.store,name:l.name,quantity:l.quantity,unit:l.unit,price_ore:l.price_ore,valid_from:l.valid_from,valid_to:l.valid_to,membership:l.membership});
   }
  }catch(e){if(e instanceof RecipeError&&e.status===409)throw e;/* malformed legacy records are excluded */}
 }
 return offers;
}
export async function listOffers(db:Pool,a:string,h:string,asOf:unknown){
 const date=day(asOf),offers=await readOffers(db,a,h,date);
 return {as_of:date,source:'household_registered_flyers',offers:offers.slice(0,200),truncated:offers.length>200};
}
export async function optimizeOffers(db:Pool,a:string,h:string,l:string,input:unknown){
 const v=obj(input,['as_of','include_membership']),date=day(v.as_of);
 if(typeof v.include_membership!=='boolean')throw invalid();
 const offers=await readOffers(db,a,h,date);
 const [lists]=await db.execute<RowDataPacket[]>('SELECT l.id FROM shopping_lists l JOIN household_members m ON m.household_id=l.household_id AND m.user_id=? WHERE l.household_id=? AND l.id=? AND l.archived_at IS NULL',[a,h,id(l)]);
 if(!lists.length)throw missing();
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT i.id,i.name,i.quantity,i.unit,i.unit_code,i.checked FROM shopping_list_items i JOIN shopping_lists l ON l.id=i.list_id AND l.household_id=i.household_id AND l.archived_at IS NULL JOIN household_members m ON m.household_id=i.household_id AND m.user_id=? WHERE i.household_id=? AND i.list_id=? ORDER BY i.position,i.id LIMIT 501`,[a,h,l]);
 if(rows.length>500)throw new RecipeError(409,'item_limit');
 return compareOffers(rows as Item[],offers,date,v.include_membership);
}
