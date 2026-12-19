/* global TextDecoder, fetch, AbortSignal, console */
// This script never runs from a build/deploy hook. Remote application requires explicit flags.
import process from 'node:process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { getPlatformProxy } from 'wrangler';
import { bootstrapAdmin } from '../src/server/modules/auth/bootstrap.ts';
import { validNewPassword } from '../src/shared/password-policy.ts';

const account = 'e67ccc61225ef1da4ab08ee258e099ac';
const database = 'fb2e4d70-4bcc-4b34-aefc-15214ea62bf7';
const worker = 'oborozuki-production';
const args = process.argv.slice(2);
const local = args.length === 2 && args[0] === '--local' && args[1];
const production = args.join(' ') === '--production --apply --confirm oborozuki-production';

async function readPassword() {
  if (process.stdin.isTTY) throw new Error('Use hidden input piped to stdin');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let password = '';
  for await (const chunk of process.stdin) {
    password += decoder.decode(chunk, { stream: true });
    if (password.length > 32) throw new Error('Invalid password');
  }
  password += decoder.decode();
  if (!validNewPassword(password)) throw new Error('Invalid password');
  return password;
}

async function verifyTarget() {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) throw new Error('Supply an authorized token via the environment');
  async function get(path) {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/${path}`, {
      headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(20_000),
    });
    const body = await response.json();
    if (!response.ok || !body.success) throw new Error('Target verification failed');
    return body.result;
  }
  const [db, settings] = await Promise.all([get(`d1/database/${database}`), get(`workers/scripts/${worker}/settings`)]);
  const binding = settings.bindings.find(item => item.name === 'DB');
  const value = name => settings.bindings.find(item => item.type === 'plain_text' && item.name === name)?.text;
  if (db.uuid !== database || db.name !== worker || binding?.type !== 'd1' || binding.id !== database ||
      value('DEPLOYMENT_ENV') !== 'production' || value('PRODUCTION_AUTH_ENABLED') !== 'enabled' ||
      value('PRODUCTION_PBKDF2_ITERATIONS') !== '5000') throw new Error('Target mismatch');
}

async function run() {
  if (!local && !production) throw new Error('Usage: --local .wrangler/production-bootstrap-test-<id> OR --production --apply --confirm oborozuki-production');
  if (local && !resolve(local).startsWith(resolve('.wrangler') + '/production-bootstrap-test-')) throw new Error('Local state must be isolated');
  const password = await readPassword();
  let proxy, directory;
  try {
    if (production) {
      await verifyTarget();
      directory = await mkdtemp(join(tmpdir(), 'oborozuki-bootstrap-'));
      const configPath = join(directory, 'wrangler.json');
      // No password/hash or application code is written to this temporary config.
      await writeFile(configPath, JSON.stringify({ name: worker, account_id: account, compatibility_date: '2026-12-09',
        d1_databases: [{ binding: 'DB', database_name: worker, database_id: database, remote: true }] }), { mode: 0o600 });
      proxy = await getPlatformProxy({ configPath, remoteBindings: true, persist: false });
    } else {
      proxy = await getPlatformProxy({ configPath: 'wrangler.jsonc', remoteBindings: false, persist: { path: local } });
    }
    const input = production ? { username: 'show8301', characterName: '真的很爆開', nickname: '真的很爆開' }
      : { username: 'synthetic-bootstrap', characterName: '合成初始化副店長', nickname: '合成初始化副店長' };
    const result = await bootstrapAdmin(proxy.env.DB, input, password);
    process.stdout.write(`${production ? 'Production' : 'Isolated local'} initialization ${result.created ? 'completed' : 'already completed; unchanged'}.\n`);
  } finally {
    await proxy?.dispose();
    if (directory) await rm(directory, { recursive: true, force: true });
  }
}

// Prevent Wrangler diagnostics from emitting SQL bindings, hashes or credentials.
process.env.WRANGLER_WRITE_LOGS = 'false';
process.env.WRANGLER_SEND_METRICS = 'false';
console.log = () => {};
console.warn = () => {};
console.error = () => {};
try { await run(); }
catch {
  process.stderr.write('Initialization refused or failed. Verify target, migrations, authorization and hidden password input. No secrets are printed.\n');
  process.exitCode = 1;
}
