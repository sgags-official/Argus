-- ARGUS PostgreSQL schema (Neon / Vercel Postgres / any Postgres 13+).
-- The API creates these tables automatically on first use; this file is for
-- reference or manual setup:  psql "$DATABASE_URL" -f db/schema.sql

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

-- Immutable transaction history: one row per ledger event (event ID is unique)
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

-- Lots / batches with their genealogy (parents = [{lot, itemId, qty}])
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
