import {createHash,randomUUID} from 'node:crypto';
import type {Pool,RowDataPacket} from 'mysql2/promise';

export function bootstrapOptions(env:NodeJS.ProcessEnv=process.env) {
  if(env.VK_BOOTSTRAP_CONFIRM!=='CREATE_FIRST_STAGING_OWNER')throw new Error('Explicit confirmation required');
  const issuer=env.F360_ID_ISSUER??'',subject=env.VK_BOOTSTRAP_SUBJECT??'';
  const u=new URL(issuer);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||Buffer.byteLength(issuer)>1024)throw new Error('Invalid issuer');
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(subject))throw new Error('Invalid dashboard user UID');
  const displayName=(env.VK_BOOTSTRAP_NAME??'').trim(),householdName=(env.VK_BOOTSTRAP_HOUSEHOLD??'').trim();
  if(!displayName||[...displayName].length>80||!householdName||[...householdName].length>100)throw new Error('Invalid profile or household name');
  return {issuer,subject,displayName,householdName};
}
const tables=['profiles','identity_links','households','household_members','household_invites','people','categories','tags','recipes','recipe_ingredients','recipe_steps','recipe_tags','recipe_stories','recipe_media','favorites','recipe_notes','recipe_versions','meal_plan_entries','shopping_lists','shopping_list_items','pantry_locations','pantry_items','vk_shopping_prices','vk_commerce_documents','vk_offer_cache','app_sessions'];
/** Operator-only; never called from a request handler. No legacy ID preservation is implied. */
export async function bootstrapOwner(db:Pool,env:NodeJS.ProcessEnv=process.env){
  const cfg=bootstrapOptions(env);
  const conn=await db.getConnection();
  let locked=false,transaction=false;
  try {
    const [info]=await conn.query<RowDataPacket[]>('SELECT DATABASE() AS db');
    const schema=String(info[0]?.db??'');
    if(!/^[a-zA-Z0-9_]+_voreskok_staging$/.test(schema)||schema!==env.MYSQL_DATABASE)throw new Error('Refusing non-staging database');
    const lock='vk-bootstrap-'+createHash('sha256').update(schema).digest('hex').slice(0,40);
    const [l]=await conn.execute<RowDataPacket[]>('SELECT GET_LOCK(?,5) AS acquired',[lock]);
    if(Number(l[0]?.acquired)!==1)throw new Error('Bootstrap lock unavailable');
    locked=true;
    await conn.beginTransaction();transaction=true;
    const [actual]=await conn.query<RowDataPacket[]>("SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
    const names=new Set(actual.map(r=>r.name));
    if(names.size!==27||!names.has('units')||tables.some(t=>!names.has(t)))throw new Error('Expected 27 known tables');
    for(const t of tables){
      const [rows]=await conn.query<RowDataPacket[]>('SELECT 1 AS present FROM `'+t+'` LIMIT 1');
      if(rows.length)throw new Error('Bootstrap requires an empty staging database');
    }
    const userId=randomUUID(),householdId=randomUUID();
    await conn.execute('INSERT INTO profiles(id,display_name,locale,created_at,updated_at) VALUES (?,?,\'da\',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[userId,cfg.displayName]);
    await conn.execute('INSERT INTO identity_links(issuer,subject,user_id,linked_at) VALUES (?,?,?,UTC_TIMESTAMP(6))',[Buffer.from(cfg.issuer),Buffer.from(cfg.subject),userId]);
    await conn.execute('INSERT INTO households(id,name,created_by,created_at,updated_at) VALUES (?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[householdId,cfg.householdName,userId]);
    await conn.execute("INSERT INTO household_members(household_id,user_id,role,joined_at) VALUES (?,?,'owner',UTC_TIMESTAMP(6))",[householdId,userId]);
    const locations=[['Køleskab','fridge'],['Fryser','freezer'],['Køkkenskab','cupboard'],['Spisekammer','pantry'],['Krydderiskuffe','spices']];
    for(const [position,[name,kind]] of locations.entries())await conn.execute('INSERT INTO pantry_locations(id,household_id,name,kind,position,created_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(6))',[randomUUID(),householdId,name,kind,position]);
    await conn.commit();transaction=false;
    return {userId,householdId,role:'owner',locations:locations.length};
  }catch(error){if(transaction)await conn.rollback();throw error;}
  finally{
    if(locked){try{await conn.query('SELECT RELEASE_ALL_LOCKS()');}catch{conn.destroy();}}
    conn.release();
  }
}
