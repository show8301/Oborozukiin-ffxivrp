import { validNewPassword } from "../../../shared/password-policy";
import { audit, guardedWrite } from "../../db/writes";
import { ApiError } from "../../http/api";
import type { Actor, Role } from "../../http/api";
import { digest, hashPassword, newToken, verifyPassword } from "./password";
import type { Pbkdf2Iterations } from "./password";
import { createSession, findCredentials, finishLogin, loginRetryAfter, reserveLogin } from "./repository";

export async function login(db: D1Database, username: string, password: string, ip: string, iterations?: Pbkdf2Iterations) {
  const key = username.toLowerCase();
  const [accountKey, ipKey] = await Promise.all([digest(key), digest(ip)]);
  const attempt = await reserveLogin(db, accountKey, ipKey, Date.now());
  if (!attempt) throw new ApiError("RATE_LIMITED", undefined, await loginRetryAfter(db, accountKey, ipKey, Date.now()));

  const account = await findCredentials(db, key);
  const matched = await verifyPassword(password, account?.password_hash, iterations);
  if (!account || !matched) {
    await finishLogin(db, accountKey, attempt, true, Date.now());
    throw new ApiError("INVALID_CREDENTIALS");
  }

  const now = Date.now();
  const token = newToken();
  const inserted = await createSession(db, account.id, account.credential_version, await digest(token), now).run();
  await finishLogin(db, accountKey, attempt, inserted.meta.changes !== 1, Date.now());
  if (inserted.meta.changes !== 1) throw new ApiError("INVALID_CREDENTIALS");
  return { token, mustChangePassword: !!account.must_change_password };
}

export async function logout(db: D1Database, actor: Actor) {
  await db.prepare("UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL")
    .bind(Date.now(), actor.tokenHash).run();
}

export async function changePassword(db: D1Database, actor: Actor, current: string, password: string, requestId: string, iterations?: Pbkdf2Iterations, sessionPasswordHash?: string) {
  const hashToVerify = sessionPasswordHash ?? (await db.prepare("SELECT password_hash FROM users WHERE id = ? AND credential_version = ?")
    .bind(actor.id, actor.credentialVersion).first<{ password_hash: string }>())?.password_hash;
  if (!await verifyPassword(current, hashToVerify, iterations)) throw new ApiError("INVALID_CREDENTIALS");
  if (current === password) throw new ApiError("VALIDATION_FAILED", "newPassword");
  const hash = await newPasswordHash(password, iterations);
  const now = Date.now();
  await guardedWrite(db, actor, null, now, [
    db.prepare(`UPDATE users SET password_hash = ?, must_change_password = 0,
      credential_version = credential_version + 1, updated_at = ? WHERE id = ?`).bind(hash, now, actor.id),
    audit(db, actor.id, "PASSWORD_CHANGED", actor.id, now, requestId),
  ], true);
}

export async function createAccount(db: D1Database, actor: Actor, input: {
  username: string; password: string; roles: Role[]; staffId: string | null;
}, requestId: string, iterations?: Pbkdf2Iterations) {
  const id = crypto.randomUUID();
  await requireActiveStaff(db, input.staffId);
  const hash = await newPasswordHash(input.password, iterations);
  const now = Date.now();
  await guardedWrite(db, actor, "ADMIN", now, [
    activeStaffGuard(db, input.staffId),
    db.prepare(`INSERT INTO users (id, username, username_key, password_hash, staff_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, input.username, input.username.toLowerCase(), hash, input.staffId, now, now),
    ...input.roles.map((role) => db.prepare("INSERT INTO user_roles (user_id, role_code) VALUES (?, ?)").bind(id, role)),
    audit(db, actor.id, "ACCOUNT_CREATED", id, now, requestId),
  ]);
  return id;
}

export async function updateAccount(db: D1Database, actor: Actor, id: string,
  change: { roles?: Role[]; active?: boolean; staffId?: string | null; password?: string }, requestId: string, iterations?: Pbkdf2Iterations) {
  await requireUser(db, id);
  await requireActiveStaff(db, change.staffId);
  const now = Date.now();
  if (change.password !== undefined && change.active !== true) throw new ApiError("VALIDATION_FAILED", "password");
  const hash = change.password === undefined ? null : await newPasswordHash(change.password, iterations);
  const roles = change.roles;
  const staffIdProvided = change.staffId !== undefined;
  const statements = [
    db.prepare(`UPDATE users SET is_active = COALESCE(?, is_active),
      credential_version = credential_version + CASE WHEN ? IS NOT NULL OR (? = 0 AND is_active = 1) THEN 1 ELSE 0 END,
      password_hash = COALESCE(?, password_hash), must_change_password = CASE WHEN ? IS NOT NULL THEN 1 ELSE must_change_password END,
      staff_id = CASE WHEN ? THEN ? ELSE staff_id END, updated_at = ?
      WHERE id = ?`)
      .bind(change.active === undefined ? null : Number(change.active), hash, change.active === undefined ? null : Number(change.active), hash, hash, Number(staffIdProvided), change.staffId ?? null, now, id),
  ];
  if (roles) {
    for (const role of roles) {
      statements.push(db.prepare("INSERT INTO user_roles (user_id, role_code) VALUES (?, ?) ON CONFLICT DO NOTHING")
        .bind(id, role));
    }
    for (const role of ["STAFF", "POS_OPERATOR", "ADMIN"] as const) {
      if (!roles.includes(role)) {
        statements.push(db.prepare("DELETE FROM user_roles WHERE user_id = ? AND role_code = ?").bind(id, role));
      }
    }
  }
  await guardedWrite(db, actor, "ADMIN", now, [
    activeStaffGuard(db, change.staffId),
    db.prepare(`INSERT INTO mutation_guard SELECT EXISTS (
      SELECT 1 FROM users u LEFT JOIN staff_profiles p ON p.id = u.staff_id
      WHERE u.id = ? AND (? <> 1 OR ? = 1 OR u.staff_id IS NULL OR p.employment_status = 'ACTIVE')
    )`).bind(id, Number(change.active === true), Number(staffIdProvided)),
    ...statements,
    audit(db, actor.id, hash ? "ACCOUNT_REACTIVATED" : "ACCOUNT_UPDATED", id, now, requestId),
  ]);
}

export async function resetPassword(db: D1Database, actor: Actor, id: string, password: string, requestId: string, iterations?: Pbkdf2Iterations) {
  await requireUser(db, id);
  const hash = await newPasswordHash(password, iterations);
  const now = Date.now();
  await guardedWrite(db, actor, "ADMIN", now, [
    db.prepare(`UPDATE users SET password_hash = ?, must_change_password = 1,
      credential_version = credential_version + 1, updated_at = ? WHERE id = ?`).bind(hash, now, id),
    audit(db, actor.id, "PASSWORD_RESET", id, now, requestId),
  ]);
}

export async function listAccounts(db: D1Database) {
  const { results } = await db.prepare(`SELECT u.id, u.username, u.staff_id AS staffId,
    u.is_active AS active, u.must_change_password AS mustChangePassword,
    (SELECT group_concat(role_code) FROM user_roles WHERE user_id = u.id) AS roles
    FROM users u ORDER BY u.username_key LIMIT 100`)
    .all<{ id: string; username: string; staffId: string | null; active: number; mustChangePassword: number; roles: string | null }>();
  return results.map((row) => ({
    ...row, active: !!row.active, mustChangePassword: !!row.mustChangePassword, roles: row.roles?.split(",") ?? [],
  }));
}

async function requireActiveStaff(db: D1Database, id: string | null | undefined) {
  if (id && !(await db.prepare("SELECT id FROM staff_profiles WHERE id = ? AND employment_status = 'ACTIVE'").bind(id).first())) {
    throw new ApiError("VALIDATION_FAILED", "staffId");
  }
}

function activeStaffGuard(db: D1Database, id: string | null | undefined) {
  return db.prepare(`INSERT INTO mutation_guard SELECT ? IS NULL OR EXISTS
    (SELECT 1 FROM staff_profiles WHERE id = ? AND employment_status = 'ACTIVE')`).bind(id ?? null, id ?? null);
}

async function requireUser(db: D1Database, id: string) {
  if (!(await db.prepare("SELECT id FROM users WHERE id = ?").bind(id).first())) throw new ApiError("NOT_FOUND");
}

function newPasswordHash(password: string, iterations?: Pbkdf2Iterations) {
  if (!validNewPassword(password)) throw new ApiError("VALIDATION_FAILED", "password");
  return hashPassword(password, iterations);
}
