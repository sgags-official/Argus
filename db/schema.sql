-- =====================================================================
--  ARGUS main database  (PostgreSQL 15+ : Supabase, Neon, any Postgres)
--  Paste this whole file into your database's SQL editor and press Run.
--  (The API also creates these tables by itself on first use.)
-- =====================================================================

-- 1. Live snapshot of the whole system (stock, purchase orders, lots, tray,
--    conveyor, settings, recent ledger). One row per topic prefix.
--    This is what a new device or a refreshed page loads back.
CREATE TABLE IF NOT EXISTS argus_state (
  prefix     text        PRIMARY KEY,
  rev        bigint      NOT NULL,            -- version (ms timestamp); only newer versions overwrite
  state      jsonb       NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Materials / SKUs with current stock (for queries and reports)
CREATE TABLE IF NOT EXISTS argus_items (
  prefix     text        NOT NULL,
  id         text        NOT NULL,
  sku        text,
  name       text        NOT NULL,
  industry   text,
  category   text,
  method     text,
  unit       text,
  stock      numeric     NOT NULL DEFAULT 0,
  min_qty    numeric,
  max_qty    numeric,
  location   text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (prefix, id)
);

-- 3. Purchase orders (PO-1001 ...)
CREATE TABLE IF NOT EXISTS argus_orders (
  prefix     text        NOT NULL,
  id         text        NOT NULL,
  po_no      integer     NOT NULL,
  item_id    text        NOT NULL,
  sku        text,
  name       text,
  qty        numeric     NOT NULL,
  unit       text,
  cost       numeric,
  ordered_by text,
  status     text        NOT NULL,            -- open | received | cancelled
  ordered_at timestamptz NOT NULL,
  eta        timestamptz,
  closed_at  timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (prefix, id)
);
CREATE INDEX IF NOT EXISTS argus_orders_status ON argus_orders (prefix, status, ordered_at DESC);

-- 4. Immutable traceability ledger: one row per event ID
CREATE TABLE IF NOT EXISTS argus_events (
  prefix   text        NOT NULL,
  eid      text        NOT NULL,
  ts       timestamptz NOT NULL,
  type     text        NOT NULL,
  item_id  text,
  name     text,
  qty      numeric,
  after    numeric,
  unit     text,
  section  text,
  note     text,
  lots     text[]      NOT NULL DEFAULT '{}',
  received timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (prefix, eid)
);
CREATE INDEX IF NOT EXISTS argus_events_ts   ON argus_events (prefix, ts DESC);
CREATE INDEX IF NOT EXISTS argus_events_item ON argus_events (prefix, item_id, ts DESC);

-- 5. Lots / batches with genealogy (parents = [{lot, itemId, qty}])
CREATE TABLE IF NOT EXISTS argus_lots (
  prefix     text        NOT NULL,
  id         text        NOT NULL,
  item_id    text        NOT NULL,
  qty        numeric     NOT NULL,
  qty_left   numeric     NOT NULL,
  src        text,
  ref        text,
  created    timestamptz NOT NULL,
  parents    jsonb       NOT NULL DEFAULT '[]',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (prefix, id)
);

-- Handy views for the demo / judges
CREATE OR REPLACE VIEW argus_low_stock WITH (security_invoker = true) AS
  SELECT prefix, sku, name, stock, min_qty, unit, location
  FROM argus_items WHERE min_qty IS NOT NULL AND stock <= min_qty ORDER BY prefix, stock / NULLIF(min_qty, 0);
CREATE OR REPLACE VIEW argus_open_orders WITH (security_invoker = true) AS
  SELECT prefix, 'PO-' || po_no AS po, sku, name, qty, unit, ordered_by, ordered_at, eta
  FROM argus_orders WHERE status = 'open' ORDER BY ordered_at DESC;

-- Supabase safety: switch on Row Level Security so the public Supabase REST API
-- (anon key) cannot read or change these tables. The ARGUS API connects as the
-- database owner, which is not affected.
ALTER TABLE argus_state  ENABLE ROW LEVEL SECURITY;
ALTER TABLE argus_items  ENABLE ROW LEVEL SECURITY;
ALTER TABLE argus_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE argus_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE argus_lots   ENABLE ROW LEVEL SECURITY;
