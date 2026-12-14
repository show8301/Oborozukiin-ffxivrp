export const POSITIONS = ["MANAGER", "FRONT_DESK", "SERVER", "APPOINTMENT", "PART_TIME"] as const;
export const RP_LEVELS = ["LIGHT", "MEDIUM", "HEAVY"] as const;
export type Position = typeof POSITIONS[number];
export type RpLevel = typeof RP_LEVELS[number];

export type StaffRow = {
  id: string; character_name: string; nickname: string; position: Position; introduction: string;
  keywords_json: string; services_json: string; rp_levels_json: string;
  sort_order: number; is_public: number; employment_status: "ACTIVE" | "DEPARTED";
  avatar_id: string | null; photo_ids: string;
};

const staffColumns = `p.id, p.character_name, p.nickname, p.position, p.introduction,
  p.keywords_json, p.services_json, p.rp_levels_json, p.sort_order, p.is_public, p.employment_status,
  (SELECT media_id FROM staff_image_slots WHERE staff_id = p.id AND slot = 0) AS avatar_id,
  (SELECT json_group_array(media_id) FROM
     (SELECT media_id FROM staff_image_slots WHERE staff_id = p.id AND slot > 0 ORDER BY slot)) AS photo_ids`;
const published = "p.is_public = 1 AND p.employment_status = 'ACTIVE'";

export async function readStaff(db: D1Database, id: string, onlyPublic = false) {
  return db.prepare(`SELECT ${staffColumns} FROM staff_profiles p WHERE p.id = ?
    AND (? = 0 OR (${published}))`).bind(id, Number(onlyPublic)).first<StaffRow>();
}

export async function listStaff(db: D1Database, onlyPublic: boolean) {
  const { results } = await db.prepare(`SELECT ${staffColumns} FROM staff_profiles p
    WHERE ? = 0 OR (${published}) ORDER BY p.sort_order, p.id`).bind(Number(onlyPublic)).all<StaffRow>();
  return results;
}

export type OwnProfile = { introduction?: string; keywords?: string[]; services?: string[]; rpLevels?: RpLevel[] };
export type StaffChanges = OwnProfile & {
  characterName?: string; nickname?: string; position?: Position; sortOrder?: number;
  isPublic?: number; employmentStatus?: "ACTIVE" | "DEPARTED";
};

export function updateStaffStatement(db: D1Database, id: string, change: StaffChanges, now: number) {
  return db.prepare(`UPDATE staff_profiles SET
    character_name = COALESCE(?, character_name),
    nickname = COALESCE(?, nickname),
    position = COALESCE(?, position),
    introduction = COALESCE(?, introduction),
    keywords_json = COALESCE(?, keywords_json),
    services_json = COALESCE(?, services_json),
    rp_levels_json = COALESCE(?, rp_levels_json),
    sort_order = COALESCE(?, sort_order),
    is_public = COALESCE(?, is_public),
    employment_status = COALESCE(?, employment_status),
    updated_at = ?
    WHERE id = ?`)
    .bind(change.characterName ?? null, change.nickname ?? null, change.position ?? null, change.introduction ?? null,
      change.keywords && JSON.stringify(change.keywords) || null, change.services && JSON.stringify(change.services) || null,
      change.rpLevels && JSON.stringify(change.rpLevels) || null, change.sortOrder ?? null, change.isPublic ?? null,
      change.employmentStatus ?? null, now, id);
}
