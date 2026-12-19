// GET /api/health -> { ok, db, time, events, orders, stateRev }   (db = PostgreSQL reachable)
import { db, ensureSchema, send } from './_db.js';

export default async function handler(req, res) {
  const out = { ok: true, service: 'argus-api', version: '4.0.0', db: false, time: new Date().toISOString() };
  if (!db()) return send(res, 200, { ...out, error: 'DATABASE_URL not set' });
  try {
    await ensureSchema();
    const r = await db().query('SELECT (SELECT count(*)::int FROM argus_events) AS events, (SELECT count(*)::int FROM argus_orders) AS orders, (SELECT count(*)::int FROM argus_items) AS items');
    return send(res, 200, { ...out, db: true, ...r[0] });
  } catch (e) {
    return send(res, 200, { ...out, error: `database error: ${e.message}` });
  }
}
