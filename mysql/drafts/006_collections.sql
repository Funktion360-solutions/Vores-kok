-- F2.04 private collections of household recipes, not public AkselsMad editions.
CREATE TABLE recipe_collections (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE recipe_collection_items (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
