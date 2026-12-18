import { env, exports } from 'cloudflare:workers';
import { beforeAll, expect, it } from 'vitest';
import { assertCode, LOCAL_ORIGIN, migrate, request, seedUser, signin } from './phase-two-fixture';
import type { ManagedMenu, MenuCategory, MenuItem, PublicMenu } from '../../src/shared/menu';
import { tinyWebp, structuralWebp } from '../fixtures/media';
import { saveItem } from '../../src/server/modules/menu/service';
import { findActor } from '../../src/server/modules/auth/repository';
import { digest } from '../../src/server/modules/auth/password';
import { putMenuImage } from '../../src/server/modules/media/menu';
import { cleanupMedia } from '../../src/server/modules/media/service';
import { RETENTION_MS } from '../../src/server/modules/media/repository';
beforeAll(migrate);
const path = '/api/admin/menu';
const example = (categoryId: string) => ({ categoryId,name:'合成迎賓茶',description:'合成說明',unitLabel:'份',price:0,sortOrder:0,
  isPublic:true,isActive:true,gameItemName:'不得公開道具',internalNote:'不得公開備註',isLimited:true,isRecommended:true });
async function category(cookie: string) {
  const res = await request(path+'/categories','POST',{ id:crypto.randomUUID(),name:'合成分類',sortOrder:0 },cookie);
  expect(res.status).toBe(201); return (await res.json<{ data:MenuCategory }>()).data;
}
async function item(cookie: string,categoryId: string) {
  const res = await request(path+'/items','POST',{ id:crypto.randomUUID(),...example(categoryId) },cookie);
  expect(res.status).toBe(201); return (await res.json<{ data:MenuItem }>()).data;
}
async function readItem(cookie: string,id: string) {
  const res = await request(path,'GET',undefined,cookie);
  return (await res.json<{ data:ManagedMenu }>()).data.items.find(i => i.id === id)!;
}
function upload(cookie: string,id: string,version: number,key = crypto.randomUUID(),bytes = tinyWebp()) {
  return exports.default.fetch(LOCAL_ORIGIN+path+'/items/'+id+'/image',{
    method:'PUT',headers:{ Origin:LOCAL_ORIGIN,Cookie:cookie,'Content-Type':'image/webp','If-Match':String(version),'Idempotency-Key':key },body:bytes,
  });
}
it('enforces ADMIN, forced password and CSRF; validates input and method contract',async () => {
  await seedUser('menu-admin',['ADMIN']); await seedUser('menu-staff',['STAFF']); await seedUser('menu-forced',['ADMIN'],null,true);
  const admin = await signin('menu-admin'),staff = await signin('menu-staff'),forced = await signin('menu-forced');
  await assertCode(await request(path),401,'UNAUTHENTICATED');
  await assertCode(await request(path,'GET',undefined,staff),403,'FORBIDDEN');
  await assertCode(await request(path,'GET',undefined,forced),403,'PASSWORD_CHANGE_REQUIRED');
  await assertCode(await request(path+'/unknown'),404,'NOT_FOUND');
  const unsupported = await request(path+'/categories','PUT');
  expect(unsupported.status).toBe(405); expect(unsupported.headers.get('Allow')).toBe('GET, HEAD, POST');
  const c = await category(admin);
  await assertCode(await request(path+'/items','POST',{ id:crypto.randomUUID(),...example(c.id) },admin,'https://foreign.invalid'),403,'CSRF_REJECTED');
  for (const price of [-1,0.5,Number.MAX_SAFE_INTEGER+1]) await assertCode(await request(path+'/items','POST',{ id:crypto.randomUUID(),...example(c.id),price },admin),400,'VALIDATION_FAILED');
  await assertCode(await request(path+'/categories','POST',{ id:crypto.randomUUID(),name:'  ',sortOrder:0 },admin),400,'VALIDATION_FAILED');
  await assertCode(await request(path+'/items','POST',{ id:crypto.randomUUID(),...example(crypto.randomUUID()) },admin),400,'VALIDATION_FAILED');
  await assertCode(await request(path+'/items','POST',{ id:crypto.randomUUID(),...example(c.id),kind:'RP_LIGHT' },admin),400,'VALIDATION_FAILED');
  const method = await request('/api/public/menu','POST',{}); expect(method.status).toBe(405); expect(method.headers.get('Allow')).toBe('GET, HEAD');
  expect((await request(path+'/items/'+crypto.randomUUID()+'/image','PUT',undefined,staff)).status).toBe(403);
},20000);
it('persists zero Gil, category order, public/active four combinations and safe DTOs; rejects stale concurrent updates and replay duplication',async () => {
  await seedUser('menu-editor',['ADMIN']); const cookie = await signin('menu-editor'); const c = await category(cookie);
  const moved = await request(path+'/categories/'+c.id,'PATCH',{ name:'排序後分類',sortOrder:2,version:c.version },cookie);
  expect(moved.status).toBe(200);
  await assertCode(await request(path+'/categories/'+c.id,'PATCH',{ name:'過期覆蓋',sortOrder:1,version:c.version },cookie),409,'CONFLICT');
  const id = crypto.randomUUID(),body = { id,...example(c.id) };
  expect((await request(path+'/items','POST',body,cookie)).status).toBe(201);
  expect((await request(path+'/items','POST',body,cookie)).status).toBe(201);
  expect(await env.DB.prepare('SELECT count(*) n FROM audit_events WHERE entity_id=? AND action=\'MENU_ITEM_CREATED\'').bind(id).first('n')).toBe(1);
  const original = await readItem(cookie,id); expect(original.price).toBe(0);
  const race = await Promise.all(['勝者一','勝者二'].map(name => request(path+'/items/'+id,'PATCH',{ ...example(c.id),name,version:original.version },cookie)));
  expect(race.map(r => r.status).sort()).toEqual([200,409]);
  for (const isPublic of [false,true]) for (const isActive of [false,true]) {
    const row = await readItem(cookie,id);
    expect((await request(path+'/items/'+id,'PATCH',{ ...example(c.id),isPublic,isActive,version:row.version },cookie)).status).toBe(200);
    const res = await request('/api/public/menu'); const json = await res.json<{ data:PublicMenu }>();
    const visible = json.data.categories.flatMap(c => c.items).find(i => i.id === id);
    expect(!!visible).toBe(isPublic); if (visible) expect(visible.isActive).toBe(isActive);
    expect(JSON.stringify(json)).not.toMatch(/不得公開|internalNote|gameItemName|version|sortOrder/);
  }
  const publicData = (await (await request('/api/public/menu')).json<{ data:PublicMenu }>()).data;
  expect(publicData.categories.flatMap(c => c.items).filter(i => i.kind !== 'GENERAL').map(i => [i.price,i.unitMinutes])).toEqual([[200000,null],[350000,null],[500000,null]]);
});
it('publishes product images, retries safely, hides private URLs and retires old images; R2 failure/concurrent edits keep old image',async () => {
  await seedUser('menu-images',['ADMIN']); const cookie = await signin('menu-images'); const c = await category(cookie),row = await item(cookie,c.id);
  const actor = await findActor(env.DB,await digest(cookie.split('=')[1]!),Date.now()); if (!actor) throw Error('missing actor');
  const first = await upload(cookie,row.id,row.version); expect(first.status).toBe(201);
  const old = (await first.json<{ data:{ id:string } }>()).data.id;
  expect((await request('/api/media/'+old)).status).toBe(200);
  let current = await readItem(cookie,row.id);
  await request(path+'/items/'+row.id,'PATCH',{ ...example(c.id),isPublic:false,version:current.version },cookie);
  expect((await request('/api/media/'+old)).status).toBe(404); expect((await request('/api/media/'+old,'GET',undefined,cookie)).status).toBe(200);
  current = await readItem(cookie,row.id);
  const image = { bytes:tinyWebp(),width:2,height:2,sourceHash:'synthetic-failure' },key = crypto.randomUUID();
  await expect(putMenuImage(env.DB,{ put:async () => { throw Error('R2 unavailable'); } },actor,row.id,current.version,image,crypto.randomUUID(),key)).rejects.toThrow('R2 unavailable');
  expect((await readItem(cookie,row.id)).imageId).toBe(old);
  const newer = await putMenuImage(env.DB,env.ASSETS_BUCKET,actor,row.id,current.version,image,crypto.randomUUID(),key);
  expect(await putMenuImage(env.DB,env.ASSETS_BUCKET,actor,row.id,current.version,image,crypto.randomUUID(),key)).toBe(newer);
  expect((await request('/api/media/'+old,'GET',undefined,cookie)).status).toBe(404);
  const retired = await env.DB.prepare('SELECT cleanup_at,object_key FROM media_objects WHERE id=?').bind(old).first<{ cleanup_at:number;object_key:string }>();
  expect(retired!.cleanup_at-Date.now()).toBeGreaterThan(RETENTION_MS-5000); expect(await env.ASSETS_BUCKET.head(retired!.object_key)).not.toBeNull();
  current = await readItem(cookie,row.id);
  const bucket = { put:async (...args:Parameters<R2Bucket['put']>) => { const result = await env.ASSETS_BUCKET.put(...args); await request(path+'/items/'+row.id,'PATCH',{ ...example(c.id),name:'並發管理修改',version:current.version },cookie); return result; } };
  await expect(putMenuImage(env.DB,bucket,actor,row.id,current.version,image,crypto.randomUUID(),crypto.randomUUID())).rejects.toMatchObject({ code:'CONFLICT' });
  expect((await readItem(cookie,row.id)).imageId).toBe(newer);
  current = await readItem(cookie,row.id);
  const boundary = await upload(cookie,row.id,current.version,crypto.randomUUID(),structuralWebp(4096,2)); expect(boundary.status).toBe(201);
  await assertCode(await upload(cookie,row.id,current.version,crypto.randomUUID(),structuralWebp(4097,2)),413,'PAYLOAD_TOO_LARGE');
  current = await readItem(cookie,row.id);
  expect((await request(path+'/items/'+row.id+'/image','DELETE',{ version:current.version },cookie)).status).toBe(204);
  await expect(putMenuImage(env.DB,env.ASSETS_BUCKET,actor,row.id,current.version,image,crypto.randomUUID(),key)).rejects.toMatchObject({ code:'CONFLICT' });
  // Revoking ADMIN during R2 I/O must prevent publication, not merely hide the UI.
  await seedUser('menu-image-backup',['ADMIN']);
  current = await readItem(cookie,row.id);
  const revokedBucket = { put:async (...args:Parameters<R2Bucket['put']>) => {
    const result = await env.ASSETS_BUCKET.put(...args);
    await env.DB.prepare("DELETE FROM user_roles WHERE user_id=? AND role_code='ADMIN'").bind(actor.id).run();
    return result;
  } };
  await expect(putMenuImage(env.DB,revokedBucket,actor,row.id,current.version,image,crypto.randomUUID(),crypto.randomUUID())).rejects.toMatchObject({ code:'FORBIDDEN' });
  expect(await env.DB.prepare('SELECT media_id FROM menu_image_slots WHERE menu_item_id=?').bind(row.id).first('media_id')).toBeNull();
  await cleanupMedia(env.DB,env.ASSETS_BUCKET,Date.now()+RETENTION_MS+5000);
  expect(await env.ASSETS_BUCKET.head(retired!.object_key)).toBeNull();
},20000);

it('returns this committed write snapshot when another administrator edits immediately afterward',async () => {
  await seedUser('menu-snapshot',['ADMIN']); const cookie = await signin('menu-snapshot');
  const c = await category(cookie),row = await item(cookie,c.id);
  const actor = await findActor(env.DB,await digest(cookie.split('=')[1]!),Date.now()); if (!actor) throw Error('missing actor');
  const interleaved = new Proxy(env.DB,{
    get(target,property) {
      if (property === 'batch') return async (statements:D1PreparedStatement[]) => {
        const result = await target.batch(statements);
        await target.prepare("UPDATE menu_items SET name='另一位管理者',version=version+1 WHERE id=?").bind(row.id).run();
        return result;
      };
      const value:unknown = Reflect.get(target,property);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const result = await saveItem(interleaved,actor,row.id,{ ...example(c.id),name:'本次修改' },row.version,crypto.randomUUID());
  expect(result.name).toBe('本次修改'); expect(result.version).toBe(row.version+1);
  const latest = await readItem(cookie,row.id); expect(latest.name).toBe('另一位管理者'); expect(latest.version).toBe(row.version+2);
  await assertCode(await request(path+'/items/'+row.id,'PATCH',{ ...example(c.id),name:'重試不可覆蓋',version:result.version },cookie),409,'CONFLICT');
});

it('explicit image display saves independently, preserves slot/R2 and legacy updates; never affects POS eligibility',async()=>{
  await seedUser('menu-toggle',['ADMIN']); const cookie=await signin('menu-toggle'),c=await category(cookie),row=await item(cookie,c.id);
  expect(row.showImage).toBe(true);
  expect((await upload(cookie,row.id,row.version)).status).toBe(201);
  let current=await readItem(cookie,row.id); const media=current.imageId!;
  const original=await env.DB.prepare('SELECT * FROM media_objects WHERE id=?').bind(media).first();
  const publicItem=async()=>((await (await request('/api/public/menu')).json<{data:PublicMenu}>()).data.categories.flatMap(c=>c.items).find(i=>i.id===row.id)!);
  expect((await publicItem()).imageId).toBe(media);
  await assertCode(await request(path+'/items/'+row.id,'PATCH',{...example(c.id),version:current.version,showImage:'false'},cookie),400,'VALIDATION_FAILED');
  const previous=current.version;
  expect((await request(path+'/items/'+row.id,'PATCH',{...example(c.id),version:current.version,showImage:false},cookie)).status).toBe(200);
  current=await readItem(cookie,row.id);expect(current).toMatchObject({showImage:false,imageId:media,isActive:true,isPublic:true,price:0});
  expect((await publicItem()).imageId).toBeNull();
  expect((await request('/api/media/'+media)).status).toBe(200);
  expect((await env.DB.prepare('SELECT * FROM media_objects WHERE id=?').bind(media).first())).toEqual(original);
  await assertCode(await request(path+'/items/'+row.id,'PATCH',{...example(c.id),version:previous,showImage:true},cookie),409,'CONFLICT');
  // Older clients that omit the new field must preserve a saved false.
  expect((await request(path+'/items/'+row.id,'PATCH',{...example(c.id),version:current.version},cookie)).status).toBe(200);
  current=await readItem(cookie,row.id);expect(current.showImage).toBe(false);
  const catalog=await (await request('/api/pos/catalog','GET',undefined,cookie)).json<{data:{items:{id:string;price:number}[]}}>();
  expect(catalog.data.items.find(i=>i.id===row.id)?.price).toBe(0);
  expect((await request(path+'/items/'+row.id,'PATCH',{...example(c.id),version:current.version,showImage:true},cookie)).status).toBe(200);
  expect((await publicItem()).imageId).toBe(media);
});
