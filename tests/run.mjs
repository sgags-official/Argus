// ARGUS automated tests: load the real browser modules (catalog, core, engine)
// into a sandbox with a fake clock, then check the business rules.
// Run:  npm test   (or: node tests/run.mjs)
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0; let failed = 0;
const results = [];
function check(name, cond, detail = '') {
  if (cond) { passed++; results.push(`  ok   ${name}`); } else { failed++; results.push(`  FAIL ${name} ${detail}`); }
}

function boot() {
  let now = Date.UTC(2026, 11, 18, 6, 0, 0);
  const timers = [];
  const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const ctx = {
    console, Math, JSON, Promise, Set, Map, Array, Object, String, Number, Boolean, RegExp, Error, Symbol, Uint8Array, Infinity, NaN, isFinite, parseInt, parseFloat,
    Date: FakeDate, URLSearchParams, TextEncoder,
    crypto: webcrypto,
    localStorage: store(), sessionStorage: store(),
    location: { search: '?prefix=test/unit', protocol: 'file:', hash: '' },
    setTimeout: (fn, ms = 0) => { timers.push({ at: now + ms, fn, every: 0 }); return timers.length; },
    clearTimeout: () => {}, clearInterval: () => {},
    setInterval: (fn, ms) => { timers.push({ at: now + ms, fn, every: ms }); return timers.length; },
    fetch: async () => { throw new Error('offline'); },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['js/catalog.js', 'js/core.js', 'js/engine.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  const A = ctx.ARGUS;
  A.hub.isHub = true;           // this sandbox is the hub
  const advance = (ms) => {
    const end = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers.find((x) => x.at <= end && !x.done);
      if (!t) break;
      now = Math.max(now, t.at);
      if (t.every) t.at += t.every; else t.done = true;
      try { t.fn(); } catch (e) { /* ignore timer errors from network code */ }
    }
    now = end;
  };
  return { A, advance, nowFn: () => now };
}

// ---------- 1. state, tags, SKUs ----------
{
  const { A } = boot();
  const S = A.S;
  check('seed has 5 industries', new Set(Object.values(S.items).map((i) => i.industry)).size === 5);
  check('card tag -> PMMA 3 mm', S.tags['27DF4C01'].itemId === 'ACR-3');
  check('keyfob tag -> EN8 40 mm billet', S.tags['99C36B05'].itemId === 'EN8-40');
  const skus = Object.values(S.items).map((i) => i.sku);
  check('every item has a SKU', skus.every((x) => /^ARG-[A-Z0-9]{2}-\d{5}$/.test(x)));
  check('SKUs are unique', new Set(skus).size === skus.length);
  check('opening lots match stock', Object.values(S.items).every((i) => Math.abs(A.lotsFor(i.id).reduce((t, l) => t + l.left, 0) - i.stock) < 1e-6));
  check('14 days of history seeded and flagged demo', Object.values(S.hist).filter((h) => h.demo).length === 13);
}

// ---------- 2. takt loss rule (user example) ----------
{
  const { A } = boot();
  A.op('conveyorConfig', { targetCount: 10, windowSec: 30 });  // 3 s takt
  A.op('runStart');
  const S = A.S;
  const run = S.conveyor.run;
  check('run started with belt on', run.active && S.conveyor.motor.run);
}
{
  const { A, advance } = boot();
  A.op('conveyorConfig', { targetCount: 10, windowSec: 30 });
  A.op('runStart');
  const feed = (n, seq) => A.handleEvent({ type: 'item', seq, boot: 'x' });
  if (!A.handleEvent) { check('handleEvent exported', false, '(A.handleEvent missing)'); }
  else {
    let seq = 0;
    for (let i = 0; i < 4; i++) { advance(2900); feed(1, ++seq); }
    advance(9000);           // 9 s gap after the 4th item
    feed(1, ++seq);
    const r = A.S.conveyor.run;
    check('4 items then 9 s gap -> 3 lost (items 5, 6, 7)', r.lost === 3, `lost=${r.lost}`);
    check('expected = tracked + lost', A.runExpected() === r.tracked + r.lost, `exp=${A.runExpected()}`);
    feed(1, seq);            // duplicate seq is ignored
    check('duplicate event (same seq) ignored', r.tracked === 5, `tracked=${r.tracked}`);
    A.op('motor', { run: false });
    advance(20000);
    check('belt stopped pauses loss counting', r.lost === 3, `lost=${r.lost}`);
    A.op('motor', { run: true });
    const o = A.oee(r);
    check('OEE availability < 100 % after a stop', o.availability < 1 && o.availability > 0);
    check('OEE performance = tracked / slots', Math.abs(o.performance - 5 / 8) < 1e-9, `p=${o.performance}`);
    A.op('reject', { qty: 1 });
    check('QC reject lowers quality', Math.abs(A.oee(r).quality - 4 / 5) < 1e-9);
    // genealogy: finished lot has component parents
    const fin = A.S.lots.find((l) => l.src === 'RUN');
    check('production lot created for the run', !!fin && fin.qty === 5, fin ? `qty=${fin.qty}` : 'none');
    check('production lot links component lots (BOM)', fin && fin.parents.some((p) => p.itemId === 'PCB-CMP-C3') && fin.parents.some((p) => p.itemId === 'PCB-CMP-0805'));
    check('ESP32-C3 modules consumed 1 per board', A.S.items['PCB-CMP-C3'].stock === 85 - 5);
    A.op('runStop');
    check('run stored in history with OEE', A.S.runs.length === 1 && A.S.runs[0].oee > 0);
  }
}

// ---------- 3. tray count + auto reconciliation ----------
{
  const { A, advance } = boot();
  A.handleEvent({ type: 'tag', uid: '27DF4C01', seq: 1, boot: 't' });
  check('tag selects PMMA 3 mm on the tray', A.S.tray.itemId === 'ACR-3');
  const mm = 150 - 20 * 3;   // 20 sheets of 3 mm, records say 22
  A.handleEvent({ type: 'stack', mm, seq: 2, boot: 't' });
  check('tray counts 20 sheets', A.S.tray.meas.count === 20);
  check('mismatch flagged (20 vs 22)', A.S.items['ACR-3'].discrepancy === true);
  advance(5000);
  check('auto-reconciled after 4 s', A.S.items['ACR-3'].stock === 20 && !A.S.items['ACR-3'].discrepancy, `stock=${A.S.items['ACR-3'].stock}`);
  check('stocktake consumed 2 from the lot (FIFO)', Math.abs(A.lotsFor('ACR-3').reduce((t, l) => t + l.left, 0) - 20) < 1e-6);
  const m = A.trayMeasure('EN8-40', 150 - 2 * 40 + 2);
  check('EN8 40 mm: 78 mm stack -> 2 billets', m.count === 2);
}

// ---------- 4. purchase orders, lots, forecast ----------
{
  const { A } = boot();
  A.op('setStock', { id: 'PCB-CMP-C3', value: 10 });
  check('low stock raises an alert', A.alerts().some((a) => a.key === 'crit:PCB-CMP-C3' || a.key === 'low:PCB-CMP-C3'));
  A.op('order', { itemId: 'PCB-CMP-C3', qty: 100, by: 'Ravi' });
  const o = A.S.orders[0];
  check('PO numbered PO-1001 and open', A.poName(o) === 'PO-1001' && o.status === 'open' && o.by === 'Ravi');
  check('alert notes the open PO', A.alerts().find((a) => a.itemId === 'PCB-CMP-C3').text.includes('PO-1001'));
  A.op('order', { itemId: 'PCB-CMP-C3', qty: -5 });
  check('invalid order quantity rejected', A.S.orders.length === 1);
  A.op('receiveOrder', { id: o.id });
  check('receiving adds stock', A.S.items['PCB-CMP-C3'].stock === 110);
  const lot = A.S.lots.find((l) => l.src === 'PO');
  check('receipt becomes a PO lot', !!lot && lot.ref === 'PO-1001' && lot.qty === 100);
  check('ledger entries carry event IDs', A.S.ledger.every((e) => /^EV-[0-9A-Z]+-[0-9A-Z]{2}$/.test(e.eid)));
  check('event IDs are unique', new Set(A.S.ledger.map((e) => e.eid)).size === A.S.ledger.length);
  const f = A.forecast(A.S.items['FIL-PLA-BLK']);
  check('forecast learns a usage rate from history', f.rate > 0 && f.n >= 3 && Number.isFinite(f.days));
  check('safety stock is positive', f.safety > 0);
}

// ---------- 5. filament and input validation ----------
{
  const { A } = boot();
  A.handleEvent({ type: 'roller', pulses: 25, seq: 1, boot: 'f' });
  check('25 Hall pulses = 1 m = 2.98 g of PLA', Math.abs(A.S.items['FIL-PLA-BLK'].stock - (1000 - 2.98)) < 1e-6);
  A.handleEvent({ type: 'roller', pulses: -5, seq: 2, boot: 'f' });
  A.handleEvent({ type: 'stack', mm: 'abc', seq: 3, boot: 'f' });
  A.handleEvent({ type: 'nonsense', seq: 4, boot: 'f' });
  A.handleEvent(null);
  check('bad device events are ignored', Math.abs(A.S.items['FIL-PLA-BLK'].stock - (1000 - 2.98)) < 1e-6);
  A.op('conveyorConfig', { targetCount: -3, windowSec: 0 });
  check('takt config clamps bad input', A.S.conveyor.targetCount >= 1 && A.S.conveyor.windowSec >= 1);
  A.op('setStock', { id: 'NOPE', value: 5 });
  A.op('unknownOp', {});
  check('unknown items and ops are ignored', !A.S.items.NOPE);
}

// ---------- 6. migration of an old saved state ----------
{
  const { A } = boot();
  const S = A.S;
  S.mig = 2; S.tags['27DF4C01'].itemId = 'ACR-2'; delete S.items['AL-10'].sku; delete S.lots; delete S.hist;
  A.migrate(S);
  check('old state upgraded: tags, SKUs, lots, history', S.tags['27DF4C01'].itemId === 'ACR-3' && !!S.items['AL-10'].sku && Array.isArray(S.lots) && !!S.hist);
}

console.log(results.join('\n'));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
