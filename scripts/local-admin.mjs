import { randomUUID } from "node:crypto";
import process from "node:process";
import { TextDecoder } from "node:util";
import { getPlatformProxy } from "wrangler";
import { validNewPassword } from "../src/shared/password-policy.ts";
import { hashPassword, passwordTestIterations } from "../src/server/modules/auth/password.ts";

const [action, target, ...rest] = process.argv.slice(2);
const creation = action === "bootstrap" || action === "recover";
const validAccount = creation && /^[A-Za-z0-9_.-]{3,64}$/.test(target ?? "");
const validId = action === "emergency-disable" &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(target ?? "");
if (rest.length || (!validAccount && !validId)) {
  process.stderr.write("Usage: local-admin bootstrap|recover <username> or local-admin emergency-disable <user-id>\n");
  process.exit(2);
}

async function readPassword() {
  if (process.stdin.isTTY) {
    throw new Error("Provide the initial password through hidden input piped to stdin.");
  }
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let input = "";
  for await (const chunk of process.stdin) {
    input += decoder.decode(chunk, { stream: true });
    if (input.length > 32) throw new Error("Password length out of range.");
  }
  const password = input + decoder.decode();
  if (!validNewPassword(password)) throw new Error("Password length out of range.");
  return password;
}

async function run() {
  const hash = creation ? await hashPassword(await readPassword(), passwordTestIterations(process.env.OBOROZUKI_KDF_TEST_ITERATIONS)) : null;
  const statePath = process.env.OBOROZUKI_LOCAL_STATE_PATH;
  const proxy = await getPlatformProxy({
    configPath: "wrangler.jsonc",
    remoteBindings: false,
    ...(statePath ? { persist: { path: statePath } } : {}),
  });
  const { DB } = proxy.env;
  try {
    const now = Date.now();
    const actorlessAudit = (event, id) => DB.prepare(`INSERT INTO audit_events
      (id, action, entity_id, occurred_at) VALUES (?, ?, ?, ?)`).bind(randomUUID(), event, id, now);

    if (validId) {
      await DB.batch([
        DB.prepare("INSERT INTO mutation_guard SELECT EXISTS (SELECT 1 FROM users WHERE id = ? AND is_active = 1)").bind(target),
        DB.prepare("UPDATE users SET is_active = 0, emergency_disabled_at = ?, updated_at = ?, credential_version = credential_version + 1 WHERE id = ?").bind(now, now, target),
        actorlessAudit("EMERGENCY_ACCOUNT_DISABLED", target),
        DB.prepare("DELETE FROM mutation_guard"),
      ]);
      process.stdout.write("Local account disabled.\n");
      return;
    }

    const id = randomUUID();
    const activeAdmin = `SELECT 1 FROM users u JOIN user_roles r ON r.user_id = u.id
      WHERE u.is_active = 1 AND r.role_code = 'ADMIN'`;
    const gate = action === "bootstrap"
      ? DB.prepare("INSERT INTO auth_bootstrap (id) VALUES (1)")
      : DB.prepare(`INSERT INTO mutation_guard SELECT EXISTS (SELECT 1 FROM auth_bootstrap)
        AND NOT EXISTS (${activeAdmin})`);
    await DB.batch([
      gate,
      DB.prepare(`INSERT INTO mutation_guard SELECT NOT EXISTS (${activeAdmin})`),
      DB.prepare("INSERT INTO users (id, username, username_key, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(id, target, target.toLowerCase(), hash, now, now),
      DB.prepare("INSERT INTO user_roles (user_id, role_code) VALUES (?, 'ADMIN')").bind(id),
      actorlessAudit(action === "bootstrap" ? "ADMIN_BOOTSTRAPPED" : "ADMIN_RECOVERED", id),
      DB.prepare("DELETE FROM mutation_guard"),
    ]);
    process.stdout.write("Local ADMIN created. ID: " + id + "\n");
  } finally {
    await proxy.dispose();
  }
}

try {
  await run();
} catch {
  // Wrangler or SQLite error messages can include binding and data details.
  process.stderr.write("Local admin operation failed. Verify local migrations, input, and bootstrap/recovery eligibility.\n");
  process.exitCode = 1;
}
