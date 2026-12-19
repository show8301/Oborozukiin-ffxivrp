import { env } from 'cloudflare:workers';
import { reset } from 'cloudflare:test';
import { beforeEach, expect, it } from 'vitest';
import { app } from '../../src/server';
import worker from '../../src/server';
import { bootstrapAdmin } from '../../src/server/modules/auth/bootstrap';
import { hashPassword } from '../../src/server/modules/auth/password';
import { migrate } from './phase-two-fixture';
import { tinyWebp } from '../fixtures/media';

const origin = 'https://oborozuki-in.net';
const settings = { ...env, LOCAL_PHASE_TWO: undefined, DEPLOYMENT_ENV: 'production',
  PRODUCTION_AUTH_ENABLED: 'enabled', PRODUCTION_MEDIA_ENABLED: 'enabled',
  PRODUCTION_PBKDF2_ITERATIONS: '5000', MEDIA_CLEANUP_ENABLED: 'enabled' } as unknown as WorkerEnv;
const input = { username: 'synthetic-production', characterName: '合成副店長', nickname: '合成副店長' };
const temporary = 'SyntheticTemporary1!';
const current = 'SyntheticChanged2!';
function request(path: string, method = 'GET', body?: object, cookie?: string, vars = settings) {
  return app.request(origin + path, { method, headers: { Origin: origin, 'CF-Connecting-IP': '192.0.2.81',
    ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}) }, vars);
}
beforeEach(async () => { await reset(); await migrate(); });

it('fails closed on wrong host/environment/iterations and independently disables images', async () => {
  expect((await request('/api/auth/me')).status).toBe(401);
  for (const host of ['https://dev.oborozuki-in.net', 'https://evil.example', 'http://oborozuki-in.net', 'https://oborozuki-in.net:444']) {
    expect((await app.request(host + '/api/auth/me', {}, settings)).status).toBe(503);
  }
  for (const change of [{ DEPLOYMENT_ENV: 'staging' }, { PRODUCTION_AUTH_ENABLED: undefined },
    { PRODUCTION_PBKDF2_ITERATIONS: undefined }, { PRODUCTION_PBKDF2_ITERATIONS: '2500' }]) {
    expect((await request('/api/auth/me', 'GET', undefined, undefined, { ...settings, ...change } as WorkerEnv)).status).toBe(503);
  }
  expect((await request('/api/staff-portal/avatar', 'PUT')).status).toBe(401);
  expect((await request('/api/staff-portal/avatar', 'PUT', undefined, undefined,
    { ...settings, PRODUCTION_MEDIA_ENABLED: 'disabled' } as WorkerEnv)).status).toBe(503);
  expect((await app.request(origin + '/api/auth/login', { method: 'POST', headers: { Origin: 'https://evil.example' } }, settings)).status).toBe(403);
});

it('atomically bootstraps once, forces change, uses formal PBKDF2 and grants the complete configured access', async () => {
  const results = await Promise.all([bootstrapAdmin(env.DB, input, temporary), bootstrapAdmin(env.DB, input, temporary)]);
  expect(results.map(result => result.created).sort()).toEqual([false, true]);
  expect(results[0]!.id).toBe(results[1]!.id);
  const row = await env.DB.prepare('SELECT password_hash,staff_id FROM users').first<{ password_hash: string; staff_id: string }>();
  expect(row?.password_hash).toMatch(/^pbkdf2-sha256\$v=1\$i=5000\$/);
  expect(await env.DB.prepare('SELECT position,is_public,employment_status FROM staff_profiles').first()).toEqual({ position: 'DEPUTY', is_public: 0, employment_status: 'ACTIVE' });
  expect(await env.DB.prepare('SELECT count(*) n FROM audit_events').first('n')).toBe(2);
  let response = await request('/api/auth/login', 'POST', { username: input.username, password: temporary });
  expect(response.status).toBe(200);
  expect(response.headers.get('set-cookie')).toContain('__Host-oborozuki_session=');
  expect(response.headers.get('set-cookie')).toContain('Secure');
  let cookie = response.headers.get('set-cookie')!.split(';')[0]!;
  expect((await request('/api/payroll/schedules', 'GET', undefined, cookie)).status).toBe(403);
  response = await request('/api/auth/change-password', 'POST', { currentPassword: temporary, newPassword: current }, cookie);
  expect(response.status).toBe(204);
  expect((await request('/api/auth/me', 'GET', undefined, cookie)).status).toBe(401);
  response = await request('/api/auth/login', 'POST', { username: input.username, password: current });
  cookie = response.headers.get('set-cookie')!.split(';')[0]!;
  expect((await request('/api/auth/me', 'GET', undefined, cookie)).status).toBe(200);
  const me = await (await request('/api/auth/me', 'GET', undefined, cookie)).json<{ data: { roles: string[]; payrollManager: boolean; staffId: string } }>();
  expect(me.data.roles.sort()).toEqual(['ADMIN', 'POS_OPERATOR', 'STAFF']);
  expect(me.data.payrollManager).toBe(true);
  expect(me.data.staffId).toBe(row!.staff_id);
  for (const path of ['/api/admin/users', '/api/staff-portal/profile', '/api/payroll/schedules', '/api/pos/catalog']) {
    expect((await request(path, 'GET', undefined, cookie)).status, path).toBe(200);
  }
  const afterChange = await env.DB.prepare('SELECT password_hash FROM users').first('password_hash');
  expect((await bootstrapAdmin(env.DB, input, 'AnotherTemporary3!')).created).toBe(false);
  expect(await env.DB.prepare('SELECT password_hash FROM users').first('password_hash')).toBe(afterChange);
});

it('rolls back the complete bootstrap if a later role insertion fails', async () => {
  await env.DB.prepare("DELETE FROM roles WHERE code='STAFF'").run();
  await expect(bootstrapAdmin(env.DB, input, temporary)).rejects.toThrow();
  for (const table of ['auth_bootstrap', 'staff_profiles', 'users', 'user_roles', 'audit_events', 'mutation_guard']) {
    expect(await env.DB.prepare(`SELECT count(*) n FROM ${table}`).first('n'), table).toBe(0);
  }
});

it('does not bootstrap over an existing active ADMIN', async () => {
  const id = crypto.randomUUID(), now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users(id,username,username_key,password_hash,created_at,updated_at) VALUES(?,'existing','existing',?,?,?)")
      .bind(id, await hashPassword(temporary, 5000), now, now),
    env.DB.prepare("INSERT INTO user_roles(user_id,role_code) VALUES(?,'ADMIN')").bind(id),
  ]);
  await expect(bootstrapAdmin(env.DB, input, temporary)).rejects.toThrow();
  expect(await env.DB.prepare('SELECT count(*) n FROM auth_bootstrap').first('n')).toBe(0);
  expect(await env.DB.prepare('SELECT count(*) n FROM staff_profiles').first('n')).toBe(0);
  expect(await env.DB.prepare('SELECT count(*) n FROM users').first('n')).toBe(1);
});

it('hosted scheduled cleanup removes only due unreferenced images and can retry safely', async () => {
  const { staffId } = await bootstrapAdmin(env.DB, input, temporary);
  const now = Date.now();
  for (const [label, state, due] of [['due','RETIRED',now-1],['future','RETIRED',now+86400000],['live','READY',now-1]] as const) {
    const id = crypto.randomUUID();
    await env.DB.prepare(`INSERT INTO media_objects(id,staff_id,object_key,state,source_hash,width,height,byte_size,created_at,cleanup_at)
      VALUES(?,?,?,?,?,2,2,?,?,?)`).bind(id, staffId, label, state, label, tinyWebp().length, now-8*86400000, state === 'READY' ? null : due).run();
    await env.ASSETS_BUCKET.put(label, tinyWebp());
    if (label === 'live') await env.DB.prepare('INSERT INTO staff_image_slots(staff_id,slot,media_id) VALUES(?,0,?)').bind(staffId,id).run();
  }
  // Even an inconsistent retired row must remain protected while an active slot references it.
  await env.DB.prepare("UPDATE media_objects SET state='RETIRED',cleanup_at=? WHERE object_key='live'").bind(now-1).run();
  await worker.scheduled({} as ScheduledController, { ...settings, MEDIA_CLEANUP_ENABLED: 'disabled' } as WorkerEnv);
  expect(await env.ASSETS_BUCKET.head('due')).not.toBeNull();
  await worker.scheduled({} as ScheduledController, settings);
  await worker.scheduled({} as ScheduledController, settings);
  expect(await env.ASSETS_BUCKET.head('due')).toBeNull();
  expect(await env.ASSETS_BUCKET.head('future')).not.toBeNull();
  expect(await env.ASSETS_BUCKET.head('live')).not.toBeNull();
});
