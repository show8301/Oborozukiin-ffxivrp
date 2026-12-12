import { env } from "cloudflare:workers";
import { reset } from "cloudflare:test";
import { beforeEach, expect, it } from "vitest";
import { app } from "../../src/server";
import { migrate } from "./phase-two-fixture";

const settings = { ...env, LOCAL_PHASE_TWO: undefined, STAGING_AUTH_TRIAL: "enabled",
  STAGING_MEDIA_TRIAL: "enabled", STAGING_PBKDF2_ITERATIONS: "5000" } as unknown as WorkerEnv;
beforeEach(async () => { await reset(); await migrate(); });
it("opens only the exact Staging host, fails closed without 5000, and keeps Production closed", async () => {
  const request = (origin: string, vars = settings) => app.request(origin + "/api/auth/me", {}, vars);
  expect((await request("https://dev.oborozuki-in.net")).status).toBe(401);
  for (const origin of ["https://oborozuki-in.net", "https://oborozuki-staging.workers.dev", "https://evil.example"]) {
    expect((await request(origin)).status).toBe(503);
  }
  for (const vars of [{ STAGING_AUTH_TRIAL: "disabled" }, { STAGING_PBKDF2_ITERATIONS: undefined }, { STAGING_PBKDF2_ITERATIONS: "2500" }]) {
    expect((await request("https://dev.oborozuki-in.net", { ...settings, ...vars } as WorkerEnv)).status).toBe(503);
  }
});
it("independently closes images while retaining authenticated backend enforcement", async () => {
  const origin = "https://dev.oborozuki-in.net";
  const put = (vars: WorkerEnv) => app.request(origin + "/api/staff-portal/avatar", { method: "PUT", headers: { Origin: origin } }, vars);
  expect((await put(settings)).status).toBe(401);
  const closed = { ...settings, STAGING_MEDIA_TRIAL: "disabled" } as WorkerEnv;
  expect((await put(closed)).status).toBe(503);
  expect((await app.request(origin + "/api/auth/me", {}, closed)).status).toBe(401);
  expect((await app.request(origin + "/api/staff-portal/avatar", { method: "PUT", headers: { Origin: "https://evil.example" } }, settings)).status).toBe(403);
});
it("unknown-account login uses explicit Staging PBKDF2 with unified failure instead of a local fallback", async () => {
  const origin = "https://dev.oborozuki-in.net";
  const response = await app.request(origin + "/api/auth/login", { method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.20" },
    body: JSON.stringify({ username: "unknown-trial", password: "Synthetic1!" }) }, settings);
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ error: { code: "INVALID_CREDENTIALS" } });
});
