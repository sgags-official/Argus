// API tests. Without TEST_DATABASE_URL: every endpoint must answer cleanly with no database.
// With TEST_DATABASE_URL=postgres://...: full save/restore round trip against real PostgreSQL.
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';

if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
else { delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL; }
const { default: health } = await import('../api/health.js');
const { default: ingest } = await import('../api/ingest.js');
const { default: history } = await import('../api/history.js');
const { default: state } = await import('../api/state.js');
const { SCHEMA_SQL } = await import('../api/_schema.js');

const call = (fn, { method = 'GET', url = '/', body } = {}) => new Promise((resolve) => {
  const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
  Object.assign(req, { method, url, headers: {} });
  const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } };
  fn(req, res);
});
let fails = 0;
const ok = (name, c) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${name}`); if (!c) fails++; };

ok('api/_schema.js matches db/schema.sql (run: node scripts/gen-schema.mjs)', SCHEMA_SQL === readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
ok('ingest refuses GET', (await call(ingest)).status === 405);

if (!process.env.DATABASE_URL) {
  const h = await call(health);
  ok('health answers without a database (db:false)', h.status === 200 && h.body.ok && h.body.db === false);
  ok('ingest says 503 when no database is set', (await call(ingest, { method: 'POST', body: { prefix: 'argus/team64', events: [] } })).status === 503);
  ok('history says 503 when no database is set', (await call(history, { url: '/api/history?prefix=argus/team64' })).status === 503);
  ok('state says 503 when no database is set', (await call(state, { url: '/api/state?prefix=argus/team64' })).status === 503);
} else {
  const P = 'test/api' + Date.now();
  const now = Date.now();
  const S1 = { v: 2, rev: now, items: { X: { id: 'X', name: 'Test plate', stock: 10 } }, orders: [{ id: 'o1', no: 1001, itemId: 'X', qty: 4, status: 'open', ts: now, by: 'Guest' }] };
  const h = await call(health);
  ok('health: db true', h.body.db === true);
  const e = await call(state, { url: '/api/state?prefix=' + encodeURIComponent(P) });
  ok('state: empty prefix returns null', e.status === 200 && e.body.state === null);
  const w = await call(ingest, { method: 'POST', body: { prefix: P, state: S1, orders: S1.orders, items: [{ id: 'X', name: 'Test plate', stock: 10 }], events: [{ eid: 'EV-T-01', ts: now, type: 'ORDER', item_id: 'X', qty: 0 }] } });
  ok('ingest saves state, order and event', w.status === 200 && w.body.stateSaved === true && w.body.orders === 1 && w.body.inserted === 1);
  const r = await call(state, { url: '/api/state?prefix=' + encodeURIComponent(P) });
  ok('state restores the same snapshot', r.body.rev === now && r.body.state.orders[0].no === 1001 && r.body.state.items.X.stock === 10);
  const old = await call(ingest, { method: 'POST', body: { prefix: P, state: { ...S1, rev: now - 5000, items: { X: { id: 'X', name: 'Old', stock: 1 } } } } });
  ok('an older snapshot cannot overwrite a newer one', old.body.stateSaved === false && (await call(state, { url: '/api/state?prefix=' + encodeURIComponent(P) })).body.state.items.X.stock === 10);
  const S2 = { ...S1, rev: now + 1000, orders: [{ ...S1.orders[0], status: 'received', doneTs: now + 900 }] };
  const up = await call(ingest, { method: 'POST', body: { prefix: P, state: S2, orders: S2.orders, events: [{ eid: 'EV-T-01', ts: now, type: 'ORDER' }] } });
  ok('newer snapshot saved, repeated event ignored', up.body.stateSaved === true && up.body.inserted === 0);
  ok('order status updated to received', (await call(state, { url: '/api/state?prefix=' + encodeURIComponent(P) })).body.state.orders[0].status === 'received');
  const hi = await call(history, { url: '/api/history?prefix=' + encodeURIComponent(P) });
  ok('history returns the event', hi.body.count === 1 && hi.body.events[0].eid === 'EV-T-01');
  ok('bad snapshot rejected', (await call(ingest, { method: 'POST', body: { prefix: P, state: { v: 1 } } })).status === 400);
  ok('bad prefix rejected', (await call(state, { url: '/api/state?prefix=bad%20prefix' })).status === 400);
  const { db } = await import('../api/_db.js');
  await db().pool.end();
}
console.log(fails ? `${fails} failed` : 'API tests passed');
process.exit(fails ? 1 : 0);
