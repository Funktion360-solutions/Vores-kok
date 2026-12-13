-- Vores Kok 2.0: staging foundation installer
-- Generated from the CI-tested 001 and 002 schema files at 143e41f5d0211f8eb030c5f777dff12865168533.
-- First select the intended staging database in phpMyAdmin.
-- For an explicit context, prepend USE `YOUR_STAGING_DATABASE`; with the actual name.
-- No DROP, TRUNCATE, UPDATE or DELETE. No real user or provider content.
-- The gate applies to every CREATE/INSERT; if the selected schema is not an
-- empty database ending in _voreskok_staging, every statement is a no-op.
-- Run in ONE connection. MySQL DDL auto-commits; stop and inspect on any error.
-- The wrapper itself has not yet been tested on Simply.
SET @vk_schema := DATABASE();
SET @vk_install_ok := IF(
  @vk_schema IS NOT NULL
  AND RIGHT(@vk_schema, CHAR_LENGTH('_voreskok_staging')) = '_voreskok_staging'
  AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @vk_schema) = 0,
  1, 0
);
SELECT @vk_schema AS target_database, @vk_install_ok AS install_allowed;

-- Statement 1 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE profiles (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  display_name VARCHAR(80) NOT NULL,
  avatar_path VARCHAR(500) NULL,
  locale VARCHAR(5) NOT NULL DEFAULT ''da'',
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  CHECK (CHAR_LENGTH(TRIM(display_name)) BETWEEN 1 AND 80)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 2 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE identity_links (
  issuer VARBINARY(1024) NOT NULL,
  subject VARBINARY(1024) NOT NULL,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  linked_at DATETIME(6) NOT NULL,
  PRIMARY KEY (issuer, subject),
  INDEX idx_identity_user (user_id),
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 3 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE households (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 4 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE household_members (
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  role ENUM(''owner'',''admin'',''member'',''viewer'') NOT NULL DEFAULT ''member'',
  invited_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  joined_at DATETIME(6) NOT NULL,
  PRIMARY KEY (household_id, user_id),
  INDEX idx_members_user (user_id, household_id),
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE RESTRICT,
  FOREIGN KEY (invited_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (role IN (''owner'',''admin'',''member'',''viewer''))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 5 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE household_invites (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  role ENUM(''admin'',''member'',''viewer'') NOT NULL DEFAULT ''member'',
  email TEXT NULL,
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  accepted_at DATETIME(6) NULL,
  accepted_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  revoked_at DATETIME(6) NULL,
  UNIQUE KEY uq_invite_hash (token_hash),
  INDEX idx_invites_household (household_id, expires_at),
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  FOREIGN KEY (accepted_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (role IN (''admin'',''member'',''viewer'')),
  CHECK (expires_at > created_at),
  CHECK (NOT (accepted_at IS NOT NULL AND revoked_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 6 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE units (
  code VARCHAR(20) COLLATE utf8mb4_bin PRIMARY KEY,
  label VARCHAR(100) NOT NULL,
  label_plural VARCHAR(100) NOT NULL,
  kind ENUM(''mass'',''volume'',''count'',''other'') NOT NULL,
  to_base DECIMAL(20,8) NULL,
  aliases JSON NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  CHECK ((kind IN (''mass'',''volume'')) = (to_base IS NOT NULL)),
  CHECK (to_base IS NULL OR to_base > 0),
  CHECK (JSON_TYPE(aliases) = ''ARRAY'')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 7 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE people (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(120) NOT NULL,
  relation VARCHAR(120) NULL,
  birth_year INT NULL,
  death_year INT NULL,
  bio TEXT NULL,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  UNIQUE KEY uq_scope (id, household_id),
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (CHAR_LENGTH(TRIM(name)) > 0),
  CHECK (birth_year IS NULL OR birth_year BETWEEN 1500 AND 2200),
  CHECK (death_year IS NULL OR death_year BETWEEN 1500 AND 2200),
  CHECK (death_year IS NULL OR birth_year IS NULL OR death_year >= birth_year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 8 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE categories (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(100) NOT NULL,
  name_key VARCHAR(100) COLLATE utf8mb4_bin GENERATED ALWAYS AS (LOWER(TRIM(name))) STORED,
  icon VARCHAR(40) NOT NULL DEFAULT ''cookie'',
  sort_order INT NOT NULL DEFAULT 0,
  legacy_id INT NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  UNIQUE KEY uq_scope (id, household_id),
  UNIQUE KEY uq_name (household_id, name_key),
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
  CHECK (CHAR_LENGTH(TRIM(name)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 9 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE tags (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(60) NOT NULL,
  name_key VARCHAR(60) COLLATE utf8mb4_bin GENERATED ALWAYS AS (LOWER(TRIM(name))) STORED,
  created_at DATETIME(6) NOT NULL,
  UNIQUE KEY uq_scope (id, household_id),
  UNIQUE KEY uq_name (household_id, name_key),
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
  CHECK (CHAR_LENGTH(TRIM(name)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 10 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE recipes (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  category_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  cuisine VARCHAR(80) NULL,
  meal_types JSON NOT NULL,
  servings INT NULL,
  yield_unit VARCHAR(40) NULL,
  prep_minutes INT NULL,
  cook_minutes INT NULL,
  total_minutes INT NULL,
  difficulty ENUM(''easy'',''medium'',''hard'') NULL,
  notes MEDIUMTEXT NULL,
  source_type ENUM(''manual'',''legacy_import'',''url'',''text'',''image'',''pdf'',''scan'',''other'') NOT NULL DEFAULT ''manual'',
  source_name VARCHAR(200) NULL,
  source_url VARCHAR(2000) NULL,
  source_text MEDIUMTEXT NULL,
  origin_person_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  origin_text VARCHAR(300) NULL,
  origin_year INT NULL,
  origin_year_approx BOOLEAN NOT NULL DEFAULT TRUE,
  legacy_id INT NULL,
  legacy_author VARCHAR(100) NULL,
  legacy_last_modified DATETIME(6) NULL,
  legacy_category_icon TEXT NULL,
  archived_at DATETIME(6) NULL,
  version INT NOT NULL DEFAULT 1,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  updated_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  UNIQUE KEY uq_scope (id, household_id),
  UNIQUE KEY uq_legacy (household_id, legacy_id),
  INDEX idx_title (household_id,title),
  INDEX idx_updated (household_id,updated_at,id),
  FULLTEXT KEY ft_recipe (title,description),
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  FOREIGN KEY (updated_by) REFERENCES profiles(id) ON DELETE SET NULL,
  FOREIGN KEY (category_id, household_id) REFERENCES categories(id, household_id) ON DELETE RESTRICT,
  FOREIGN KEY (origin_person_id, household_id) REFERENCES people(id, household_id) ON DELETE RESTRICT,
  CHECK (CHAR_LENGTH(TRIM(title)) > 0),
  CHECK (JSON_TYPE(meal_types) = ''ARRAY''),
  CHECK (servings IS NULL OR servings BETWEEN 1 AND 1000),
  CHECK (prep_minutes IS NULL OR prep_minutes BETWEEN 0 AND 20160),
  CHECK (cook_minutes IS NULL OR cook_minutes BETWEEN 0 AND 20160),
  CHECK (total_minutes IS NULL OR total_minutes BETWEEN 0 AND 40320),
  CHECK (version >= 1),
  CHECK (origin_year IS NULL OR origin_year BETWEEN 1500 AND 2200)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 11 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE recipe_ingredients (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  recipe_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  position INT NOT NULL,
  section VARCHAR(120) NULL,
  quantity DECIMAL(12,4) NULL,
  quantity_max DECIMAL(12,4) NULL,
  unit VARCHAR(40) NULL,
  unit_code VARCHAR(20) COLLATE utf8mb4_bin NULL,
  name VARCHAR(200) NOT NULL,
  name_normalized VARCHAR(200) NOT NULL,
  preparation VARCHAR(200) NULL,
  original_text VARCHAR(500) NULL,
  is_optional BOOLEAN NOT NULL DEFAULT FALSE,
  is_scalable BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE KEY uq_position (recipe_id,position),
  INDEX idx_name (household_id,name_normalized),
  FOREIGN KEY (recipe_id, household_id) REFERENCES recipes(id, household_id) ON DELETE CASCADE,
  FOREIGN KEY (unit_code) REFERENCES units(code) ON DELETE RESTRICT,
  CHECK (position >= 0),
  CHECK (quantity IS NULL OR quantity > 0),
  CHECK (quantity_max IS NULL OR (quantity IS NOT NULL AND quantity_max >= quantity)),
  CHECK (CHAR_LENGTH(TRIM(name)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 12 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE recipe_steps (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  recipe_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  position INT NOT NULL,
  section VARCHAR(120) NULL,
  body TEXT NOT NULL,
  timer_seconds INT NULL,
  UNIQUE KEY uq_position (recipe_id,position),
  FOREIGN KEY (recipe_id, household_id) REFERENCES recipes(id, household_id) ON DELETE CASCADE,
  CHECK (position >= 0),
  CHECK (CHAR_LENGTH(TRIM(body)) BETWEEN 1 AND 5000),
  CHECK (timer_seconds IS NULL OR timer_seconds BETWEEN 1 AND 172800)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 13 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE recipe_tags (
  recipe_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  tag_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY (recipe_id,tag_id),
  FOREIGN KEY (recipe_id, household_id) REFERENCES recipes(id, household_id) ON DELETE CASCADE,
  FOREIGN KEY (tag_id, household_id) REFERENCES tags(id, household_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 14 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE recipe_stories (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  recipe_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title VARCHAR(200) NULL,
  body MEDIUMTEXT NOT NULL,
  person_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  told_by VARCHAR(120) NULL,
  approx_year INT NULL,
  historical_context TEXT NULL,
  position INT NOT NULL DEFAULT 0,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  UNIQUE KEY uq_scope (id, household_id),
  UNIQUE KEY uq_recipe_scope (id,recipe_id,household_id),
  FOREIGN KEY (recipe_id, household_id) REFERENCES recipes(id, household_id) ON DELETE CASCADE,
  FOREIGN KEY (person_id, household_id) REFERENCES people(id, household_id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (CHAR_LENGTH(TRIM(body)) BETWEEN 1 AND 50000),
  CHECK (approx_year IS NULL OR approx_year BETWEEN 1500 AND 2200)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 15 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE recipe_media (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  recipe_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  story_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  kind ENUM(''photo'',''original_scan'',''historical_photo'',''document'') NOT NULL DEFAULT ''photo'',
  storage_path VARCHAR(500) COLLATE utf8mb4_bin NOT NULL,
  mime_type ENUM(''image/jpeg'',''image/png'',''image/webp'',''image/heic'',''image/heif'',''application/pdf'') NOT NULL,
  byte_size INT NULL,
  width INT NULL,
  height INT NULL,
  caption VARCHAR(1000) NULL,
  approx_year INT NULL,
  is_cover BOOLEAN NOT NULL DEFAULT FALSE,
  position INT NOT NULL DEFAULT 0,
  legacy_path TEXT NULL,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  cover_recipe_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin GENERATED ALWAYS AS (CASE WHEN is_cover = 1 THEN recipe_id ELSE NULL END) VIRTUAL,
  UNIQUE KEY uq_storage_path (storage_path),
  UNIQUE KEY uq_cover (cover_recipe_id),
  INDEX idx_media_position (recipe_id,position),
  FOREIGN KEY (recipe_id, household_id) REFERENCES recipes(id, household_id) ON DELETE CASCADE,
  FOREIGN KEY (story_id, recipe_id, household_id) REFERENCES recipe_stories(id,recipe_id,household_id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (byte_size IS NULL OR byte_size BETWEEN 1 AND 26214400),
  CHECK (width IS NULL OR width BETWEEN 1 AND 20000),
  CHECK (height IS NULL OR height BETWEEN 1 AND 20000),
  CHECK (approx_year IS NULL OR approx_year BETWEEN 1500 AND 2200),
  CHECK (is_cover IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 16 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE favorites (
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  recipe_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at DATETIME(6) NOT NULL,
  PRIMARY KEY (user_id,recipe_id),
  FOREIGN KEY (recipe_id, household_id) REFERENCES recipes(id, household_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 17 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE recipe_notes (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  recipe_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  body TEXT NOT NULL,
  visibility ENUM(''private'',''household'') NOT NULL DEFAULT ''private'',
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  INDEX idx_recipe_user (recipe_id,user_id),
  FOREIGN KEY (recipe_id, household_id) REFERENCES recipes(id, household_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CHECK (CHAR_LENGTH(TRIM(body)) BETWEEN 1 AND 10000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 18 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'CREATE TABLE recipe_versions (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  recipe_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  version INT NOT NULL,
  snapshot JSON NOT NULL,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  UNIQUE KEY uq_version (recipe_id,version),
  FOREIGN KEY (recipe_id, household_id) REFERENCES recipes(id, household_id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (version >= 1),
  CHECK (JSON_TYPE(snapshot) = ''OBJECT'')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

-- Statement 19 of 19
SET @vk_sql := IF(@vk_install_ok = 1, 'INSERT INTO units (code,label,label_plural,kind,to_base,aliases,sort_order) VALUES
  (''mg'',    ''mg'',    ''mg'',    ''mass'',   0.001,  ''["milligram"]'', 10),
  (''g'',     ''g'',     ''g'',     ''mass'',   1,      ''["gram","gr","gr."]'', 11),
  (''kg'',    ''kg'',    ''kg'',    ''mass'',   1000,   ''["kilo","kilogram"]'', 12),
  (''ml'',    ''ml'',    ''ml'',    ''volume'', 1,      ''["milliliter"]'', 20),
  (''cl'',    ''cl'',    ''cl'',    ''volume'', 10,     ''["centiliter"]'', 21),
  (''dl'',    ''dl'',    ''dl'',    ''volume'', 100,    ''["deciliter"]'', 22),
  (''l'',     ''l'',     ''l'',     ''volume'', 1000,   ''["liter","ltr"]'', 23),
  (''tsk'',   ''tsk'',   ''tsk'',   ''volume'', 5,      ''["tsk.","teske","teskefuld","tl"]'', 24),
  (''spsk'',  ''spsk'',  ''spsk'',  ''volume'', 15,     ''["spsk.","spiseske","spiseskefuld","sp"]'', 25),
  (''knsp'',  ''knsp'',  ''knsp'',  ''other'',  null,   ''["knsp.","knivspids"]'', 30),
  (''stk'',   ''stk'',   ''stk'',   ''count'',  null,   ''["stk.","styk","styk."]'', 40),
  (''fed'',   ''fed'',   ''fed'',   ''count'',  null,   ''[]'', 41),
  (''skive'', ''skive'', ''skiver'',''count'',  null,   ''["skiver"]'', 42),
  (''bundt'', ''bundt'', ''bundter'',''count'', null,   ''["bundter","bdt"]'', 43),
  (''dåse'',  ''dåse'',  ''dåser'', ''count'',  null,   ''["dåser","ds"]'', 44),
  (''pose'',  ''pose'',  ''poser'', ''count'',  null,   ''["poser"]'', 45),
  (''pakke'', ''pakke'', ''pakker'',''count'',  null,   ''["pakker","pk"]'', 46),
  (''glas'',  ''glas'',  ''glas'',  ''count'',  null,   ''[]'', 47),
  (''håndfuld'',''håndfuld'',''håndfulde'',''other'', null, ''["håndfulde"]'', 50),
  (''drys'',  ''drys'',  ''drys'',  ''other'',  null,   ''[]'', 51),
  (''cup'',   ''cup'',   ''cups'',  ''volume'', 240,    ''["cups","kop","kopper"]'', 60),
  (''oz'',    ''oz'',    ''oz'',    ''mass'',   28.3495,''["ounce","ounces"]'', 61),
  (''lb'',    ''lb'',    ''lb'',    ''mass'',   453.592,''["pound","pounds","lbs"]'', 62)', 'SELECT ''Installation skipped: database is not an empty Vores Kok staging schema'' AS status');
PREPARE vk_install_stmt FROM @vk_sql;
EXECUTE vk_install_stmt;
DEALLOCATE PREPARE vk_install_stmt;

SELECT @vk_schema AS target_database, @vk_install_ok AS install_allowed,
 (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @vk_schema AND TABLE_TYPE = 'BASE TABLE') AS table_count;
SET @vk_install_ok := 0;
SET @vk_sql := NULL;
SET @vk_schema := NULL;
