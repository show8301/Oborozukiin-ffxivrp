import {applyD1Migrations} from 'cloudflare:test';
import {env} from 'cloudflare:workers';
import {expect,it} from 'vitest';
it('0008 upgrade preserves old snapshots, minute sources, identities, media and prices; new schema supports monetary personal sources',async()=>{
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,8));
 const user=crypto.randomUUID(),staff=crypto.randomUUID(),customer=crypto.randomUUID(),schedule=crypto.randomUUID(),order=crypto.randomUUID();
 const snapshot=JSON.stringify({menuItemId:'00000000-0000-4000-8000-000000000011',staffId:staff,name:'舊輕RP',quantity:2,unitPrice:200000,unitMinutes:20,isAppointment:true,staffName:'原店員'});
 await env.DB.batch([
 env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,services_json,created_at,updated_at) VALUES(?,'舊角色','原店員','SERVER','[\"不轉收費\"]',0,0)").bind(staff),
 env.DB.prepare("INSERT INTO users(id,username,username_key,password_hash,staff_id,created_at,updated_at) VALUES(?,'keep9','keep9','legacy-hash',?,0,0)").bind(user,staff),
 env.DB.prepare("INSERT INTO user_roles VALUES(?,'STAFF')").bind(user),
 env.DB.prepare("INSERT INTO customers(id,character_name,name_key,server,created_at,updated_at) VALUES(?,'舊客','舊客','澳丁',0,0)").bind(customer),
 env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,created_by,created_at,updated_at) VALUES(?,'2030-10-10',100,200,50,?,0,0)").bind(schedule,user),
 env.DB.prepare("INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,status,cart_json,total,created_by,created_at,updated_at) VALUES(?,?,?,'{}','{}','COMPLETED',?,400000,?,0,0)").bind(order,customer,schedule,'['+snapshot+']',user),
 env.DB.prepare("INSERT INTO appointment_sources VALUES(?,'00000000-0000-4000-8000-000000000011',?,2,20,400000,?)").bind(order,staff,snapshot),
 ]);
 const protectedTables=['users','user_roles','customers','orders','business_dates','menu_categories','media_objects','staff_image_slots','menu_image_slots','order_events','pos_operations'];
 const before=await Promise.all(protectedTables.map(t=>env.DB.prepare('SELECT * FROM '+t).all()));const items=(await env.DB.prepare('SELECT * FROM menu_items').all()).results;
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,9));await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,9));
 for(let n=0;n<protectedTables.length;n++)expect((await env.DB.prepare('SELECT * FROM '+protectedTables[n]).all()).results).toEqual(before[n]!.results);
 for(const item of items){const after=await env.DB.prepare('SELECT * FROM menu_items WHERE id=?').bind(item.id).first();for(const key of ['id','price','name','category_id','unit_label','kind'])expect(after![key]).toBe(item[key]);}
 expect(await env.DB.prepare('SELECT services_json FROM staff_profiles WHERE id=?').bind(staff).first('services_json')).toBe('["不轉收費"]');
 expect(await env.DB.prepare('SELECT count(*) n FROM personal_services').first('n')).toBe(0);
 expect(await env.DB.prepare('SELECT source_type,source_id,unit_minutes,unit_label,quantity,amount,snapshot_json FROM appointment_sources').first()).toEqual({source_type:'MENU',source_id:'00000000-0000-4000-8000-000000000011',unit_minutes:20,unit_label:'每節 20 分鐘',quantity:2,amount:400000,snapshot_json:snapshot});
 expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
 expect(await env.DB.prepare('SELECT count(*) n FROM menu_items WHERE service_code IS NOT NULL').first('n')).toBe(6);
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS);expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});
