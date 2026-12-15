import {applyD1Migrations} from 'cloudflare:test';
import {env} from 'cloudflare:workers';
import {expect,it} from 'vitest';
it('0007 -> 0008 preserves existing data and allows multiple OPEN without removing customer identity uniqueness',async()=>{
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,7));
 const user=crypto.randomUUID(),customer=crypto.randomUUID(),schedule=crypto.randomUUID(),order=crypto.randomUUID();
 await env.DB.batch([
 env.DB.prepare("INSERT INTO users(id,username,username_key,password_hash,created_at,updated_at) VALUES(?,'keep-8','keep-8','synthetic',0,0)").bind(user),
 env.DB.prepare("INSERT INTO user_roles VALUES(?,'POS_OPERATOR')").bind(user),
 env.DB.prepare("INSERT INTO customers(id,character_name,name_key,server,created_at,updated_at) VALUES(?,'合成既有','合成既有','澳丁',0,0)").bind(customer),
 env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,created_by,created_at,updated_at) VALUES(?,'2030-10-10',100,200,50,?,0,0)").bind(schedule,user),
 env.DB.prepare("INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,cart_json,total,created_by,created_at,updated_at) VALUES(?,?,?,'{}','{}','[]',0,?,0,0)").bind(order,customer,schedule,user),
 ]);
 const tables=['users','user_roles','staff_profiles','customers','orders','business_dates','menu_items','menu_categories','media_objects','staff_image_slots','menu_image_slots','order_events','appointment_sources','pos_operations','ranking_state'];const before=await Promise.all(tables.map(t=>env.DB.prepare('SELECT * FROM '+t).all()));
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,8));await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,8));
 for(let i=0;i<tables.length;i++)expect((await env.DB.prepare('SELECT * FROM '+tables[i]).all()).results).toEqual(before[i]!.results);
 expect(await env.DB.prepare("SELECT count(*) n FROM sqlite_master WHERE name='orders_one_open'").first('n')).toBe(0);
 await env.DB.prepare('INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,created_by,created_at,updated_at) SELECT ?,customer_id,schedule_id,schedule_json,customer_json,created_by,created_at,updated_at FROM orders WHERE id=?').bind(crypto.randomUUID(),order).run();expect(await env.DB.prepare('SELECT count(*) n FROM orders WHERE customer_id=?').bind(customer).first('n')).toBe(2);
 await expect(env.DB.prepare("INSERT INTO customers(id,character_name,name_key,server,created_at,updated_at) VALUES(?,'合成既有','合成既有','澳丁',0,0)").bind(crypto.randomUUID()).run()).rejects.toThrow();expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});
