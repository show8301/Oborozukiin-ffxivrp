import {applyD1Migrations} from 'cloudflare:test';
import {env} from 'cloudflare:workers';
import {expect,it} from 'vitest';
it('0012 upgrades populated 0011 preserving accounts, orders, images, payroll and legacy schedule data',async()=>{
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,11));
 const staff=crypto.randomUUID(),user=crypto.randomUUID(),scene=crypto.randomUUID(),customer=crypto.randomUUID(),order=crypto.randomUUID(),settlement=crypto.randomUUID(),media=crypto.randomUUID();
 await env.DB.batch([
 env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?,'合成舊店員','舊暱稱','MANAGER',0,0)").bind(staff),
 env.DB.prepare("INSERT INTO users(id,username,username_key,password_hash,staff_id,created_at,updated_at) VALUES(?,'rank-keep','rank-keep','synthetic-old-hash',?,0,0)").bind(user,staff),env.DB.prepare("INSERT INTO user_roles VALUES(?,'STAFF')").bind(user),
 env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,'2032-12-01',1,2,0,'CONFIRMED',?,0,0)").bind(scene,user),
 env.DB.prepare("INSERT INTO customers(id,character_name,name_key,server,created_at,updated_at) VALUES(?,'合成舊客人','legacy','澳丁',0,0)").bind(customer),
 env.DB.prepare("INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,status,cart_json,total,minimum_charge,created_by,created_at,updated_at,completed_at) VALUES(?,?,?,'{}','{}','COMPLETED','[]',123,23,?,0,0,1)").bind(order,customer,scene,user),
 env.DB.prepare("INSERT INTO appointment_sources(order_id,source_type,source_id,menu_item_id,staff_id,quantity,unit_label,amount,snapshot_json) VALUES(?,'MENU','00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000011',?,1,'組',100,'{}')").bind(order,staff),
 env.DB.prepare("INSERT INTO payroll_settlements VALUES(?,?, '2032-12-01',1,'{}',?,1)").bind(settlement,scene,user),env.DB.prepare("INSERT INTO payroll_entries VALUES(?,?, '舊暱稱',70100,0,70100,'{}')").bind(settlement,staff),env.DB.prepare('INSERT INTO payroll_payments VALUES(?,?,70100,?,1)').bind(settlement,staff,user),
 env.DB.prepare("INSERT INTO media_objects(id,menu_item_id,object_key,source_hash,state,byte_size,width,height,created_at) VALUES(?,'00000000-0000-4000-8000-000000000011','synthetic/keep.webp','old','READY',86,2,2,0)").bind(media),env.DB.prepare("INSERT INTO menu_image_slots VALUES('00000000-0000-4000-8000-000000000011',?)").bind(media),
 ]);
 const second=crypto.randomUUID();
 await env.DB.batch([
 env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,'2032-12-01',2,3,0,'PENDING',?,0,0)").bind(second,user),
 env.DB.prepare("INSERT INTO staff_availabilities VALUES(?,?,'MAYBE','保留歷史備註',?,0)").bind(scene,staff,user),
 ]);
 const tables=(await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name<>'d1_migrations' ORDER BY name").all<{name:string}>()).results.map(r=>r.name);
 const before=await Promise.all(tables.map(async t=>(await env.DB.prepare('SELECT * FROM '+t).all()).results));
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS);await applyD1Migrations(env.DB,env.APP_MIGRATIONS);
 for(let i=0;i<tables.length;i++){const after=(await env.DB.prepare('SELECT * FROM '+tables[i]).all()).results;expect(after.map((row,j)=>Object.fromEntries(Object.keys(before[i]![j]??{}).map(k=>[k,row[k]])))).toEqual(before[i]);}
 expect(await env.DB.prepare('SELECT charge_kind,minimum_charge,total FROM orders WHERE id=?').bind(order).first()).toEqual({charge_kind:'MINIMUM',minimum_charge:23,total:123});
 expect(await env.DB.prepare('SELECT calendar_date FROM business_dates WHERE id=?').bind(scene).first('calendar_date')).toBeNull();
 expect(await env.DB.prepare('SELECT count(*) n FROM calendar_policy').first('n')).toBe(1);
 expect(await env.DB.prepare("SELECT count(*) n FROM business_dates WHERE business_date='2032-12-01'").first('n')).toBe(2);
 expect(await env.DB.prepare('SELECT availability,note FROM staff_availabilities').first()).toEqual({availability:'MAYBE',note:'保留歷史備註'});
 expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});
