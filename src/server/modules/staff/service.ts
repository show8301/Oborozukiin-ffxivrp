import { audit, guardedWrite } from "../../db/writes";
import { ApiError } from "../../http/api";
import type { Actor } from "../../http/api";
import { listStaff, readStaff, updateStaffStatement } from "./repository";
import type { Position, StaffChanges, StaffRow } from "./repository";

export function publicProfile(row: StaffRow) {
  return {
    id: row.id, characterName: row.character_name, nickname: row.nickname, position: row.position,
    introduction: row.introduction,
    keywords: JSON.parse(row.keywords_json) as string[],
    services: JSON.parse(row.services_json) as string[],
    rpLevels: JSON.parse(row.rp_levels_json) as string[],
    avatarId: row.avatar_id, photoIds: JSON.parse(row.photo_ids) as string[],
  };
}

export function managedProfile(row: StaffRow) {
  return {
    ...publicProfile(row), sortOrder: row.sort_order, isPublic: !!row.is_public,
    employmentStatus: row.employment_status,
  };
}

export async function publicStaffByPosition(db: D1Database) {
  const rows = await listStaff(db, true);
  const groups: Partial<Record<Position, ReturnType<typeof publicProfile>[]>> = {};
  for (const row of rows) {
    (groups[row.position] ??= []).push(publicProfile(row));
  }
  return groups;
}

export async function getStaff(db: D1Database, id: string, onlyPublic = false) {
  const row = await readStaff(db, id, onlyPublic);
  if (!row) throw new ApiError("NOT_FOUND");
  return row;
}

export async function createStaff(db: D1Database, actor: Actor, input: {
  characterName: string; nickname: string; position: Position;
}, requestId: string) {
  const id = crypto.randomUUID();
  const now = Date.now();
  await guardedWrite(db, actor, "ADMIN", now, [
    db.prepare(`INSERT INTO staff_profiles (id, character_name, nickname, position, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)`).bind(id, input.characterName, input.nickname, input.position, now, now),
    audit(db, actor.id, "STAFF_CREATED", id, now, requestId),
  ]);
  return id;
}

export async function editStaff(db: D1Database, actor: Actor, role: "STAFF" | "ADMIN",
  id: string, change: StaffChanges, requestId: string) {
  await getStaff(db, id);
  if (role === "STAFF" && actor.staffId !== id) throw new ApiError("FORBIDDEN");
  const now = Date.now();
  await guardedWrite(db, actor, role, now, [
    updateStaffStatement(db, id, change, now),
    audit(db, actor.id, change.employmentStatus === "DEPARTED" ? "STAFF_DEPARTURE" : "STAFF_UPDATED", id, now, requestId),
  ]);
}
