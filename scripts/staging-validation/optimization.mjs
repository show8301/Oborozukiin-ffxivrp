/* global fetch, AbortSignal, performance, document, File, createImageBitmap */
import console from 'node:console';
import process from 'node:process';
import { TextEncoder, TextDecoder } from 'node:util';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { ACCOUNT, STAGING_DB, cf } from './cloudflare.mjs';
import { hashPassword } from '../../src/server/modules/auth/password.ts';

const root = '.wrangler/free-optimization/staging/';
const mode = process.argv[2];
await mkdir(root, { recursive: true });
const query = (sql) => cf(`/accounts/${ACCOUNT}/d1/database/${STAGING_DB}/query`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sql }),
});
const save = (name, value) => writeFile(root + name, JSON.stringify(value, null, 2), { mode: 0o600 });
const load = async (name) => JSON.parse(await readFile(root + name, 'utf8'));

if (mode === 'prepare') {
  // Never overwrite an earlier run's evidence or credentials.
  assert.equal(await readFile(root + 'state.json').then(() => true, () => false), false, 'Run already prepared');
  const settings = await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
  const deployments = await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/deployments`);
  assert.equal(settings.bindings.find(b => b.name === 'DB')?.id, STAGING_DB);
  assert.equal(settings.bindings.find(b => b.name === 'ASSETS_BUCKET')?.bucket_name, 'oborozuki-staging');
  assert.equal(settings.bindings.some(b => b.name.startsWith('STAGING_VALIDATION')), false);
  const before = await query('SELECT (SELECT count(*) FROM users) users,(SELECT count(*) FROM staff_profiles) staff,(SELECT count(*) FROM media_objects) media;');
  assert.deepEqual(before[0].results, [{ users: 0, staff: 0, media: 0 }], 'Staging no longer empty: preserve data and review first');
  const state = {
    token: randomBytes(32).toString('base64url'), adminToken: randomBytes(32).toString('base64url'),
    userToken: randomBytes(32).toString('base64url'), run: 'opt-' + randomUUID().slice(0,8),
    admin: randomUUID(), staff: randomUUID(), user: randomUUID(), profile: randomUUID(),
    expires: Date.now() + 120 * 60_000, baselineVersion: deployments.deployments[0].versions[0].version_id,
  };
  await save('baseline.json', { settings, deployments, before });
  await save('state.json', state);
  await save('hash.json', { hash: await hashPassword('SyntheticCloud1!') });
  await save('secrets.json', { STAGING_VALIDATION_TOKEN: state.token });
  const config = {
    name: 'oborozuki-staging', account_id: ACCOUNT, main: resolve('src/server/validation/entry.ts'),
    compatibility_date: '2026-12-09', workers_dev: true, preview_urls: false,
    routes: [{ pattern: 'dev.oborozuki-in.net', custom_domain: true }],
    assets: { directory: resolve('dist/client'), binding: 'STATIC_CONTENT', not_found_handling: 'none',
      run_worker_first: ['/api', '/api/*', '/__validation/*'] },
    d1_databases: [{ binding: 'DB', database_id: STAGING_DB, database_name: 'oborozuki-staging', migrations_dir: resolve('migrations') }],
    r2_buckets: [{ binding: 'ASSETS_BUCKET', bucket_name: 'oborozuki-staging' }],
    images: { binding: 'LOCAL_IMAGES' },
    observability: { enabled: true, logs: { invocation_logs: true, head_sampling_rate: 1 } },
  };
  config.vars = { STAGING_VALIDATION_EXPIRES: String(state.expires), VALIDATION_RUN: state.run,
    VALIDATION_ADMIN: state.admin, VALIDATION_STAFF: state.staff, VALIDATION_USER: state.user, VALIDATION_PROFILE: state.profile };
  await save('wrangler.json', config);
  console.log(JSON.stringify({ run: state.run, worker: config.name, baseline: state.baselineVersion, expires: new Date(state.expires).toISOString() }));
} else if (mode === 'browser') {
  const result = await build({ entryPoints: ['src/client/features/staff/prepare-image.ts'], bundle: true, write: false, format: 'iife', globalName: 'ImagePreparation' });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: result.outputFiles[0].text });
    const records = [];
    for (const [name, width, height, type, edge, noise] of [
      ['avatar', 2000, 1500, 'image/jpeg', 1600, false],
      ['large', 6000, 4000, 'image/jpeg', 1600, false],
      ['gallery', 2400, 1800, 'image/png', 2048, true],
      ['gallery-small', 1600, 1200, 'image/png', 2048, true],
      ['product', 1800, 1200, 'image/webp', 1200, false],
    ]) {
      const image = await page.evaluate(async ({ width, height, type, edge, noise }) => {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d');
        if (noise) {
          const pixels = context.createImageData(width, height); let value = 123456;
          for (let i = 0; i < pixels.data.length; i += 4) {
            value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
            pixels.data[i] = value & 255; pixels.data[i+1] = (value >>> 8) & 255; pixels.data[i+2] = (value >>> 16) & 255; pixels.data[i+3] = 255;
          }
          context.putImageData(pixels, 0, 0);
        } else {
          const gradient = context.createLinearGradient(0, 0, width, height); gradient.addColorStop(0, '#362142'); gradient.addColorStop(1, '#b6a487');
          context.fillStyle = gradient; context.fillRect(0, 0, width, height);
        }
        const source = await new Promise(resolve => canvas.toBlob(resolve, type, 0.95));
        try {
          const prepared = await globalThis.ImagePreparation.prepareImage(new File([source], 'synthetic', { type }), edge);
          const bitmap = await createImageBitmap(prepared);
          const dimensions = { width: bitmap.width, height: bitmap.height }; bitmap.close();
          return { sourceBytes: source.size, bytes: prepared.size, type: prepared.type, ...dimensions, data: Array.from(new Uint8Array(await prepared.arrayBuffer())) };
        } catch (error) { return { sourceBytes: source.size, error: error.message }; }
      }, { width, height, type, edge, noise });
      const { data, ...metadata } = image;
      if (data) await writeFile(root + name + '.webp', new Uint8Array(data));
      records.push({ name, edge, sourceWidth: width, sourceHeight: height, sourceType: type, ...metadata });
    }
    await save('browser.json', records); console.log(JSON.stringify(records));
  } finally { await browser.close(); }
} else if (mode === 'probe') {
  const s = await load('state.json'); const { hash } = await load('hash.json');
  const records = []; let imageCalls = 0;
  assert.equal(await readFile(root + 'probe.json').then(() => true, () => false), false, 'Do not silently rerun cloud probes');
  async function call(label, path, { json, binary, type, cookie, auth = true, method = 'POST' } = {}) {
    if (binary && ++imageCalls > 40) throw new Error('Image budget exceeded');
    const started = performance.now();
    const response = await fetch('https://dev.oborozuki-in.net' + path + (path.includes('?') ? '&' : '?') + 'sample=' + s.run + '-' + label, {
      method, headers: { Origin: 'https://dev.oborozuki-in.net', ...(auth ? { Authorization: 'Bearer ' + s.token } : {}),
        ...(cookie ? { Cookie: cookie } : {}), ...(binary ? { 'Content-Type': type, 'Idempotency-Key': randomUUID() } : { 'Content-Type': 'application/json' }) },
      body: binary ?? (method === 'POST' || method === 'PUT' ? JSON.stringify(json ?? { hash }) : undefined), signal: AbortSignal.timeout(30_000),
    });
    const raw = await response.arrayBuffer(); const contentType = response.headers.get('content-type') ?? '';
    let body;
    if (contentType.includes('json')) body = JSON.parse(new TextDecoder().decode(raw));
    else if (response.status === 204) body = { empty: true };
    else if (contentType.startsWith('image/')) body = { type: contentType, bytes: raw.byteLength, webp: new TextDecoder().decode(raw.slice(8,12)) === 'WEBP' };
    else body = { platformError: new TextDecoder().decode(raw).includes('1102') ? '1102' : 'non-json' };
    // Never include hashes, tokens, headers or bodies containing credentials in evidence.
    if (body?.data?.hash) body.data = { ...body.data, hash: '[synthetic hash redacted]' };
    const record = { label, path: path.split('?')[0], status: response.status, ray: response.headers.get('cf-ray'), clientElapsedMs: Math.round(performance.now() - started), body };
    records.push(record); await save('probe.json', { run: s.run, imageCalls, records }); console.log(JSON.stringify(record));
    return body;
  }
  try {
    await call('status', '/__validation/status');
    await call('unauthorized', '/__validation/status', { auth: false });
    for (const operation of ['create', 'reset', 'verify', 'wrong', 'unknown']) {
      for (let i = 0; i < 4; i++) await call('wasm-' + operation + '-' + i, '/__validation/wasm-' + operation);
    }
    await Promise.all(Array.from({ length: 4 }, (_, i) => call('wasm-concurrent-' + i, '/__validation/wasm-verify')));
    const browser = await load('browser.json');
    for (const image of browser.filter(x => !x.error)) {
      const binary = new Uint8Array(await readFile(root + image.name + '.webp'));
      for (let i = 0; i < 3; i++) await call('image-' + image.name + '-' + i, '/__validation/image?edge=' + image.edge, { binary, type: 'image/webp' });
    }
    const binary = new Uint8Array(await readFile(root + 'avatar.webp'));
    await Promise.all(Array.from({ length: 3 }, (_, i) => call('image-concurrent-' + i, '/__validation/image', { binary, type: 'image/webp' })));
    for (const [label, bytes, type] of [
      ['truncated', binary.slice(0,30), 'image/webp'], ['wrong-mime', binary, 'image/png'],
      ['svg', new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/svg+xml'],
      ['oversize', new Uint8Array(20_000_001), 'image/webp'],
    ]) await call('image-reject-' + label, '/__validation/image', { binary: bytes, type });
    const seeded = await call('setup', '/__validation/setup', { json: { hash, adminToken: s.adminToken, userToken: s.userToken } });
    assert.ok(seeded.data?.userId, 'Cannot seed controlled fixtures');
    const owner = '__Host-oborozuki_session=' + s.userToken;
    const uploaded = await call('r2-upload', '/api/staff-portal/avatar', { binary, type: 'image/webp', method: 'PUT', cookie: owner });
    const id = uploaded.data?.id;
    if (id) {
      await call('r2-private-owner', '/api/media/' + id, { method: 'GET', cookie: owner });
      await call('r2-private-anonymous', '/api/media/' + id, { method: 'GET', auth: false });
      await call('r2-remove', '/api/staff-portal/avatar', { method: 'DELETE', cookie: owner });
      await call('r2-removed-owner', '/api/media/' + id, { method: 'GET', cookie: owner });
      await call('retention', '/__validation/media-retention');
    }
  } finally {
    await call('cleanup', '/__validation/cleanup');
    const counts = await query('SELECT (SELECT count(*) FROM users) users,(SELECT count(*) FROM staff_profiles) staff,(SELECT count(*) FROM sessions) sessions,(SELECT count(*) FROM media_objects) media,(SELECT count(*) FROM audit_events) audit;');
    await save('cleanup.json', counts[0].results);
    console.log(JSON.stringify({ cleanup: counts[0].results, imageCalls }));
  }
} else throw new Error('Use prepare, browser, or probe');
