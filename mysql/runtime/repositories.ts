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
    'SELECT r.id,r.title,r.servings,r.total_minutes,r.updated_at FROM recipes r JOIN household_members m ON m.household_id=r.household_id AND m.user_id=? WHERE r.household_id=? AND r.archived_at IS NULL ORDER BY r.updated_at DESC,r.id DESC LIMIT ?',
    [uuid(actorId), uuid(householdId), limit]
  );
  return rows;
}
