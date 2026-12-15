-- POS-01/10/11: multiple OPEN orders share one customer; receipts still deduplicate operations.
DROP INDEX orders_one_open;
CREATE INDEX orders_schedule_created ON orders(schedule_id,created_at,id);
CREATE INDEX orders_open_schedule ON orders(schedule_id,created_at,id) WHERE status='OPEN';
