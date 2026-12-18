-- Presentation only: preserve every existing image slot and item eligibility.
ALTER TABLE menu_items ADD COLUMN show_image INTEGER NOT NULL DEFAULT 1 CHECK(show_image IN(0,1));
-- Separate board keys; each environment has its own DB. Reuse ranking_state CAS.
CREATE TABLE staff_ranking_cache (
 month TEXT PRIMARY KEY,result_json TEXT NOT NULL,expires_at INTEGER NOT NULL,revision INTEGER NOT NULL
);
CREATE TRIGGER staff_ranking_visibility AFTER UPDATE OF nickname,is_public,employment_status ON staff_profiles
WHEN OLD.nickname<>NEW.nickname OR OLD.is_public<>NEW.is_public OR OLD.employment_status<>NEW.employment_status
BEGIN UPDATE ranking_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER staff_ranking_avatar_insert AFTER INSERT ON staff_image_slots WHEN NEW.slot=0
BEGIN UPDATE ranking_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER staff_ranking_avatar_delete AFTER DELETE ON staff_image_slots WHEN OLD.slot=0
BEGIN UPDATE ranking_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER staff_ranking_avatar_update AFTER UPDATE ON staff_image_slots WHEN OLD.slot=0 OR NEW.slot=0
BEGIN UPDATE ranking_state SET revision=revision+1 WHERE id=1; END;
