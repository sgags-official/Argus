// API smoke test without a database: every endpoint must answer cleanly.
import health from '../api/health.js';
import ingest from '../api/ingest.js';
import history from '../api/history.js';
import { Readable } from 'node:stream';

const call = (fn, { method = 'GET', url = '/', body } = {}) => new Promise((resolve) => {
  const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
  Object.assign(req, { method, url, headers: {} });
  const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } };
  fn(req, res);
});
let fails = 0;
const ok = (name, c) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${name}`); if (!c) fails++; };
const h = await call(health);
ok('health answers without a database (db:false)', h.status === 200 && h.body.ok && h.body.db === false);
const i = await call(ingest, { method: 'POST', body: { prefix: 'argus/team64', events: [] } });
ok('ingest says 503 when no database is set', i.status === 503);
const g = await call(ingest);
ok('ingest refuses GET', g.status === 405);
const hi = await call(history, { url: '/api/history?prefix=argus/team64' });
ok('history says 503 when no database is set', hi.status === 503);
console.log(fails ? `${fails} failed` : 'API smoke test passed');
process.exit(fails ? 1 : 0);
