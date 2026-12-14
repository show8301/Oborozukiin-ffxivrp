CREATE TABLE business_dates (
 id TEXT PRIMARY KEY NOT NULL,
 business_date TEXT NOT NULL,
 starts_at INTEGER NOT NULL,
 ends_at INTEGER NOT NULL CHECK(ends_at > starts_at),
 response_deadline INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','CONFIRMED','CANCELLED')),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
 created_by TEXT NOT NULL REFERENCES users(id),
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX business_dates_time ON business_dates(starts_at,id);
CREATE INDEX business_dates_public ON business_dates(status,starts_at,id);
-- Adjacent half-open intervals are valid. Cancelled rows do not reserve time.
CREATE TRIGGER business_dates_no_overlap BEFORE INSERT ON business_dates
WHEN EXISTS(SELECT 1 FROM business_dates b WHERE b.status <> 'CANCELLED' AND b.starts_at < NEW.ends_at AND b.ends_at > NEW.starts_at)
BEGIN SELECT RAISE(ABORT,'SCHEDULE_OVERLAP'); END;
CREATE TABLE staff_availabilities (
 business_date_id TEXT NOT NULL REFERENCES business_dates(id),
 staff_id TEXT NOT NULL REFERENCES staff_profiles(id),
 availability TEXT NOT NULL CHECK(availability IN ('YES','MAYBE','NO')),
 note TEXT NOT NULL CHECK(length(note) <= 2000),
 updated_by TEXT NOT NULL REFERENCES users(id), updated_at INTEGER NOT NULL,
 PRIMARY KEY(business_date_id,staff_id)
);
CREATE TABLE schedule_operations (
 id TEXT PRIMARY KEY NOT NULL, actor_id TEXT NOT NULL REFERENCES users(id),
 payload TEXT NOT NULL CHECK(json_valid(payload)), created_at INTEGER NOT NULL
);
CREATE TABLE schedule_events (
 id TEXT PRIMARY KEY NOT NULL, business_date_id TEXT NOT NULL REFERENCES business_dates(id),
 actor_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL,
 detail_json TEXT NOT NULL CHECK(json_valid(detail_json)), occurred_at INTEGER NOT NULL
);
CREATE INDEX schedule_events_date ON schedule_events(business_date_id,occurred_at,id);
