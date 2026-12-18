import { audit, guardedWrite } from "../../db/writes";
import { ApiError } from "../../http/api";
import type { Actor } from "../../http/api";
import { getStaff } from "../staff/service";
import { attachMedia, currentAvatar, requireSameAvatar, retireMedia, staffMedia } from "./repository";

type MediaRole = "STAFF" | "ADMIN";
type Image = { bytes: Uint8Array; width: number; height: number; sourceHash: string };

export async function putStaffImage(
  db: D1Database, bucket: Pick<R2Bucket, "put">, actor: Actor, role: MediaRole, staffId: string, avatar: boolean,
  image: Image, requestId: string, uploadKey: string | null,
) {
  await targetStaff(db, actor, role, staffId);
  if (uploadKey) {
    const replay = await db.prepare(`SELECT m.id, m.source_hash, m.state, s.slot,
      EXISTS(SELECT 1 FROM audit_events a WHERE a.entity_id = m.id AND a.action = ?) AS retryable_kind,
      EXISTS(SELECT 1 FROM audit_events a WHERE a.entity_id = m.id AND a.action = 'STAFF_MEDIA_UPLOADED') AS published
      FROM media_objects m LEFT JOIN staff_image_slots s ON s.media_id = m.id
      WHERE m.staff_id = ? AND m.upload_key = ?`).bind(avatar ? "STAFF_AVATAR_INTENT" : "STAFF_PHOTO_INTENT", staffId, uploadKey)
      .first<{ id: string; source_hash: string; state: string; slot: number | null; retryable_kind: number; published: number }>();
    if (replay) {
      if (replay.source_hash !== image.sourceHash) throw new ApiError("CONFLICT");
      if (replay.slot !== null) {
        if ((replay.slot === 0) !== avatar) throw new ApiError("CONFLICT");
        return replay.id;
      }
      if (replay.state !== "RETIRED" || replay.published || !replay.retryable_kind) throw new ApiError("CONFLICT");
      // A failed, never-published intent stays cleanable; release only its retry key.
      await guardedWrite(db, actor, role, Date.now(), [
        activeTargetGuard(db, staffId),
        db.prepare(`UPDATE media_objects SET upload_key = NULL WHERE id = ? AND state = 'RETIRED'
          AND NOT EXISTS(SELECT 1 FROM audit_events WHERE entity_id = ? AND action = 'STAFF_MEDIA_UPLOADED')`).bind(replay.id, replay.id),
      ]);
    }
  }
  const previous = avatar ? await currentAvatar(db, staffId) : null;
  const id = crypto.randomUUID();
  const objectKey = "staff/" + staffId + "/" + id + ".webp";
  const now = Date.now();
  await guardedWrite(db, actor, role, now, [
    activeTargetGuard(db, staffId),
    db.prepare(`INSERT INTO media_objects (id, staff_id, object_key, state, byte_size, width, height, created_at, cleanup_at, upload_key, source_hash)
      VALUES (?, ?, ?, 'PENDING', ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, staffId, objectKey, image.bytes.length, image.width, image.height, now, now + 3_600_000,
        uploadKey, image.sourceHash),
    audit(db, actor.id, avatar ? "STAFF_AVATAR_INTENT" : "STAFF_PHOTO_INTENT", id, now, requestId),
  ]);

  try {
    await bucket.put(objectKey, image.bytes, { httpMetadata: { contentType: "image/webp" } });
    const publishTime = Date.now();
    const publish = [
      activeTargetGuard(db, staffId),
      db.prepare(`INSERT INTO media_conflict_guard SELECT EXISTS
        (SELECT 1 FROM media_objects WHERE id = ? AND state = 'PENDING' AND cleanup_at > ?)`).bind(id, publishTime),
      db.prepare("UPDATE media_objects SET state = 'READY', cleanup_at = NULL WHERE id = ?").bind(id),
    ];
    if (avatar) {
      publish.push(requireSameAvatar(db, staffId, previous));
      if (previous) {
        publish.push(db.prepare("DELETE FROM staff_image_slots WHERE staff_id = ? AND slot = 0 AND media_id = ?")
          .bind(staffId, previous), retireMedia(db, previous, publishTime));
      }
    }
    publish.push(attachMedia(db, staffId, id, avatar),
      audit(db, actor.id, "STAFF_MEDIA_UPLOADED", id, publishTime, requestId),
      db.prepare("DELETE FROM media_conflict_guard"));
    await guardedWrite(db, actor, role, publishTime, publish);
  } catch (error) {
    // The initial D1 intent also makes a failed cleanup retryable after a crash.
    await db.prepare(`UPDATE media_objects SET state = 'RETIRED', cleanup_at = ?
      WHERE id = ? AND state IN ('PENDING','PURGED')`).bind(Date.now(), id).run();
    throw error;
  }
  return id;
}

export async function removeStaffImage(
  db: D1Database, actor: Actor, role: MediaRole, staffId: string, kind: "avatar" | "photo",
  photoId: string | null, requestId: string,
) {
  await targetStaff(db, actor, role, staffId);
  const id = kind === "avatar" ? await currentAvatar(db, staffId) : photoId;
  if (!id) throw new ApiError("NOT_FOUND");

  const avatar = kind === "avatar";
  const existing = await db.prepare(`SELECT media_id FROM staff_image_slots
    WHERE staff_id = ? AND media_id = ? AND (slot = 0) = ?`).bind(staffId, id, Number(avatar)).first();
  if (!existing) throw new ApiError("NOT_FOUND");

  const now = Date.now();
  await guardedWrite(db, actor, role, now, [
    activeTargetGuard(db, staffId),
    db.prepare(`INSERT INTO media_conflict_guard SELECT EXISTS
      (SELECT 1 FROM staff_image_slots WHERE staff_id = ? AND media_id = ? AND (slot = 0) = ?)`)
      .bind(staffId, id, Number(avatar)),
    db.prepare("DELETE FROM staff_image_slots WHERE staff_id = ? AND media_id = ?").bind(staffId, id),
    retireMedia(db, id, now),
    audit(db, actor.id, "STAFF_MEDIA_REMOVED", id, now, requestId),
    db.prepare("DELETE FROM media_conflict_guard"),
  ]);
}

export async function getStaffImage(db: D1Database, bucket: R2Bucket, id: string, actor: Actor | null) {
  const asset = await staffMedia(db, id);
  if (!asset || asset.staff_id && asset.employment_status !== "ACTIVE") throw new ApiError("NOT_FOUND");
  if (!asset.is_public) {
    const canRead = actor && !actor.mustChangePassword &&
      (actor.roles.includes("ADMIN") || (asset.staff_id !== null && actor.roles.includes("STAFF") && actor.staffId === asset.staff_id));
    if (!canRead) throw new ApiError("NOT_FOUND");
  }

  const result = await bucket.get(asset.object_key);
  if (!result) throw new ApiError("NOT_FOUND");
  // R2 I/O can overlap hiding/departure or avatar replacement. Do not publish a
  // staff portrait based only on the pre-I/O public authorization snapshot.
  if (asset.staff_id) {
    const current = await staffMedia(db, id);
    const canReadPrivate = actor && !actor.mustChangePassword &&
      (actor.roles.includes("ADMIN") || (actor.roles.includes("STAFF") && actor.staffId === asset.staff_id));
    if (!current || current.object_key !== asset.object_key || current.employment_status !== "ACTIVE" ||
      (!current.is_public && !canReadPrivate)) throw new ApiError("NOT_FOUND");
  }
  return new Response(result.body, { headers: { "Content-Type": "image/webp" } });
}

async function targetStaff(db: D1Database, actor: Actor, role: MediaRole, staffId: string) {
  if (role === "STAFF" && actor.staffId !== staffId) throw new ApiError("FORBIDDEN");
  const target = await getStaff(db, staffId);
  if (target.employment_status !== "ACTIVE") throw new ApiError("NOT_FOUND");
}

function activeTargetGuard(db: D1Database, staffId: string) {
  return db.prepare(`INSERT INTO media_conflict_guard SELECT EXISTS
    (SELECT 1 FROM staff_profiles WHERE id = ? AND employment_status = 'ACTIVE')`).bind(staffId);
}

export async function cleanupMedia(db: D1Database, bucket: Pick<R2Bucket, "delete">, now = Date.now()) {
  const { results } = await db.prepare(`SELECT id, object_key FROM media_objects m
    WHERE m.state IN ('PENDING','RETIRED') AND m.cleanup_at <= ?
      AND NOT EXISTS (SELECT 1 FROM staff_image_slots WHERE media_id = m.id)
      AND NOT EXISTS (SELECT 1 FROM menu_image_slots WHERE media_id = m.id)
    ORDER BY cleanup_at, id LIMIT 25`).bind(now).all<{ id: string; object_key: string }>();

  let failed = 0;
  let deleted = 0;
  for (const { id, object_key } of results) {
    const claim = await db.prepare(`UPDATE media_objects SET state = 'RETIRED' WHERE id = ?
      AND state IN ('PENDING','RETIRED') AND cleanup_at <= ?
      AND NOT EXISTS (SELECT 1 FROM staff_image_slots WHERE media_id = ?)
      AND NOT EXISTS (SELECT 1 FROM menu_image_slots WHERE media_id = ?)`).bind(id, now, id, id).run();
    if (!claim.meta.changes) continue;
    try {
      await bucket.delete(object_key);
      await db.prepare("UPDATE media_objects SET state = 'PURGED', cleanup_at = ? WHERE id = ? AND state = 'RETIRED'")
        .bind(now, id).run();
      deleted++;
    } catch {
      // Keep this row eligible, while moving it out of the front of the retry batch.
      await db.prepare("UPDATE media_objects SET cleanup_at = ? WHERE id = ? AND state = 'RETIRED'")
        .bind(now + 300_000, id).run();
      failed++;
    }
  }
  return { deleted, failed };
}
