import {getUnit,resolveUnit} from '../../packages/domain/src/units.ts';
import {parseQuantity} from './shopping-calculation.ts';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SCALE=10000n,MAX=999999999999n;
const factors:Record<string,bigint>={mg:10n,g:10000n,kg:10000000n,ml:10000n,cl:100000n,dl:1000000n,l:10000000n,tsk:50000n,spsk:150000n,stk:10000n,fed:10000n,skive:10000n};
export type MergeRow={id:string;name:string;quantity:string|null;unit:string|null;unit_code:string|null;category:string;note:string|null;checked:boolean|number;priced:boolean|number;source_recipe_ids:unknown;position:number;updated_at:string};
function candidate(row:MergeRow){
 if(row.checked||row.priced||row.note!==null||row.quantity===null)return null;
 const name=row.name.normalize('NFC').trim().toLocaleLowerCase('da-DK').replace(/\s+/g,' ');
 const code=row.unit_code===null?resolveUnit(row.unit)?.code:getUnit(row.unit_code)?.code;
 if(!code||!Object.hasOwn(factors,code))return null;
 if(row.unit!==null&&row.unit.trim()!==''&&resolveUnit(row.unit)?.code!==code)return null;
 let sources:unknown=row.source_recipe_ids;
 if(typeof sources==='string'){try{sources=JSON.parse(sources);}catch{return null;}}
 if(!Array.isArray(sources)||sources.length>500||sources.some(s=>typeof s!=='string'||!uuid.test(s)))return null;
 const quantity=parseQuantity(row.quantity);if(quantity===null)return null;
 const kind=getUnit(code)!.kind,group=kind==='mass'||kind==='volume'?kind:code;
 return {row,sources:sources as string[],key:JSON.stringify([name,row.category,group]),group,amount:quantity*factors[code],code};
}
function format(q:bigint){return (q/SCALE)+'.'+(q%SCALE).toString().padStart(4,'0');}
export function mergeSuggestions(rows:MergeRow[]){
 const buckets=new Map<string,NonNullable<ReturnType<typeof candidate>>[]>();
 for(const row of rows){const c=candidate(row);if(!c)continue;const old=buckets.get(c.key)??[];old.push(c);buckets.set(c.key,old);}
 const groups=[];
 for(const items of buckets.values()){
  if(items.length<2)continue;
  const total=items.reduce((sum,i)=>sum+i.amount,0n),group=items[0].group;
  const codes=group==='mass'?(total>=SCALE*factors.kg?['kg','g','mg']:['g','mg','kg']):group==='volume'?(total>=SCALE*factors.l?['l','ml','cl','dl','tsk','spsk']:['ml','cl','dl','tsk','spsk','l']):[items[0].code];
  const code=codes.find(c=>total%factors[c]===0n&&total/factors[c]<=MAX);
  if(!code)continue;
  const source_recipe_ids=[...new Set(items.flatMap(i=>i.sources))].sort();if(source_recipe_ids.length>500)continue;
  const first=items[0].row;
  groups.push({keep_id:first.id,remove_ids:items.slice(1).map(i=>i.row.id),name:first.name,category:first.category,quantity:format(total/factors[code]),unit:code,unit_code:code,source_recipe_ids,originals:items.map(i=>({id:i.row.id,quantity:i.row.quantity,unit:i.row.unit||i.row.unit_code}))});
 }
 return groups;
}
