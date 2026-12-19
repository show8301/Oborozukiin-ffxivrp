import { validNewPassword } from '../../../shared/password-policy.ts';
import { hashPassword } from './password.ts';

export type InitialAdmin = { username: string; characterName: string; nickname: string };

// Shared by the controlled CLI and local D1 tests. There is no HTTP bootstrap route.
export async function bootstrapAdmin(db: D1Database, input: InitialAdmin, password: string) {
  if (!/^[A-Za-z0-9_.-]{3,64}$/.test(input.username) || !validNewPassword(password) ||
      [input.characterName, input.nickname].some(value => !value.trim() || value.length > 100)) {
    throw new Error('Invalid initialization input');
  }
  const key = input.username.toLowerCase();
  const completed = async () => db.prepare(`SELECT u.id, u.staff_id AS staffId FROM users u
    WHERE u.username_key = ? AND u.staff_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth_bootstrap WHERE id = 1)`)
    .bind(key).first<{ id: string; staffId: string }>();
  const existing = await completed();
  if (existing) return { ...existing, created: false };
  const id = crypto.randomUUID(), staffId = crypto.randomUUID(), now = Date.now();
  const hash = await hashPassword(password, 5000);
  try {
    await db.batch([
      db.prepare('INSERT INTO auth_bootstrap(id) VALUES (1)'),
      db.prepare(`INSERT INTO mutation_guard SELECT NOT EXISTS
        (SELECT 1 FROM users u JOIN user_roles r ON r.user_id=u.id WHERE u.is_active=1 AND r.role_code='ADMIN')`),
      db.prepare(`INSERT INTO staff_profiles(id,character_name,nickname,position,is_public,employment_status,created_at,updated_at)
        VALUES(?,?,?,'DEPUTY',0,'ACTIVE',?,?)`).bind(staffId, input.characterName, input.nickname, now, now),
      db.prepare(`INSERT INTO users(id,username,username_key,password_hash,staff_id,must_change_password,created_at,updated_at)
        VALUES(?,?,?,?,?,1,?,?)`).bind(id, input.username, key, hash, staffId, now, now),
      ...['ADMIN', 'POS_OPERATOR', 'STAFF'].map(role => db.prepare('INSERT INTO user_roles(user_id,role_code) VALUES(?,?)').bind(id, role)),
      db.prepare(`INSERT INTO audit_events(id,action,entity_id,occurred_at) VALUES(?,'INITIAL_ADMIN_STAFF_CREATED',?,?)`)
        .bind(crypto.randomUUID(), staffId, now),
      db.prepare(`INSERT INTO audit_events(id,action,entity_id,occurred_at) VALUES(?,'ADMIN_BOOTSTRAPPED',?,?)`)
        .bind(crypto.randomUUID(), id, now),
      db.prepare('DELETE FROM mutation_guard'),
    ]);
    return { id, staffId, created: true };
  } catch {
    // A simultaneous/replayed successful operation must not reset its password or roles.
    const replay = await completed();
    if (replay) return { ...replay, created: false };
    throw new Error('Initialization refused; no existing data overwritten');
  }
}
