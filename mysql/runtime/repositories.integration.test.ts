import test from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';
import { createSession, resolveSession, revokeSession } from './sessions.ts';
import { createHash } from 'node:crypto';
import { listHouseholds, listRecipes, listMealPlan, listShoppingLists, listShoppingItems, listPantryItems, listShoppingPrices, listCommerceDocuments } from './repositories.ts';

const a = '00000000-0000-4000-8000-000000000001';
const b = '00000000-0000-4000-8000-000000000002';
const h = '00000000-0000-4000-8000-000000000010';
const other = '00000000-0000-4000-8000-000000000011';
const missing = '00000000-0000-4000-8000-000000000099';
const r = '00000000-0000-4000-8000-000000000090';

test('real MySQL household isolation on disposable CI fixture only', async () => {
  // Test-only socket to the GitHub service container. Never accepts external credentials.
  assert.equal(process.env.CI,'true');
  const port = Number(process.env.VK_TEST_PORT);
  assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
  assert.ok(process.env.VK_TEST_CA, 'Disposable container CA required');
  // The local Docker fixture has a generated certificate without a loopback SAN.
  // Trust only its CA copied via docker exec, not an arbitrary network key.
  // This exception is isolated to CI; the real staging adapter verifies identity.
  const db = mysql.createPool({host:'127.0.0.1',port,user:'root',password:'fixture-only',database:'vk_test',dateStrings:true,connectionLimit:2,ssl:{ca:readFileSync(process.env.VK_TEST_CA),rejectUnauthorized:true,verifyIdentity:false,minVersion:'TLSv1.2'}});
  try {
    const issuer='https://issuer.example.invalid';
    const identity={issuer,subject:'SubjectA'};
    const token=await createSession(db,identity,issuer);
    assert.ok(token);
    assert.equal(await resolveSession(db,token),a);
    assert.equal(await createSession(db,{issuer,subject:'unknown'},issuer),null);
    await assert.rejects(createSession(db,identity,'https://different.example.invalid'));
    assert.equal(await resolveSession(db,'invalid'),null);
    await revokeSession(db,token);
    assert.equal(await resolveSession(db,token),null);
    const expired=await createSession(db,identity,issuer);
    assert.ok(expired);
    await db.execute('UPDATE app_sessions SET created_at=UTC_TIMESTAMP(6)-INTERVAL 2 HOUR,expires_at=UTC_TIMESTAMP(6)-INTERVAL 1 HOUR WHERE token_hash=?',[createHash('sha256').update(expired,'ascii').digest()]);
    assert.equal(await resolveSession(db,expired),null);
    const unlink=await createSession(db,identity,issuer);
    assert.ok(unlink);
    await db.execute('DELETE FROM identity_links WHERE issuer=? AND subject=?',[Buffer.from(issuer),Buffer.from(identity.subject)]);
    assert.equal(await resolveSession(db,unlink),null);
    assert.equal((await listHouseholds(db,a)).length,1);
    assert.equal((await listHouseholds(db,b))[0]?.role,'viewer');
    assert.deepEqual(await listHouseholds(db,missing),[]);
    await db.execute('INSERT INTO recipes(id,household_id,title,meal_types,created_at,updated_at) VALUES (?,?,?,JSON_ARRAY(),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',[r,h,'Æblekage']);
    assert.equal((await listRecipes(db,a,h))[0]?.title,'Æblekage');
    assert.equal((await listRecipes(db,b,h))[0]?.title,'Æblekage');
    assert.deepEqual(await listRecipes(db,a,other),[]);
    assert.deepEqual(await listRecipes(db,missing,h),[]);
    await assert.rejects(listRecipes(db,a,h,101));
    await assert.rejects(listRecipes(db,"' OR 1=1",h));
    await db.execute('UPDATE recipes SET archived_at=UTC_TIMESTAMP(6) WHERE id=?',[r]);
    assert.deepEqual(await listRecipes(db,a,h),[]);
    const list = '00000000-0000-4000-8000-000000000083';
    assert.equal((await listMealPlan(db,b,h,'2026-12-12','2026-12-12'))[0]?.title,'Testret');
    assert.deepEqual(await listMealPlan(db,missing,h,'2026-12-12','2026-12-12'),[]);
    await assert.rejects(listMealPlan(db,a,h,'2026-02-31','2026-03-01'));
    await assert.rejects(listMealPlan(db,a,h,'2026-01-01','2026-12-31'));
    assert.equal((await listShoppingLists(db,b,h))[0]?.name,'Ugens indkøb');
    assert.equal((await listShoppingItems(db,b,h,list))[0]?.name,'Æbler');
    assert.deepEqual(await listShoppingItems(db,b,other,list),[]);
    assert.deepEqual(await listShoppingItems(db,missing,h,list),[]);
    assert.equal((await listPantryItems(db,b,h))[0]?.name,'Mælk');
    assert.deepEqual(await listPantryItems(db,missing,h),[]);
    assert.equal(Number((await listShoppingPrices(db,b,h,list))[0]?.total_ore),1295);
    assert.deepEqual(await listShoppingPrices(db,missing,h,list),[]);
    assert.deepEqual(await listShoppingPrices(db,b,other,list),[]);
    assert.equal((await listCommerceDocuments(db,b,h,'receipt')).length,1);
    assert.deepEqual(await listCommerceDocuments(db,b,h,'flyer'),[]);
    assert.deepEqual(await listCommerceDocuments(db,missing,h,'receipt'),[]);
    await db.execute('DELETE FROM household_members WHERE household_id=? AND user_id=?',[h,b]);
    assert.deepEqual(await listHouseholds(db,b),[]);
    assert.deepEqual(await listMealPlan(db,b,h,'2026-12-12','2026-12-12'),[]);
    assert.deepEqual(await listShoppingLists(db,b,h),[]);
    assert.deepEqual(await listPantryItems(db,b,h),[]);
    assert.deepEqual(await listShoppingPrices(db,b,h,list),[]);
    assert.deepEqual(await listCommerceDocuments(db,b,h,'receipt'),[]);
  } finally { await db.end(); }
});
