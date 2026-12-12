import { env } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { reset } from "cloudflare:test";
import { profileDatabase } from "../../src/server/validation/request-profile";
import { migrate, seedUser, LOCAL_ORIGIN } from "./phase-two-fixture";
import { hashPassword, digest } from "../../src/server/modules/auth/password";
import { createSession, findActorWithPassword } from "../../src/server/modules/auth/repository";
import { changePassword } from "../../src/server/modules/auth/service";
import { app } from "../../src/server";

beforeEach(async () => { await reset(); await migrate(); });

async function credentialFixture() {
  const id = await seedUser("cost-staff", ["STAFF"]);
  const hash = await hashPassword("Synthetic1!", 10000);
  await env.DB.prepare("UPDATE users SET password_hash=? WHERE id=?").bind(hash, id).run();
  const token = "s".repeat(43), tokenHash = await digest(token);
  await createSession(env.DB, id, 1, tokenHash, Date.now()).run();
  await createSession(env.DB, id, 1, await digest("other-device"), Date.now()).run();
  return { id, token, tokenHash };
}

it("changes through HTTP in two D1 calls, revokes every device and never exports credential data", async () => {
  const { id, token } = await credentialFixture();
  const { db, calls } = profileDatabase(env.DB);
  const response = await app.request(LOCAL_ORIGIN + "/api/auth/change-password", {
    method: "POST", headers: { Origin: LOCAL_ORIGIN, "Content-Type": "application/json", Cookie: "oborozuki_local_session=" + token },
    body: JSON.stringify({ currentPassword: "Synthetic1!", newPassword: "Synthetic2!" }),
  }, { ...env, DB: db, KDF_TEST_ITERATIONS: "10000" } as WorkerEnv);
  expect(response.status).toBe(204);
  expect(calls.map(c => [c.method, c.statements])).toEqual([["first", 1], ["batch", 4]]);
  expect(await env.DB.prepare("SELECT count(*) n FROM sessions WHERE user_id=? AND revoked_at IS NULL").bind(id).first("n")).toBe(0);
  const actor = await findActorWithPassword(env.DB, await digest("invalid-session"), Date.now());
  expect(actor).toBeNull();
  expect(await response.text()).toBe("");
});

it("rejects a credential snapshot when a reset occurs after Session lookup", async () => {
  const { id, tokenHash } = await credentialFixture();
  const snapshot = await findActorWithPassword(env.DB, tokenHash, Date.now());
  expect(snapshot).not.toBeNull();
  expect(snapshot!.actor).not.toHaveProperty("passwordHash");
  const resetHash = await hashPassword("SyntheticReset1!", 10000);
  await env.DB.prepare("UPDATE users SET password_hash=?, credential_version=credential_version+1, updated_at=? WHERE id=?")
    .bind(resetHash, Date.now(), id).run();
  await expect(changePassword(env.DB, snapshot!.actor, "Synthetic1!", "Synthetic2!", "cost-test", 10000, snapshot!.passwordHash))
    .rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(await env.DB.prepare("SELECT password_hash FROM users WHERE id=?").bind(id).first("password_hash")).toBe(resetHash);
  expect(await env.DB.prepare("SELECT count(*) n FROM audit_events WHERE action='PASSWORD_CHANGED'").first("n")).toBe(0);
});

it("preserves D1 first/bind/batch semantics and exports only metadata, including failed calls", async () => {
  const { db, calls } = profileDatabase(env.DB);
  expect(await db.prepare("SELECT ? AS value").bind("private-fixture").first("value")).toBe("private-fixture");
  expect(await db.prepare("SELECT 1 WHERE 0").first()).toBeNull();
  const result = await db.batch([db.prepare("SELECT ? AS n").bind(7), db.prepare("SELECT 8 AS n")]);
  expect(result.map(value => value.results)).toEqual([[{ n: 7 }], [{ n: 8 }]]);
  expect(calls.map(value => [value.method, value.statements])).toEqual([["first", 1], ["first", 1], ["batch", 2]]);
  expect(calls[0]?.rowsRead).toBeNull(); // first() has no D1 meta: never invent read counts.
  expect(calls[2]?.rowsWritten).toBe(0);
  await expect(db.prepare("SELECT * FROM nonexistent_profile_fixture").all()).rejects.toThrow();
  expect(calls.at(-1)?.rowsRead).toBeNull();
  expect(JSON.stringify(calls)).not.toContain("private-fixture");
  expect(JSON.stringify(calls)).not.toContain("SELECT");
});
