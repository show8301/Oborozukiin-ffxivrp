import {beforeAll,expect,it} from 'vitest';
import {applyD1Migrations} from 'cloudflare:test';
import {env} from 'cloudflare:workers';
import {seedUser,signin,request,assertCode} from './phase-two-fixture';
import type {PersonalService} from '../../src/shared/services';
import type {PosCatalog} from '../../src/shared/pos';
type Profile={id:string;version:number;personalServices:PersonalService[]};
const staff=crypto.randomUUID();
let cookie:string;
const services=[{id:'ffffffff-ffff-4fff-8fff-ffffffffffff',name:'先加入',price:5,unitLabel:'次'},{id:'00000000-0000-4000-8000-000000000099',name:'後加入',price:9,unitLabel:'組'}];
async function get<T>(path:string){const r=await request(path,'GET',undefined,cookie);expect(r.status).toBe(200);return (await r.json() as {data:T}).data;}
beforeAll(async()=>{
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS.slice(0,12));
 await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,is_public,created_at,updated_at) VALUES(?,'合成排序','合成排序','SERVER',1,0,0)").bind(staff).run();
 for(const s of services)await env.DB.prepare('INSERT INTO personal_services(id,staff_id,name,price,unit_label,created_at,updated_at) VALUES(?,?,?,?,?,0,0)').bind(s.id,staff,s.name,s.price,s.unitLabel).run();
 await applyD1Migrations(env.DB,env.APP_MIGRATIONS);
 await seedUser('service-sort',['STAFF','POS_OPERATOR'],staff);cookie=await signin('service-sort');
});
it('upgrades without replacing IDs/content; saves array order consistently; stale writes preserve order',async()=>{
 const profile=await get<Profile>('/api/staff-portal/profile');
 expect(profile.personalServices).toEqual([...services].reverse()); // legacy index order
 const patch=(version:number,personalServices:PersonalService[])=>request('/api/staff-portal/profile','PATCH',{version,personalServices},cookie);
 expect((await patch(profile.version,services)).status).toBe(200);
 const own=await get<Profile>('/api/staff-portal/profile');expect(own.personalServices).toEqual(services);
 expect((await get<Profile>('/api/public/staff/'+staff)).personalServices).toEqual(services);
 const list=await get<Record<string,Profile[]>>('/api/public/staff');expect(Object.values(list).flat().find(s=>s.id===staff)?.personalServices).toEqual(services);
 const catalog=await get<PosCatalog>('/api/pos/catalog');expect(catalog.staff.find(s=>s.id===staff)?.personalServices?.map(({id,name,price,unitLabel})=>({id,name,price,unitLabel}))).toEqual(services);
 expect((await patch(own.version,[...services].reverse())).status).toBe(200);
 await assertCode(await patch(own.version,services),409,'CONFLICT');
 expect((await get<Profile>('/api/staff-portal/profile')).personalServices).toEqual([...services].reverse());
 const current=await get<Profile>('/api/staff-portal/profile');
 expect((await request('/api/staff-portal/profile','PATCH',{version:current.version,introduction:'只改介紹'},cookie)).status).toBe(200);
 expect((await get<Profile>('/api/staff-portal/profile')).personalServices).toEqual([...services].reverse());
 expect(await env.DB.prepare('PRAGMA foreign_key_check').all().then(r=>r.results)).toEqual([]);
});
