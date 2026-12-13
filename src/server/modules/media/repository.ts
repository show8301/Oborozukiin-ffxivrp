export const RETENTION_MS = 7 * 86_400_000;

export function currentAvatar(db: D1Database, staffId: string) {
  return db.prepare("SELECT media_id FROM staff_image_slots WHERE staff_id = ? AND slot = 0")
    .bind(staffId).first<string>("media_id");
}

export function staffMedia(db: D1Database, id: string) {
  return db.prepare(`SELECT m.staff_id, m.menu_item_id, m.object_key,
    COALESCE(p.is_public,i.is_public) AS is_public, p.employment_status
    FROM media_objects m
    LEFT JOIN staff_image_slots s ON s.media_id=m.id
    LEFT JOIN staff_profiles p ON p.id=s.staff_id
    LEFT JOIN menu_image_slots ms ON ms.media_id=m.id
    LEFT JOIN menu_items i ON i.id=ms.menu_item_id
    WHERE m.id=? AND m.state='READY' AND (s.media_id IS NOT NULL OR ms.media_id IS NOT NULL)`)
    .bind(id).first<{ staff_id: string | null; menu_item_id: string | null; object_key: string; is_public: number; employment_status: string | null }>();
}

export function retireMedia(db: D1Database, id: string, now: number) {
  return db.prepare(`UPDATE media_objects SET state = 'RETIRED', cleanup_at = ? WHERE id = ?
    AND NOT EXISTS (SELECT 1 FROM staff_image_slots WHERE media_id = ?)
    AND NOT EXISTS (SELECT 1 FROM menu_image_slots WHERE media_id = ?)`)
    .bind(now + RETENTION_MS, id, id, id);
}

export function requireSameAvatar(db: D1Database, staffId: string, expected: string | null) {
  return db.prepare(`INSERT INTO media_conflict_guard SELECT
    (SELECT media_id FROM staff_image_slots WHERE staff_id = ? AND slot = 0) IS ?`).bind(staffId, expected);
}

export function attachMedia(db: D1Database, staffId: string, id: string, avatar: boolean) {
  if (avatar) return db.prepare("INSERT INTO staff_image_slots (staff_id, slot, media_id) VALUES (?, 0, ?)")
    .bind(staffId, id);

  return db.prepare(`INSERT INTO staff_image_slots (staff_id, slot, media_id)
    VALUES (?, (WITH slots(slot) AS (VALUES (1),(2),(3),(4),(5))
      SELECT min(slot) FROM slots WHERE slot NOT IN
        (SELECT slot FROM staff_image_slots WHERE staff_id = ?)), ?)`).bind(staffId, staffId, id);
}
