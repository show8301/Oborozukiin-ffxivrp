-- Preserve stable service IDs and all historical transaction snapshots.
ALTER TABLE personal_services ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0 CHECK(sort_order >= 0);
-- Existing profile reads used the staff/deleted/id index. Preserve that order initially.
WITH ranked AS (
 SELECT id, ROW_NUMBER() OVER (PARTITION BY staff_id ORDER BY id) - 1 AS position
 FROM personal_services WHERE deleted_at IS NULL
)
UPDATE personal_services SET sort_order=(SELECT position FROM ranked WHERE ranked.id=personal_services.id)
 WHERE deleted_at IS NULL;
CREATE INDEX personal_services_display_order ON personal_services(staff_id,deleted_at,sort_order,id);
