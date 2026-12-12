import type { Pool, RowDataPacket } from 'mysql2/promise';

function uuid(value: string) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)) {
    throw new Error('Invalid canonical UUID');
  }
  return value;
}
interface HouseholdRow extends RowDataPacket {
  id: string; name: string; role: 'owner'|'admin'|'member'|'viewer';
}
interface RecipeRow extends RowDataPacket {
  id: string; title: string; servings: number|null; total_minutes: number|null;
  updated_at: string;
}
/**
 * Internal only. Actor ID MUST be resolved from a verified server session.
 * Do not pass an actor ID from an HTTP request body, query or header.
 * Each query checks current membership; no cached permissions.
 */
export async function listHouseholds(db: Pool, actorId: string): Promise<HouseholdRow[]> {
  const [rows] = await db.execute<HouseholdRow[]>(
    'SELECT h.id,h.name,m.role FROM household_members m JOIN households h ON h.id=m.household_id WHERE m.user_id=? ORDER BY h.name,h.id LIMIT 100',
    [uuid(actorId)]
  );
  return rows;
}
/** Non-members and unknown households return no rows. Archived recipes excluded. */
export async function listRecipes(db: Pool, actorId: string, householdId: string, limit = 30): Promise<RecipeRow[]> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('Invalid page size');
  const [rows] = await db.execute<RecipeRow[]>(
    'SELECT r.id,r.title,r.servings,r.total_minutes,r.updated_at,r.source_type,r.source_name FROM recipes r JOIN household_members m ON m.household_id=r.household_id AND m.user_id=? WHERE r.household_id=? AND r.archived_at IS NULL ORDER BY r.updated_at DESC,r.id DESC LIMIT ?',
    [uuid(actorId), uuid(householdId), limit]
  );
  return rows;
}

interface MealRow extends RowDataPacket {
  id:string; plan_date:string; slot:'breakfast'|'lunch'|'dinner'|'snack';
  title:string; custom_title:string|null; position:number; updated_at:string; recipe_id:string|null; servings:number|null; notes:string|null;
}
interface ShoppingListRow extends RowDataPacket {
  id:string; name:string; updated_at:string;
}
interface ShoppingItemRow extends RowDataPacket {
  id:string; name:string; quantity:string|null; unit:string|null; unit_code:string|null;
  category:string; checked:number; checked_at:string|null; note:string|null;
}
interface PantryRow extends RowDataPacket {
  id:string; name:string; quantity:string|null; unit:string|null; unit_code:string|null;
  location_id:string; location_name:string; best_before:string|null; opened_on:string|null; notes:string|null; updated_at:string;
}
function dateValue(value:string):number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '2000-01-01' || value > '2100-12-31') throw new Error('Invalid plan date');
  const ms = Date.parse(value + 'T00:00:00Z');
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0,10) !== value) throw new Error('Invalid plan date');
  return ms;
}
/** Internal read methods: actor resolved exclusively by future verified session. */
export async function listMealPlan(db:Pool,actorId:string,householdId:string,from:string,to:string):Promise<MealRow[]> {
  const span = dateValue(to)-dateValue(from);
  if (span < 0 || span > 31*86400000) throw new Error('Plan range must be at most 32 calendar days');
  const [rows] = await db.execute<MealRow[]>(
    `SELECT p.id,DATE_FORMAT(p.plan_date,'%Y-%m-%d') AS plan_date,p.slot,p.position,p.title AS custom_title,COALESCE(p.title,r.title) AS title,p.recipe_id,p.servings,p.notes,DATE_FORMAT(p.updated_at,'%Y-%m-%d %H:%i:%s.%f') AS updated_at
     FROM meal_plan_entries p JOIN household_members m ON m.household_id=p.household_id AND m.user_id=?
     LEFT JOIN recipes r ON r.id=p.recipe_id AND r.household_id=p.household_id
     WHERE p.household_id=? AND p.plan_date BETWEEN ? AND ?
     ORDER BY p.plan_date,p.slot,p.position,p.id LIMIT 1536`,
    [uuid(actorId),uuid(householdId),from,to]);
  return rows;
}
export async function listShoppingLists(db:Pool,actorId:string,householdId:string):Promise<ShoppingListRow[]> {
  const [rows] = await db.execute<ShoppingListRow[]>(
    `SELECT l.id,l.name,l.updated_at FROM shopping_lists l JOIN household_members m
     ON m.household_id=l.household_id AND m.user_id=? WHERE l.household_id=? AND l.archived_at IS NULL
     ORDER BY l.updated_at DESC,l.id LIMIT 100`,[uuid(actorId),uuid(householdId)]);
  return rows;
}
export async function listShoppingItems(db:Pool,actorId:string,householdId:string,listId:string):Promise<ShoppingItemRow[]> {
  const [rows] = await db.execute<ShoppingItemRow[]>(
    `SELECT i.id,i.name,i.quantity,i.unit,i.unit_code,i.category,i.checked,i.checked_at,i.note
     FROM shopping_list_items i JOIN household_members m ON m.household_id=i.household_id AND m.user_id=?
     JOIN shopping_lists l ON l.id=i.list_id AND l.household_id=i.household_id
     WHERE i.household_id=? AND i.list_id=? AND l.archived_at IS NULL
     ORDER BY i.checked,i.category,i.position,i.id LIMIT 500`,[uuid(actorId),uuid(householdId),uuid(listId)]);
  return rows;
}
export async function listPantryItems(db:Pool,actorId:string,householdId:string):Promise<PantryRow[]> {
  const [rows] = await db.execute<PantryRow[]>(
    `SELECT i.id,i.name,i.quantity,i.unit,i.unit_code,i.location_id,l.name AS location_name,DATE_FORMAT(i.best_before,'%Y-%m-%d') AS best_before,DATE_FORMAT(i.opened_on,'%Y-%m-%d') AS opened_on,i.notes,DATE_FORMAT(i.updated_at,'%Y-%m-%d %H:%i:%s.%f') AS updated_at
     FROM pantry_items i JOIN household_members m ON m.household_id=i.household_id AND m.user_id=?
     JOIN pantry_locations l ON l.id=i.location_id AND l.household_id=i.household_id
     WHERE i.household_id=? ORDER BY i.best_before IS NULL,i.best_before,l.position,i.id LIMIT 500`,[uuid(actorId),uuid(householdId)]);
  return rows;
}

interface ShoppingPriceRow extends RowDataPacket {
  item_id:string; item_signature:string; store:string; total_ore:number|null; updated_at:string;
}
interface CommerceDocumentSummary extends RowDataPacket {
  id:string; kind:'receipt'|'flyer'; created_at:string;
}
/** Price records scoped both to list and membership. Integer øre, never floating-point kroner. */
export async function listShoppingPrices(db:Pool,actorId:string,householdId:string,listId:string):Promise<ShoppingPriceRow[]> {
  const [rows] = await db.execute<ShoppingPriceRow[]>(
    `SELECT p.item_id,p.item_signature,p.store,p.total_ore,p.updated_at
     FROM vk_shopping_prices p JOIN household_members m ON m.household_id=p.household_id AND m.user_id=?
     JOIN shopping_list_items i ON i.id=p.item_id AND i.household_id=p.household_id
     JOIN shopping_lists l ON l.id=i.list_id AND l.household_id=i.household_id
     WHERE p.household_id=? AND i.list_id=? AND l.archived_at IS NULL
     ORDER BY p.item_id LIMIT 500`,[uuid(actorId),uuid(householdId),uuid(listId)]);
  return rows;
}
/** List metadata only, not full receipt payload; no shared provider cache access. */
export async function listCommerceDocuments(db:Pool,actorId:string,householdId:string,kind:'receipt'|'flyer'):Promise<CommerceDocumentSummary[]> {
  if (kind !== 'receipt' && kind !== 'flyer') throw new Error('Invalid document kind');
  const [rows] = await db.execute<CommerceDocumentSummary[]>(
    `SELECT d.id,d.kind,d.created_at FROM vk_commerce_documents d JOIN household_members m
     ON m.household_id=d.household_id AND m.user_id=?
     WHERE d.household_id=? AND d.kind=? ORDER BY d.created_at DESC,d.id DESC LIMIT 100`,
    [uuid(actorId),uuid(householdId),kind]);
  return rows;
}
