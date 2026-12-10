CREATE TABLE staff_profiles (
  id TEXT PRIMARY KEY NOT NULL,
  character_name TEXT NOT NULL,
  nickname TEXT NOT NULL,
  position TEXT NOT NULL CHECK(position IN ('MANAGER','SERVER','APPOINTMENT','PART_TIME')),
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
CREATE INDEX staff_public ON staff_profiles(is_public, employment_status, position, sort_order, id);

CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL,
  username_key TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  staff_id TEXT UNIQUE REFERENCES staff_profiles(id) ON DELETE RESTRICT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  must_change_password INTEGER NOT NULL DEFAULT 1 CHECK(must_change_password IN (0,1)),
  credential_version INTEGER NOT NULL DEFAULT 1 CHECK(credential_version >= 1),
  emergency_disabled_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE roles (code TEXT PRIMARY KEY NOT NULL);
INSERT INTO roles(code) VALUES ('STAFF'), ('POS_OPERATOR'), ('ADMIN');

CREATE TABLE user_roles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  PRIMARY KEY(user_id, role_code)
);
CREATE INDEX user_roles_by_role ON user_roles(role_code, user_id);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  credential_version INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK(expires_at = created_at + 86400000),
  revoked_at INTEGER
);
CREATE INDEX sessions_by_user ON sessions(user_id, revoked_at);
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY NOT NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  request_id TEXT,
  occurred_at INTEGER NOT NULL
);
CREATE TABLE auth_bootstrap (id INTEGER PRIMARY KEY CHECK(id = 1));

-- A failing assertion aborts a D1 batch, including its dependent writes.
CREATE TABLE mutation_guard (authorized INTEGER CHECK(authorized = 1));

CREATE TABLE login_attempts (
  id TEXT PRIMARY KEY NOT NULL,
  account_key TEXT NOT NULL,
  ip_key TEXT NOT NULL,
  attempted_at INTEGER NOT NULL,
  pending_until INTEGER NOT NULL,
  failed_at INTEGER
);
CREATE INDEX login_attempts_ip ON login_attempts(ip_key, attempted_at);
CREATE INDEX login_attempts_account ON login_attempts(account_key, failed_at, pending_until);
CREATE INDEX login_attempts_cleanup ON login_attempts(attempted_at);

CREATE TABLE login_blocks (
  kind TEXT NOT NULL CHECK(kind IN ('account','ip')),
  limiter_key TEXT NOT NULL,
  blocked_until INTEGER NOT NULL,
  PRIMARY KEY(kind, limiter_key)
);
CREATE INDEX login_blocks_expiry ON login_blocks(blocked_until);

CREATE TRIGGER prevent_last_admin_role_removal
BEFORE DELETE ON user_roles
WHEN OLD.role_code = 'ADMIN'
  AND EXISTS (SELECT 1 FROM users WHERE id = OLD.user_id AND is_active = 1)
  AND NOT EXISTS (
    SELECT 1 FROM user_roles r JOIN users u ON u.id = r.user_id
    WHERE r.role_code = 'ADMIN' AND u.is_active = 1 AND u.id <> OLD.user_id
  )
BEGIN
  SELECT RAISE(ABORT, 'LAST_ADMIN');
END;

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

CREATE TRIGGER revoke_user_sessions
AFTER UPDATE OF credential_version, is_active ON users
WHEN NEW.credential_version <> OLD.credential_version OR NEW.is_active = 0
BEGIN
  UPDATE sessions SET revoked_at = NEW.updated_at WHERE user_id = NEW.id AND revoked_at IS NULL;
END;

CREATE TRIGGER depart_staff
AFTER UPDATE OF employment_status ON staff_profiles
WHEN OLD.employment_status = 'ACTIVE' AND NEW.employment_status = 'DEPARTED'
BEGIN
  UPDATE users SET is_active = 0, credential_version = credential_version + 1, updated_at = NEW.updated_at WHERE staff_id = NEW.id AND is_active = 1;
END;
