-- Rebuild the parent in one D1 migration transaction; keep IDs and all dependent rows.
PRAGMA defer_foreign_keys = ON;
DROP TRIGGER prevent_last_admin_normal_deactivation;
CREATE TABLE staff_profiles_next (
  id TEXT PRIMARY KEY NOT NULL,
  character_name TEXT NOT NULL,
  nickname TEXT NOT NULL,
  position TEXT NOT NULL CHECK(position IN ('MANAGER','FRONT_DESK','SERVER','APPOINTMENT','PART_TIME')),
  introduction TEXT NOT NULL DEFAULT '',
  keywords_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(keywords_json)),
  services_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(services_json)),
  rp_levels_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(rp_levels_json)),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK(sort_order >= 0),
  is_public INTEGER NOT NULL DEFAULT 0 CHECK(is_public IN (0,1)),
  employment_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(employment_status IN ('ACTIVE','DEPARTED')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
INSERT INTO staff_profiles_next SELECT * FROM staff_profiles;
DROP TABLE staff_profiles;
ALTER TABLE staff_profiles_next RENAME TO staff_profiles;
CREATE INDEX staff_public ON staff_profiles(is_public, employment_status, position, sort_order, id);
CREATE TRIGGER prevent_last_admin_normal_deactivation
BEFORE UPDATE OF is_active ON users
WHEN OLD.is_active = 1 AND NEW.is_active = 0
  AND NEW.emergency_disabled_at IS OLD.emergency_disabled_at
  AND NOT EXISTS (
    SELECT 1 FROM staff_profiles WHERE id = NEW.staff_id AND employment_status = 'DEPARTED'
  )
  AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = OLD.id AND role_code = 'ADMIN')
  AND NOT EXISTS (
    SELECT 1 FROM user_roles r JOIN users u ON u.id = r.user_id
    WHERE r.role_code = 'ADMIN' AND u.is_active = 1 AND u.id <> OLD.id
  )
BEGIN
  SELECT RAISE(ABORT, 'LAST_ADMIN');
END;

CREATE TRIGGER depart_staff
AFTER UPDATE OF employment_status ON staff_profiles
WHEN OLD.employment_status = 'ACTIVE' AND NEW.employment_status = 'DEPARTED'
BEGIN
  UPDATE users SET is_active = 0, credential_version = credential_version + 1, updated_at = NEW.updated_at WHERE staff_id = NEW.id AND is_active = 1;
END;
PRAGMA defer_foreign_keys = OFF;
