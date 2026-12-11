-- Vores Kok staging commerce installer. Source revision 4442f8b093d006fcd320b156ca2269f9874005fb (MySQL CI passed).
-- Execute as one session after explicitly selecting Vores Kok staging with USE.
-- No data writes, no DROP. DDL auto-commits. Stop on any error.
SET @vk_schema := DATABASE();
SET @vk_install_ok := IF(
  @vk_schema IS NOT NULL AND RIGHT(@vk_schema, CHAR_LENGTH('_voreskok_staging')) = '_voreskok_staging'
  AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @vk_schema) = 23
  AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @vk_schema AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME IN ('profiles','identity_links','households','household_members','household_invites','units','people','categories','tags','recipes','recipe_ingredients','recipe_steps','recipe_tags','recipe_stories','recipe_media','favorites','recipe_notes','recipe_versions','meal_plan_entries','shopping_lists','shopping_list_items','pantry_locations','pantry_items')) = 23,
  1, 0
);
SELECT @vk_schema AS target_database, @vk_install_ok AS install_allowed;
-- Statement 1 of 3
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE vk_shopping_prices (
  item_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  item_signature VARCHAR(500) NOT NULL,
  store VARCHAR(200) NOT NULL DEFAULT '''',
  total_ore BIGINT NULL,
  updated_at DATETIME(6) NOT NULL,
  INDEX idx_price_household(household_id),
  FOREIGN KEY(item_id,household_id) REFERENCES shopping_list_items(id,household_id) ON DELETE CASCADE,
  CHECK (total_ore IS NULL OR total_ore BETWEEN 0 AND 100000000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: expected 23 known staging tables'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 2 of 3
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE vk_commerce_documents (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  kind ENUM(''receipt'',''flyer'') NOT NULL,
  payload JSON NOT NULL,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  INDEX idx_commerce_household(household_id,kind,created_at,id),
  FOREIGN KEY(household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY(created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (JSON_TYPE(payload) = ''OBJECT''),
  CHECK (OCTET_LENGTH(CAST(payload AS CHAR CHARACTER SET utf8mb4)) <= 200000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: expected 23 known staging tables'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 3 of 3
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE vk_offer_cache (
  id VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  week DATE NOT NULL,
  fetched_at DATETIME(6) NOT NULL,
  payload JSON NULL,
  CHECK (id = ''prej'')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: expected 23 known staging tables'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

SELECT @vk_schema AS target_database, @vk_install_ok AS install_allowed,
 (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @vk_schema AND TABLE_TYPE = 'BASE TABLE') AS table_count;
SET @vk_install_ok := 0;
SET @vk_sql := NULL;
SET @vk_schema := NULL;
