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
    offerings: JSON.parse(row.offerings_json) as import('../../../shared/services').ExtraService[],
    personalServices: JSON.parse(row.personal_services) as import('../../../shared/services').PersonalService[],
    services: JSON.parse(row.services_json) as string[],
    rpLevels: JSON.parse(row.rp_levels_json) as string[],
    avatarId: row.avatar_id, photoIds: JSON.parse(row.photo_ids) as string[],
  };
}

export function managedProfile(row: StaffRow) {
  return {
    ...publicProfile(row), version: row.version, sortOrder: row.sort_order, isPublic: !!row.is_public,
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
  const before = await getStaff(db, id);
  if (role === "STAFF" && actor.staffId !== id) throw new ApiError("FORBIDDEN");
  const now = Date.now();
  await guardedWrite(db, actor, role, now, [
    db.prepare('INSERT INTO media_conflict_guard SELECT EXISTS(SELECT 1 FROM staff_profiles WHERE id=? AND version=?)').bind(id,change.version??before.version),
    ...(change.personalServices === undefined ? [] : personalStatements(db,id,change.personalServices,now)),
    updateStaffStatement(db, id, change, now),
    db.prepare('DELETE FROM media_conflict_guard'),
    audit(db, actor.id, change.employmentStatus === "DEPARTED" ? "STAFF_DEPARTURE" : "STAFF_UPDATED", id, now, requestId),
  ]);
}

function personalStatements(db:D1Database,id:string,items:NonNullable<StaffChanges['personalServices']>,now:number){
 const json=JSON.stringify(items);
 return [
  db.prepare(`INSERT INTO media_conflict_guard SELECT NOT EXISTS(SELECT 1 FROM json_each(?) e JOIN personal_services s ON s.id=json_extract(e.value,'$.id') WHERE s.staff_id<>? OR s.deleted_at IS NOT NULL)`).bind(json,id),
  db.prepare(`UPDATE personal_services SET deleted_at=?,version=version+1,updated_at=? WHERE staff_id=? AND deleted_at IS NULL AND id NOT IN(SELECT json_extract(value,'$.id') FROM json_each(?))`).bind(now,now,id,json),
  ...items.map((s,index)=>db.prepare(`INSERT INTO personal_services(id,staff_id,name,price,unit_label,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,price=excluded.price,unit_label=excluded.unit_label,sort_order=excluded.sort_order,version=personal_services.version+1,updated_at=excluded.updated_at WHERE personal_services.name<>excluded.name OR personal_services.price<>excluded.price OR personal_services.unit_label<>excluded.unit_label OR personal_services.sort_order<>excluded.sort_order`).bind(s.id,id,s.name,s.price,s.unitLabel,index,now,now)),
 ];
}
export async function reorderStaff(db:D1Database,actor:Actor,entries:{id:string;version:number}[],requestId:string){
 const json=JSON.stringify(entries),now=Date.now();
 await guardedWrite(db,actor,'ADMIN',now,[
 db.prepare(`INSERT INTO media_conflict_guard SELECT (SELECT count(*) FROM staff_profiles)=json_array_length(?) AND NOT EXISTS(SELECT 1 FROM json_each(?) e LEFT JOIN staff_profiles p ON p.id=json_extract(e.value,'$.id') WHERE p.id IS NULL OR p.version<>json_extract(e.value,'$.version'))`).bind(json,json),
 db.prepare(`UPDATE staff_profiles SET sort_order=(SELECT CAST(e.key AS INTEGER) FROM json_each(?) e WHERE json_extract(e.value,'$.id')=staff_profiles.id),version=version+1,updated_at=? WHERE sort_order<>(SELECT CAST(e.key AS INTEGER) FROM json_each(?) e WHERE json_extract(e.value,'$.id')=staff_profiles.id)`).bind(json,now,json),
 audit(db,actor.id,'STAFF_REORDERED','staff',now,requestId),db.prepare('DELETE FROM media_conflict_guard')]);
}
