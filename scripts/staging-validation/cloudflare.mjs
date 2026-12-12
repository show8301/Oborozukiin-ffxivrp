/* global fetch, AbortSignal */
import { execFileSync } from 'node:child_process';
import process from 'node:process';
export const ACCOUNT = 'e67ccc61225ef1da4ab08ee258e099ac';
export const STAGING_DB = '48d93de6-899a-4cd5-a627-df77852e599e';
let token;
export async function cf(path, init = {}) {
  if (!token) token = JSON.parse(execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js','auth','token','--json'], { encoding: 'utf8', stdio: ['ignore','pipe','pipe'] })).token;
  const method = init.method ?? 'GET';
  if (method !== 'GET' && !path.startsWith(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging`) &&
    !path.startsWith(`/accounts/${ACCOUNT}/d1/database/${STAGING_DB}/`) &&
    !(method === 'POST' && path === `/accounts/${ACCOUNT}/workers/observability/telemetry/query`)) throw new Error('Validation mutations are restricted to Staging');
  const response = await fetch('https://api.cloudflare.com/client/v4' + path, {
    ...init, headers: { Authorization: 'Bearer ' + token, ...init.headers }, signal: AbortSignal.timeout(30_000),
  });
  const body = await response.json();
  if (!response.ok || !body.success) throw new Error(`Cloudflare ${method} ${path}: ${response.status} ${JSON.stringify(body.errors?.map(e=>({code:e.code,message:e.message})))}`);
  return body.result;
}
