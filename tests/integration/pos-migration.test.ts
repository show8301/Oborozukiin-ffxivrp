import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { expect,it } from 'vitest';
it('0006 to 0007 preserves old fields, users/staff/roles/menu/media/schedules and idempotent ledger',async()=>{
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,6));
 const now=Date.now(),staff=crypto.randomUUID(),media=crypto.randomUUID(),user=crypto.randomUUID(),schedule=crypto.randomUUID();
 await env.DB.batch([
 env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?,'合成舊店員','既有','FRONT_DESK',?,?)").bind(staff,now,now),
 env.DB.prepare("INSERT INTO users(id,username,username_key,password_hash,staff_id,created_at,updated_at) VALUES(?,'keep-pos','keep-pos','synthetic-format',?,?,?)").bind(user,staff,now,now),
 env.DB.prepare("INSERT INTO user_roles VALUES(?,'STAFF')").bind(user),
 env.DB.prepare("INSERT INTO media_objects(id,staff_id,object_key,source_hash,state,byte_size,width,height,created_at) VALUES(?,?,'keep/pos.webp','keep','READY',86,2,2,?)").bind(media,staff,now),
 env.DB.prepare('INSERT INTO staff_image_slots VALUES(?,0,?)').bind(staff,media),
 env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,created_by,created_at,updated_at) VALUES(?,'2030-10-10',100,200,50,?,0,0)").bind(schedule,user),
 ]);
 const tables=['users','user_roles','staff_profiles','media_objects','staff_image_slots','menu_items','menu_categories','menu_image_slots','business_dates'];
 const before=await Promise.all(tables.map(t=>env.DB.prepare('SELECT * FROM '+t).all()));await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,7));await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,7));
 for(let i=0;i<tables.length;i++){const after=(await env.DB.prepare('SELECT * FROM '+tables[i]).all()).results;if(tables[i]==='menu_items'){expect(after.map(({is_appointment,...r})=>{expect(is_appointment).toBe(r.kind==='GENERAL'?0:1);return r;})).toEqual(before[i]!.results);}else expect(after).toEqual(before[i]!.results);}
 expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
 expect((await env.DB.prepare('SELECT * FROM orders').all()).results).toEqual([]);
});
