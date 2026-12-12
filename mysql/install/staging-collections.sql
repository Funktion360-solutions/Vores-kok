-- CI-tested schema from 676140bedcbce1e948721f67e5c9402be29ce552. Select staging explicitly. Stop on errors.
-- Additive DDL, auto-commits. No deletes or updates to user records.
SET @vk_schema := DATABASE();
SET @vk_install_ok := IF(@vk_schema IS NOT NULL AND RIGHT(@vk_schema, CHAR_LENGTH('_voreskok_staging')) = '_voreskok_staging'
 AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @vk_schema) = 27
 AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @vk_schema AND TABLE_TYPE='BASE TABLE' AND TABLE_NAME IN ('profiles','identity_links','households','household_members','household_invites','units','people','categories','tags','recipes','recipe_ingredients','recipe_steps','recipe_tags','recipe_stories','recipe_media','favorites','recipe_notes','recipe_versions','meal_plan_entries','shopping_lists','shopping_list_items','pantry_locations','pantry_items','vk_shopping_prices','vk_commerce_documents','vk_offer_cache','app_sessions')) = 27,1,0);
SELECT @vk_schema AS target_database,@vk_install_ok AS install_allowed;
SET @vk_sql := IF(@vk_install_ok=1,'CREATE TABLE recipe_collections (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(80) NOT NULL,
  description VARCHAR(1000) NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  UNIQUE KEY uq_collection_scope(id,household_id,user_id),
  INDEX idx_collection_owner(user_id,household_id,updated_at,id),
  FOREIGN KEY(household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY(user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 80)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci','SELECT ''Installation skipped: expected 27 known staging tables'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

SET @vk_sql := IF(@vk_install_ok=1,'CREATE TABLE recipe_collection_items (
  collection_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  recipe_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  position INT NOT NULL,
  created_at DATETIME(6) NOT NULL,
  PRIMARY KEY(collection_id,recipe_id),
  INDEX idx_collection_order(collection_id,position,recipe_id),
  FOREIGN KEY(collection_id,household_id,user_id) REFERENCES recipe_collections(id,household_id,user_id) ON DELETE CASCADE,
  FOREIGN KEY(recipe_id,household_id) REFERENCES recipes(id,household_id) ON DELETE CASCADE,
  CHECK (position >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci','SELECT ''Installation skipped: expected 27 known staging tables'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

SELECT @vk_schema AS target_database,@vk_install_ok AS install_allowed,
 (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=@vk_schema AND TABLE_TYPE='BASE TABLE') AS table_count;
SET @vk_install_ok := 0;
SET @vk_sql := NULL;
SET @vk_schema := NULL;
