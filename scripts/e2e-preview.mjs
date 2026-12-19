// Synthetic, isolated loopback data only. Never imports or changes developer/cloud state.
import process from "node:process";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { getPlatformProxy } from "wrangler";
import { hashPassword } from "../src/server/modules/auth/password.ts";

const state = resolve(".wrangler/e2e-" + randomUUID());
const proxy = await getPlatformProxy({ configPath: "wrangler.jsonc", remoteBindings: false, persist: { path: state + "/v3" } });
try {
  const { DB } = proxy.env;
  for (const migration of await readD1Migrations("migrations")) {
    await DB.batch(migration.queries.map((sql) => DB.prepare(sql)));
  }
  const now = Date.now();
  const id = randomUUID();
  await DB.batch([
    DB.prepare("INSERT INTO users (id, username, username_key, password_hash, must_change_password, created_at, updated_at) VALUES (?, 'e2e-admin', 'e2e-admin', ?, 0, ?, ?)").bind(id, await hashPassword("SyntheticAdmin1!"), now, now),
    DB.prepare("INSERT INTO user_roles (user_id, role_code) VALUES (?, 'ADMIN')").bind(id),
  ]);
} finally { await proxy.dispose(); }
const port = process.env.OBOROZUKI_PREVIEW_PORT ?? '4173';
if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw new Error('Invalid local preview port');
const child = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", port, "--strictPort"], {
  stdio: "inherit", env: { ...process.env, OBOROZUKI_TEST_STATE: state },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => { process.exitCode = code ?? 0; });
