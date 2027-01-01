-- Additive only. No legacy order is assigned to a guest shift.
CREATE TABLE guest_shifts (
 schedule_id TEXT PRIMARY KEY NOT NULL REFERENCES business_dates(id),
 opened_by TEXT NOT NULL REFERENCES users(id), opened_at INTEGER NOT NULL,
 stopped_by TEXT REFERENCES users(id), stopped_at INTEGER,
 CHECK((stopped_at IS NULL) = (stopped_by IS NULL))
);
CREATE TABLE guest_duties (
 schedule_id TEXT NOT NULL REFERENCES guest_shifts(schedule_id),
 staff_id TEXT NOT NULL REFERENCES staff_profiles(id),
 started_at INTEGER NOT NULL, accepting INTEGER NOT NULL DEFAULT 0 CHECK(accepting IN (0,1)),
 version INTEGER NOT NULL DEFAULT 1,
 PRIMARY KEY(schedule_id,staff_id)
);
CREATE TABLE guest_groups (
 schedule_id TEXT NOT NULL REFERENCES guest_shifts(schedule_id),
 code TEXT NOT NULL CHECK(length(trim(code))>0),
 PRIMARY KEY(schedule_id,code)
);
CREATE TABLE guest_entries (
 id TEXT PRIMARY KEY NOT NULL,
 schedule_id TEXT NOT NULL REFERENCES guest_shifts(schedule_id),
 customer_id TEXT NOT NULL REFERENCES customers(id),
 fee_order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),
 code_hash TEXT, session_hash TEXT UNIQUE, group_code TEXT,
 confirmed INTEGER NOT NULL DEFAULT 0 CHECK(confirmed IN (0,1) AND (confirmed=0 OR (group_code IS NOT NULL AND session_hash IS NOT NULL))),
 generation INTEGER NOT NULL DEFAULT 1,
 UNIQUE(schedule_id,customer_id), UNIQUE(schedule_id,code_hash),
 UNIQUE(schedule_id,id),
 FOREIGN KEY(schedule_id,group_code) REFERENCES guest_groups(schedule_id,code)
);
CREATE TABLE guest_submissions (
 id TEXT PRIMARY KEY NOT NULL,
 schedule_id TEXT NOT NULL,
 operator_id TEXT NOT NULL, consumer_id TEXT NOT NULL,
 payload TEXT NOT NULL, submitted_at INTEGER NOT NULL,
 FOREIGN KEY(schedule_id,operator_id) REFERENCES guest_entries(schedule_id,id),
 FOREIGN KEY(schedule_id,consumer_id) REFERENCES guest_entries(schedule_id,id)
);
CREATE TABLE guest_orders (
 id TEXT PRIMARY KEY NOT NULL,
 submission_id TEXT NOT NULL REFERENCES guest_submissions(id),
 provider_id TEXT REFERENCES staff_profiles(id),
 lines TEXT NOT NULL CHECK(json_valid(lines) AND json_array_length(lines)>0),
 total INTEGER NOT NULL CHECK(typeof(total)='integer' AND total BETWEEN 0 AND 9007199254740991),
 state TEXT NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','ACCEPTED','REJECTED','WITHDRAWN','PAID','VOIDED','CANCELLED')),
 version INTEGER NOT NULL DEFAULT 1,
 pending_reason TEXT CHECK(pending_reason IS NULL OR (state='ACCEPTED' AND length(trim(pending_reason))>0)),
 accepted_by TEXT REFERENCES users(id), collected_by TEXT REFERENCES users(id),
 receipt_id TEXT UNIQUE REFERENCES orders(id),
 CHECK((state IN ('PAID','VOIDED')) = (receipt_id IS NOT NULL))
);
CREATE UNIQUE INDEX guest_one_provider ON guest_orders(submission_id,coalesce(provider_id,''));
CREATE UNIQUE INDEX guest_busy ON guest_orders(provider_id)
 WHERE provider_id IS NOT NULL AND state IN ('PENDING','ACCEPTED');
CREATE INDEX guest_outstanding ON guest_orders(state,submission_id);
CREATE INDEX guest_scene ON guest_submissions(schedule_id,submitted_at);
CREATE TABLE guest_events (
 id TEXT PRIMARY KEY NOT NULL, schedule_id TEXT NOT NULL REFERENCES guest_shifts(schedule_id),
 order_id TEXT REFERENCES guest_orders(id), entry_id TEXT REFERENCES guest_entries(id),
 actor_id TEXT REFERENCES users(id), action TEXT NOT NULL, reason TEXT,
 occurred_at INTEGER NOT NULL, CHECK(actor_id IS NOT NULL OR entry_id IS NOT NULL)
);
CREATE INDEX guest_history ON guest_events(order_id,occurred_at);
CREATE INDEX guest_members ON guest_entries(schedule_id,group_code);
CREATE TRIGGER guest_unsettled BEFORE INSERT ON payroll_settlements
WHEN EXISTS(SELECT 1 FROM guest_shifts WHERE schedule_id=NEW.schedule_id AND stopped_at IS NULL)
 OR EXISTS(SELECT 1 FROM guest_submissions s JOIN guest_orders o ON o.submission_id=s.id
 WHERE s.schedule_id=NEW.schedule_id AND o.state IN ('PENDING','ACCEPTED'))
BEGIN SELECT RAISE(ABORT,'media_conflict'); END;
CREATE TRIGGER guest_keep_shift BEFORE UPDATE OF status ON business_dates
WHEN NEW.status<>'CONFIRMED' AND EXISTS(SELECT 1 FROM guest_shifts WHERE schedule_id=NEW.id)
BEGIN SELECT RAISE(ABORT,'CALENDAR_CONFLICT'); END;
CREATE TRIGGER guest_void AFTER UPDATE OF status ON orders
WHEN NEW.status='VOIDED' AND OLD.status='COMPLETED'
BEGIN
 UPDATE guest_orders SET state='VOIDED',version=version+1 WHERE receipt_id=NEW.id AND state='PAID';
END;

CREATE INDEX guest_live ON guest_orders(submission_id) WHERE state IN ('PENDING','ACCEPTED');
CREATE INDEX guest_actor ON guest_submissions(operator_id,submitted_at);
CREATE INDEX guest_consumer ON guest_submissions(consumer_id,submitted_at);
CREATE TRIGGER guest_shift_revision AFTER INSERT ON guest_shifts
BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER guest_stop_revision AFTER UPDATE OF stopped_at ON guest_shifts
BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER guest_ticket_revision AFTER INSERT ON guest_orders
BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER guest_transition_revision AFTER UPDATE OF state ON guest_orders
WHEN OLD.state<>NEW.state
BEGIN UPDATE payroll_state SET revision=revision+1 WHERE id=1; END;
