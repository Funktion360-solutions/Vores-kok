import {ingredientKey,categorizeIngredient} from '../../packages/domain/src/shopping-classification.ts';
import {getUnit,resolveUnit} from '../../packages/domain/src/units.ts';
import {RecipeError} from './recipe-service.ts';
const SCALE=10000n,MAX=999999999999n;
export function parseQuantity(v:unknown):bigint|null{
 if(v==null)return null;
 if(typeof v!=='string'||!/^\d{1,8}(?:\.\d{1,4})?$/.test(v))throw new RecipeError(400,'invalid_quantity');
 const [w,f='']=v.split('.'),q=BigInt(w)*SCALE+BigInt(f.padEnd(4,'0'));
 if(q<=0n||q>MAX)throw new RecipeError(400,'invalid_quantity');return q;
}
function fmt(v:bigint){return (v/SCALE).toString()+'.'+(v%SCALE).toString().padStart(4,'0');}
const ceil=(n:bigint,d:bigint)=>(n+d-1n)/d;
type Source={name:string;quantity:string|null;quantity_max?:string|null;unit:string|null;unit_code:string|null;recipe_id?:string;servings?:number|null;base_servings?:number|null;is_scalable?:boolean|number};
type Bucket={key:string;name:string;unit:string|null;unit_code:string|null;quantity:bigint|null;sources:Set<string>};
function bucket(line:Source,stock=false):Bucket{
 const name=line.name.trim(),normalized=ingredientKey(name),def=getUnit(line.unit_code)??resolveUnit(line.unit);
 const raw=parseQuantity(stock?line.quantity:(line.quantity_max??line.quantity));
 let quantity=raw;
 const scalable=!stock&&Boolean(line.is_scalable)&&line.servings!=null&&line.base_servings!=null;
 const numerator=scalable?BigInt(line.servings!):1n,denominator=scalable?BigInt(line.base_servings!):1n;
 let code=def?.code??null,unit=def?.label??line.unit??null;
 if(raw!==null&&def&&(def.kind==='mass'||def.kind==='volume')&&def.toBase){
  const factor=BigInt(Math.round(def.toBase*10000));
  const n=raw*factor*numerator,d=SCALE*denominator;
  quantity=stock?n/d:ceil(n,d);
  code=def.kind==='mass'?'g':'ml';unit=code;
 }else if(raw!==null)quantity=stock?raw:ceil(raw*numerator,denominator);
 const key=JSON.stringify([normalized,code??(unit??'').trim().toLowerCase(),raw===null?'unquantified':'quantity']);
 return {key,name,unit,unit_code:code,quantity,sources:new Set(line.recipe_id?[line.recipe_id]:[])};
}
/** Separate incompatible units; conservative ceiling for demand, floor for stock. */
export function shoppingPreview(demand:Source[],stock:Source[]=[]){
 const groups=new Map<string,Bucket>(),available=new Map<string,bigint>();
 for(const line of demand){
  const b=bucket(line),old=groups.get(b.key);
  if(!old)groups.set(b.key,b);
  else {if(old.quantity!==null&&b.quantity!==null)old.quantity+=b.quantity;for(const s of b.sources)old.sources.add(s);}
 }
 for(const line of stock){const b=bucket(line,true);if(b.quantity!==null)available.set(b.key,(available.get(b.key)??0n)+b.quantity);}
 const items=[],covered=[];
 for(const b of groups.values()){
  const have=available.get(b.key)??0n;
  const need=b.quantity===null?null:b.quantity-have;
  if(need!==null&&need<=0n){covered.push(b.name);continue;}
  let q=need,code=b.unit_code,unit=b.unit;
  if(q!==null&&(code==='g'||code==='ml')&&q>=1000n*SCALE){q=ceil(q,1000n);code=code==='g'?'kg':'l';unit=code;}
  if(q!==null&&q>MAX)throw new RecipeError(409,'quantity_limit');
  items.push({name:b.name,quantity:q===null?null:fmt(q),unit,unit_code:code,category:categorizeIngredient(b.name),source_recipe_ids:[...b.sources].sort()});
 }
 return {items,covered};
}
