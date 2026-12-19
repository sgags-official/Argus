// GET /api/state?prefix=argus/team64  -> { ok, rev, updated_at, state }
// The latest full snapshot saved by the hub. A refreshed page or a new device
// loads this when it is newer than what it has.
import { db, ensureSchema, send, authOk, PREFIX_RE } from './_db.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'GET only' });
  if (!authOk(req)) return send(res, 401, { error: 'bad token' });
  if (!db()) return send(res, 503, { error: 'DATABASE_URL not set' });
  const prefix = new URL(req.url, 'http://x').searchParams.get('prefix') || '';
  if (!PREFIX_RE.test(prefix)) return send(res, 400, { error: 'invalid prefix' });
  try {
    await ensureSchema();
    const r = await db().query('SELECT rev, updated_at, state FROM argus_state WHERE prefix = $1', [prefix]);
    if (!r.length) return send(res, 200, { ok: true, rev: 0, state: null });
    return send(res, 200, { ok: true, rev: Number(r[0].rev), updated_at: r[0].updated_at, state: r[0].state });
  } catch (e) {
    return send(res, 500, { error: `database error: ${e.message}` });
  }
}
