/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { app } from '../../src/server';
import { CONTENT_SECURITY_POLICY } from '../../src/server/http/security-headers';

it('uses the same security policy for hosted static assets, SPA responses and API errors', async () => {
  const file = readFileSync('public/_headers', 'utf8');
  expect(file).toContain('Content-Security-Policy: ' + CONTENT_SECURITY_POLICY);
  const expected = { 'content-security-policy': CONTENT_SECURITY_POLICY, 'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' };
  const env = { STATIC_CONTENT: { fetch: async () => new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } }) } } as unknown as WorkerEnv;
  for (const path of ['/login', '/api/health', '/api/unknown', '/assets/unknown.js']) {
    const response = await app.request('https://oborozuki-in.net' + path, { headers: { Accept: 'text/html' } }, env);
    for (const [name,value] of Object.entries(expected)) expect(response.headers.get(name), `${path} ${name}`).toBe(value);
  }
});
