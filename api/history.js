// GET /api/history?prefix=argus/team64&type=IN&item=PCB-FIN-ARG&from=2026-12-18&limit=200
// Full transaction history from PostgreSQL (newest first).
import { db, ensureSchema, send, authOk, PREFIX_RE } from './_db.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'GET only' });
  if (!authOk(req)) return send(res, 401, { error: 'bad token' });
  if (!db()) return send(res, 503, { error: 'DATABASE_URL not set' });
  const u = new URL(req.url, 'http://x');
  const prefix = u.searchParams.get('prefix') || '';
  if (!PREFIX_RE.test(prefix)) return send(res, 400, { error: 'invalid prefix' });
  const where = ['prefix = $1']; const args = [prefix];
  const type = u.searchParams.get('type');
  if (type) { if (!/^[A-Z]{2,12}$/.test(type)) return send(res, 400, { error: 'invalid type' }); args.push(type); where.push(`type = $${args.length}`); }
  const item = u.searchParams.get('item');
  if (item) { if (item.length > 60) return send(res, 400, { error: 'invalid item' }); args.push(item); where.push(`item_id = $${args.length}`); }
  const from = u.searchParams.get('from');
  if (from) { const d = new Date(from); if (Number.isNaN(d.getTime())) return send(res, 400, { error: 'invalid from' }); args.push(d.toISOString()); where.push(`ts >= $${args.length}`); }
  const limit = Math.min(1000, Math.max(1, parseInt(u.searchParams.get('limit') || '200', 10) || 200));
  try {
    await ensureSchema();
    const rows = await db().query(`SELECT eid, ts, type, item_id, name, qty, after, unit, section, note, lots FROM argus_events WHERE ${where.join(' AND ')} ORDER BY ts DESC LIMIT ${limit}`, args);
    return send(res, 200, { ok: true, count: rows.length, events: rows });
  } catch (e) {
    return send(res, 500, { error: `database error: ${e.message}` });
  }
}
