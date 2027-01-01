-- Retain consumed and revoked fingerprints. A stale code must never open a different identity.
CREATE TABLE guest_issued_codes(
 digest TEXT PRIMARY KEY NOT NULL,
 entry_id TEXT NOT NULL REFERENCES guest_entries(id),
 generation INTEGER NOT NULL,
 UNIQUE(entry_id,generation)
);
INSERT INTO guest_issued_codes SELECT code_hash,id,generation FROM guest_entries WHERE code_hash IS NOT NULL;
CREATE TRIGGER guest_issue AFTER INSERT ON guest_entries WHEN NEW.code_hash IS NOT NULL
BEGIN INSERT INTO guest_issued_codes VALUES(NEW.code_hash,NEW.id,NEW.generation); END;
CREATE TRIGGER guest_replace AFTER UPDATE OF code_hash ON guest_entries WHEN NEW.code_hash IS NOT NULL
BEGIN INSERT INTO guest_issued_codes VALUES(NEW.code_hash,NEW.id,NEW.generation); END;
CREATE INDEX guest_live_code ON guest_entries(code_hash) WHERE code_hash IS NOT NULL;
CREATE TABLE guest_attempts(
 bucket TEXT PRIMARY KEY NOT NULL, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL
);
CREATE INDEX guest_attempt_expiry ON guest_attempts(expires_at);
