import {applyD1Migrations} from 'cloudflare:test';
import {env} from 'cloudflare:workers';
import {it,expect} from 'vitest';
import {seedUser,migrate} from './phase-two-fixture';
import {createSession,findActor} from '../../src/server/modules/auth/repository';
import {readOrder} from '../../src/server/modules/pos/repository';

const db=env.DB;
const sql=(query:string,...args:(string|number)[])=>db.prepare(query).bind(...args);
async function user(name:string,roles:string[],staff:string|null=null){
 const id=await seedUser(name,roles,staff);
 const hash=crypto.randomUUID();
 await createSession(db,id,1,hash,Date.now()).run();
 return (await findActor(db,hash,Date.now()))!;
}
async function setup(){
 const admin=await user('guest-admin',['ADMIN']);
 const pos=await user('guest-pos',['POS_OPERATOR']);
 await sql("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES('night','2035-01-01',1,2,0,'CONFIRMED',?,0,0)",admin.id).run();
 for(const name of ['a','b','c']){
  await sql("INSERT INTO customers(id,character_name,name_key,server,created_at,updated_at) VALUES(?,?,?,'澳丁',0,0)",name,name,name).run();
 }
 return {admin,pos};
}
it('upgrades 0014 without changing ordinary OPEN, completed, void history or payroll',async()=>{
 await applyD1Migrations(db,env.APP_MIGRATIONS.slice(0,14));
 const {admin}=await setup();
 await sql("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES('prior','2034-12-31',-2,-1,-3,'CONFIRMED',?,0,0)",admin.id).run();
 for(const state of ['OPEN','COMPLETED','VOIDED']){
  await sql("INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,status,created_by,created_at,updated_at,total,minimum_charge) VALUES(?,'a','night','{}','{}',?,?,0,0,123,123)",state,state,admin.id).run();
 }
 await sql("INSERT INTO order_events VALUES('log','VOIDED',?,'VOID','{}',1)",admin.id).run();
 await sql("INSERT INTO pos_operations VALUES('op',?,'{}','OPEN',1)",admin.id).run();
 await sql("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES('old','old','old','FRONT_DESK',0,0)").run();
 await sql("INSERT INTO appointment_sources(order_id,source_type,source_id,menu_item_id,staff_id,quantity,unit_label,amount,snapshot_json) SELECT 'COMPLETED','MENU',id,id,'old',1,'次',123,'{}' FROM menu_items LIMIT 1").run();
 await sql("INSERT INTO payroll_settlements VALUES('s','prior','2034-12-31',1,'{}',?,1)",admin.id).run();
 await sql("INSERT INTO payroll_entries VALUES('s','old','old',123,0,123,'{}')").run();
 await sql("INSERT INTO payroll_payments VALUES('s','old',123,?,2)",admin.id).run();
 const snapshot=()=>db.batch(['order_events','user_roles','appointment_sources','staff_profiles','pos_operations','payroll_entries','payroll_payments','users','orders','customers','payroll_settlements','payroll_state','ranking_state'].map(t=>sql('SELECT * FROM '+t))).then(rows=>rows.map(r=>r.results));
 const before=await snapshot();
 await migrate();
 expect(await snapshot()).toEqual(before);
 expect((await readOrder(db,'OPEN'))?.total).toBe(123);
 expect(await sql('SELECT mode FROM order_cutover').first('mode')).toBe('LEGACY');
 const change=(mode:string)=>sql('UPDATE order_cutover SET mode=?,revision=revision+1',mode).run();
 await change('DRAIN');
 await expect(change('LIVE')).rejects.toThrow();
 const oldTab=()=>sql("INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,created_by,created_at,updated_at) VALUES('late','b','night','{}','{}',?,0,0)",admin.id).run();
 await expect(oldTab()).rejects.toThrow('media_conflict_cutover');
 expect(await snapshot()).toEqual(before);
 await sql("UPDATE orders SET status='CANCELLED',cancelled_at=1,cancelled_by=? WHERE id='OPEN'",admin.id).run();
 await change('LIVE');
 await expect(oldTab()).rejects.toThrow('media_conflict_cutover');
 expect((await sql('PRAGMA foreign_key_check').all()).results).toEqual([]);
});
