// Isolated CLI smoke only; no remote credentials or actual person is created.
import assert from 'node:assert/strict';
import process from 'node:process';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { getPlatformProxy } from 'wrangler';
import { readD1Migrations } from '@cloudflare/vitest-plugin';

process.env.WRANGLER_WRITE_LOGS = 'false';
const path = resolve('.wrangler/production-bootstrap-test-' + randomUUID(), 'v3');
const proxyOptions = { configPath: 'wrangler.jsonc', remoteBindings: false, persist: { path } };
const setup = await getPlatformProxy(proxyOptions);
try {
  for (const migration of await readD1Migrations('migrations')) await setup.env.DB.batch(migration.queries.map(sql => setup.env.DB.prepare(sql)));
} finally { await setup.dispose(); }
const execute = promisify(execFile);
async function cli(args, password, accepted) {
  const child = execute(process.execPath, ['--experimental-strip-types', 'scripts/production-admin.mjs', ...args], {
    env: { ...process.env, CLOUDFLARE_API_TOKEN: '', CLOUDFLARE_API_KEY: '' }, timeout: 30_000,
  });
  child.child.stdin.end(password);
  let result, succeeded = true;
  try { result = await child; }
  catch (error) { succeeded = false; result = error; }
  assert.equal(succeeded, accepted);
  assert.ok(!(result.stdout + result.stderr).includes(password));
  assert.ok(!(result.stdout + result.stderr).includes('pbkdf2-sha256$'));
}
await cli(['--production'], 'SyntheticTemporary1!', false);
await cli(['--production', '--apply', '--confirm', 'oborozuki-staging'], 'SyntheticTemporary1!', false);
await cli(['--local', path], 'short1', false);
await cli(['--local', path], 'SyntheticTemporary1!', true);
const reader = await getPlatformProxy(proxyOptions);
let before;
try { before = await reader.env.DB.prepare('SELECT password_hash FROM users').first('password_hash'); }
finally { await reader.dispose(); }
await cli(['--local', path], 'AnotherTemporary2!', true);
const verify = await getPlatformProxy(proxyOptions);
try {
  assert.equal(await verify.env.DB.prepare('SELECT count(*) n FROM users').first('n'), 1);
  assert.equal(await verify.env.DB.prepare('SELECT count(*) n FROM staff_profiles').first('n'), 1);
  assert.equal(await verify.env.DB.prepare('SELECT count(*) n FROM user_roles').first('n'), 3);
  assert.equal(await verify.env.DB.prepare('SELECT count(*) n FROM audit_events').first('n'), 2);
  assert.equal(await verify.env.DB.prepare('SELECT password_hash FROM users').first('password_hash'), before);
  assert.match(before, /^pbkdf2-sha256\$v=1\$i=5000\$/);
} finally { await verify.dispose(); }
process.stdout.write('Production initializer: 5 isolated CLI cases passed; remote path not executed.\n');
