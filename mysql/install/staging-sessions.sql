-- Session installer from MySQL CI-tested revision bd50e51c2ecd86a45910584e5c5da69ca7bed988.
-- Run in one connection after explicitly selecting Vores Kok staging using USE.
-- No data writes or DROP; DDL auto-commits. Stop on any error.
SET @vk_schema := DATABASE();
SET @vk_install_ok := IF(
  @vk_schema IS NOT NULL AND RIGHT(@vk_schema, CHAR_LENGTH('_voreskok_staging')) = '_voreskok_staging'
  AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @vk_schema) = 26
  AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @vk_schema AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME IN ('profiles','identity_links','households','household_members','household_invites','units','people','categories','tags','recipes','recipe_ingredients','recipe_steps','recipe_tags','recipe_stories','recipe_media','favorites','recipe_notes','recipe_versions','meal_plan_entries','shopping_lists','shopping_list_items','pantry_locations','pantry_items','vk_shopping_prices','vk_commerce_documents','vk_offer_cache')) = 26,
  1, 0
);
SELECT @vk_schema AS target_database, @vk_install_ok AS install_allowed;
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE app_sessions (
  token_hash BINARY(32) PRIMARY KEY,
  issuer VARBINARY(1024) NOT NULL,
  subject VARBINARY(1024) NOT NULL,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at DATETIME(6) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  revoked_at DATETIME(6) NULL,
  INDEX idx_session_expiry(expires_at),
  INDEX idx_session_user(user_id,expires_at),
  FOREIGN KEY(issuer,subject) REFERENCES identity_links(issuer,subject) ON DELETE CASCADE,
  FOREIGN KEY(user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CHECK (expires_at > created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: expected 26 known staging tables'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;
SELECT @vk_schema AS target_database, @vk_install_ok AS install_allowed,
 (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @vk_schema AND TABLE_TYPE = 'BASE TABLE') AS table_count;
SET @vk_install_ok := 0;
SET @vk_sql := NULL;
SET @vk_schema := NULL;
