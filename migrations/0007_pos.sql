-- Additive compatibility: retain legacy kind, item IDs, prices and media slots.
ALTER TABLE menu_items ADD COLUMN is_appointment INTEGER NOT NULL DEFAULT 0 CHECK(is_appointment IN (0,1));
UPDATE menu_items SET is_appointment=1 WHERE kind<>'GENERAL';
CREATE TABLE customers (
 id TEXT PRIMARY KEY NOT NULL, character_name TEXT NOT NULL, server TEXT NOT NULL CHECK(server IN ('伊弗利特','利維坦','迦樓羅','泰坦','鳳凰','巴哈姆特','澳丁')),
 name_key TEXT NOT NULL, hide_ranking INTEGER NOT NULL DEFAULT 0 CHECK(hide_ranking IN(0,1)),
 version INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
 UNIQUE(name_key,server)
);
CREATE TABLE orders (
 id TEXT PRIMARY KEY NOT NULL,customer_id TEXT NOT NULL REFERENCES customers(id),schedule_id TEXT NOT NULL REFERENCES business_dates(id),
 schedule_json TEXT NOT NULL CHECK(json_valid(schedule_json)),customer_json TEXT NOT NULL CHECK(json_valid(customer_json)),
 status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN('OPEN','COMPLETED','CANCELLED','VOIDED')),
 cart_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(cart_json)),note TEXT NOT NULL DEFAULT '',
 total INTEGER NOT NULL DEFAULT 0 CHECK(typeof(total)='integer' AND total BETWEEN 0 AND 9007199254740991),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 9007199254740991),
 created_by TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
 completed_by TEXT REFERENCES users(id),completed_at INTEGER,cancelled_by TEXT REFERENCES users(id),cancelled_at INTEGER,
 voided_by TEXT REFERENCES users(id),voided_at INTEGER,void_reason TEXT
);
CREATE UNIQUE INDEX orders_one_open ON orders(customer_id) WHERE status='OPEN';
CREATE INDEX orders_created ON orders(created_at,id);
CREATE INDEX orders_completed ON orders(status,completed_at,customer_id);
CREATE INDEX orders_customer ON orders(customer_id,created_at,id);
CREATE INDEX orders_checkout_date ON orders(completed_at,id);
CREATE TABLE pos_operations(id TEXT PRIMARY KEY NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id),payload TEXT NOT NULL,result_id TEXT NOT NULL,occurred_at INTEGER NOT NULL);
CREATE TABLE order_events(id TEXT PRIMARY KEY NOT NULL,order_id TEXT NOT NULL REFERENCES orders(id),actor_id TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL,detail_json TEXT NOT NULL,occurred_at INTEGER NOT NULL);
CREATE INDEX order_events_order ON order_events(order_id,occurred_at,id);
-- Sources only: no salary formula or settlement.
CREATE TABLE appointment_sources (
 order_id TEXT NOT NULL REFERENCES orders(id),menu_item_id TEXT NOT NULL REFERENCES menu_items(id),staff_id TEXT NOT NULL REFERENCES staff_profiles(id),
 quantity INTEGER NOT NULL CHECK(quantity>0 AND quantity<=450359962737049),unit_minutes INTEGER NOT NULL CHECK(unit_minutes=20),
 amount INTEGER NOT NULL CHECK(amount BETWEEN 0 AND 9007199254740991),snapshot_json TEXT NOT NULL,
 PRIMARY KEY(order_id,menu_item_id,staff_id)
);
CREATE TABLE customer_events(id TEXT PRIMARY KEY NOT NULL,customer_id TEXT NOT NULL REFERENCES customers(id),actor_id TEXT NOT NULL REFERENCES users(id),detail_json TEXT NOT NULL,occurred_at INTEGER NOT NULL);
CREATE TABLE ranking_state(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL DEFAULT 1);
INSERT INTO ranking_state VALUES(1,1);
CREATE TABLE ranking_cache(month TEXT PRIMARY KEY,result_json TEXT NOT NULL,expires_at INTEGER NOT NULL,revision INTEGER NOT NULL);
