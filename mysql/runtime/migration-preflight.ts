import type {Pool,RowDataPacket} from 'mysql2/promise';
export const SHARED=["profiles","households","household_members","household_invites","units","people","categories","tags","recipes","recipe_ingredients","recipe_steps","recipe_tags","recipe_stories","recipe_media","favorites","recipe_notes","recipe_versions","meal_plan_entries","shopping_lists","shopping_list_items","pantry_locations","pantry_items","vk_shopping_prices","vk_commerce_documents","vk_offer_cache"] as const;
export const BASE_TARGET=["profiles","households","household_members","household_invites","units","people","categories","tags","recipes","recipe_ingredients","recipe_steps","recipe_tags","recipe_stories","recipe_media","favorites","recipe_notes","recipe_versions","meal_plan_entries","shopping_lists","shopping_list_items","pantry_locations","pantry_items","vk_shopping_prices","vk_commerce_documents","vk_offer_cache","identity_links","app_sessions","recipe_collections","recipe_collection_items"] as const;
export const TARGET=[...BASE_TARGET,'kitchen_events'] as const;
export function targetTables(names:readonly string[]){
 if(names.length===TARGET.length&&TARGET.every(t=>names.includes(t)))return TARGET;
 if(names.length===BASE_TARGET.length&&BASE_TARGET.every(t=>names.includes(t)))return BASE_TARGET;
 throw Error('unexpected_target_schema');
}
const AKSELSMAD=new Set<string>(["am_publishers","am_drafts","am_recipes","am_favorites","am_collections","am_collection_items","am_kitchen_links","am_pdf_downloads","am_article_drafts","am_articles","am_newsletter_preferences","am_newsletter_consents","am_newsletter_campaigns","am_edition_drafts","am_editions","am_course_progress"]);
type Counts=Record<string,number>;
function record(x:unknown):Record<string,unknown>{if(!x||typeof x!=='object'||Array.isArray(x))throw Error('invalid_inventory');return x as Record<string,unknown>;}
function number(v:unknown){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)throw Error('invalid_count');return v;}
function names(v:unknown):string[]{
 if(!Array.isArray(v)||v.length>1000||v.some(x=>typeof x!=='string'||!/^[a-z_][a-z0-9_]{0,62}$/.test(x))||new Set(v).size!==v.length)throw Error('invalid_table_inventory');
 return [...v].sort();
}
function counts(v:unknown,expected:readonly string[]):Counts{
 const x=record(v);
 if(Object.keys(x).length!==expected.length||expected.some(k=>!Object.hasOwn(x,k)))throw Error('incomplete_inventory');
 return Object.fromEntries(expected.map(k=>[k,number(x[k])]));
}
export function parseSource(value:unknown){
 const x=record(value);
 if(x.format!=='vk-source-inventory-v1'||typeof x.captured_at!=='string'||!Number.isFinite(Date.parse(x.captured_at)))throw Error('invalid_inventory');
 const publicTables=names(x.public_tables),legacyTables=names(x.legacy_tables);
 if(SHARED.some(k=>!publicTables.includes(k)))throw Error('incomplete_source_schema');
 return {captured_at:x.captured_at,counts:counts(x.counts,SHARED),public_tables:publicTables,legacy_tables:legacyTables,auth_users:number(x.auth_users),storage_objects:number(x.storage_objects)};
}
export function compareInventory(source:ReturnType<typeof parseSource>,targetValue:unknown){
 const tables=targetTables(Object.keys(record(targetValue)));
 const target=counts(targetValue,tables);
 const shared=new Set<string>(SHARED);
 const rows=SHARED.map(table=>{
  const disposition=table==='profiles'||table==='households'||table==='household_members'?'explicit_identity_household_mapping':table==='household_invites'?'retain_archive_reissue':table==='units'?'verify_reference_seed':table==='recipe_media'?'copy_objects_and_verify_metadata':table==='vk_offer_cache'?'refresh_not_copy':table==='vk_shopping_prices'?'reprice_or_convert_signature':table==='recipe_versions'||table==='vk_commerce_documents'||table==='shopping_list_items'?'validate_nested_references':'map_and_validate';
  return {table,source_count:source.counts[table],target_count:target[table],disposition};
 });
 const separate=source.public_tables.filter(t=>AKSELSMAD.has(t));
 const unknown=source.public_tables.filter(t=>!shared.has(t)&&!AKSELSMAD.has(t));
 const targetNonempty=tables.filter(t=>t!=='units'&&target[t]>0);
 const blockers=['identity_and_household_mapping_not_approved','backup_and_restore_not_verified','row_level_conversion_and_rehearsal_not_implemented','source_export_not_verified'];
 if(targetNonempty.length)blockers.push('target_contains_existing_data_do_not_overwrite');
 if(source.storage_objects||source.counts.recipe_media)blockers.push('storage_migration_required');
 if(separate.length)blockers.push('akselsmad_separate_migration_required');
 if(source.legacy_tables.length)blockers.push('legacy_bookkeeping_review_required');
 if(unknown.length)blockers.push('unclassified_source_tables');
 if(source.counts.units!==target.units)blockers.push('reference_unit_count_mismatch');
 return {format:'vk-migration-preflight-v1',source_captured_at:source.captured_at,source_auth_user_count:source.auth_users,source_storage_object_count:source.storage_objects,shared_tables:rows,target_only:tables.filter(t=>!shared.has(t)).map(table=>({table,count:target[table]})),target_nonempty:targetNonempty,akselsmad_tables:separate,legacy_tables:source.legacy_tables,unknown_public_tables:unknown,blockers,ready_for_import:false};
}
export async function inspectTarget(db:Pool,expectedDatabase:string){
 if(!/^[a-zA-Z0-9_]+_voreskok_staging$/.test(expectedDatabase))throw Error('non_staging_target');
 const conn=await db.getConnection();
 try{
  const [info]=await conn.query<RowDataPacket[]>('SELECT DATABASE() AS db');
  if(info[0]?.db!==expectedDatabase)throw Error('unexpected_database');
  const [tls]=await conn.query<RowDataPacket[]>("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
  if(!tls[0]?.Value)throw Error('tls_required');
  await conn.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  await conn.query('START TRANSACTION READ ONLY');
  const [tables]=await conn.query<RowDataPacket[]>("SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
  const actual=targetTables(tables.map(r=>r.name));
  const result:Counts={};
  for(const name of actual){const [rows]=await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM `'+name+'`');result[name]=number(Number(rows[0]?.n));}
  await conn.rollback();return result;
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}
