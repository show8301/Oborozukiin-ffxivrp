import { guardedWrite } from "../../src/server/db/writes";
import { applyD1Migrations, reset } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { createSession, findActor } from "../../src/server/modules/auth/repository";
import { digest } from "../../src/server/modules/auth/password";
import { assertCode, EXAMPLE_PASSWORD, migrate, request, seedUser, signin } from "./phase-two-fixture";

beforeEach(async () => { await reset(); await migrate(); });
async function staff(cookie: string, name: string) {
  const response = await request("/api/admin/staff", "POST", { characterName: name, nickname: name, position: "SERVER" }, cookie);
  expect(response.status).toBe(201);
  return (await response.json<{ data: { id: string } }>()).data.id;
}
it("rejects policy violations on all HTTP setters, keeps legacy login and case-insensitive uniqueness", async () => {
  const id = await seedUser("PolicyAdmin", ["ADMIN"]);
  const cookie = await signin("POLICYADMIN");
  for (const password of ["Ab12345", "A1" + "x".repeat(31), "abcdefgh", "12345678"]) {
    await assertCode(await request("/api/admin/users", "POST", { username: "newuser", password, roles: ["STAFF"] }, cookie), 400, "VALIDATION_FAILED");
    await assertCode(await request("/api/auth/change-password", "POST", { currentPassword: EXAMPLE_PASSWORD, newPassword: password }, cookie), 400, "VALIDATION_FAILED");
    await assertCode(await request(`/api/admin/users/${id}/reset-password`, "POST", { password }, cookie), 400, "VALIDATION_FAILED");
    await assertCode(await request(`/api/admin/users/${id}`, "PATCH", { active: true, password }, cookie), 400, "VALIDATION_FAILED");
  }
  await assertCode(await request("/api/admin/users", "POST", { username: "policyadmin", password: "Ab123456", roles: ["ADMIN"] }, cookie), 409, "CONFLICT");
  // Both accepted boundaries traverse route + service; reactivation/recovery uses the same shared validator.
  for (const [index, password] of ["Ab123456", "A1" + "x".repeat(30), "Ab12345!"].entries()) {
    expect((await request("/api/admin/users", "POST", { username: `boundary${index}`, password, roles: ["STAFF"] }, cookie)).status).toBe(201);
  }
  expect((await request("/api/auth/change-password", "POST", { currentPassword: EXAMPLE_PASSWORD, newPassword: "Ab123456" }, cookie)).status).toBe(204);
  await signin("PolicyAdmin", "Ab123456");
});
it("keeps identity immutable and reactivates with fresh credentials atomically after departure", async () => {
  await seedUser("lifecycle-admin", ["ADMIN"]);
  const admin = await signin("lifecycle-admin");
  const first = await staff(admin, "原本人"); const second = await staff(admin, "其他人");
  const id = await seedUser("worker", ["STAFF"], first);
  const cookie = await signin("worker");
  for (const staffId of [null, second]) await assertCode(await request(`/api/admin/users/${id}`, "PATCH", { staffId }, admin), 409, "CONFLICT");
  const parallel = await Promise.all([null, second].map((staffId) => request(`/api/admin/users/${id}`, "PATCH", { staffId }, admin)));
  expect(parallel.map((r) => r.status)).toEqual([409, 409]);
  expect(await env.DB.prepare("SELECT staff_id FROM users WHERE id = ?").bind(id).first("staff_id")).toBe(first);
  // Whitelist blocks pretending to modify someone else's profile.
  await assertCode(await request("/api/staff-portal/profile", "PATCH", { staffId: second, introduction: "invalid" }, cookie), 400, "VALIDATION_FAILED");
  expect((await request(`/api/admin/staff/${first}`, "PATCH", { employmentStatus: "DEPARTED", isPublic: true }, admin)).status).toBe(200);
  await assertCode(await request("/api/auth/me", "GET", undefined, cookie), 401, "UNAUTHENTICATED");
  expect((await createSession(env.DB, id, 1, await digest("racing-login"), Date.now()).run()).meta.changes).toBe(0);
  await assertCode(await request(`/api/admin/users/${id}`, "PATCH", { active: true, password: "ReturnPassword1!" }, admin), 403, "FORBIDDEN");
  expect((await request(`/api/admin/staff/${first}`, "PATCH", { employmentStatus: "ACTIVE" }, admin)).status).toBe(200);
  await assertCode(await request("/api/auth/login", "POST", { username: "worker", password: EXAMPLE_PASSWORD }), 401, "INVALID_CREDENTIALS");
  await assertCode(await request(`/api/admin/users/${id}`, "PATCH", { active: true }, admin), 409, "CONFLICT");
  expect((await request(`/api/admin/users/${id}`, "PATCH", { active: true, password: "ReturnPassword1!" }, admin)).status).toBe(204);
  await assertCode(await request("/api/auth/me", "GET", undefined, cookie), 401, "UNAUTHENTICATED");
  const initial = await signin("worker", "ReturnPassword1!");
  await assertCode(await request("/api/staff-portal/profile", "GET", undefined, initial), 403, "PASSWORD_CHANGE_REQUIRED");
  expect(await env.DB.prepare("SELECT count(*) FROM audit_events WHERE entity_id = ? AND action = 'ACCOUNT_REACTIVATED'").bind(id).first("count(*)")).toBe(1);
});
it("upgrades an existing database without changing IDs, hashes or bindings and blocks direct SQL bypass", async () => {
  await reset();
  await applyD1Migrations(env.DB, env.APP_MIGRATIONS.slice(0, 2));
  const now = Date.now(); const staffId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO staff_profiles (id,character_name,nickname,position,created_at,updated_at) VALUES (?, 'old', 'old', 'SERVER', ?, ?)").bind(staffId, now, now).run();
  const id = await seedUser("olduser", ["STAFF"], staffId);
  const original = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
  await migrate(); await migrate();
  expect(await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first()).toEqual(original);
  await expect(env.DB.prepare("UPDATE users SET staff_id = NULL WHERE id = ?").bind(id).run()).rejects.toThrow("STAFF_BINDING_IMMUTABLE");
  await env.DB.prepare("UPDATE users SET is_active = 0 WHERE id = ?").bind(id).run();
  await expect(env.DB.prepare("UPDATE users SET is_active = 1 WHERE id = ?").bind(id).run()).rejects.toThrow("REACTIVATION_REQUIRES_RESET");
});

it("rechecks authorization at write time and rejects stale credentials at exact expiry and reset races", async () => {
  const id = await seedUser("race-admin", ["ADMIN"]);
  await seedUser("backup-admin", ["ADMIN"]);
  const cookie = await signin("race-admin");
  const tokenHash = await digest(cookie.split("=")[1]!);
  const actor = await findActor(env.DB, tokenHash, Date.now());
  if (!actor) throw new Error("Expected actor");
  expect(await findActor(env.DB, tokenHash, actor.expiresAt - 1)).not.toBeNull();
  expect(await findActor(env.DB, tokenHash, actor.expiresAt)).toBeNull();
  await env.DB.prepare("DELETE FROM user_roles WHERE user_id = ? AND role_code = 'ADMIN'").bind(id).run();
  await expect(guardedWrite(env.DB, actor, "ADMIN", Date.now(), [
    env.DB.prepare("UPDATE users SET username = 'must-not-write' WHERE id = ?").bind(id),
  ])).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(await env.DB.prepare("SELECT username FROM users WHERE id = ?").bind(id).first("username")).toBe("race-admin");
  const backup = await signin("backup-admin");
  expect((await request(`/api/admin/users/${id}/reset-password`, "POST", { password: "ResetRace1!" }, backup)).status).toBe(204);
  expect((await createSession(env.DB, id, actor.credentialVersion, await digest("stale-verify"), Date.now()).run()).meta.changes).toBe(0);
  await assertCode(await request("/api/auth/me", "GET", undefined, cookie), 401, "UNAUTHENTICATED");
});

it("serializes concurrent attempts to remove the remaining administrators", async () => {
  const first = await seedUser("first-admin", ["ADMIN"]);
  const second = await seedUser("second-admin", ["ADMIN"]);
  const one = await signin("first-admin"); const two = await signin("second-admin");
  const outcomes = await Promise.all([
    request(`/api/admin/users/${first}`, "PATCH", { roles: ["STAFF"] }, one),
    request(`/api/admin/users/${second}`, "PATCH", { roles: ["STAFF"] }, two),
  ]);
  expect(outcomes.map((response) => response.status).sort()).toEqual([204, 409]);
  expect(await env.DB.prepare("SELECT count(*) FROM user_roles r JOIN users u ON u.id = r.user_id WHERE r.role_code = 'ADMIN' AND u.is_active = 1").first("count(*)")).toBe(1);
});
