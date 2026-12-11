# F1.07 — Kitchen core (draft)
Source: supabase/migrations/20260926000100_kitchen.sql; original source remains unchanged. Five additional MySQL tables, 23 in total after installation. No Simply apply in this commit.
- meal_plan_entries: continuous date/slot plan, recipe or title, servings, notes.
- shopping_lists and shopping_list_items: list history, stable IDs for later offline replay, quantities, units, categories, checked state, actor/time, source recipe IDs as JSON.
- pantry_locations and pantry_items: storage kind, quantities, units, dates and notes.

Composite foreign keys protect tenant boundaries; server identity checks still mandatory. PostgreSQL RLS and triggers are NOT reproduced automatically. API must preserve creator/household immutability, validate normalized names using existing domain logic, validate UUID arrays and provenance against household, update parent activity atomically, stamp actor and UTC time, implement viewer-only tick/untick exception, default locations, transactional upsert/replay, and replace Realtime. Recipe deletion must snapshot title and clear recipe_id in same transaction (RESTRICT prevents data loss). Historical checked records lacking timestamps must be reconciled before import, not silently discarded. No automatic seed of pantry locations until household creation/import service. No trigram-search parity yet.

Test uses disposable vk_test only, exercises tenant FKs, dates, duplicate location, invalid quantities/JSON, check metadata and recipe deletion. Does not verify complete migration or HTTP auth. CI must pass before applying 003 at Simply. Existing 18 staging tables stay untouched.
Commerce prices/receipts/flyers/cache (20261010205102) remain a separate increment; Akselsmad, AI, publication and cookbooks still need individual migration analysis.

Read repositories added for meal plan, shopping lists/items and pantry items. All queries join live membership; results capped (100/500) pending proper cursor pagination. Date range validated, maximum 32 days. SQL decimal values remain strings to avoid rounding loss. checked_by consistency enforced by future write service (not CHECK because of its SET NULL foreign key). No HTTP endpoints or UI integration yet.
