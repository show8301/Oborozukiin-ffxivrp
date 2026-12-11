// Isolated local CLI acceptance using synthetic credentials only.
import assert from "node:assert/strict";
import process from "node:process";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { getPlatformProxy } from "wrangler";
const path = resolve(".wrangler/cli-test-" + randomUUID(), "v3");
const options = { configPath: "wrangler.jsonc", remoteBindings: false, persist: { path } };
const setup = await getPlatformProxy(options);
try {
  for (const migration of await readD1Migrations("migrations")) {
    await setup.env.DB.batch(migration.queries.map((sql) => setup.env.DB.prepare(sql)));
  }
} finally { await setup.dispose(); }
const execute = promisify(execFile);
async function cli(action, target, password, accepted) {
  const child = execute(process.execPath, ["--experimental-strip-types", "scripts/local-admin.mjs", action, target], {
    env: { ...process.env, OBOROZUKI_LOCAL_STATE_PATH: path }, timeout: 20_000,
  });
  child.child.stdin.end(password ?? "");
  let success = true;
  try { await child; } catch { success = false; }
  assert.equal(success, accepted, `CLI ${action} acceptance mismatch`);
}
for (const [index, password] of ["Ab12345", "A1" + "x".repeat(31), "abcdefgh", "12345678"].entries()) {
  await cli(index % 2 ? "recover" : "bootstrap", "synthetic-cli", password, false);
}
await cli("bootstrap", "synthetic-cli", "Ab123456", true);
await cli("bootstrap", "duplicate-cli", "Ab123456", false);
await cli("recover", "active-admin-recovery", "Ab123456", false);
const read = await getPlatformProxy(options);
let id;
try { id = await read.env.DB.prepare("SELECT id FROM users WHERE username_key = 'synthetic-cli'").first("id"); }
finally { await read.dispose(); }
await cli("emergency-disable", id, undefined, true);
await cli("recover", "recovered-cli", "A1" + "x".repeat(30), true);
const check = await getPlatformProxy(options);
try {
  assert.equal(await check.env.DB.prepare("SELECT is_active FROM users WHERE id = ?").bind(id).first("is_active"), 0);
  assert.equal(await check.env.DB.prepare("SELECT must_change_password FROM users WHERE username_key = 'recovered-cli'").first("must_change_password"), 1);
  assert.equal(await check.env.DB.prepare("SELECT count(*) FROM audit_events").first("count(*)"), 3);
} finally { await check.dispose(); }
process.stdout.write("Local CLI: 9 scenarios passed; isolated migration replay and audit verified.\n");
