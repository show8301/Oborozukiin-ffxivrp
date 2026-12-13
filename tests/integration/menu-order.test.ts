import { env } from 'cloudflare:workers';
import { beforeAll, expect, it } from 'vitest';
import { assertCode,migrate,request,seedUser,signin } from './phase-two-fixture';
import type { ManagedMenu,PublicMenu } from '../../src/shared/menu';
beforeAll(migrate);
const path = '/api/admin/menu';
const entries = (rows: { id: string; version: number }[]) => rows.map(({ id,version }) => ({ id,version }));
async function read(cookie: string) { return (await (await request(path,'GET',undefined,cookie)).json<{ data: ManagedMenu }>()).data; }
async function setup(name: string) {
  await seedUser(name,['ADMIN']); const cookie = await signin(name),categoryId = crypto.randomUUID();
  expect((await request(path+'/categories','POST',{ id:categoryId,name,sortOrder:0 },cookie)).status).toBe(201);
  for (let i = 0; i < 3; i++) expect((await request(path+'/items','POST',{ id:crypto.randomUUID(),categoryId,name:name+i,description:'',price:0,unitLabel:'份',sortOrder:i,isPublic:true,isActive:true,gameItemName:'',internalNote:'',isLimited:false,isRecommended:false },cookie)).status).toBe(201);
  return { cookie,categoryId };
}
it('validates reorder ADMIN, CSRF, body, methods and complete membership',async () => {
  const { cookie,categoryId } = await setup('order-input');
  await seedUser('order-staff',['STAFF']);const staff = await signin('order-staff');
  const rows = (await read(cookie)).items.filter(row => row.categoryId === categoryId);
  const body = { categoryId,entries:entries(rows) };
  await assertCode(await request(path+'/items/order','PATCH',body),401,'UNAUTHENTICATED');
  await assertCode(await request(path+'/items/order','PATCH',body,staff),403,'FORBIDDEN');
  await assertCode(await request(path+'/items/order','PATCH',body,cookie,'https://foreign.invalid'),403,'CSRF_REJECTED');
  for (const invalid of [[],[body.entries[0],body.entries[0]],[{ id:rows[0]!.id,version:0 }],[{ ...body.entries[0],extra:true }]]) await assertCode(await request(path+'/items/order','PATCH',{ categoryId,entries:invalid },cookie),400,'VALIDATION_FAILED');
  await assertCode(await request(path+'/items/order','PATCH',{ categoryId,entries:body.entries.slice(1) },cookie),409,'CONFLICT');
  const other = (await read(cookie)).items.find(row => row.categoryId !== categoryId)!;
  await assertCode(await request(path+'/items/order','PATCH',{ categoryId,entries:[...body.entries.slice(1),{ id:other.id,version:other.version }] },cookie),409,'CONFLICT');
  const method = await request(path+'/items/order','POST',body,cookie);expect(method.status).toBe(405);expect(method.headers.get('Allow')).toBe('PATCH');
});
it('atomically persists category and same-category item order with public consistency and no field loss',async () => {
  const { cookie,categoryId } = await setup('order-persist');let data = await read(cookie);
  const categoryOrder = entries([...data.categories].reverse());expect((await request(path+'/categories/order','PATCH',{ entries:categoryOrder },cookie)).status).toBe(204);
  data = await read(cookie);expect(data.categories.map(row => row.id)).toEqual(categoryOrder.map(row => row.id));
  const rows = data.items.filter(row => row.categoryId === categoryId),ordered = [...rows].reverse();
  const old = new Map(rows.map(row => [row.id,row]));
  expect((await request(path+'/items/order','PATCH',{ categoryId,entries:entries(ordered) },cookie)).status).toBe(204);
  data = await read(cookie);const current = data.items.filter(row => row.categoryId === categoryId);
  expect(current.map(row => row.id)).toEqual(ordered.map(row => row.id));
  current.forEach((row,index) => { const before = old.get(row.id)!;const { sortOrder,version,...fields } = row;expect({ ...fields,sortOrder:before.sortOrder,version:before.version }).toEqual(before);expect(sortOrder).toBe(index);expect(version).toBe(before.version+Number(before.sortOrder !== index)); });
  const pub = (await (await request('/api/public/menu')).json<{ data:PublicMenu }>()).data;
  expect(pub.categories.map(c => c.id)).toEqual(data.categories.filter(c => data.items.some(i => i.categoryId === c.id && i.isPublic)).map(c => c.id));expect(pub.categories.find(c => c.id === categoryId)!.items.map(i => i.id)).toEqual(current.map(i => i.id));
});
it('rejects a stale group with no partial writes or audit, and detects membership changes',async () => {
  const { cookie,categoryId } = await setup('order-conflict');const data = await read(cookie),rows = data.items.filter(row => row.categoryId === categoryId);
  const first = rows[0]!;await env.DB.prepare("UPDATE menu_items SET name='another admin',version=version+1 WHERE id=?").bind(first.id).run();
  const before = await read(cookie),audits = await env.DB.prepare("SELECT count(*) n FROM audit_events WHERE action='MENU_ITEMS_REORDERED'").first('n');
  await assertCode(await request(path+'/items/order','PATCH',{ categoryId,entries:entries([...rows].reverse()) },cookie),409,'CONFLICT');
  expect(await read(cookie)).toEqual(before);expect(await env.DB.prepare("SELECT count(*) n FROM audit_events WHERE action='MENU_ITEMS_REORDERED'").first('n')).toBe(audits);
  await env.DB.prepare('UPDATE menu_items SET category_id=? WHERE id=?').bind(data.categories.find(c => c.id !== categoryId)!.id,rows[1]!.id).run();
  await assertCode(await request(path+'/items/order','PATCH',{ categoryId,entries:entries(before.items.filter(row => row.categoryId === categoryId)) },cookie),409,'CONFLICT');
  const categories = (await read(cookie)).categories;
  await env.DB.prepare("INSERT INTO menu_categories(id,name,sort_order,created_at,updated_at) VALUES(?,'concurrent category',0,0,0)").bind(crypto.randomUUID()).run();
  await assertCode(await request(path+'/categories/order','PATCH',{ entries:entries(categories) },cookie),409,'CONFLICT');
});
it('rolls back sorting when a later audit write fails and resolves concurrent saves to one winner',async () => {
  const { cookie,categoryId } = await setup('order-failure'),rows = (await read(cookie)).items.filter(row => row.categoryId === categoryId);
  await env.DB.exec("CREATE TRIGGER synthetic_order_failure BEFORE INSERT ON audit_events WHEN NEW.action='MENU_ITEMS_REORDERED' BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;");
  const fail = await request(path+'/items/order','PATCH',{ categoryId,entries:entries([...rows].reverse()) },cookie);expect(fail.status).toBe(500);expect((await read(cookie)).items.filter(row => row.categoryId === categoryId)).toEqual(rows);
  await env.DB.exec('DROP TRIGGER synthetic_order_failure');
  const results = await Promise.all([[...rows].reverse(),[rows[1]!,rows[2]!,rows[0]!]].map(order => request(path+'/items/order','PATCH',{ categoryId,entries:entries(order) },cookie)));
  expect(results.map(r => r.status).sort()).toEqual([204,409]);
  expect(await env.DB.prepare('SELECT count(*) n FROM media_conflict_guard').first('n')).toBe(0);
});
