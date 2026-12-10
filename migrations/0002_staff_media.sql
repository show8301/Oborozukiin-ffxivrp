CREATE TABLE media_objects (
  id TEXT PRIMARY KEY NOT NULL,
  staff_id TEXT NOT NULL REFERENCES staff_profiles(id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL UNIQUE,
  upload_key TEXT,
  source_hash TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('PENDING','READY','RETIRED','PURGED')),
  byte_size INTEGER NOT NULL CHECK(byte_size BETWEEN 1 AND 2000000),
  width INTEGER NOT NULL CHECK(width BETWEEN 1 AND 2048),
  height INTEGER NOT NULL CHECK(height BETWEEN 1 AND 2048),
  created_at INTEGER NOT NULL,
  cleanup_at INTEGER,
  UNIQUE(id, staff_id),
  UNIQUE(staff_id, upload_key),
  CHECK((state = 'READY' AND cleanup_at IS NULL) OR (state <> 'READY' AND cleanup_at IS NOT NULL))
);
CREATE INDEX media_cleanup ON media_objects(state, cleanup_at, id);

CREATE TABLE staff_image_slots (
  staff_id TEXT NOT NULL REFERENCES staff_profiles(id) ON DELETE RESTRICT,
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 5),
  media_id TEXT NOT NULL UNIQUE,
  PRIMARY KEY(staff_id, slot),
  FOREIGN KEY(media_id, staff_id) REFERENCES media_objects(id, staff_id) ON DELETE RESTRICT
);

CREATE TRIGGER valid_staff_image_slot
BEFORE INSERT ON staff_image_slots
WHEN NOT EXISTS (
  SELECT 1 FROM media_objects m WHERE m.id = NEW.media_id AND m.staff_id = NEW.staff_id
    AND m.state = 'READY' AND (NEW.slot > 0 OR max(m.width, m.height) <= 1600)
)
BEGIN
  SELECT RAISE(ABORT, 'INVALID_MEDIA');
END;

CREATE TABLE media_conflict_guard (valid INTEGER CONSTRAINT media_conflict CHECK(valid = 1));
