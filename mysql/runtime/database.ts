import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';
import { stagingOptions } from './config.ts';

let pool: Pool | undefined;
export function getStagingPool(): Pool {
  return pool ??= mysql.createPool(stagingOptions());
}
export async function closeStagingPool(): Promise<void> {
  const active = pool;
  pool = undefined;
  if (active) await active.end();
}
const expected = [
  'profiles','identity_links','households','household_members','household_invites',
  'units','people','categories','tags','recipes','recipe_ingredients','recipe_steps',
  'recipe_tags','recipe_stories','recipe_media','favorites','recipe_notes','recipe_versions',
  'meal_plan_entries','shopping_lists','shopping_list_items','pantry_locations','pantry_items',
  'vk_shopping_prices','vk_commerce_documents','vk_offer_cache','app_sessions'
];
/** Local operator only: never return diagnostics to a public HTTP client. */
export async function checkFoundation(db: Pool) {
  const conn = await db.getConnection();
  try {
    const [info] = await conn.query<RowDataPacket[]>(
      'SELECT DATABASE() AS db, VERSION() AS version');
    const [tables] = await conn.query<RowDataPacket[]>(
      "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'");
    const [units] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM units');
    const [tls] = await conn.query<RowDataPacket[]>("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
    const names = new Set(tables.map(row => row.name));
    const missing = expected.filter(name => !names.has(name));
    const cipher = String(tls[0]?.Value ?? '');
    const unitCount = Number(units[0]?.n);
    return {
      database: info[0]?.db, version: info[0]?.version, tableCount: names.size,
      unitCount, cipher, missing,
      eventsReady: names.has('kitchen_events'),
      collectionsReady: names.has('recipe_collections') && names.has('recipe_collection_items'),
      ready: missing.length === 0 && unitCount === 23 && cipher.length > 0
    };
  } finally { conn.release(); }
}
