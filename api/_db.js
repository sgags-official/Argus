// Shared database helper for the ARGUS API (Vercel serverless functions).
// Uses node-postgres, so any PostgreSQL works: Supabase (use the pooler URI),
// Neon or a local server. The database is optional: without DATABASE_URL every
// endpoint still answers (db:false) and the dashboard keeps working on MQTT.
import pg from 'pg';
import { SCHEMA_SQL } from './_schema.js';

const RAW_URL = (process.env.DATABASE_URL || process.env.POSTGRES_URL || '').trim();
// SSL is set below; drop sslmode/channel_binding from the string so node-postgres
// does not switch to strict certificate checks (Supabase uses its own CA).
const DB_URL = (() => {
  if (!RAW_URL) return '';
  try { const u = new URL(RAW_URL); ['sslmode', 'channel_binding', 'supa', 'pgbouncer'].forEach((k) => u.searchParams.delete(k)); return u.toString(); } catch { return RAW_URL; }
})();
let pool = null;
let ready = null;

export function db() {
  if (!DB_URL) return null;
  if (!pool) {
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(DB_URL);
    pool = new pg.Pool({ connectionString: DB_URL, max: 2, idleTimeoutMillis: 10000, connectionTimeoutMillis: 8000, ssl: local ? false : { rejectUnauthorized: false } });
    pool.on('error', () => { /* dropped idle connection: the next query reconnects */ });
  }
  return { query: async (text, params) => (await pool.query(text, params)).rows, pool };
}

// Schema: api/_schema.js is generated from db/schema.sql (npm run schema); a test checks they match.

export async function ensureSchema() {
  const s = db();
  if (!s) return false;
  if (!ready) {
    ready = (async () => {
      const exists = await s.query("SELECT to_regclass('public.argus_state') AS t, to_regclass('public.argus_orders') AS o");
      if (!exists[0].t || !exists[0].o) {
        await s.query(SCHEMA_SQL); // multi-statement, no parameters
      }
      return true;
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

export function authOk(req) {
  return !process.env.ARGUS_TOKEN || req.headers['x-argus-token'] === process.env.ARGUS_TOKEN;
}

// ---------- input validation ----------
export const isStr = (v, max = 200) => typeof v === 'string' && v.length > 0 && v.length <= max;
export const optStr = (v, max = 400) => (v === null || v === undefined ? null : typeof v === 'string' ? v.slice(0, max) : String(v).slice(0, max));
export const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
export const PREFIX_RE = /^[A-Za-z0-9_\-/]{1,64}$/;
export const iso = (ms) => (num(ms) && num(ms) > 1e12 ? new Date(num(ms)).toISOString() : null);

export async function readJson(req, limit = 3 * 1024 * 1024) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body || '{}'); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); } }
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(new Error('Body too large'), { status: 413 }); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}
