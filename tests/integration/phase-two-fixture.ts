import { applyD1Migrations } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { expect } from "vitest";
import { hashPassword } from "../../src/server/modules/auth/password";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Wrangler exposes bindings via Cloudflare.Env.
  namespace Cloudflare {
    interface Env { APP_MIGRATIONS: Parameters<typeof applyD1Migrations>[1]; }
  }
}

export const LOCAL_ORIGIN = "http://127.0.0.1:5173";
export const EXAMPLE_PASSWORD = "synthetic integration password";
export async function migrate() {
  await applyD1Migrations(env.DB, env.APP_MIGRATIONS);
}

export async function seedUser(username: string, roles: string[], staffId: string | null = null, mustChange = false) {
  const id = crypto.randomUUID();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO users
      (id, username, username_key, password_hash, staff_id, must_change_password, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, username, username.toLowerCase(), await hashPassword(EXAMPLE_PASSWORD), staffId, Number(mustChange), now, now),
    ...roles.map((role) => env.DB.prepare("INSERT INTO user_roles (user_id, role_code) VALUES (?, ?)").bind(id, role)),
  ]);
  return id;
}

export function request(path: string, method = "GET", json?: object, cookie?: string, origin = LOCAL_ORIGIN) {
  const headers = new Headers({ Origin: origin });
  if (cookie) headers.set("Cookie", cookie);
  if (json) headers.set("Content-Type", "application/json");
  return exports.default.fetch(LOCAL_ORIGIN + path, { method, headers, body: json && JSON.stringify(json) });
}

export async function assertCode(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(await response.json()).toMatchObject({ error: { code, requestId: response.headers.get("x-request-id") } });
}

export async function signin(username: string, password = EXAMPLE_PASSWORD) {
  const response = await request("/api/auth/login", "POST", { username, password });
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie");
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("Max-Age=86400");
  if (!cookie) throw new Error("Session cookie missing");
  return cookie.split(";")[0] ?? "";
}
