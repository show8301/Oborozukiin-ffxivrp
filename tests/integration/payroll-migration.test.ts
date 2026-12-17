import {applyD1Migrations} from 'cloudflare:test';
import {env} from 'cloudflare:workers';
import {expect,it} from 'vitest';
it('populated 0009 upgrade preserves every old column, role, snapshot, image and relationship; new positions do not grant roles',async()=>{
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,9));const id=crypto.randomUUID(),user=crypto.randomUUID();
 await env.DB.batch([env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,services_json,offerings_json,created_at,updated_at) VALUES(?,'合成既有經理','既有','MANAGER','[\"舊服務\"]','[\"OUTING\"]',0,0)").bind(id),env.DB.prepare("INSERT INTO users(id,username,username_key,password_hash,staff_id,created_at,updated_at) VALUES(?,'pay-keep','pay-keep','synthetic-legacy',?,0,0)").bind(user,id),env.DB.prepare("INSERT INTO user_roles VALUES(?,'STAFF')").bind(user)]);
 const tables=['staff_profiles','users','user_roles','sessions','menu_categories','menu_items','customers','orders','business_dates','media_objects','staff_image_slots','menu_image_slots','personal_services','appointment_sources'];
 const before=await Promise.all(tables.map(async t=>(await env.DB.prepare('SELECT * FROM '+t).all()).results));
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS);await applyD1Migrations(env.DB,env.APP_MIGRATIONS);
 for(let i=0;i<tables.length;i++){const after=(await env.DB.prepare('SELECT * FROM '+tables[i]).all()).results;expect(after.map((r,j)=>Object.fromEntries(Object.keys(before[i]![j]??{}).map(k=>[k,r[k]])))).toEqual(before[i]);}
 for(const position of ['OWNER','DEPUTY','MANAGER','FRONT_DESK','SERVER','APPOINTMENT','PART_TIME']){await env.DB.prepare('UPDATE staff_profiles SET position=? WHERE id=?').bind(position,id).run();expect((await env.DB.prepare('SELECT role_code FROM user_roles WHERE user_id=?').bind(user).all()).results).toEqual([{role_code:'STAFF'}]);}
 await env.DB.prepare("UPDATE staff_profiles SET employment_status='DEPARTED' WHERE id=?").bind(id).run();expect(await env.DB.prepare('SELECT is_active FROM users WHERE id=?').bind(user).first('is_active')).toBe(0);
 expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});
