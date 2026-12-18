import { audit, guardedWrite } from '../../db/writes';
import { ApiError } from '../../http/api';
import type { Actor } from '../../http/api';
import type { PublicMenu, PublicMenuItem } from '../../../shared/menu';
import type { CategoryRow, ItemRow } from "./repository";
import { categoryDto, itemDto, listCategories, listItems, readCategory, readItem, versionGuard } from './repository';
export type CategoryInput = { name: string; sortOrder: number };
export type ItemInput = { categoryId: string; name: string; description: string; unitLabel: string; price: number; sortOrder: number;
  showImage?: boolean; serviceCode?: import('../../../shared/services').ServiceCode | null; isAppointment?: boolean; isActive: boolean; isPublic: boolean; gameItemName: string; internalNote: string; isLimited: boolean; isRecommended: boolean };
export async function managedMenu(db: D1Database) {
  const [categories, items] = await Promise.all([listCategories(db), listItems(db)]);
  return { categories: categories.map(categoryDto), items: items.map(itemDto) };
}
export async function publicMenu(db: D1Database): Promise<PublicMenu> {
  const [categories, rows] = await Promise.all([listCategories(db), listItems(db, true)]);
  const items: PublicMenuItem[] = rows.map(row => {
    const item = itemDto(row);
    return { id: item.id, categoryId: item.categoryId, name: item.name, description: item.description, price: item.price,
      serviceCode: item.serviceCode, unitLabel: item.unitLabel, isAppointment: item.isAppointment, kind: item.kind, unitMinutes: item.unitMinutes, isActive: item.isActive, imageId: item.showImage ? item.imageId : null,
      isLimited: item.isLimited, isRecommended: item.isRecommended };
  });
  return { categories: categories.map(row => ({ id: row.id, name: row.name, items: items.filter(item => item.categoryId === row.id) }))
    .filter(row => row.items.length) };
}
export async function saveCategory(db: D1Database, actor: Actor, id: string, input: CategoryInput, version: number | null, requestId: string) {
  const existing = await readCategory(db, id);
  if (version === null && existing) {
    if (existing.name === input.name && existing.sort_order === input.sortOrder) return categoryDto(existing);
    throw new ApiError('CONFLICT');
  }
  if (version !== null && !existing) throw new ApiError('NOT_FOUND');
  const now = Date.now();
  const result = await guardedWrite(db, actor, 'ADMIN', now, [
    ...(version === null ? [] : [versionGuard(db, 'menu_categories', id, version)]),
    version === null ? db.prepare('INSERT INTO menu_categories(id,name,sort_order,created_at,updated_at) VALUES(?,?,?,?,?) RETURNING id,name,sort_order,version').bind(id,input.name,input.sortOrder,now,now)
      : db.prepare('UPDATE menu_categories SET name=?,sort_order=?,version=version+1,updated_at=? WHERE id=? RETURNING id,name,sort_order,version').bind(input.name,input.sortOrder,now,id),
    audit(db,actor.id,version === null ? 'MENU_CATEGORY_CREATED' : 'MENU_CATEGORY_UPDATED',id,now,requestId),
    db.prepare('DELETE FROM media_conflict_guard'),
  ]);
  return categoryDto(result[version === null ? 0 : 1]!.results[0] as CategoryRow);
}
export async function saveItem(db: D1Database, actor: Actor, id: string, input: ItemInput, version: number | null, requestId: string) {
  const existing = await readItem(db, id);
  const appointment = input.isAppointment ?? !!existing?.is_appointment;
  const serviceCode = input.serviceCode === undefined ? existing?.service_code ?? null : input.serviceCode;
  if (serviceCode && !appointment) throw new ApiError('VALIDATION_FAILED','serviceCode');
  if (version === null && existing) {
    const dto = itemDto(existing);
    if (Object.entries(input).every(([key,value]) => dto[key as keyof ItemInput] === value)) return dto;
    throw new ApiError('CONFLICT');
  }
  if (version !== null && !existing) throw new ApiError('NOT_FOUND');
  if (!await readCategory(db,input.categoryId)) throw new ApiError('VALIDATION_FAILED','categoryId');
  const now = Date.now();
  const values = [input.categoryId,input.name,input.description,input.unitLabel,input.price,input.sortOrder,Number(input.isActive),Number(input.isPublic),
    input.gameItemName,input.internalNote,Number(input.isLimited),Number(input.isRecommended),Number(appointment),serviceCode,Number(input.showImage ?? existing?.show_image ?? true)];
  const result = await guardedWrite(db,actor,'ADMIN',now,[
    ...(version === null ? [] : [versionGuard(db,'menu_items',id,version)]),
    version === null ? db.prepare(`INSERT INTO menu_items(category_id,name,description,unit_label,price,sort_order,is_active,is_public,game_item_name,internal_note,is_limited,is_recommended,is_appointment,service_code,show_image,id,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING *,NULL AS image_id`).bind(...values,id,now,now)
      : db.prepare(`UPDATE menu_items SET category_id=?,name=?,description=?,unit_label=?,price=?,sort_order=?,is_active=?,is_public=?,game_item_name=?,internal_note=?,is_limited=?,is_recommended=?,is_appointment=?,service_code=?,show_image=?,version=version+1,updated_at=? WHERE id=? RETURNING *,
        (SELECT media_id FROM menu_image_slots WHERE menu_item_id=menu_items.id) AS image_id`).bind(...values,now,id),
    audit(db,actor.id,version === null ? 'MENU_ITEM_CREATED' : 'MENU_ITEM_UPDATED',id,now,requestId),
    db.prepare('DELETE FROM media_conflict_guard'),
  ]);
  return itemDto(result[version === null ? 0 : 1]!.results[0] as ItemRow);
}

export type MenuOrderEntry = { id: string; version: number };
// The complete group is checked and updated in one transaction, including membership.
export async function reorderMenu(db: D1Database, actor: Actor, entries: MenuOrderEntry[], categoryId: string | null, requestId: string) {
  const table = categoryId === null ? 'menu_categories' : 'menu_items';
  const json = JSON.stringify(entries), now = Date.now();
  const scope = categoryId === null ? '1=1' : 'm.category_id=?';
  const groupParams = categoryId === null ? [] : [categoryId];
  await guardedWrite(db,actor,'ADMIN',now,[
    db.prepare(`INSERT INTO media_conflict_guard SELECT (
      (SELECT count(*) FROM ${table} m WHERE ${scope})=json_array_length(?)
      AND NOT EXISTS(SELECT 1 FROM json_each(?) e LEFT JOIN ${table} m ON m.id=json_extract(e.value,'$.id')
        WHERE m.id IS NULL OR m.version<>json_extract(e.value,'$.version') ${categoryId === null ? '' : 'OR m.category_id<>?'}))`)
      .bind(...groupParams,json,json,...groupParams),
    db.prepare(`UPDATE ${table} SET sort_order=(SELECT CAST(e.key AS INTEGER) FROM json_each(?) e WHERE json_extract(e.value,'$.id')=${table}.id),
      version=version+1,updated_at=? WHERE id IN (SELECT json_extract(value,'$.id') FROM json_each(?))
      AND sort_order<>(SELECT CAST(e.key AS INTEGER) FROM json_each(?) e WHERE json_extract(e.value,'$.id')=${table}.id)`)
      .bind(json,now,json,json),
    audit(db,actor.id,categoryId === null ? 'MENU_CATEGORIES_REORDERED' : 'MENU_ITEMS_REORDERED',categoryId ?? 'menu',now,requestId),
    db.prepare('DELETE FROM media_conflict_guard'),
  ]);
}
