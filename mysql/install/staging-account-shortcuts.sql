-- Run only after fresh verified encrypted backup, maintenance stop and explicit staging approval.
SET @vk_schema := DATABASE();
SET @vk_install_ok := IF(@vk_schema IS NOT NULL AND RIGHT(@vk_schema, CHAR_LENGTH('_voreskok_staging')) = '_voreskok_staging'
 AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=@vk_schema AND TABLE_NAME='profiles' AND ENGINE='InnoDB')=1
 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@vk_schema AND TABLE_NAME='profiles' AND COLUMN_NAME='kitchen_shortcuts')=0,1,0);
SELECT @vk_schema AS target_database,@vk_install_ok AS install_allowed;
SET @vk_sql := IF(@vk_install_ok=1,'ALTER TABLE profiles ADD COLUMN kitchen_shortcuts JSON NULL, ADD CONSTRAINT chk_profiles_kitchen_shortcuts CHECK (kitchen_shortcuts IS NULL OR (JSON_TYPE(kitchen_shortcuts) = ''ARRAY'' AND JSON_LENGTH(kitchen_shortcuts) <= 6))','SELECT ''Migration skipped: review target and existing column'' AS status');
PREPARE vk_shortcut_stmt FROM @vk_sql;
EXECUTE vk_shortcut_stmt;
DEALLOCATE PREPARE vk_shortcut_stmt;
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@vk_schema AND TABLE_NAME='profiles' AND COLUMN_NAME='kitchen_shortcuts';
