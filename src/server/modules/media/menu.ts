// Product-specific owner/reference checks share the existing intent → R2 → guarded D1 lifecycle.
import { audit, guardedWrite } from '../../db/writes';
import { ApiError } from '../../http/api';
import type { Actor } from '../../http/api';
import { readItem, versionGuard } from '../menu/repository';
import { retireMedia } from './repository';
type Image = { bytes: Uint8Array; width: number; height: number; sourceHash: string };
export async function putMenuImage(db: D1Database, bucket: Pick<R2Bucket,'put'>, actor: Actor, itemId: string,
  version: number, image: Image, requestId: string, key: string) {
  const item = await readItem(db,itemId);
  if (!item) throw new ApiError('NOT_FOUND');
  const replay = await db.prepare(`SELECT m.id,m.source_hash,m.state,s.media_id,
    EXISTS(SELECT 1 FROM audit_events WHERE entity_id=m.id AND action='MENU_MEDIA_UPLOADED') published
    FROM media_objects m LEFT JOIN menu_image_slots s ON s.media_id=m.id WHERE m.menu_item_id=? AND m.upload_key=?`)
    .bind(itemId,key).first<{ id: string; source_hash: string; state: string; media_id: string | null; published: number }>();
  if (replay) {
    if (replay.source_hash !== image.sourceHash) throw new ApiError('CONFLICT');
    if (replay.media_id) return replay.id;
    if (replay.state !== 'RETIRED' || replay.published) throw new ApiError('CONFLICT');
    await guardedWrite(db,actor,'ADMIN',Date.now(),[
      db.prepare(`UPDATE media_objects SET upload_key=NULL WHERE id=? AND state='RETIRED'
        AND NOT EXISTS(SELECT 1 FROM audit_events WHERE entity_id=? AND action='MENU_MEDIA_UPLOADED')`).bind(replay.id,replay.id),
    ]);
  }
  if (item.version !== version) throw new ApiError('CONFLICT');
  const id = crypto.randomUUID(), now = Date.now(), objectKey = 'menu/' + itemId + '/' + id + '.webp';
  await guardedWrite(db,actor,'ADMIN',now,[
    versionGuard(db,'menu_items',itemId,version),
    db.prepare(`INSERT INTO media_objects(id,menu_item_id,object_key,state,byte_size,width,height,created_at,cleanup_at,upload_key,source_hash)
      VALUES(?,?,?,'PENDING',?,?,?,?,?,?,?)`).bind(id,itemId,objectKey,image.bytes.length,image.width,image.height,now,now+3_600_000,key,image.sourceHash),
    audit(db,actor.id,'MENU_MEDIA_INTENT',id,now,requestId),db.prepare('DELETE FROM media_conflict_guard'),
  ]);
  try {
    await bucket.put(objectKey,image.bytes,{ httpMetadata: { contentType: 'image/webp' } });
    const published = Date.now();
    await guardedWrite(db,actor,'ADMIN',published,[
      versionGuard(db,'menu_items',itemId,version),
      db.prepare(`INSERT INTO media_conflict_guard SELECT EXISTS(SELECT 1 FROM media_objects WHERE id=? AND state='PENDING' AND cleanup_at>?)`).bind(id,published),
      db.prepare("UPDATE media_objects SET state='READY',cleanup_at=NULL WHERE id=?").bind(id),
      db.prepare('DELETE FROM menu_image_slots WHERE menu_item_id=?').bind(itemId),
      ...(item.image_id ? [retireMedia(db,item.image_id,published)] : []),
      db.prepare('INSERT INTO menu_image_slots(menu_item_id,media_id) VALUES(?,?)').bind(itemId,id),
      db.prepare('UPDATE menu_items SET version=version+1,updated_at=? WHERE id=?').bind(published,itemId),
      audit(db,actor.id,'MENU_MEDIA_UPLOADED',id,published,requestId),db.prepare('DELETE FROM media_conflict_guard'),
    ]);
  } catch (error) {
    await db.prepare("UPDATE media_objects SET state='RETIRED',cleanup_at=? WHERE id=? AND state IN ('PENDING','PURGED')").bind(Date.now(),id).run();
    throw error;
  }
  return id;
}
export async function removeMenuImage(db: D1Database, actor: Actor, itemId: string, version: number, requestId: string) {
  const item = await readItem(db,itemId);
  if (!item?.image_id) throw new ApiError('NOT_FOUND');
  const now = Date.now();
  await guardedWrite(db,actor,'ADMIN',now,[versionGuard(db,'menu_items',itemId,version),
    db.prepare('DELETE FROM menu_image_slots WHERE menu_item_id=?').bind(itemId),retireMedia(db,item.image_id,now),
    db.prepare('UPDATE menu_items SET version=version+1,updated_at=? WHERE id=?').bind(now,itemId),
    audit(db,actor.id,'MENU_MEDIA_REMOVED',item.image_id,now,requestId),db.prepare('DELETE FROM media_conflict_guard'),
  ]);
}
