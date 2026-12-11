-- F3.10 additive staging migration. Stop service and create verified backup first.
SET @vk_schema := DATABASE();
SET @vk_install_ok := IF(@vk_schema IS NOT NULL AND RIGHT(@vk_schema, CHAR_LENGTH('_voreskok_staging'))='_voreskok_staging'
 AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=@vk_schema)=29
 AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=@vk_schema AND TABLE_TYPE='BASE TABLE' AND TABLE_NAME IN ('profiles','households','household_members','household_invites','units','people','categories','tags','recipes','recipe_ingredients','recipe_steps','recipe_tags','recipe_stories','recipe_media','favorites','recipe_notes','recipe_versions','meal_plan_entries','shopping_lists','shopping_list_items','pantry_locations','pantry_items','vk_shopping_prices','vk_commerce_documents','vk_offer_cache','identity_links','app_sessions','recipe_collections','recipe_collection_items'))=29,1,0);
SELECT @vk_schema AS target_database,@vk_install_ok AS install_allowed;
SET @vk_sql := IF(@vk_install_ok=1,'CREATE TABLE kitchen_events (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 title VARCHAR(160) NOT NULL,
 event_date DATE NOT NULL,
 serving_time CHAR(5) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 guest_count INT NOT NULL,
 budget_ore INT NULL,
 contribution_ore INT NULL,
 plan JSON NOT NULL,
 version INT NOT NULL DEFAULT 1,
 archived_at DATETIME(6) NULL,
 created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 updated_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 created_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL,
 INDEX idx_events(household_id,event_date,id),
 FOREIGN KEY(household_id) REFERENCES households(id) ON DELETE CASCADE,
 FOREIGN KEY(created_by) REFERENCES profiles(id) ON DELETE SET NULL,
 FOREIGN KEY(updated_by) REFERENCES profiles(id) ON DELETE SET NULL,
 CHECK (CHAR_LENGTH(TRIM(title)) BETWEEN 1 AND 160),
 CHECK (guest_count BETWEEN 1 AND 1000),
 CHECK (budget_ore IS NULL OR budget_ore BETWEEN 0 AND 100000000),
 CHECK (contribution_ore IS NULL OR contribution_ore BETWEEN 0 AND 10000000),
 CHECK (JSON_TYPE(plan)=''OBJECT''),
 CHECK (version >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci','SELECT ''Installation skipped: expected 29 known staging tables'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;
SELECT @vk_schema AS target_database,@vk_install_ok AS install_allowed,(SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=@vk_schema AND TABLE_TYPE='BASE TABLE') AS table_count;
SET @vk_install_ok:=0;SET @vk_sql:=NULL;SET @vk_schema:=NULL;
