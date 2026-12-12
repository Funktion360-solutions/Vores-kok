-- F2.15 source inventory. Run ONLY in the old Vores Kok Supabase SQL editor.
-- One SELECT, no exports of row contents, identities, emails, credentials or paths.
-- Requires all core source tables to exist. An error is a blocker, not a zero count.
WITH counts AS (
  SELECT 'profiles' AS name, count(*) AS n FROM public.profiles
  UNION ALL SELECT 'households' AS name, count(*) AS n FROM public.households
  UNION ALL SELECT 'household_members' AS name, count(*) AS n FROM public.household_members
  UNION ALL SELECT 'household_invites' AS name, count(*) AS n FROM public.household_invites
  UNION ALL SELECT 'units' AS name, count(*) AS n FROM public.units
  UNION ALL SELECT 'people' AS name, count(*) AS n FROM public.people
  UNION ALL SELECT 'categories' AS name, count(*) AS n FROM public.categories
  UNION ALL SELECT 'tags' AS name, count(*) AS n FROM public.tags
  UNION ALL SELECT 'recipes' AS name, count(*) AS n FROM public.recipes
  UNION ALL SELECT 'recipe_ingredients' AS name, count(*) AS n FROM public.recipe_ingredients
  UNION ALL SELECT 'recipe_steps' AS name, count(*) AS n FROM public.recipe_steps
  UNION ALL SELECT 'recipe_tags' AS name, count(*) AS n FROM public.recipe_tags
  UNION ALL SELECT 'recipe_stories' AS name, count(*) AS n FROM public.recipe_stories
  UNION ALL SELECT 'recipe_media' AS name, count(*) AS n FROM public.recipe_media
  UNION ALL SELECT 'favorites' AS name, count(*) AS n FROM public.favorites
  UNION ALL SELECT 'recipe_notes' AS name, count(*) AS n FROM public.recipe_notes
  UNION ALL SELECT 'recipe_versions' AS name, count(*) AS n FROM public.recipe_versions
  UNION ALL SELECT 'meal_plan_entries' AS name, count(*) AS n FROM public.meal_plan_entries
  UNION ALL SELECT 'shopping_lists' AS name, count(*) AS n FROM public.shopping_lists
  UNION ALL SELECT 'shopping_list_items' AS name, count(*) AS n FROM public.shopping_list_items
  UNION ALL SELECT 'pantry_locations' AS name, count(*) AS n FROM public.pantry_locations
  UNION ALL SELECT 'pantry_items' AS name, count(*) AS n FROM public.pantry_items
  UNION ALL SELECT 'vk_shopping_prices' AS name, count(*) AS n FROM public.vk_shopping_prices
  UNION ALL SELECT 'vk_commerce_documents' AS name, count(*) AS n FROM public.vk_commerce_documents
  UNION ALL SELECT 'vk_offer_cache' AS name, count(*) AS n FROM public.vk_offer_cache
)
SELECT jsonb_build_object(
 'format','vk-source-inventory-v1',
 'captured_at',now(),
 'counts',(SELECT jsonb_object_agg(name,n) FROM counts),
 'public_tables',(SELECT coalesce(jsonb_agg(table_name ORDER BY table_name),'[]'::jsonb) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'),
 'legacy_tables',(SELECT coalesce(jsonb_agg(table_name ORDER BY table_name),'[]'::jsonb) FROM information_schema.tables WHERE table_schema='legacy_import' AND table_type='BASE TABLE'),
 'auth_users',(SELECT count(*) FROM auth.users),
 'storage_objects',(SELECT count(*) FROM storage.objects)
) AS migration_inventory;
