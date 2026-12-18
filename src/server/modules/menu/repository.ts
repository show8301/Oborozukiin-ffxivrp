import type { MenuCategory, MenuItem, MenuKind } from '../../../shared/menu';
export type CategoryRow = { id: string; name: string; sort_order: number; version: number };
export type ItemRow = {
  id: string; category_id: string; name: string; description: string; price: number; unit_label: string; kind: MenuKind;
  service_code: import('../../../shared/services').ServiceCode | null; is_appointment: number; sort_order: number; is_public: number; is_active: number; game_item_name: string; internal_note: string;
  show_image: number; is_limited: number; is_recommended: number; version: number; image_id: string | null;
};
const itemSelect = `SELECT i.*, s.media_id AS image_id FROM menu_items i LEFT JOIN menu_image_slots s ON s.menu_item_id=i.id`;
export async function listCategories(db: D1Database) {
  return (await db.prepare('SELECT id,name,sort_order,version FROM menu_categories ORDER BY sort_order,id').all<CategoryRow>()).results;
}
export async function listItems(db: D1Database, publicOnly = false) {
  return (await db.prepare(itemSelect + ' WHERE ?=0 OR i.is_public=1 ORDER BY i.sort_order,i.id').bind(Number(publicOnly)).all<ItemRow>()).results;
}
export function readItem(db: D1Database, id: string) { return db.prepare(itemSelect + ' WHERE i.id=?').bind(id).first<ItemRow>(); }
export function readCategory(db: D1Database, id: string) {
  return db.prepare('SELECT id,name,sort_order,version FROM menu_categories WHERE id=?').bind(id).first<CategoryRow>();
}
export function categoryDto(row: CategoryRow): MenuCategory {
  return { id: row.id, name: row.name, sortOrder: row.sort_order, version: row.version };
}
export function itemDto(row: ItemRow): MenuItem {
  return { id: row.id, categoryId: row.category_id, name: row.name, description: row.description, price: row.price,
    serviceCode: row.service_code, unitLabel: row.unit_label, isAppointment: !!row.is_appointment, kind: row.kind, unitMinutes: null, sortOrder: row.sort_order,
    showImage: !!row.show_image, isPublic: !!row.is_public, isActive: !!row.is_active, gameItemName: row.game_item_name, internalNote: row.internal_note,
    isLimited: !!row.is_limited, isRecommended: !!row.is_recommended, version: row.version, imageId: row.image_id };
}
export function versionGuard(db: D1Database, table: 'menu_items' | 'menu_categories', id: string, version: number) {
  return db.prepare(`INSERT INTO media_conflict_guard SELECT EXISTS(SELECT 1 FROM ${table} WHERE id=? AND version=?)`).bind(id, version);
}
