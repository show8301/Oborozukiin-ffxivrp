/* global fetch, AbortSignal, FormData */
import console from 'node:console';
import process from 'node:process';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { ACCOUNT, STAGING_DB, cf } from './cloudflare.mjs';

// Run only AFTER deploying the ordinary, gated Staging build. This lets secret
// deletion operate on the latest active version rather than a historical rollback.
const root = process.argv[2] ?? '.wrangler/free-optimization/staging/';
assert.ok(['.wrangler/free-optimization/staging/', '.wrangler/canvas-pbkdf2/cloud/', '.wrangler/auth-profile/'].includes(root), 'Unexpected restoration directory');
const s = JSON.parse(await readFile(root + 'state.json', 'utf8'));
let settings = await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
assert.equal(settings.bindings.some(b => b.name === 'STAGING_VALIDATION_EXPIRES'), false, 'Close the POC first');
if (settings.bindings.some(b => b.name === 'STAGING_VALIDATION_TOKEN')) {
  await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/secrets/STAGING_VALIDATION_TOKEN`, { method: 'DELETE' });
}
const output = execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'rollback', s.baselineVersion,
  '--config', root + (root.includes('canvas-pbkdf2') || root.includes('auth-profile') ? 'wrangler-10000.json' : 'wrangler.json'), '--name', 'oborozuki-staging', '--message', 'Restore baseline after Free optimization POC', '--yes'],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
assert.ok(output.includes(s.baselineVersion), 'Rollback did not report the baseline version');
settings = await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
if (settings.observability?.enabled) {
  const form = new FormData(); form.set('settings', JSON.stringify({ observability: { enabled: false } }));
  await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`, { method: 'PATCH', body: form });
  settings = await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
}
assert.deepEqual(settings.bindings.map(b => b.name).sort(), ['ASSETS_BUCKET', 'DB', 'STATIC_CONTENT']);
assert.equal(settings.bindings.find(b => b.name === 'DB').id, STAGING_DB);
assert.equal(settings.bindings.find(b => b.name === 'ASSETS_BUCKET').bucket_name, 'oborozuki-staging');
const deployment = await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/deployments`);
assert.equal(deployment.deployments[0].versions[0].version_id, s.baselineVersion);
const requests = [];
for (const [path, method, expected] of [
  ['/api/health', 'GET', 200], ['/api/auth/login', 'POST', 503],
  ['/api/staff-portal/avatar', 'PUT', 503], ['/__validation/status', 'POST', 404],
]) {
  const response = await fetch('https://dev.oborozuki-in.net' + path, { method,
    headers: { Authorization: 'Bearer ' + s.token }, signal: AbortSignal.timeout(30000) });
  await response.arrayBuffer(); assert.equal(response.status, expected, path);
  requests.push({ path, method, status: response.status });
}
const rows = await cf(`/accounts/${ACCOUNT}/d1/database/${STAGING_DB}/query`, { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sql: 'SELECT (SELECT count(*) FROM users) users,(SELECT count(*) FROM staff_profiles) staff,(SELECT count(*) FROM sessions) sessions,(SELECT count(*) FROM media_objects) media,(SELECT count(*) FROM audit_events) audit,(SELECT count(*) FROM login_attempts) attempts,(SELECT count(*) FROM login_blocks) blocks,(SELECT count(*) FROM d1_migrations) migrations;' }) });
assert.deepEqual(rows[0].results, [{ users: 0, staff: 0, sessions: 0, media: 0, audit: 0, attempts: 0, blocks: 0, migrations: 3 }]);
const result = { run: s.run, version: s.baselineVersion, bindings: settings.bindings.map(b => ({ name: b.name, type: b.type })),
  observability: settings.observability ?? { enabled: false }, requests, counts: rows[0].results };
await writeFile(root + 'restored.json', JSON.stringify(result, null, 2), { mode: 0o600 });
console.log(JSON.stringify(result));
