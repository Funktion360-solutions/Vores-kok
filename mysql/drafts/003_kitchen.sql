-- F1.07 kitchen core: MySQL 8.4 draft. Depends on 001 and 002.
-- No automatic production migration. All IDs and UTC timestamps supplied by API.
-- Every child-parent relation is scoped to the same household.
-- RESTRICT recipe deletion until service snapshots the title and clears recipe_id.
-- Existing PostgreSQL normalization is preserved as an API/import responsibility.
CREATE TABLE meal_plan_entries (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  plan_date DATE NOT NULL,
  slot ENUM('breakfast','lunch','dinner','snack') NOT NULL DEFAULT 'dinner',
  position INT NOT NULL DEFAULT 0,
  recipe_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  title VARCHAR(200) NULL,
  servings INT NULL,
  notes VARCHAR(2000) NULL,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  INDEX idx_plan_date(household_id,plan_date,slot,position,id),
  FOREIGN KEY(household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY(recipe_id,household_id) REFERENCES recipes(id,household_id) ON DELETE RESTRICT,
  FOREIGN KEY(created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (recipe_id IS NOT NULL OR title IS NOT NULL),
  CHECK (title IS NULL OR CHAR_LENGTH(TRIM(title)) BETWEEN 1 AND 200),
  CHECK (servings IS NULL OR servings BETWEEN 1 AND 1000),
  CHECK (plan_date BETWEEN '2000-01-01' AND '2100-12-31')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE shopping_lists (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(100) NOT NULL,
  archived_at DATETIME(6) NULL,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  UNIQUE KEY uq_scope(id,household_id),
  INDEX idx_list_activity(household_id,archived_at,updated_at,id),
  FOREIGN KEY(household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY(created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE shopping_list_items (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  list_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(200) NOT NULL,
  name_normalized VARCHAR(200) NOT NULL,
  quantity DECIMAL(12,4) NULL,
  unit VARCHAR(40) NULL,
  unit_code VARCHAR(20) COLLATE utf8mb4_bin NULL,
  category VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'other',
  note VARCHAR(500) NULL,
  checked BOOLEAN NOT NULL DEFAULT FALSE,
  checked_at DATETIME(6) NULL,
  checked_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  position INT NOT NULL DEFAULT 0,
  source_recipe_ids JSON NOT NULL,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  UNIQUE KEY uq_scope(id,household_id),
  INDEX idx_list_items(list_id,household_id,checked,category,position,id),
  INDEX idx_item_household(household_id),
  FOREIGN KEY(list_id,household_id) REFERENCES shopping_lists(id,household_id) ON DELETE CASCADE,
  FOREIGN KEY(unit_code) REFERENCES units(code) ON DELETE RESTRICT,
  FOREIGN KEY(checked_by) REFERENCES profiles(id) ON DELETE SET NULL,
  FOREIGN KEY(created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 200),
  CHECK (CHAR_LENGTH(TRIM(name_normalized)) > 0),
  CHECK (quantity IS NULL OR quantity > 0),
  CHECK (REGEXP_LIKE(category,'^[a-z_]{1,30}$','c')),
  CHECK (checked IN (0,1)),
  CHECK ((checked = 1 AND checked_at IS NOT NULL) OR (checked = 0 AND checked_at IS NULL AND checked_by IS NULL)),
  CHECK (JSON_TYPE(source_recipe_ids) = 'ARRAY')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pantry_locations (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(60) NOT NULL,
  name_key VARCHAR(60) COLLATE utf8mb4_bin GENERATED ALWAYS AS (LOWER(TRIM(name))) STORED,
  kind ENUM('fridge','freezer','cupboard','pantry','spices','other') NOT NULL DEFAULT 'other',
  position INT NOT NULL DEFAULT 0,
  created_at DATETIME(6) NOT NULL,
  UNIQUE KEY uq_scope(id,household_id),
  UNIQUE KEY uq_location_name(household_id,name_key),
  FOREIGN KEY(household_id) REFERENCES households(id) ON DELETE CASCADE,
  CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 60)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pantry_items (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  location_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(200) NOT NULL,
  name_normalized VARCHAR(200) NOT NULL,
  quantity DECIMAL(12,4) NULL,
  unit VARCHAR(40) NULL,
  unit_code VARCHAR(20) COLLATE utf8mb4_bin NULL,
  best_before DATE NULL,
  opened_on DATE NULL,
  notes VARCHAR(1000) NULL,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  INDEX idx_pantry_location(location_id,household_id),
  INDEX idx_expiry(household_id,best_before,id),
  INDEX idx_pantry_name(household_id,name_normalized),
  FOREIGN KEY(location_id,household_id) REFERENCES pantry_locations(id,household_id) ON DELETE CASCADE,
  FOREIGN KEY(unit_code) REFERENCES units(code) ON DELETE RESTRICT,
  FOREIGN KEY(created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 200),
  CHECK (CHAR_LENGTH(TRIM(name_normalized)) > 0),
  CHECK (quantity IS NULL OR quantity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
