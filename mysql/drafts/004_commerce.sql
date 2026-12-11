-- F1.08 commerce draft. Depends on 003_kitchen.sql. MySQL 8.4.
-- Preserve original IDs and JSON payloads; all writes through future API.
CREATE TABLE vk_shopping_prices (
  item_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  item_signature VARCHAR(500) NOT NULL,
  store VARCHAR(200) NOT NULL DEFAULT '',
  total_ore BIGINT NULL,
  updated_at DATETIME(6) NOT NULL,
  INDEX idx_price_household(household_id),
  FOREIGN KEY(item_id,household_id) REFERENCES shopping_list_items(id,household_id) ON DELETE CASCADE,
  CHECK (total_ore IS NULL OR total_ore BETWEEN 0 AND 100000000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vk_commerce_documents (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  household_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  kind ENUM('receipt','flyer') NOT NULL,
  payload JSON NOT NULL,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(6) NOT NULL,
  INDEX idx_commerce_household(household_id,kind,created_at,id),
  FOREIGN KEY(household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY(created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (JSON_TYPE(payload) = 'OBJECT'),
  CHECK (OCTET_LENGTH(CAST(payload AS CHAR CHARACTER SET utf8mb4)) <= 200000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Service-only: no household data or user uploads in shared provider cache.
CREATE TABLE vk_offer_cache (
  id VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  week DATE NOT NULL,
  fetched_at DATETIME(6) NOT NULL,
  payload JSON NULL,
  CHECK (id = 'prej')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
