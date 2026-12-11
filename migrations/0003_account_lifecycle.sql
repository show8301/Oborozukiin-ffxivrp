-- Preserve existing IDs, hashes and links. Once linked, an account stays with that person.
CREATE TRIGGER immutable_staff_binding
BEFORE UPDATE OF staff_id ON users
WHEN OLD.staff_id IS NOT NULL AND NEW.staff_id IS NOT OLD.staff_id
BEGIN
  SELECT RAISE(ABORT, 'STAFF_BINDING_IMMUTABLE');
END;

-- A fresh credential and forced change must accompany reactivation in the same write.
CREATE TRIGGER require_reset_on_reactivation
BEFORE UPDATE OF is_active ON users
WHEN OLD.is_active = 0 AND NEW.is_active = 1
 AND (NEW.password_hash = OLD.password_hash OR NEW.credential_version <= OLD.credential_version
      OR NEW.must_change_password <> 1)
BEGIN
  SELECT RAISE(ABORT, 'REACTIVATION_REQUIRES_RESET');
END;
