import { reset } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { finishLogin, reserveLogin } from "../../src/server/modules/auth/repository";
import { assertCode, EXAMPLE_PASSWORD, migrate, request, seedUser, signin } from "./phase-two-fixture";

beforeEach(async () => {
  await reset();
  await migrate();
});

it("replays all app migrations and gates local authentication off loopback", async () => {
  await migrate();
  expect(await env.DB.prepare("SELECT count(*) AS n FROM d1_migrations").first("n")).toBe(env.APP_MIGRATIONS.length);
  await assertCode(await exports.default.fetch("https://example.invalid/api/auth/login", { method: "POST" }),
    503, "SERVICE_UNAVAILABLE");
  const wrongMethod = await request("/api/admin/users/123/reset-password", "GET");
  expect(wrongMethod.headers.get("allow")).toBe("POST");
  await assertCode(wrongMethod, 405, "METHOD_NOT_ALLOWED");
  await assertCode(await request("/api/staff-portal/profile"), 401, "UNAUTHENTICATED");
});

it("enforces first password change, device boundaries, role changes, departure and fixed expiry", async () => {
  const adminId = await seedUser("manager", ["ADMIN"], null, true);
  const initialCookie = await signin("manager");
  await assertCode(await request("/api/admin/staff", "GET", undefined, initialCookie), 403, "PASSWORD_CHANGE_REQUIRED");
  await assertCode(await request("/api/auth/change-password", "POST", {
    currentPassword: EXAMPLE_PASSWORD, newPassword: "UpdatedTestPassword1!",
  }, initialCookie, "http://foreign.invalid"), 403, "CSRF_REJECTED");
  const secondInitialCookie = await signin("manager");
  const change = await request("/api/auth/change-password", "POST", {
    currentPassword: EXAMPLE_PASSWORD, newPassword: "UpdatedTestPassword1!",
  }, initialCookie);
  expect(change.status).toBe(204);
  await assertCode(await request("/api/auth/me", "GET", undefined, secondInitialCookie), 401, "UNAUTHENTICATED");

  const adminCookie = await signin("manager", "UpdatedTestPassword1!");
  const secondDevice = await signin("manager", "UpdatedTestPassword1!");
  expect((await request("/api/auth/logout", "POST", undefined, secondDevice)).status).toBe(204);
  await assertCode(await request("/api/auth/me", "GET", undefined, secondDevice), 401, "UNAUTHENTICATED");
  expect((await request("/api/auth/me", "GET", undefined, adminCookie)).status).toBe(200);
  await assertCode(await request("/api/admin/users/" + adminId, "PATCH", { roles: ["STAFF"] }, adminCookie), 409, "LAST_ADMIN");
  await assertCode(await request("/api/staff-portal/profile", "GET", undefined, adminCookie), 403, "FORBIDDEN");

  const made = await request("/api/admin/staff", "POST", {
    characterName: "測試店員", nickname: "小月", position: "SERVER",
  }, adminCookie);
  expect(made.status).toBe(201);
  const { data: { id } } = await made.json<{ data: { id: string } }>();
  await assertCode(await request("/api/public/staff/" + id), 404, "NOT_FOUND");
  expect((await request("/api/admin/staff/" + id, "PATCH", { isPublic: true }, adminCookie)).status).toBe(200);

  const account = await request("/api/admin/users", "POST", {
    username: "backoffice", password: "InitialPassword1!", roles: ["STAFF", "ADMIN"], staffId: id,
  }, adminCookie);
  expect(account.status).toBe(201);
  const { data: { id: staffUser } } = await account.json<{ data: { id: string } }>();
  const initialStaff = await signin("backoffice", "InitialPassword1!");
  expect((await request("/api/auth/change-password", "POST", {
    currentPassword: "InitialPassword1!", newPassword: "StaffTestPassword1!",
  }, initialStaff)).status).toBe(204);
  const staffCookie = await signin("backoffice", "StaffTestPassword1!");
  expect((await request("/api/admin/users", "GET", undefined, staffCookie)).status).toBe(200);
  await assertCode(await request("/api/staff-portal/profile", "PATCH", { sortOrder: 1 }, staffCookie), 400, "VALIDATION_FAILED");
  expect((await request("/api/staff-portal/profile", "PATCH", {
    introduction: "已修改", keywords: ["夜色"], rpLevels: ["LIGHT"],
  }, staffCookie)).status).toBe(200);
  const published = await request("/api/public/staff/" + id);
  expect(await published.json()).toMatchObject({ data: { introduction: "已修改", keywords: ["夜色"] } });

  expect((await request("/api/admin/users/" + staffUser, "PATCH", { roles: ["STAFF"] }, adminCookie)).status).toBe(204);
  await assertCode(await request("/api/admin/users", "GET", undefined, staffCookie), 403, "FORBIDDEN");
  expect((await request("/api/admin/users/" + staffUser + "/reset-password", "POST", {
    password: "InitialPassword1!",
  }, adminCookie)).status).toBe(204);
  await assertCode(await request("/api/auth/me", "GET", undefined, staffCookie), 401, "UNAUTHENTICATED");
  const resetCookie = await signin("backoffice", "InitialPassword1!");
  await assertCode(await request("/api/staff-portal/profile", "GET", undefined, resetCookie), 403, "PASSWORD_CHANGE_REQUIRED");

  const expiredAt = Date.now() - 1;
  await env.DB.prepare(`UPDATE sessions SET created_at = ?, expires_at = ?
    WHERE user_id = ? AND revoked_at IS NULL`).bind(expiredAt - 86_400_000, expiredAt, staffUser).run();
  await assertCode(await request("/api/auth/me", "GET", undefined, resetCookie), 401, "UNAUTHENTICATED");
  const expiringAfterDeparture = await signin("backoffice", "InitialPassword1!");
  expect((await request("/api/admin/staff/" + id, "PATCH", { employmentStatus: "DEPARTED" }, adminCookie)).status).toBe(200);
  await assertCode(await request("/api/auth/me", "GET", undefined, expiringAfterDeparture), 401, "UNAUTHENTICATED");
  await assertCode(await request("/api/public/staff/" + id), 404, "NOT_FOUND");
  await assertCode(await request("/api/auth/login", "POST", { username: "backoffice", password: "InitialPassword1!" }),
    401, "INVALID_CREDENTIALS");
}, 15_000);

it("allows immediate departure of the last active admin and records local revocation", async () => {
  const id = await seedUser("last-admin", ["ADMIN"]);
  const cookie = await signin("last-admin");
  const made = await request("/api/admin/staff", "POST", {
    characterName: "經理測試", nickname: "經理", position: "MANAGER",
  }, cookie);
  const { data: { id: staffId } } = await made.json<{ data: { id: string } }>();
  expect((await request("/api/admin/users/" + id, "PATCH", { staffId }, cookie)).status).toBe(204);
  expect((await request("/api/admin/staff/" + staffId, "PATCH", { employmentStatus: "DEPARTED" }, cookie)).status).toBe(200);
  await assertCode(await request("/api/auth/me", "GET", undefined, cookie), 401, "UNAUTHENTICATED");
  expect(await env.DB.prepare("SELECT action FROM audit_events WHERE entity_id = ? AND action = 'STAFF_DEPARTURE'")
    .bind(staffId).first("action")).toBe("STAFF_DEPARTURE");
});

it("enforces separate account and IP windows with temporary recovery", async () => {
  const now = Date.now();
  for (let index = 0; index < 5; index++) {
    const attempt = await reserveLogin(env.DB, "limited", "test-source", now);
    if (!attempt) throw new Error("Request limited early");
    await finishLogin(env.DB, "limited", attempt, true, now);
  }
  expect(await reserveLogin(env.DB, "limited", "another-source", now + 1)).toBeNull();
  expect(await reserveLogin(env.DB, "limited", "another-source", now + 900_001)).toBeTruthy();
  for (let index = 0; index < 30; index++) {
    expect(await reserveLogin(env.DB, "account-" + index, "limited-source", now)).toBeTruthy();
  }
  expect(await reserveLogin(env.DB, "another-account", "limited-source", now + 1)).toBeNull();
  expect(await reserveLogin(env.DB, "another-account", "limited-source", now + 900_001)).toBeTruthy();
});
