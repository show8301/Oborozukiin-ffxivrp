import { applyD1Migrations } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { expect, it } from "vitest";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Wrangler exposes bindings via Cloudflare.Env.
  namespace Cloudflare {
    interface Env {
      TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
    }
  }
}

it("serves the Hono health route in workerd", async () => {
  const response = await exports.default.fetch("https://example.invalid/api/health");

  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ data: { status: "ok" } });
});

it("applies and replays a fixture migration on the local D1 binding", async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

  const fixture = await env.DB.prepare("SELECT label FROM smoke_fixture WHERE id = ?")
    .bind(1)
    .first("label");
  expect(fixture).toBe("migration applied");

  const migrations = await env.DB.prepare("SELECT COUNT(*) AS count FROM d1_migrations")
    .first("count");
  expect(migrations).toBe(1);
});

it("round-trips an object through the local R2 binding", async () => {
  const key = `smoke/${crypto.randomUUID()}.txt`;
  const content = "local R2 binding";

  try {
    await env.ASSETS_BUCKET.put(key, content);
    const object = await env.ASSETS_BUCKET.get(key);
    expect(await object?.text()).toBe(content);
  } finally {
    await env.ASSETS_BUCKET.delete(key);
  }
  expect(await env.ASSETS_BUCKET.head(key)).toBeNull();
});
