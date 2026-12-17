-- Preserve all staff IDs, legacy position codes, relationships and triggers. No role grants.
-- Rebuild the parent in one D1 migration transaction; keep IDs and all dependent rows.
PRAGMA defer_foreign_keys = ON;
DROP TRIGGER prevent_last_admin_normal_deactivation;
CREATE TABLE staff_profiles_next (
  id TEXT PRIMARY KEY NOT NULL,
  character_name TEXT NOT NULL,
  nickname TEXT NOT NULL,
  position TEXT NOT NULL CHECK(position IN ('OWNER','DEPUTY','MANAGER','FRONT_DESK','SERVER','APPOINTMENT','PART_TIME')),
  introduction TEXT NOT NULL DEFAULT '',
  keywords_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(keywords_json)),
  services_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(services_json)),
  rp_levels_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(rp_levels_json)),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK(sort_order >= 0),
  is_public INTEGER NOT NULL DEFAULT 0 CHECK(is_public IN (0,1)),
  employment_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(employment_status IN ('ACTIVE','DEPARTED')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 9007199254740991),
  offerings_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(offerings_json))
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

ALTER TABLE orders ADD COLUMN minimum_charge INTEGER NOT NULL DEFAULT 0 CHECK(typeof(minimum_charge)='integer' AND minimum_charge BETWEEN 0 AND 9007199254740991);
CREATE TABLE payroll_state(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL);
INSERT INTO payroll_state VALUES(1,1);
CREATE TABLE payroll_attendance(schedule_id TEXT PRIMARY KEY REFERENCES business_dates(id),staff_json TEXT NOT NULL CHECK(json_valid(staff_json)),confirmed_by TEXT NOT NULL REFERENCES users(id),confirmed_at INTEGER NOT NULL);
CREATE TABLE payroll_operations(id TEXT PRIMARY KEY,actor_id TEXT NOT NULL REFERENCES users(id),payload TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE payroll_settlements(id TEXT PRIMARY KEY,schedule_id TEXT NOT NULL UNIQUE REFERENCES business_dates(id),business_date TEXT NOT NULL,starts_at INTEGER NOT NULL,snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),created_by TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL);
CREATE TABLE payroll_entries(settlement_id TEXT NOT NULL REFERENCES payroll_settlements(id),staff_id TEXT NOT NULL REFERENCES staff_profiles(id),nickname TEXT NOT NULL,gross INTEGER NOT NULL CHECK(gross>=0),deduction INTEGER NOT NULL CHECK(deduction BETWEEN 0 AND gross),net INTEGER NOT NULL CHECK(net=gross-deduction),snapshot_json TEXT NOT NULL,PRIMARY KEY(settlement_id,staff_id));
CREATE INDEX payroll_entries_staff ON payroll_entries(staff_id,settlement_id);
CREATE INDEX payroll_settlements_day ON payroll_settlements(business_date,id);
CREATE TABLE payroll_payments(settlement_id TEXT NOT NULL,staff_id TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>=0),paid_by TEXT NOT NULL REFERENCES users(id),paid_at INTEGER NOT NULL,PRIMARY KEY(settlement_id,staff_id),FOREIGN KEY(settlement_id,staff_id) REFERENCES payroll_entries(settlement_id,staff_id));
CREATE TABLE payroll_debts(id TEXT PRIMARY KEY,settlement_id TEXT NOT NULL REFERENCES payroll_settlements(id),staff_id TEXT NOT NULL REFERENCES staff_profiles(id),order_id TEXT NOT NULL REFERENCES orders(id),amount INTEGER NOT NULL CHECK(amount>=0),calculation_json TEXT NOT NULL,created_at INTEGER NOT NULL,UNIQUE(order_id,staff_id));
CREATE INDEX payroll_debts_staff ON payroll_debts(staff_id,created_at,id);
CREATE TABLE payroll_offsets(debt_id TEXT NOT NULL REFERENCES payroll_debts(id),settlement_id TEXT NOT NULL,staff_id TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),PRIMARY KEY(debt_id,settlement_id),FOREIGN KEY(settlement_id,staff_id) REFERENCES payroll_entries(settlement_id,staff_id));
CREATE TABLE payroll_events(id TEXT PRIMARY KEY,schedule_id TEXT NOT NULL REFERENCES business_dates(id),actor_id TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL,detail_json TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE INDEX payroll_events_schedule ON payroll_events(schedule_id,created_at,id);
-- All payroll inputs and ledger changes participate in one compare-and-swap epoch.
CREATE TRIGGER payroll_revision_orders_insert AFTER INSERT ON orders BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_revision_orders_update AFTER UPDATE ON orders BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_revision_staff_profiles_insert AFTER INSERT ON staff_profiles BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_revision_staff_profiles_update AFTER UPDATE ON staff_profiles BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_revision_staff_profiles_delete AFTER DELETE ON staff_profiles BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_revision_payroll_attendance_insert AFTER INSERT ON payroll_attendance BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_revision_payroll_attendance_update AFTER UPDATE ON payroll_attendance BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_revision_business_dates_update AFTER UPDATE ON business_dates BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_revision_payroll_settlements_insert AFTER INSERT ON payroll_settlements BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_revision_payroll_payments_insert AFTER INSERT ON payroll_payments BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_revision_payroll_debts_insert AFTER INSERT ON payroll_debts BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_revision_payroll_offsets_insert AFTER INSERT ON payroll_offsets BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER payroll_closed_order_create BEFORE INSERT ON orders WHEN EXISTS(SELECT 1 FROM payroll_settlements WHERE schedule_id=NEW.schedule_id) BEGIN SELECT RAISE(ABORT,'media_conflict'); END;
CREATE TRIGGER payroll_closed_order_edit BEFORE UPDATE ON orders WHEN OLD.status='OPEN' AND EXISTS(SELECT 1 FROM payroll_settlements WHERE schedule_id=OLD.schedule_id) BEGIN SELECT RAISE(ABORT,'media_conflict'); END;
