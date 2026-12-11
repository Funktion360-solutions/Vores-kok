-- F4.04.05: private metadata/history export. Replace UUID locally.
-- Save JSON outside Git. No credentials, signed URLs or file bytes.
WITH scope AS (SELECT id FROM public.households WHERE id='REPLACE_SOURCE_HOUSEHOLD_UUID'::uuid)
SELECT jsonb_build_object(
 'format','vk-deferred-export-v1','household_id',(SELECT id FROM scope),'captured_at',now(),
 'media',(SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.id),'[]'::jsonb) FROM (
 SELECT m.id,m.recipe_id,m.household_id,m.story_id,m.kind,m.storage_path,m.mime_type,m.byte_size,m.width,m.height,m.caption,m.approx_year,m.is_cover,m.position,m.legacy_path,m.created_by,to_char(m.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
 o.id IS NOT NULL AS storage_exists,CASE WHEN o.metadata->>'size' ~ '^[0-9]+$' THEN (o.metadata->>'size')::bigint ELSE NULL END AS storage_bytes
 FROM public.recipe_media m LEFT JOIN storage.objects o ON o.bucket_id='household-media' AND o.name=m.storage_path WHERE m.household_id=(SELECT id FROM scope)) q),
 'versions',(SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.recipe_id,q.version),'[]'::jsonb) FROM (
 SELECT v.id,v.recipe_id,v.household_id,v.version,v.snapshot,v.created_by,to_char(v.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at
 FROM public.recipe_versions v WHERE v.household_id=(SELECT id FROM scope)) q)
) AS migration_export;
