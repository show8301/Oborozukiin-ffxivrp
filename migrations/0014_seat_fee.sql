-- Existing orders, including OPEN and zero-charge orders, retain their original billing mode.
ALTER TABLE orders ADD COLUMN charge_kind TEXT NOT NULL DEFAULT 'MINIMUM'
  CHECK (charge_kind = 'MINIMUM' OR (charge_kind = 'SEAT' AND minimum_charge IN (0, 30000)));
