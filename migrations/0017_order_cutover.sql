-- Installing the compatibility release does not change the active ordering system.
CREATE TABLE order_cutover(
 id INTEGER PRIMARY KEY CHECK(id=1),
 mode TEXT NOT NULL CHECK(mode IN ('LEGACY','DRAIN','LIVE','RECOVERY')),
 revision INTEGER NOT NULL DEFAULT 1
);
INSERT INTO order_cutover(id,mode) VALUES(1,'LEGACY');

CREATE TRIGGER order_cutover_transition BEFORE UPDATE ON order_cutover
WHEN NEW.revision<>OLD.revision+1 OR NOT (
 (OLD.mode='LEGACY' AND NEW.mode='DRAIN') OR
 (OLD.mode='DRAIN' AND NEW.mode='LIVE' AND NOT EXISTS(SELECT 1 FROM orders WHERE status='OPEN')) OR
 (OLD.mode='DRAIN' AND NEW.mode='LEGACY') OR
 (OLD.mode='LIVE' AND NEW.mode='RECOVERY') OR
 (OLD.mode='RECOVERY' AND NEW.mode='LIVE')
)
BEGIN SELECT RAISE(ABORT,'media_conflict_cutover'); END;

-- A previously authorized browser or an older Worker must not race the count.
CREATE TRIGGER legacy_open_lock BEFORE INSERT ON orders
WHEN NEW.status='OPEN' AND (SELECT mode FROM order_cutover WHERE id=1)<>'LEGACY'
BEGIN SELECT RAISE(ABORT,'media_conflict_cutover'); END;
CREATE TRIGGER legacy_reopen_lock BEFORE UPDATE OF status ON orders
WHEN NEW.status='OPEN' AND OLD.status<>'OPEN' AND (SELECT mode FROM order_cutover WHERE id=1)<>'LEGACY'
BEGIN SELECT RAISE(ABORT,'media_conflict_cutover'); END;
CREATE TRIGGER admission_lock BEFORE INSERT ON guest_entries
WHEN (SELECT mode FROM order_cutover WHERE id=1)<>'LIVE'
BEGIN SELECT RAISE(ABORT,'media_conflict_cutover'); END;
CREATE TRIGGER submission_lock BEFORE INSERT ON guest_submissions
WHEN (SELECT mode FROM order_cutover WHERE id=1)<>'LIVE'
BEGIN SELECT RAISE(ABORT,'media_conflict_cutover'); END;
