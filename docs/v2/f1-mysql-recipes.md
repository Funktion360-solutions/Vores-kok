# F1.03 — MySQL recipe library, increment 2
Status: draft SQL and synthetic smoke tests committed. No production application or content import.

## Scope
Source: supabase/migrations/20260925210137_recipes.sql. 002_recipes.sql retains all 13 recipe-domain tables: units, people, categories, tags, recipes, recipe_ingredients, recipe_steps, recipe_tags, recipe_stories, recipe_media, favorites, recipe_notes, recipe_versions. The 23 reference units are mapped from the existing project seed into JSON arrays. Keep original identifiers, UTC timestamps, legacy fields, provenance, source URLs, original ingredient text and version snapshots. Do not copy external recipe data into these own-recipe tables.

## MySQL decisions and parity gates
- UUID strings use ASCII binary collation; user text uses utf8mb4. Category/tag name keys are generated lower(trim(name)) with binary comparison. Test Unicode normalization, case, trailing spaces and Danish sorting against existing behavior before import.
- Decimal ingredient quantities preserve precision; avoid binary floating-point conversions during transfer.
- PostgreSQL arrays become JSON; validate allowed meal types, reference data and element shapes server-side, not just JSON array shape.
- Composite foreign keys reject mismatched household IDs. Nullable category, person and story references use RESTRICT rather than PostgreSQL's partial SET NULL; transactionally unlink before deletion. For recipe/household deletion, unlink media stories and category/person references first, preserving the existing plan-title and deletion rules in later services. Test entire deletion graph and rollback.
- Unique ingredient/step positions are immediate; implement safe two-stage reordering or atomic replacement with preserved IDs and transaction rollback. Never drop uniqueness to make reordering pass.
- A generated nullable unique key limits covers to one per recipe; update old/new cover in the same transaction. Private storage paths and ownership, MIME/content validation, checksums and signed URLs are separate service responsibilities.
- FULLTEXT on title/description is an initial index, not feature parity with Postgres Danish stemming, trigram, ingredient and ranking search. Enforce tenant scope before returning results; test search quality and indexing on representative synthetic datasets.
- Store normalized ingredient names using the existing canonical domain logic. Validate lengths and JSON, timestamps, role, source data and optional fields using shared validation and migration preflight.
- Server authorization must enforce read/write permissions, private notes, favorites scoped to current user, history append-only behavior and transactional optimistic version checks. Database constraints alone do not provide authorization.

## Migration and test sequence
1. Identity fixtures and DDL; 2. recipe DDL/reference seed; 3. synthetic recipe fixtures and negative database tests; 4. implement transactional API and authorization tests; 5. dry-run export/import with row hashes and counts; 6. compare recipe documents and media inventories; 7. preserve source and rollback until full application parity. The CI job runs steps 1–3 only. Simply version and live connection still unverified.
  
## Next increment
Kitchen tables (meal_plan_entries, shopping_lists, shopping_list_items, pantry_locations, pantry_items), then commerce and editorial features. Cookbook collections and provider references require their own design. External recipe ingestion remains disabled; membership and permitted content operations must be verified before access.
