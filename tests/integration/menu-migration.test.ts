import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { expect,it } from 'vitest';
it('upgrades 0003 with populated account/session/audit/media/slots unchanged and permits current 4096px policy',async () => {
  await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,3));
  const now = Date.now(),staff = crypto.randomUUID(),user = crypto.randomUUID(),media = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?,'既有店員','既有','SERVER',?,?)").bind(staff,now,now),
    env.DB.prepare("INSERT INTO users(id,username,username_key,password_hash,staff_id,created_at,updated_at) VALUES(?,'preserved','preserved','synthetic-old-hash',?,?,?)").bind(user,staff,now,now),
    env.DB.prepare("INSERT INTO user_roles VALUES(?,'STAFF')").bind(user),
    env.DB.prepare('INSERT INTO sessions(token_hash,user_id,credential_version,created_at,expires_at) VALUES(?,?,1,?,?)').bind('synthetic-session',user,now,now+86400000),
    env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,entity_id,occurred_at) VALUES(?,?,'SYNTHETIC_EXISTING',?,?)").bind(crypto.randomUUID(),user,staff,now),
    env.DB.prepare("INSERT INTO media_objects(id,staff_id,object_key,source_hash,state,byte_size,width,height,created_at,cleanup_at) VALUES(?,?,'synthetic/old.webp','old-source','READY',86,2,2,?,NULL)").bind(media,staff,now),
    env.DB.prepare('INSERT INTO staff_image_slots VALUES(?,0,?)').bind(staff,media),
  ]);
  const tables = ['users','staff_profiles','user_roles','sessions','audit_events','staff_image_slots'] as const;
  const snapshot = async () => Promise.all(tables.map(t => env.DB.prepare('SELECT * FROM '+t).all()));
  const before = (await snapshot()).map(r => r.results);
  const oldMedia = await env.DB.prepare('SELECT * FROM media_objects').all();
  await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,4)); await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,4));
  expect((await snapshot()).map(r => r.results)).toEqual(before);
  const after = await env.DB.prepare('SELECT * FROM media_objects').all();
  expect(after.results.map(({ menu_item_id,...row }) => { expect(menu_item_id).toBeNull(); return row; })).toEqual(oldMedia.results);
  expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  await env.DB.prepare('UPDATE media_objects SET width=4096,height=4096 WHERE id=?').bind(media).run();
  await expect(env.DB.prepare('UPDATE media_objects SET width=4097 WHERE id=?').bind(media).run()).rejects.toThrow();
  expect(await env.DB.prepare('SELECT count(*) n FROM menu_items').first('n')).toBe(6);
  // Also check all later migrations preserve the original populated columns.
  await applyD1Migrations(env.DB,env.APP_MIGRATIONS);
  const latest=(await snapshot()).map(r=>r.results);
  expect(latest.map((rows,i)=>rows.map(row=>Object.fromEntries(Object.keys(before[i]![0]!).map(k=>[k,row[k]]))))).toEqual(before);
  expect(await env.DB.prepare('SELECT version,offerings_json FROM staff_profiles WHERE id=?').bind(staff).first()).toEqual({version:1,offerings_json:'[]'});
  expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});
