// POST /api/ingest  { prefix, events:[...], items:[...], lots:[...], orders:[...], state:{...} }
// Called every ~10 s by the hub browser. Events are immutable and keyed by
// event ID, so re-sending is safe (idempotent). Optional shared secret:
// set ARGUS_TOKEN in Vercel and send it as the x-argus-token header.
import { db, ensureSchema, send, readJson, authOk, isStr, optStr, num, iso, PREFIX_RE } from './_db.js';

const TYPES = new Set(['IN', 'OUT', 'CONSUME', 'STOCKTAKE', 'MISMATCH', 'LOST', 'UNKNOWN', 'ADJUST', 'RUN', 'MOTOR', 'SCAN', 'TAG', 'REGISTER', 'RESET', 'ORDER', 'RECEIVE', 'REJECT']);

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (!authOk(req)) return send(res, 401, { error: 'bad token' });
  if (!db()) return send(res, 503, { error: 'DATABASE_URL not set' });
  let body;
  try { body = await readJson(req); } catch (e) { return send(res, e.status || 400, { error: e.message }); }
  const prefix = body.prefix;
  if (!isStr(prefix, 64) || !PREFIX_RE.test(prefix)) return send(res, 400, { error: 'invalid prefix' });
  const events = Array.isArray(body.events) ? body.events.slice(0, 500) : [];
  const items = Array.isArray(body.items) ? body.items.slice(0, 500) : [];
  const lots = Array.isArray(body.lots) ? body.lots.slice(0, 500) : [];
  const orders = Array.isArray(body.orders) ? body.orders.slice(0, 200) : [];
  const st = body.state;
  const stateOk = st && typeof st === 'object' && !Array.isArray(st) && st.v === 2 && st.items && typeof st.items === 'object' && num(st.rev) > 0;
  if (st && !stateOk) return send(res, 400, { error: 'invalid state snapshot' });
  const bad = [];
  const evRows = [];
  for (const e of events) {
    const ts = num(e && e.ts);
    if (!e || !isStr(e.eid, 40) || !TYPES.has(e.type) || !ts || ts < 1.6e12 || ts > Date.now() + 864e5) { bad.push(e && e.eid); continue; }
    evRows.push([prefix, e.eid, new Date(ts).toISOString(), e.type, optStr(e.item_id, 60), optStr(e.name, 120), num(e.qty), num(e.after), optStr(e.unit, 16), optStr(e.section, 20), optStr(e.note, 400), Array.isArray(e.lots) ? e.lots.filter((l) => isStr(l, 40)).slice(0, 10) : []]);
  }
  try {
    await ensureSchema();
    const s = db();
    let inserted = 0;
    for (const r of evRows) {
      const out = await s.query('INSERT INTO argus_events (prefix,eid,ts,type,item_id,name,qty,after,unit,section,note,lots) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (prefix,eid) DO NOTHING RETURNING eid', r);
      inserted += out.length;
    }
    for (const i of items) {
      if (!i || !isStr(i.id, 60) || !isStr(i.name, 120)) continue;
      await s.query(`INSERT INTO argus_items (prefix,id,sku,name,industry,category,method,unit,stock,min_qty,max_qty,location,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now())
        ON CONFLICT (prefix,id) DO UPDATE SET sku=EXCLUDED.sku,name=EXCLUDED.name,industry=EXCLUDED.industry,category=EXCLUDED.category,method=EXCLUDED.method,unit=EXCLUDED.unit,stock=EXCLUDED.stock,min_qty=EXCLUDED.min_qty,max_qty=EXCLUDED.max_qty,location=EXCLUDED.location,updated_at=now()`,
      [prefix, i.id, optStr(i.sku, 40), i.name, optStr(i.industry, 60), optStr(i.category, 60), optStr(i.method, 20), optStr(i.unit, 16), num(i.stock) ?? 0, num(i.min), num(i.max), optStr(i.location, 60)]);
    }
    for (const l of lots) {
      const ts = num(l && l.ts);
      if (!l || !isStr(l.id, 40) || !isStr(l.item_id, 60) || !ts) continue;
      await s.query(`INSERT INTO argus_lots (prefix,id,item_id,qty,qty_left,src,ref,created,parents,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())
        ON CONFLICT (prefix,id) DO UPDATE SET qty=EXCLUDED.qty,qty_left=EXCLUDED.qty_left,parents=EXCLUDED.parents,updated_at=now()`,
      [prefix, l.id, l.item_id, num(l.qty) ?? 0, num(l.left) ?? 0, optStr(l.src, 10), optStr(l.ref, 80), new Date(ts).toISOString(), JSON.stringify(Array.isArray(l.parents) ? l.parents.slice(0, 50) : [])]);
    }
    let ordersSaved = 0;
    for (const o of orders) {
      if (!o || !isStr(o.id, 40) || !isStr(o.itemId, 60) || !(num(o.no) > 0) || !(num(o.qty) > 0) || !['open', 'received', 'cancelled'].includes(o.status) || !iso(o.ts)) continue;
      await s.query(`INSERT INTO argus_orders (prefix,id,po_no,item_id,sku,name,qty,unit,cost,ordered_by,status,ordered_at,eta,closed_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,now())
        ON CONFLICT (prefix,id) DO UPDATE SET status=EXCLUDED.status,closed_at=EXCLUDED.closed_at,qty=EXCLUDED.qty,eta=EXCLUDED.eta,updated_at=now()`,
      [prefix, o.id, Math.round(num(o.no)), o.itemId, optStr(o.sku, 40), optStr(o.name, 120), num(o.qty), optStr(o.unit, 16), num(o.cost), optStr(o.by, 40), o.status, iso(o.ts), iso(o.eta), iso(o.doneTs)]);
      ordersSaved++;
    }
    let stateSaved = false;
    if (stateOk) {
      // only a newer version may overwrite (two hubs or a stale tab cannot roll the data back)
      const r = await s.query(`INSERT INTO argus_state (prefix,rev,state,updated_at) VALUES ($1,$2,$3,now())
        ON CONFLICT (prefix) DO UPDATE SET rev=EXCLUDED.rev,state=EXCLUDED.state,updated_at=now() WHERE argus_state.rev < EXCLUDED.rev RETURNING rev`,
      [prefix, Math.round(num(st.rev)), JSON.stringify(st)]);
      stateSaved = r.length > 0;
    }
    return send(res, 200, { ok: true, inserted, rejected: bad.length, orders: ordersSaved, stateSaved });
  } catch (e) {
    return send(res, 500, { error: `database error: ${e.message}` });
  }
}
