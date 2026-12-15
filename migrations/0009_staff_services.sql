-- Keep old snapshots/time fields; all new attribution is monetary, not minutes.
ALTER TABLE staff_profiles ADD COLUMN version INTEGER NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 9007199254740991);
ALTER TABLE staff_profiles ADD COLUMN offerings_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(offerings_json));
ALTER TABLE menu_items ADD COLUMN service_code TEXT CHECK(service_code IS NULL OR service_code IN('RP_LIGHT','RP_MEDIUM','RP_HEAVY','PHOTO_UNSIGNED','PHOTO_SIGNED','OUTING'));
UPDATE menu_items SET service_code=kind WHERE kind<>'GENERAL';
-- Stable seed IDs, never match human-readable names. No prices/media/IDs rewritten.
UPDATE menu_items SET service_code=CASE id
 WHEN '00000000-0000-4000-8000-000000000021' THEN 'PHOTO_UNSIGNED'
 WHEN '00000000-0000-4000-8000-000000000022' THEN 'PHOTO_SIGNED'
 WHEN '00000000-0000-4000-8000-000000000023' THEN 'OUTING' END,is_appointment=1,version=version+1
 WHERE id IN('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000023');
CREATE UNIQUE INDEX menu_service_code ON menu_items(service_code) WHERE service_code IS NOT NULL;
CREATE TABLE personal_services (
 id TEXT PRIMARY KEY NOT NULL,staff_id TEXT NOT NULL REFERENCES staff_profiles(id),
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),
 price INTEGER NOT NULL CHECK(typeof(price)='integer' AND price BETWEEN 0 AND 9007199254740991),
 unit_label TEXT NOT NULL CHECK(length(trim(unit_label)) BETWEEN 1 AND 40),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 9007199254740991),
 deleted_at INTEGER,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL
);
CREATE INDEX personal_services_staff ON personal_services(staff_id,deleted_at,id);
CREATE TABLE appointment_sources_next (
 order_id TEXT NOT NULL REFERENCES orders(id),source_type TEXT NOT NULL CHECK(source_type IN('MENU','PERSONAL')),source_id TEXT NOT NULL,
 menu_item_id TEXT REFERENCES menu_items(id),personal_service_id TEXT REFERENCES personal_services(id),staff_id TEXT NOT NULL REFERENCES staff_profiles(id),
 quantity INTEGER NOT NULL CHECK(typeof(quantity)='integer' AND quantity BETWEEN 1 AND 9007199254740991),unit_minutes INTEGER,
 unit_label TEXT NOT NULL,amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 0 AND 9007199254740991),snapshot_json TEXT NOT NULL,
 CHECK((source_type='MENU' AND menu_item_id=source_id AND menu_item_id IS NOT NULL AND personal_service_id IS NULL) OR (source_type='PERSONAL' AND personal_service_id=source_id AND personal_service_id IS NOT NULL AND menu_item_id IS NULL)),
 PRIMARY KEY(order_id,source_type,source_id,staff_id)
);
INSERT INTO appointment_sources_next SELECT order_id,'MENU',menu_item_id,menu_item_id,NULL,staff_id,quantity,unit_minutes,COALESCE(json_extract(snapshot_json,'$.unitLabel'),'每節 20 分鐘'),amount,snapshot_json FROM appointment_sources;
DROP TABLE appointment_sources;
ALTER TABLE appointment_sources_next RENAME TO appointment_sources;
CREATE INDEX appointment_sources_staff ON appointment_sources(staff_id,order_id,source_type,source_id);
