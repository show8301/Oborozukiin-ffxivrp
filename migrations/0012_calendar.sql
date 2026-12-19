-- Only new calendar-managed days are unique. Never merge historical multi-session days.
ALTER TABLE business_dates ADD COLUMN calendar_date TEXT;
CREATE UNIQUE INDEX business_dates_calendar_day ON business_dates(calendar_date) WHERE calendar_date IS NOT NULL;
CREATE INDEX business_dates_day ON business_dates(business_date,id);
CREATE TABLE calendar_policy(id INTEGER PRIMARY KEY CHECK(id=1),effective_date TEXT NOT NULL);
INSERT INTO calendar_policy VALUES(1,date('now','+8 hours'));
CREATE TRIGGER calendar_no_existing_day BEFORE INSERT ON business_dates
WHEN NEW.calendar_date IS NOT NULL AND EXISTS(SELECT 1 FROM business_dates WHERE business_date=NEW.calendar_date)
BEGIN SELECT RAISE(ABORT,'CALENDAR_CONFLICT'); END;
CREATE TRIGGER calendar_reserve_day BEFORE INSERT ON business_dates
WHEN NEW.calendar_date IS NULL AND EXISTS(SELECT 1 FROM business_dates WHERE calendar_date=NEW.business_date)
BEGIN SELECT RAISE(ABORT,'CALENDAR_CONFLICT'); END;
CREATE TRIGGER calendar_close_protected BEFORE UPDATE OF status ON business_dates
WHEN NEW.status='CANCELLED' AND OLD.status<>'CANCELLED' AND (
 EXISTS(SELECT 1 FROM business_dates b JOIN orders o ON o.schedule_id=b.id WHERE b.business_date=OLD.business_date)
 OR EXISTS(SELECT 1 FROM business_dates b JOIN payroll_attendance a ON a.schedule_id=b.id WHERE b.business_date=OLD.business_date)
 OR EXISTS(SELECT 1 FROM payroll_settlements WHERE business_date=OLD.business_date)
 OR EXISTS(SELECT 1 FROM business_dates b JOIN payroll_events e ON e.schedule_id=b.id WHERE b.business_date=OLD.business_date))
BEGIN SELECT RAISE(ABORT,'CALENDAR_CONFLICT'); END;
CREATE TRIGGER calendar_reopen_overlap BEFORE UPDATE OF status ON business_dates
WHEN OLD.status='CANCELLED' AND NEW.status<>'CANCELLED' AND EXISTS(
 SELECT 1 FROM business_dates b WHERE b.id<>NEW.id AND b.status<>'CANCELLED' AND b.starts_at<NEW.ends_at AND b.ends_at>NEW.starts_at)
BEGIN SELECT RAISE(ABORT,'CALENDAR_CONFLICT'); END;
-- Compatibility endpoints may still insert old-style rows, but cannot create new multi-session days.
CREATE TRIGGER calendar_daily_limit BEFORE INSERT ON business_dates
WHEN NEW.business_date >= (SELECT effective_date FROM calendar_policy WHERE id=1)
 AND EXISTS(SELECT 1 FROM business_dates WHERE business_date=NEW.business_date)
BEGIN SELECT RAISE(ABORT,'CALENDAR_CONFLICT'); END;
