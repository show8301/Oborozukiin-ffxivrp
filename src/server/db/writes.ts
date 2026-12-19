import { ApiError } from "../http/api";
import type { Actor, Role } from "../http/api";

export function audit(db: D1Database, actorId: string | null, action: string, id: string, now: number, requestId: string | null) {
  return db.prepare(`INSERT INTO audit_events
    (id, actor_user_id, action, entity_id, occurred_at, request_id) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), actorId, action, id, now, requestId);
}

export async function guardedWrite(
  db: D1Database, actor: Actor, role: Role | null, now: number, statements: D1PreparedStatement[],
  allowPasswordChange = false,
) {
  const guard = db.prepare(`INSERT INTO mutation_guard SELECT EXISTS (
    SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id
    LEFT JOIN staff_profiles p ON p.id = u.staff_id
    WHERE s.token_hash = ? AND u.id = ? AND s.revoked_at IS NULL AND s.expires_at > ?
      AND s.credential_version = u.credential_version AND u.credential_version = ?
      AND u.is_active = 1 AND (u.staff_id IS NULL OR p.employment_status = 'ACTIVE')
      AND (? = 1 OR u.must_change_password = 0)
      AND (? IS NULL OR EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role_code = ?))
      AND (COALESCE(?, '') <> 'STAFF' OR u.staff_id = ?)
  )`).bind(actor.tokenHash, actor.id, now, actor.credentialVersion, Number(allowPasswordChange),
    role, role, role, actor.staffId);
  return runBatch(db, [guard, ...statements, db.prepare("DELETE FROM mutation_guard")], 1);
}

export async function runBatch(db: D1Database, statements: D1PreparedStatement[], offset = 0) {
  try {
    return (await db.batch(statements)).slice(offset, offset ? -1 : undefined);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("STAFF_BINDING_IMMUTABLE") || message.includes("REACTIVATION_REQUIRES_RESET")) throw new ApiError("CONFLICT");
    if (message.includes("LAST_ADMIN")) throw new ApiError("LAST_ADMIN");
    if (message.includes("authorized = 1")) throw new ApiError("FORBIDDEN");
    if (message.includes("staff_image_slots.slot") && message.includes("NOT NULL")) {
      throw new ApiError("PHOTO_LIMIT_REACHED");
    }
    if (message.includes("CALENDAR_CONFLICT") || message.includes("SCHEDULE_OVERLAP") || message.includes("media_conflict")) throw new ApiError("CONFLICT");
    if (message.includes("UNIQUE constraint failed")) throw new ApiError("CONFLICT");
    throw error;
  }
}
