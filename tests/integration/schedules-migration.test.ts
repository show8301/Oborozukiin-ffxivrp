import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { expect,it } from 'vitest';
import { assertCode,request,seedUser,signin } from './phase-two-fixture';
it('upgrades populated 0004 without changing accounts, staff, roles, sessions, menu or image references; keeps triggers and foreign keys',async()=>{
  await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,4));
  const now=Date.now(),staffId=crypto.randomUUID(),mediaId=crypto.randomUUID();
  await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?,'既有店員','既有','SERVER',?,?)").bind(staffId,now,now).run();
  await seedUser('existing-schedule-admin',['ADMIN']);await seedUser('existing-schedule-staff',['STAFF'],staffId);
  const admin=await signin('existing-schedule-admin'),staff=await signin('existing-schedule-staff');
  await env.DB.batch([
    env.DB.prepare("INSERT INTO media_objects(id,staff_id,object_key,source_hash,state,byte_size,width,height,created_at) VALUES(?,?,'synthetic/keep.webp','keep','READY',86,2,2,?)").bind(mediaId,staffId,now),
    env.DB.prepare('INSERT INTO staff_image_slots VALUES(?,0,?)').bind(staffId,mediaId),
  ]);
  const tables=['staff_profiles','users','user_roles','sessions','media_objects','staff_image_slots','menu_categories','menu_items','menu_image_slots','audit_events'];
  async function snapshot(){return Promise.all(tables.map(async t=>(await env.DB.prepare('SELECT * FROM '+t).all()).results));}
  const before=await snapshot();await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,6));await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,6));
  expect(await snapshot()).toEqual(before);expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  // Preservation above targets 0005/0006; current API requires the latest schema.
  await applyD1Migrations(env.DB,env.APP_MIGRATIONS);
  expect((await request('/api/admin/staff/'+staffId,'PATCH',{position:'FRONT_DESK',isPublic:true},admin)).status).toBe(200);
  const publicStaff=await request('/api/public/staff');expect(await publicStaff.json()).toMatchObject({data:{FRONT_DESK:[{id:staffId,position:'FRONT_DESK',avatarId:mediaId}]}});
  expect((await env.DB.prepare('SELECT role_code FROM user_roles r JOIN users u ON u.id=r.user_id WHERE u.staff_id=?').bind(staffId).all()).results).toEqual([{role_code:'STAFF'}]);
  await assertCode(await request('/api/admin/schedules','GET',undefined,staff),403,'FORBIDDEN');
  await expect(env.DB.prepare("UPDATE staff_profiles SET position='INVALID' WHERE id=?").bind(staffId).run()).rejects.toThrow();
  await expect(env.DB.prepare('DELETE FROM staff_profiles WHERE id=?').bind(staffId).run()).rejects.toThrow();
  expect((await request('/api/admin/staff/'+staffId,'PATCH',{employmentStatus:'DEPARTED'},admin)).status).toBe(200);
  await assertCode(await request('/api/auth/me','GET',undefined,staff),401,'UNAUTHENTICATED');
  await expect(env.DB.prepare("DELETE FROM user_roles WHERE role_code='ADMIN'").run()).rejects.toThrow('LAST_ADMIN');
});
