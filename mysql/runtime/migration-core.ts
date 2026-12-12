// Explicit source and target contract. No SQL writes or executable migration output.
export const FIELDS={
 "people": "id household_id name relation birth_year death_year bio created_by created_at updated_at",
 "categories": "id household_id name icon sort_order legacy_id created_at updated_at",
 "tags": "id household_id name created_at",
 "recipes": "id household_id title description category_id cuisine meal_types servings yield_unit prep_minutes cook_minutes total_minutes difficulty notes source_type source_name source_url source_text origin_person_id origin_text origin_year origin_year_approx legacy_id legacy_author legacy_last_modified legacy_category_icon archived_at version created_by updated_by created_at updated_at",
 "recipe_ingredients": "id recipe_id household_id position section quantity quantity_max unit unit_code name name_normalized preparation original_text is_optional is_scalable",
 "recipe_steps": "id recipe_id household_id position section body timer_seconds",
 "recipe_tags": "recipe_id tag_id household_id",
 "meal_plan_entries": "id household_id plan_date slot position recipe_id title servings notes created_by created_at updated_at",
 "shopping_lists": "id household_id name archived_at created_by created_at updated_at",
 "shopping_list_items": "id list_id household_id name name_normalized quantity unit unit_code category note checked checked_at checked_by position source_recipe_ids created_by created_at updated_at",
 "pantry_locations": "id household_id name kind position created_at",
 "pantry_items": "id household_id location_id name name_normalized quantity unit unit_code best_before opened_on notes created_by created_at updated_at"
} as const;
export const DEFERRED=["recipe_media","recipe_stories","recipe_versions","recipe_notes","favorites","household_invites","vk_shopping_prices","vk_commerce_documents","vk_offer_cache"] as const;
type Table=keyof typeof FIELDS;
type Row=Record<string,unknown>;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const uuid=(v:unknown):v is string=>typeof v==='string'&&UUID.test(v);
const obj=(v:unknown):Row=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid_object');return v as Row;};
const exact=(v:Row,keys:readonly string[])=>{if(Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw Error('unexpected_fields');};
const list=(v:unknown)=>{if(!Array.isArray(v)||v.length>10000)throw Error('invalid_rows');return v;};
const utc=new Set(['created_at','updated_at','archived_at','legacy_last_modified','checked_at']);
const users=new Set(['created_by','updated_by','checked_by']);
const bools=new Set(['origin_year_approx','is_optional','is_scalable','checked']);
const json=new Set(['meal_types','source_recipe_ids']);
const decimals=new Set(['quantity','quantity_max']);
function instant(v:unknown){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,19)!==v.slice(0,19))throw Error('invalid_utc');return v.slice(0,-1).replace('T',' ');}
function quantity(v:unknown){if(typeof v!=='string'||!/^\d{1,8}(?:\.\d{1,4}0*)?$/.test(v)||Number(v)<=0)throw Error('decimal_out_of_range');return v.includes('.')?v.replace(/(\.\d{4})0+$/,'$1'):v;}
const key=(t:Table,r:Row)=>t==='recipe_tags'?String(r.recipe_id)+':'+String(r.tag_id):String(r.id);
export function convertCore(raw:unknown,mapping:unknown){
 const x=obj(raw),m=obj(mapping);
 exact(x,['format','captured_at','household','members','tables','deferred_counts']);
 exact(m,['format','source_household','target_household','source_owner','target_owner']);
 if(x.format!=='vk-core-export-v1'||m.format!=='vk-core-mapping-v1'||typeof x.captured_at!=='string'||!Number.isFinite(Date.parse(x.captured_at)))throw Error('invalid_format');
 const h=obj(x.household);exact(h,['id','name']);
 if(!uuid(h.id)||h.id!==m.source_household||!uuid(m.target_household)||!uuid(m.source_owner)||!uuid(m.target_owner)||typeof h.name!=='string'||!h.name.trim()||[...h.name].length>100)throw Error('invalid_mapping');
 const members=list(x.members).map(obj);
 if(members.some(r=>{exact(r,['id','role']);return !uuid(r.id)||!['owner','admin','member','viewer'].includes(String(r.role));})||new Set(members.map(r=>r.id)).size!==members.length||members.filter(r=>r.role==='owner').length!==1||!members.some(r=>r.id===m.source_owner&&r.role==='owner'))throw Error('invalid_source_members');
 const source=obj(x.tables),deferred=obj(x.deferred_counts);exact(source,Object.keys(FIELDS));exact(deferred,DEFERRED);
 for(const k of DEFERRED)if(!Number.isSafeInteger(deferred[k])||Number(deferred[k])<0)throw Error('invalid_count');
 const tables={} as Record<Table,Row[]>,issues:{table:string;row:number;code:string}[]=[];
 const issue=(table:string,row:number,code:string)=>issues.push({table,row,code});
 for(const t of Object.keys(FIELDS) as Table[]){
  const cols=FIELDS[t].split(' '),rows=list(source[t]);tables[t]=[];
  const seen=new Set<string>();
  for(const [i,rawRow] of rows.entries()){
   try{
    const r=obj(rawRow);exact(r,cols);
    if(r.household_id!==h.id)throw Error('cross_household');
    const out:Row={};
    for(const k of cols){const v=r[k];if(k==='household_id'){out[k]=m.target_household;continue;}
     if(v===null){if(json.has(k)||bools.has(k))throw Error('missing_required_value');out[k]=null;continue;}
     if(users.has(k)){if(v!==m.source_owner)throw Error('unmapped_user_reference');out[k]=m.target_owner;}
     else if(utc.has(k))out[k]=instant(v);
     else if(bools.has(k)){if(typeof v!=='boolean')throw Error('invalid_boolean');out[k]=v?1:0;}
     else if(decimals.has(k))out[k]=quantity(v);
     else if(json.has(k)){if(!Array.isArray(v)||v.length>1000||v.some(x=>k==='source_recipe_ids'?!uuid(x):typeof x!=='string'))throw Error('invalid_array');out[k]=JSON.stringify(v);}
     else if(k==='id'||k.endsWith('_id')&&k!=='legacy_id'){if(!uuid(v))throw Error('invalid_uuid');out[k]=v;}
     else if(typeof v==='number'){if(!Number.isSafeInteger(v)||v< -2147483648||v>2147483647)throw Error('invalid_integer');out[k]=v;}
     else if(typeof v==='string'&&!v.includes('\u0000')&&v.length<=65535)out[k]=v;
     else throw Error('invalid_value');
    }
    const pk=key(t,out);if(t==='recipe_tags'?(!uuid(out.recipe_id)||!uuid(out.tag_id)):!uuid(out.id))throw Error('missing_primary_key');
    if(seen.has(pk))throw Error('duplicate_primary_key');seen.add(pk);tables[t].push(out);
   }catch(e){issue(t,i,e instanceof Error?e.message:'invalid_row');}
  }
 }
 const ids=(t:Table)=>new Set(tables[t].map(r=>r.id));
 const recipes=ids('recipes'),people=ids('people'),categories=ids('categories'),tags=ids('tags'),lists=ids('shopping_lists'),locations=ids('pantry_locations');
 for(const [t,col,refs] of [['recipes','category_id',categories],['recipes','origin_person_id',people],['recipe_ingredients','recipe_id',recipes],['recipe_steps','recipe_id',recipes],['recipe_tags','recipe_id',recipes],['recipe_tags','tag_id',tags],['meal_plan_entries','recipe_id',recipes],['shopping_list_items','list_id',lists],['pantry_items','location_id',locations]] as const)for(const [i,r] of tables[t].entries())if(r[col]!==null&&!refs.has(r[col]))issue(t,i,'missing_'+col);
 for(const [i,r] of tables.shopping_list_items.entries())if(JSON.parse(String(r.source_recipe_ids)).some((id:string)=>!recipes.has(id)))issue('shopping_list_items',i,'missing_source_recipe');
 return {tables,issues,source_household:h.id,target_household:m.target_household as string,target_owner:m.target_owner as string,source_member_count:members.length,deferred_counts:deferred,source_counts:Object.fromEntries(Object.keys(FIELDS).map(t=>[t,(source[t] as unknown[]).length]))};
}
export function summarizeCore(result:ReturnType<typeof convertCore>){
 return {format:'vk-core-conversion-report-v1',source_counts:result.source_counts,converted_counts:Object.fromEntries(Object.entries(result.tables).map(([t,r])=>[t,r.length])),issues:result.issues,source_member_count:result.source_member_count,deferred_counts:result.deferred_counts,ready_for_import:false,blockers:['owner_identity_confirmation','target_schema_and_conflict_validation','deferred_data_and_media','isolated_restore_rehearsal','explicit_import_approval']};
}
