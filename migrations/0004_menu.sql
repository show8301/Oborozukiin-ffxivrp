-- No account/staff rewrites. Category names deliberately not unique; no delete/disable policy.
CREATE TABLE menu_categories (
 id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),
 sort_order INTEGER NOT NULL DEFAULT 0 CHECK(typeof(sort_order)='integer' AND sort_order BETWEEN 0 AND 9007199254740991),
 version INTEGER NOT NULL DEFAULT 1 CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 9007199254740991), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE menu_items (
 id TEXT PRIMARY KEY NOT NULL, category_id TEXT NOT NULL REFERENCES menu_categories(id),
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100), description TEXT NOT NULL DEFAULT '',
 unit_label TEXT NOT NULL DEFAULT '份' CHECK(length(trim(unit_label)) BETWEEN 1 AND 40),
 price INTEGER NOT NULL CHECK(typeof(price)='integer' AND price BETWEEN 0 AND 9007199254740991),
 kind TEXT NOT NULL DEFAULT 'GENERAL' CHECK(kind IN ('GENERAL','RP_LIGHT','RP_MEDIUM','RP_HEAVY')),
 sort_order INTEGER NOT NULL DEFAULT 0 CHECK(typeof(sort_order)='integer' AND sort_order BETWEEN 0 AND 9007199254740991),
 is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
 is_public INTEGER NOT NULL DEFAULT 0 CHECK(is_public IN (0,1)),
 game_item_name TEXT NOT NULL DEFAULT '', internal_note TEXT NOT NULL DEFAULT '',
 is_limited INTEGER NOT NULL DEFAULT 0 CHECK(is_limited IN (0,1)),
 is_recommended INTEGER NOT NULL DEFAULT 0 CHECK(is_recommended IN (0,1)),
 version INTEGER NOT NULL DEFAULT 1 CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 9007199254740991), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX menu_rp_level ON menu_items(kind) WHERE kind <> 'GENERAL';
CREATE INDEX menu_public_order ON menu_items(is_public, category_id, sort_order, id);
CREATE INDEX menu_category_order ON menu_categories(sort_order, id);
INSERT INTO menu_categories VALUES ('00000000-0000-4000-8000-000000000001','指名服務',100,1,0,0);
INSERT INTO menu_items(id,category_id,name,price,kind,sort_order,is_public,created_at,updated_at) VALUES
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','輕 R',200000,'RP_LIGHT',0,1,0,0),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000001','中 R',350000,'RP_MEDIUM',1,1,0,0),
 ('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000001','重 R',500000,'RP_HEAVY',2,1,0,0);

INSERT INTO menu_categories VALUES ('00000000-0000-4000-8000-000000000002','其他服務',101,1,0,0);
INSERT INTO menu_items(id,category_id,name,description,price,unit_label,sort_order,is_public,created_at,updated_at) VALUES
 ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000002','拍攝（無簽繪）','',200000,'3 張',0,1,0,0),
 ('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000002','拍攝（有簽繪）','製作時間：2–3 個工作天',350000,'1 張',1,1,0,0),
 ('00000000-0000-4000-8000-000000000023','00000000-0000-4000-8000-000000000002','帶出場','',350000,'1 節',2,1,0,0);

-- Rebuild only media storage and slots: preserve all IDs, keys, states and references.
CREATE TABLE saved_staff_image_slots AS SELECT * FROM staff_image_slots;
DROP TABLE staff_image_slots;
CREATE TABLE media_objects_next (
 id TEXT PRIMARY KEY NOT NULL,
 staff_id TEXT REFERENCES staff_profiles(id) ON DELETE RESTRICT,
 menu_item_id TEXT REFERENCES menu_items(id) ON DELETE RESTRICT,
 object_key TEXT NOT NULL UNIQUE, upload_key TEXT, source_hash TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('PENDING','READY','RETIRED','PURGED')),
 byte_size INTEGER NOT NULL CHECK(byte_size BETWEEN 1 AND 2000000),
 width INTEGER NOT NULL CHECK(width BETWEEN 1 AND 4096), height INTEGER NOT NULL CHECK(height BETWEEN 1 AND 4096),
 created_at INTEGER NOT NULL, cleanup_at INTEGER,
 CHECK((staff_id IS NULL) <> (menu_item_id IS NULL)),
 UNIQUE(id,staff_id), UNIQUE(id,menu_item_id), UNIQUE(staff_id,upload_key), UNIQUE(menu_item_id,upload_key),
 CHECK((state = 'READY' AND cleanup_at IS NULL) OR (state <> 'READY' AND cleanup_at IS NOT NULL))
);
INSERT INTO media_objects_next(id,staff_id,object_key,upload_key,source_hash,state,byte_size,width,height,created_at,cleanup_at)
 SELECT id,staff_id,object_key,upload_key,source_hash,state,byte_size,width,height,created_at,cleanup_at FROM media_objects;
DROP TABLE media_objects;
ALTER TABLE media_objects_next RENAME TO media_objects;
CREATE INDEX media_cleanup ON media_objects(state,cleanup_at,id);
CREATE TABLE staff_image_slots (
 staff_id TEXT NOT NULL REFERENCES staff_profiles(id) ON DELETE RESTRICT,
 slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 5), media_id TEXT NOT NULL UNIQUE,
 PRIMARY KEY(staff_id,slot), FOREIGN KEY(media_id,staff_id) REFERENCES media_objects(id,staff_id) ON DELETE RESTRICT
);
INSERT INTO staff_image_slots SELECT * FROM saved_staff_image_slots;
DROP TABLE saved_staff_image_slots;
CREATE TRIGGER valid_staff_image_slot BEFORE INSERT ON staff_image_slots
WHEN NOT EXISTS(SELECT 1 FROM media_objects WHERE id=NEW.media_id AND staff_id=NEW.staff_id AND state='READY')
BEGIN SELECT RAISE(ABORT,'INVALID_MEDIA'); END;
CREATE TABLE menu_image_slots (
 menu_item_id TEXT PRIMARY KEY NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
 media_id TEXT NOT NULL UNIQUE,
 FOREIGN KEY(media_id,menu_item_id) REFERENCES media_objects(id,menu_item_id) ON DELETE RESTRICT
);
CREATE TRIGGER valid_menu_image_slot BEFORE INSERT ON menu_image_slots
WHEN NOT EXISTS(SELECT 1 FROM media_objects WHERE id=NEW.media_id AND menu_item_id=NEW.menu_item_id AND state='READY')
BEGIN SELECT RAISE(ABORT,'INVALID_MEDIA'); END;
