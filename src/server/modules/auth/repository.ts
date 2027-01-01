import type { Actor, Role } from "../../http/api";

export const ROLES: readonly Role[] = ["STAFF", "POS_OPERATOR", "ADMIN"];

type ActorRow = {
  id: string;
  username: string;
  staff_id: string | null;
  must_change_password: number;
  credential_version: number;
  expires_at: number;
  roles: string | null;
  position: string | null;
  password_hash?: string;
};

export async function findActor(db: D1Database, tokenHash: string, now: number): Promise<Actor | null> {
  return (await findSession(db, tokenHash, now, false))?.actor ?? null;
}

// Only the password-change middleware requests credentials; never part of Actor/DTO.
export function findActorWithPassword(db: D1Database, tokenHash: string, now: number) {
  return findSession(db, tokenHash, now, true);
}

async function findSession(db: D1Database, tokenHash: string, now: number, credentials: boolean) {
  const row = await db.prepare(`SELECT u.id, u.username, u.staff_id, u.must_change_password, u.credential_version,
      ${credentials ? "u.password_hash," : ""}
      p.position,s.expires_at, (SELECT group_concat(role_code) FROM user_roles WHERE user_id = u.id) AS roles
    FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN staff_profiles p ON p.id = u.staff_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND s.revoked_at IS NULL
      AND s.credential_version = u.credential_version AND u.is_active = 1
      AND (u.staff_id IS NULL OR p.employment_status = 'ACTIVE')`).bind(tokenHash, now).first<ActorRow>();
  if (!row) return null;
  const roleCodes = row.roles?.split(",") ?? [];
  const actor: Actor = {
    id: row.id, username: row.username, tokenHash, staffId: row.staff_id,
    mustChangePassword: !!row.must_change_password, credentialVersion: row.credential_version,
    roles: ROLES.filter((role) => roleCodes.includes(role)), expiresAt: row.expires_at,
    guestDesk:roleCodes.includes("ADMIN") || (roleCodes.includes("STAFF") && row.position==="FRONT_DESK"),
    payrollManager:roleCodes.includes("STAFF")&&["OWNER","DEPUTY","MANAGER"].includes(row.position??""),
  };
  return { actor, passwordHash: row.password_hash };
}

export function findCredentials(db: D1Database, usernameKey: string) {
  return db.prepare(`SELECT u.id, u.password_hash, u.credential_version, u.must_change_password
    FROM users u LEFT JOIN staff_profiles p ON p.id = u.staff_id
    WHERE u.username_key = ? AND u.is_active = 1 AND (u.staff_id IS NULL OR p.employment_status = 'ACTIVE')`)
    .bind(usernameKey).first<{ id: string; password_hash: string; credential_version: number; must_change_password: number }>();
}

export function createSession(db: D1Database, id: string, version: number, tokenHash: string, now: number) {
  return db.prepare(`INSERT INTO sessions (token_hash, user_id, credential_version, created_at, expires_at)
    SELECT ?, u.id, u.credential_version, ?, ? FROM users u LEFT JOIN staff_profiles p ON p.id = u.staff_id
    WHERE u.id = ? AND u.credential_version = ? AND u.is_active = 1
      AND (u.staff_id IS NULL OR p.employment_status = 'ACTIVE')`)
    .bind(tokenHash, now, now + 86_400_000, id, version);
}

const ATTEMPT_WINDOW = 900_000;

export async function reserveLogin(db: D1Database, accountKey: string, ipKey: string, now: number) {
  const attemptId = crypto.randomUUID();
  const results = await db.batch<{ pending_until: number }>([
    db.prepare(`INSERT INTO login_attempts (id, account_key, ip_key, attempted_at, pending_until)
      SELECT ?, ?, ?, ?, CASE WHEN NOT EXISTS (SELECT 1 FROM login_blocks
        WHERE kind = 'account' AND limiter_key = ? AND blocked_until > ?)
        AND (SELECT count(*) FROM login_attempts WHERE account_key = ?
          AND (failed_at > ? OR pending_until > ?)) < 5 THEN ? ELSE 0 END
      WHERE NOT EXISTS (SELECT 1 FROM login_blocks WHERE kind = 'ip' AND limiter_key = ? AND blocked_until > ?)
      RETURNING pending_until`)
      .bind(attemptId, accountKey, ipKey, now, accountKey, now, accountKey,
        now - ATTEMPT_WINDOW, now, now + 60_000, ipKey, now),
    db.prepare(`INSERT INTO login_blocks (kind, limiter_key, blocked_until)
      SELECT 'ip', ?, ? WHERE EXISTS (SELECT 1 FROM login_attempts WHERE id = ?)
        AND (SELECT count(*) FROM login_attempts WHERE ip_key = ? AND attempted_at > ?) >= 30
      ON CONFLICT(kind, limiter_key) DO UPDATE SET blocked_until = excluded.blocked_until`)
      .bind(ipKey, now + ATTEMPT_WINDOW, attemptId, ipKey, now - ATTEMPT_WINDOW),
    db.prepare(`DELETE FROM login_attempts WHERE id IN
      (SELECT id FROM login_attempts WHERE attempted_at <= ? LIMIT 50)`).bind(now - 2 * ATTEMPT_WINDOW),
    db.prepare(`DELETE FROM login_blocks WHERE (kind, limiter_key) IN
      (SELECT kind, limiter_key FROM login_blocks WHERE blocked_until <= ? LIMIT 50)`).bind(now),
  ]);
  return results[0]?.results[0]?.pending_until ? attemptId : null;
}

export async function finishLogin(db: D1Database, accountKey: string, attemptId: string, failed: boolean, now: number) {
  const finished = db.prepare("UPDATE login_attempts SET failed_at = ?, pending_until = 0 WHERE id = ?")
    .bind(failed ? now : null, attemptId);
  if (!failed) return finished.run();
  return db.batch([
    finished,
    db.prepare(`INSERT INTO login_blocks (kind, limiter_key, blocked_until)
      SELECT 'account', ?, ? WHERE
        (SELECT count(*) FROM login_attempts WHERE account_key = ? AND failed_at > ?) >= 5
      ON CONFLICT(kind, limiter_key) DO UPDATE SET blocked_until = excluded.blocked_until
      WHERE login_blocks.blocked_until <= ?`)
      .bind(accountKey, now + ATTEMPT_WINDOW, accountKey, now - ATTEMPT_WINDOW, now),
  ]);
}

export async function loginRetryAfter(db: D1Database, accountKey: string, ipKey: string, now: number) {
  const blockedUntil = await db.prepare(`SELECT max(blocked_until) AS latest FROM login_blocks
    WHERE (kind = 'account' AND limiter_key = ?) OR (kind = 'ip' AND limiter_key = ?)`)
    .bind(accountKey, ipKey).first<number>("latest");
  // An outstanding verification can release its account reservation immediately.
  return Math.max(1, Math.ceil(((blockedUntil ?? now) - now) / 1000));
}
