-- Additive, nullable account preference. Disposable fixture first. No automatic production apply.
ALTER TABLE profiles ADD COLUMN kitchen_shortcuts JSON NULL, ADD CONSTRAINT chk_profiles_kitchen_shortcuts CHECK (kitchen_shortcuts IS NULL OR (JSON_TYPE(kitchen_shortcuts) = 'ARRAY' AND JSON_LENGTH(kitchen_shortcuts) <= 6));
