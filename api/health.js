// GET /api/health -> { ok, db, time }   (db = PostgreSQL reachable)
import { db, ensureSchema, send } from './_db.js';

export default async function handler(req, res) {
  const out = { ok: true, service: 'argus-api', version: '3.0.0', db: false, time: new Date().toISOString() };
  if (!db()) return send(res, 200, { ...out, error: 'DATABASE_URL not set' });
  try {
    await ensureSchema();
    const r = await db().query('SELECT count(*)::int AS n FROM argus_events');
    return send(res, 200, { ...out, db: true, events: r[0].n });
  } catch (e) {
    return send(res, 200, { ...out, error: `database error: ${e.message}` });
  }
}
