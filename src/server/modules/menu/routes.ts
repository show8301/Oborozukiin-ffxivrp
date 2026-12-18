import { SERVICE_CODES } from '../../../shared/services';
import { Hono } from 'hono';
import { ApiError, requireLocalPhaseTwo, sameOrigin } from '../../http/api';
import type { AppEnv } from '../../http/api';
import { choice, integer, booleanField, idField, jsonObject, textField } from '../../http/validation';
import { requireSession } from '../auth/session';
import { managedMenu, publicMenu, saveCategory, saveItem, reorderMenu } from './service';
const admin = requireSession({ role: 'ADMIN' });
const categoryFields = ['name','sortOrder'];
const itemFields = ['showImage','serviceCode','isAppointment','categoryId','name','description','unitLabel','price','sortOrder','isActive','isPublic','gameItemName','internalNote','isLimited','isRecommended'];
function name(value: unknown) {
  const text = textField(value,'name',1,100).trim();
  if (!text) throw new ApiError('VALIDATION_FAILED','name');
  return text;
}
export const publicMenuRoutes = new Hono<AppEnv>().get('/', async c => c.json({ data: await publicMenu(c.env.DB) }));
export const adminMenuRoutes = new Hono<AppEnv>()
  .get('/',requireLocalPhaseTwo,admin,async c => c.json({ data: await managedMenu(c.env.DB) }))
  .get('/categories',requireLocalPhaseTwo,admin,async c => c.json({ data: (await managedMenu(c.env.DB)).categories }))
  .get('/items',requireLocalPhaseTwo,admin,async c => c.json({ data: (await managedMenu(c.env.DB)).items }));
// Declared exact paths take precedence over /:id in Hono's router.
for (const group of ['categories','items'] as const) {
  adminMenuRoutes.patch('/'+group+'/order',requireLocalPhaseTwo,sameOrigin,admin,async c => {
    const body = await jsonObject(c.req.raw,group === 'items' ? ['entries','categoryId'] : ['entries']);
    if (!Array.isArray(body.entries) || body.entries.length < 1 || body.entries.length > 200) throw new ApiError('VALIDATION_FAILED','entries');
    const entries = body.entries.map((value: unknown) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError('VALIDATION_FAILED','entries');
      const row = value as Record<string,unknown>;
      if (Object.keys(row).length !== 2 || !('id' in row) || !('version' in row)) throw new ApiError('VALIDATION_FAILED','entries');
      return { id: idField(row.id),version: integer(row.version,'version',1) };
    });
    if (new Set(entries.map(row => row.id)).size !== entries.length) throw new ApiError('VALIDATION_FAILED','entries');
    await reorderMenu(c.env.DB,c.get('actor'),entries,group === 'items' ? idField(body.categoryId,'categoryId') : null,c.get('requestId'));
    return c.body(null,204);
  });
}

for (const method of ['post','patch'] as const) {
  const create = method === 'post';
  adminMenuRoutes[method](create ? '/categories' : '/categories/:id',requireLocalPhaseTwo,sameOrigin,admin,async c => {
    const body = await jsonObject(c.req.raw,[...categoryFields,create ? 'id' : 'version']);
    const id = idField(create ? body.id : c.req.param('id'));
    const data = await saveCategory(c.env.DB,c.get('actor'),id,{ name: name(body.name),sortOrder: integer(body.sortOrder,'sortOrder') },
      create ? null : integer(body.version,'version',1),c.get('requestId'));
    if (create) c.header('Location','/api/admin/menu/categories');
    return c.json({ data },create ? 201 : 200);
  });
  adminMenuRoutes[method](create ? '/items' : '/items/:id',requireLocalPhaseTwo,sameOrigin,admin,async c => {
    const body = await jsonObject(c.req.raw,[...itemFields,create ? 'id' : 'version']);
    const id = idField(create ? body.id : c.req.param('id'));
    if (typeof body.unitLabel === 'string' && !body.unitLabel.trim()) throw new ApiError('VALIDATION_FAILED','unitLabel');
    const data = await saveItem(c.env.DB,c.get('actor'),id,{
      ...(body.serviceCode === undefined ? {} : {serviceCode:body.serviceCode===null?null:choice(body.serviceCode,'serviceCode',SERVICE_CODES)}),
      ...(body.isAppointment === undefined ? {} : {isAppointment: !!booleanField(body.isAppointment,'isAppointment')}),
      ...(body.showImage === undefined ? {} : {showImage: !!booleanField(body.showImage,'showImage')}),
      categoryId: idField(body.categoryId,'categoryId'), name: name(body.name), description: textField(body.description,'description',0,4000),
      unitLabel: textField(body.unitLabel,'unitLabel',1,40).trim(),
      price: integer(body.price,'price'), sortOrder: integer(body.sortOrder,'sortOrder'),
      isActive: !!booleanField(body.isActive,'isActive'), isPublic: !!booleanField(body.isPublic,'isPublic'),
      gameItemName: textField(body.gameItemName,'gameItemName',0,200), internalNote: textField(body.internalNote,'internalNote',0,4000),
      isLimited: !!booleanField(body.isLimited,'isLimited'), isRecommended: !!booleanField(body.isRecommended,'isRecommended'),
    },create ? null : integer(body.version,'version',1),c.get('requestId'));
    if (create) c.header('Location','/api/admin/menu/items');
    return c.json({ data },create ? 201 : 200);
  });
}
