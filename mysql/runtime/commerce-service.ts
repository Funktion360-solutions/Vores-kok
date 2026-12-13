import {createHash} from 'node:crypto';
import type {Pool,PoolConnection,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
import {dateValue} from './meal-plan-service.ts';
const fail=(s:number,c:string)=>new RecipeError(s,c);
const invalid=()=>fail(400,'invalid_commerce_request');
const missing=()=>fail(404,'not_found');
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function id(v:unknown):string{if(typeof v!=='string'||!uuid.test(v))throw invalid();return v;}
function obj(v:unknown,keys:string[]):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw invalid();return v as Record<string,unknown>;}
function text(v:unknown,max:number,required=false):string|null{
 if(v==null){if(required)throw invalid();return null;}if(typeof v!=='string'||v.includes('\u0000'))throw invalid();const s=v.trim();if((required&&!s)||[...s].length>max)throw invalid();return s||null;
}
function money(v:unknown,negative=false):number|null{
 if(v==null)return null;if(typeof v!=='number'||!Number.isSafeInteger(v)||v<(negative?-100000000:0)||v>100000000)throw invalid();return v;
}
function date(v:unknown):string|null{if(v==null)return null;dateValue(v);return v as string;}
function warnings(v:unknown,max:number,len:number):string[]{
 if(v===undefined)return [];if(!Array.isArray(v)||v.length>max)throw invalid();return v.map(x=>text(x,len,true)!);
}
function quantity(v:unknown):number|null{
 if(v==null)return null;if(typeof v!=='number'||!Number.isFinite(v)||v<=0||v>1000000||!/^\d+(?:\.\d{1,4})?$/.test(String(v)))throw invalid();return v;
}
export function documentFields(input:unknown){
 const v=obj(input,['id','kind','payload']);const kind=v.kind;
 if(kind!=='receipt'&&kind!=='flyer')throw invalid();
 const p=obj(v.payload,['store','date','currency','total_ore','lines','warnings']);
 if(p.currency!=='DKK'||!Array.isArray(p.lines)||p.lines.length<1||p.lines.length>100)throw invalid();
 const seen=new Set<string>();
 const lines=p.lines.map(raw=>{
  const l=obj(raw,['id','name','quantity','unit','price_ore','kind','valid_from','valid_to','membership','warnings','pantry_location_id']);
  const lineId=id(l.id);if(seen.has(lineId))throw invalid();seen.add(lineId);
  if(l.kind!=='product'&&l.kind!=='deposit'&&l.kind!=='discount'&&l.kind!=='other')throw invalid();
  const loc=l.pantry_location_id==null?null:id(l.pantry_location_id);
  if(loc&&(kind!=='receipt'||l.kind!=='product'))throw invalid();
  if(l.membership!==undefined&&typeof l.membership!=='boolean')throw invalid();
  const from=date(l.valid_from),to=date(l.valid_to);if(from&&to&&from>to)throw invalid();
  const price=money(l.price_ore,true);
  if(price!==null&&l.kind==='product'&&price<0)throw invalid();
  if(price!==null&&l.kind==='discount'&&price>0)throw invalid();
  return {id:lineId,name:text(l.name,200,true)!,quantity:quantity(l.quantity),unit:text(l.unit,40),price_ore:price,kind:l.kind,valid_from:from,valid_to:to,membership:l.membership===true,warnings:warnings(l.warnings,10,500),pantry_location_id:loc};
 });
 const payload={store:text(p.store,200),date:date(p.date),currency:'DKK',total_ore:money(p.total_ore),lines,warnings:warnings(p.warnings,20,1000)};
 if(Buffer.byteLength(JSON.stringify(payload))>60000)throw invalid();
 return {id:id(v.id),kind,payload};
}
function stable(v:unknown):string{
 if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
 if(v!==null&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable((v as Record<string,unknown>)[k])).join(',')+'}';
 return JSON.stringify(v);
}
function decoded(v:unknown):unknown{return typeof v==='string'?JSON.parse(v):v;}
async function locked<T>(db:Pool,a:string,h:string,fn:(conn:PoolConnection)=>Promise<T>):Promise<T>{
 id(a);id(h);const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [hh]=await conn.execute<RowDataPacket[]>('SELECT id FROM households WHERE id=? FOR UPDATE',[h]);if(!hh.length)throw missing();
  const [m]=await conn.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE household_id=? AND user_id=? FOR UPDATE',[h,a]);
  if(!m.length)throw missing();if(!['owner','admin','member'].includes(m[0].role))throw fail(403,'forbidden');
  const result=await fn(conn);await conn.commit();return result;
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}
export function receiptFingerprint(p:ReturnType<typeof documentFields>['payload']){
 const norm=(x:string|null)=>x?.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ')??null;
 return stable([norm(p.store),p.date,p.total_ore,p.lines.map(l=>stable([norm(l.name),l.kind,l.price_ore])).sort()]);
}
export async function saveDocument(db:Pool,a:string,h:string,input:unknown,checkDuplicate=false){
 const v=documentFields(input);
 return locked(db,a,h,async conn=>{
  const [old]=await conn.execute<RowDataPacket[]>('SELECT household_id,kind,payload FROM vk_commerce_documents WHERE id=?',[v.id]);
  if(old.length){
   if(old[0].household_id!==h||old[0].kind!==v.kind||stable(decoded(old[0].payload))!==stable(v.payload))throw fail(409,'document_id_exists');
   return {id:v.id,replayed:true,stock_added:0};
  }
  if(checkDuplicate&&v.kind==='receipt'){
   const [prior]=await conn.execute<RowDataPacket[]>("SELECT id,payload FROM vk_commerce_documents WHERE household_id=? AND kind='receipt' AND JSON_UNQUOTE(JSON_EXTRACT(payload,'$.date'))=? LIMIT 501",[h,v.payload.date]);
   if(prior.length>500)throw fail(409,'receipt_history_limit');
   const fingerprint=receiptFingerprint(v.payload);
   for(const p of prior){let previous;try{previous=documentFields({id:p.id,kind:'receipt',payload:decoded(p.payload)});}catch{continue;}if(receiptFingerprint(previous.payload)===fingerprint)throw fail(409,'possible_duplicate_receipt');}
  }
  const lines=v.payload.lines.filter(x=>x.pantry_location_id!==null);
  const [count]=await conn.execute<RowDataPacket[]>('SELECT COUNT(*) AS n FROM pantry_items WHERE household_id=?',[h]);
  if(lines.length&&Number(count[0].n)+lines.length>500)throw fail(409,'pantry_limit');
  for(const l of lines){
   const [loc]=await conn.execute<RowDataPacket[]>('SELECT id FROM pantry_locations WHERE household_id=? AND id=? FOR UPDATE',[h,l.pantry_location_id]);
   if(!loc.length)throw invalid();
   const [duplicate]=await conn.execute<RowDataPacket[]>('SELECT id FROM pantry_items WHERE id=?',[l.id]);
   if(duplicate.length)throw fail(409,'stock_id_exists');
  }
  await conn.execute('INSERT INTO vk_commerce_documents(id,household_id,kind,payload,created_by,created_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(6))',[v.id,h,v.kind,JSON.stringify(v.payload),a]);
  for(const l of lines){
   const norm=l.name.toLowerCase().replace(/\s+/g,' ');if([...norm].length>200)throw invalid();
   await conn.execute('INSERT INTO pantry_items(id,household_id,location_id,name,name_normalized,quantity,unit,notes,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[l.id,h,l.pantry_location_id,l.name,norm,l.quantity===null?null:String(l.quantity),l.unit,'Fra godkendt kvittering: '+(v.payload.store??'Ukendt butik'),a]);
  }
  return {id:v.id,replayed:false,stock_added:lines.length};
 });
}
export async function getDocument(db:Pool,a:string,h:string,d:string){
 const [rows]=await db.execute<RowDataPacket[]>('SELECT d.id,d.kind,d.payload,d.created_at FROM vk_commerce_documents d JOIN household_members m ON m.household_id=d.household_id AND m.user_id=? WHERE d.household_id=? AND d.id=?',[id(a),id(h),id(d)]);
 if(!rows.length)throw missing();return {...rows[0],payload:decoded(rows[0].payload)};
}
export function priceSignature(row:{name:string;quantity:string|null;unit:string|null;unit_code:string|null}){
 return 'v2:'+createHash('sha256').update(JSON.stringify([row.name,row.quantity,row.unit,row.unit_code])).digest('hex');
}
export async function priceOverview(db:Pool,a:string,h:string,l:string){
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT i.id,i.name,i.quantity,i.unit,i.unit_code,i.checked,p.item_signature,p.total_ore,p.store
 FROM shopping_list_items i JOIN household_members m ON m.household_id=i.household_id AND m.user_id=?
 JOIN shopping_lists l ON l.id=i.list_id AND l.household_id=i.household_id AND l.archived_at IS NULL
 LEFT JOIN vk_shopping_prices p ON p.item_id=i.id AND p.household_id=i.household_id
 WHERE i.household_id=? AND i.list_id=? ORDER BY i.position,i.id LIMIT 501`,[id(a),id(h),id(l)]);
 if(rows.length>500)throw fail(409,'item_limit');
 const items=rows.map(r=>{
  const signature=priceSignature(r as {name:string;quantity:string|null;unit:string|null;unit_code:string|null}),valid=r.item_signature===signature;
  return {id:r.id,name:r.name,quantity:r.quantity,unit:r.unit,unit_code:r.unit_code,checked:Boolean(r.checked),signature,store:valid?r.store:null,total_ore:valid&&r.total_ore!==null?Number(r.total_ore):null};
 });
 const open=items.filter(i=>!i.checked),known=open.filter(i=>i.total_ore!==null);
 const stores=new Map<string,number>();for(const i of known){const store=i.store||'Butik ikke valgt';stores.set(store,(stores.get(store)??0)+i.total_ore!);}
 return {items,open_count:open.length,priced_count:known.length,missing_count:open.length-known.length,known_total_ore:known.reduce((s,i)=>s+i.total_ore!,0),stores:[...stores].map(([store,total_ore])=>({store,total_ore}))};
}
export async function savePrice(db:Pool,a:string,h:string,l:string,i:string,input:unknown){
 const v=obj(input,['expected_signature','store','total_ore']),store=text(v.store,200)??'',total=money(v.total_ore);
 if(typeof v.expected_signature!=='string'||!/^v2:[a-f0-9]{64}$/.test(v.expected_signature))throw invalid();
 return locked(db,a,h,async conn=>{
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT i.name,i.quantity,i.unit,i.unit_code,i.checked FROM shopping_list_items i JOIN shopping_lists l ON l.id=i.list_id AND l.household_id=i.household_id AND l.archived_at IS NULL WHERE i.household_id=? AND i.list_id=? AND i.id=? FOR UPDATE`,[h,id(l),id(i)]);
  if(!rows.length)throw missing();const row=rows[0],signature=priceSignature(row as {name:string;quantity:string|null;unit:string|null;unit_code:string|null});
  if(row.checked||signature!==v.expected_signature)throw fail(409,'item_changed');
  await conn.execute('INSERT INTO vk_shopping_prices(item_id,household_id,item_signature,store,total_ore,updated_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE item_signature=?,store=?,total_ore=?,updated_at=UTC_TIMESTAMP(6)',[i,h,signature,store,total,signature,store,total]);
  return {item_id:i,item_signature:signature,store,total_ore:total};
 });
}
export async function spendingSummary(db:Pool,a:string,h:string,from:unknown,to:unknown){
 const start=dateValue(from),end=dateValue(to);if(end<start||end-start>365*86400000)throw invalid();
 // Bound household receipt history scan; never silently truncate totals.
 const [rows]=await db.execute<RowDataPacket[]>(`SELECT d.payload FROM vk_commerce_documents d JOIN household_members m ON m.household_id=d.household_id AND m.user_id=? WHERE d.household_id=? AND d.kind='receipt' LIMIT 2001`,[id(a),id(h)]);
 if(rows.length>2000)throw fail(409,'history_limit');
 let total=0,count=0,missingTotal=0,undated=0;const stores=new Map<string,{count:number;total_ore:number}>();
 for(const row of rows){
  const p=decoded(row.payload) as Record<string,unknown>;
  let day:number;try{day=dateValue(p.date);}catch{undated++;continue;}
  if(day<start||day>end)continue;count++;
  if(p.currency!=='DKK'||typeof p.total_ore!=='number'||!Number.isSafeInteger(p.total_ore)||p.total_ore<0||p.total_ore>100000000){missingTotal++;continue;}
  total+=p.total_ore;const store=typeof p.store==='string'&&p.store?p.store:'Ukendt butik',s=stores.get(store)??{count:0,total_ore:0};s.count++;s.total_ore+=p.total_ore;stores.set(store,s);
 }
 return {from,to,receipt_count:count,missing_total_count:missingTotal,undated_receipt_count:undated,known_total_ore:total,stores:[...stores].map(([store,s])=>({store,...s}))};
}
