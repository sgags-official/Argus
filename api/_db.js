// Shared database helper for the ARGUS API (Vercel serverless functions).
// The database is optional: without DATABASE_URL every endpoint still answers
// and reports db:false, and the dashboard keeps working from MQTT alone.
import { neon } from '@neondatabase/serverless';

const URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
let sql = null;
let ready = null;

export function db() {
  if (!URL) return null;
  if (!sql) sql = neon(URL);
  return sql;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS argus_items (prefix text NOT NULL, id text NOT NULL, sku text, name text NOT NULL, industry text, category text, method text, unit text, stock numeric NOT NULL DEFAULT 0, min_qty numeric, max_qty numeric, location text, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (prefix, id))`,
  `CREATE TABLE IF NOT EXISTS argus_events (prefix text NOT NULL, eid text NOT NULL, ts timestamptz NOT NULL, type text NOT NULL, item_id text, name text, qty numeric, after numeric, unit text, section text, note text, lots text[] NOT NULL DEFAULT '{}', received timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (prefix, eid))`,
  `CREATE INDEX IF NOT EXISTS argus_events_ts ON argus_events (prefix, ts DESC)`,
  `CREATE INDEX IF NOT EXISTS argus_events_item ON argus_events (prefix, item_id, ts DESC)`,
  `CREATE TABLE IF NOT EXISTS argus_lots (prefix text NOT NULL, id text NOT NULL, item_id text NOT NULL, qty numeric NOT NULL, qty_left numeric NOT NULL, src text, ref text, created timestamptz NOT NULL, parents jsonb NOT NULL DEFAULT '[]', updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (prefix, id))`,
];

export async function ensureSchema() {
  const s = db();
  if (!s) return false;
  if (!ready) ready = (async () => { for (const q of SCHEMA) await s.query(q); return true; })().catch((e) => { ready = null; throw e; });
  return ready;
}

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

// ---------- input validation ----------
export const isStr = (v, max = 200) => typeof v === 'string' && v.length > 0 && v.length <= max;
export const optStr = (v, max = 400) => (v === null || v === undefined ? null : typeof v === 'string' ? v.slice(0, max) : String(v).slice(0, max));
export const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
export const PREFIX_RE = /^[A-Za-z0-9_\-/]{1,64}$/;

export async function readJson(req, limit = 512 * 1024) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(new Error('Body too large'), { status: 413 }); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}
