/* ARGUS engine: batches and genealogy, daily history, OEE and production
   runs, predictive replenishment, automatic tray reconciliation, sensor
   diagnostics and the optional cloud (PostgreSQL) sync.
   Runs after core.js and plugs into its hooks. Every rule here works on the
   shared state, so the hub browser computes it once and every screen sees it. */
'use strict';

(function () {
  const A = window.ARGUS;
  const num = A.num;
  const DAY = 86400000;
  const dayKey = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  A.dayKey = dayKey;

  /* Bill of materials: one finished ARGUS controller board uses these parts.
     Counting a board on the conveyor draws them from stock (FIFO by lot), which
     links the finished lot to its component lots (genealogy). */
  A.BOM = {
    'PCB-FIN-ARG': [
      { itemId: 'PCB-CMP-C3', qty: 1 },
      { itemId: 'PCB-CMP-0805', qty: 12 },
    ],
  };

  /* ------------------------------------------------------------------ */
  /* state upgrade                                                        */
  /* ------------------------------------------------------------------ */
  function ensure(S) {
    let ch = false;
    if (!Array.isArray(S.lots)) { S.lots = []; ch = true; }
    if (!S.lotSeq) { S.lotSeq = 0; ch = true; }
    if (!S.bstock) { S.bstock = {}; ch = true; }
    if (!S.hist) { S.hist = {}; ch = true; }
    if (!Array.isArray(S.runs)) { S.runs = []; ch = true; }
    if (S.tray && S.tray.autoRecon === undefined) { S.tray.autoRecon = true; ch = true; }
    if (S.conveyor && S.conveyor.run && S.conveyor.run.rejects === undefined) { S.conveyor.run.rejects = 0; ch = true; }
    if (!S.histSeeded) { seedHistory(S); S.histSeeded = true; ch = true; }
    // opening lots for any item that has stock but no lot yet
    for (const it of Object.values(S.items)) {
      if (S.bstock[it.id] === undefined) {
        S.bstock[it.id] = num(it.stock);
        if (num(it.stock) > 0) newLot(S, it, num(it.stock), { src: 'OPEN', ref: 'Opening stock', ts: S.created || Date.now() });
        ch = true;
      }
    }
    return ch;
  }
  const baseMigrate = A.migrate;
  A.migrate = (S) => { const a = baseMigrate(S); const b = S && S.items ? ensure(S) : false; return a || b; };
  A.migrate(A.S);

  /* ------------------------------------------------------------------ */
  /* lots (batches)                                                       */
  /* ------------------------------------------------------------------ */
  function newLot(S, it, qty, { src, ref, ts = Date.now(), parents = [], supplier = '' }) {
    S.lotSeq = num(S.lotSeq) + 1;
    const d = new Date(ts);
    const tail = String(it.sku || it.id).replace(/\D/g, '').slice(-5) || '00000';
    const id = `L${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${tail}-${String(S.lotSeq).padStart(3, '0')}`;
    const lot = { id, itemId: it.id, sku: it.sku, name: it.name, unit: it.unit, qty: A.round(qty, 3), left: A.round(qty, 3), src, ref, supplier, ts, parents, uses: [] };
    S.lots.unshift(lot);
    return lot;
  }
  function pruneLots(S) {
    // keep every open lot, plus the 40 most recent closed ones
    let closed = 0;
    S.lots = S.lots.filter((l) => l.left > 0.0001 || ++closed <= 40);
    for (const l of S.lots) if (l.uses.length > 8) l.uses.length = 8;
  }
  A.lotsFor = (itemId) => A.S.lots.filter((l) => l.itemId === itemId);
  A.findLot = (id) => A.S.lots.find((l) => l.id === id);

  // context for the next commit: why stock moved (set by ops / hooks)
  const ctx = { src: {}, consumedBy: {} };

  function consumeFifo(S, it, qty, why, eid) {
    const used = [];
    let need = qty;
    const open = S.lots.filter((l) => l.itemId === it.id && l.left > 0.0001).sort((a, b) => a.ts - b.ts);
    for (const l of open) {
      if (need <= 0.0001) break;
      const take = Math.min(l.left, need);
      l.left = A.round(l.left - take, 3);
      need = A.round(need - take, 3);
      l.uses.unshift({ qty: A.round(take, 3), ts: Date.now(), why, eid });
      used.push({ lot: l.id, itemId: it.id, qty: A.round(take, 3) });
    }
    return used;
  }

  /* On every commit: compare each item's stock with the last booked value
     and turn the difference into lot movements. Consumption first, so a
     finished lot can list the component lots it was built from. */
  function trackLots() {
    const S = A.S;
    const consumed = {};
    const inc = [];
    for (const it of Object.values(S.items)) {
      if (S.bstock[it.id] === undefined) {
        S.bstock[it.id] = num(it.stock);
        if (num(it.stock) > 0) newLot(S, it, num(it.stock), { src: 'OPEN', ref: 'Registered' });
        continue;
      }
      const before = num(S.bstock[it.id], num(it.stock));
      const after = num(it.stock);
      const d = A.round(after - before, 3);
      S.bstock[it.id] = after;
      if (Math.abs(d) < 0.0001) continue;
      const e = S.ledger.find((x) => x.itemId === it.id);
      if (d < 0) {
        const why = e ? `${e.type}${e.note ? `: ${e.note}` : ''}` : 'Stock reduced';
        consumed[it.id] = consumeFifo(S, it, -d, why.slice(0, 80), e && e.eid);
        if (e) e.lots = [...new Set([...(e.lots || []), ...consumed[it.id].map((u) => u.lot)])].slice(0, 6);
      } else inc.push([it, d, e]);
    }
    for (const [it, d, e] of inc) {
      const c = ctx.src[it.id] || {};
      let src = c.src || (e && e.type === 'RECEIVE' ? 'PO' : e && e.type === 'IN' && e.section === 'conveyor' ? 'RUN' : e && e.type === 'STOCKTAKE' ? 'COUNT' : 'ADJ');
      let ref = c.ref || (e ? (e.type === 'IN' && e.section === 'conveyor' ? `Run #${S.conveyor.run.no || 0}` : e.note || e.type) : 'Adjustment');
      const parents = [];
      for (const b of A.BOM[it.id] || []) for (const u of consumed[b.itemId] || []) parents.push(u);
      let lot = null;
      if (src === 'RUN') {
        // one lot per production run: merge
        lot = S.lots.find((l) => l.itemId === it.id && l.src === 'RUN' && l.ref === ref);
      }
      if (lot) {
        lot.qty = A.round(lot.qty + d, 3); lot.left = A.round(lot.left + d, 3);
        for (const p of parents) {
          const ex = lot.parents.find((x) => x.lot === p.lot);
          if (ex) ex.qty = A.round(ex.qty + p.qty, 3); else lot.parents.push(p);
        }
      } else lot = newLot(S, it, d, { src, ref, parents, supplier: c.supplier || '' });
      if (e) e.lots = [...new Set([...(e.lots || []), lot.id])].slice(0, 6);
    }
    ctx.src = {};
    pruneLots(S);
  }
  A.hooks.commit.push(trackLots);

  // a received PO becomes its own lot with the supplier on it
  A.hooks.ledger.push((entry, e) => {
    if (e.type === 'RECEIVE' && e.itemId) {
      const po = (A.S.orders || []).find((o) => e.note && e.note.startsWith(A.poName(o)));
      ctx.src[e.itemId] = { src: 'PO', ref: po ? A.poName(po) : 'Purchase order', supplier: po ? po.supplier || 'Approved vendor' : '' };
    }
  });

  // conveyor item: build from the BOM
  A.hooks.item.push((it) => {
    if (!it) return;
    const S = A.S;
    for (const b of A.BOM[it.id] || []) {
      const c = S.items[b.itemId];
      if (!c) continue;
      c.stock = Math.max(0, A.round(num(c.stock) - b.qty, 3)); c.updated = Date.now();
      A.addLedger({ type: 'CONSUME', itemId: c.id, name: c.name, qty: -b.qty, after: c.stock, unit: c.unit, note: `Used to build ${it.name} (run #${S.conveyor.run.no || 0})`, section: 'conveyor' }, `BOM:${c.id}:${S.conveyor.run.no || 0}`);
    }
  });

  /* genealogy tree for a lot: parents (what it was made from) and
     children (lots that consumed it) */
  A.genealogy = function genealogy(lotId) {
    const S = A.S;
    const lot = A.findLot(lotId);
    if (!lot) return null;
    const children = S.lots.filter((l) => l.parents.some((p) => p.lot === lotId)).map((l) => ({ lot: l.id, name: l.name, qty: l.parents.filter((p) => p.lot === lotId).reduce((t, p) => t + p.qty, 0) }));
    const events = S.ledger.filter((e) => (e.lots || []).includes(lotId)).slice(0, 20);
    return { lot, parents: lot.parents.map((p) => ({ ...p, info: A.findLot(p.lot) })), children, events };
  };

  /* ------------------------------------------------------------------ */
  /* daily history                                                        */
  /* ------------------------------------------------------------------ */
  function day(S, ts = Date.now()) {
    const k = dayKey(ts);
    if (!S.hist[k]) S.hist[k] = { in: 0, lost: 0, rej: 0, recv: 0, orders: 0, cons: {} };
    const keys = Object.keys(S.hist).sort();
    while (keys.length > 21) delete S.hist[keys.shift()];
    return S.hist[k];
  }
  A.hooks.ledger.push((entry, e) => {
    const S = A.S;
    const h = day(S);
    const qv = num(e.qty);
    switch (e.type) {
      case 'IN': if (e.section === 'conveyor') h.in += Math.max(1, qv); break;
      case 'LOST': h.lost += 1; break;
      case 'REJECT': h.rej += 1; break;
      case 'RECEIVE': h.recv += 1; break;
      case 'ORDER': if (!/cancelled/.test(e.note || '')) h.orders += 1; break;
      default: break;
    }
    if (e.itemId && qv < 0 && ['CONSUME', 'OUT', 'STOCKTAKE', 'ADJUST', 'REJECT'].includes(e.type)) {
      h.cons[e.itemId] = A.round(num(h.cons[e.itemId]) + -qv, 3);
    }
  });

  /* The page starts with 13 days of demo history so the trend charts have
     something to show. Those days are flagged demo:true and the charts say so. */
  function seedHistory(S) {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 13; i >= 1; i--) {
      const ts = Date.now() - i * DAY;
      const k = dayKey(ts);
      if (S.hist[k]) continue;
      const wk = new Date(ts).getDay();
      const f = wk === 0 ? 0.25 : wk === 6 ? 0.6 : 1;
      const h = { demo: true, in: Math.round((150 + rnd() * 70) * f), lost: Math.round((2 + rnd() * 9) * f), rej: Math.round(rnd() * 4 * f), recv: Math.round(rnd() * 3), orders: Math.round(rnd() * 3), cons: {} };
      for (const it of Object.values(S.items)) {
        if (!(num(it.dailyUse) > 0)) continue;
        h.cons[it.id] = A.round(num(it.dailyUse) * f * (0.6 + rnd() * 0.8), it.unit === 'pcs' ? 0 : 2);
      }
      S.hist[k] = h;
    }
  }

  /* ------------------------------------------------------------------ */
  /* predictive replenishment                                             */
  /* ------------------------------------------------------------------ */
  // usage per day: exponentially weighted over the last 14 days of history,
  // blended with the planner's figure while history is short
  A.usageStats = function usageStats(it) {
    const S = A.S;
    const keys = Object.keys(S.hist || {}).sort().slice(-14);
    const today = dayKey(Date.now());
    const vals = keys.filter((k) => k !== today).map((k) => num(S.hist[k].cons[it.id]));
    const plan = Math.max(0, num(it.dailyUse));
    if (vals.length < 3) return { rate: plan, sd: plan * 0.3, n: vals.length, trend: 0, series: vals };
    let w = 0; let s = 0;
    vals.forEach((v, i) => { const wt = Math.pow(1.25, i); w += wt; s += v * wt; });
    const ew = s / w;
    const mean = vals.reduce((t, v) => t + v, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((t, v) => t + (v - mean) ** 2, 0) / Math.max(1, vals.length - 1));
    const half = Math.floor(vals.length / 2);
    const a = vals.slice(0, half).reduce((t, v) => t + v, 0) / Math.max(1, half);
    const b = vals.slice(half).reduce((t, v) => t + v, 0) / Math.max(1, vals.length - half);
    const rate = plan > 0 ? 0.7 * ew + 0.3 * plan : ew;
    return { rate, sd, n: vals.length, trend: a > 0 ? (b - a) / a : 0, series: vals };
  };
  A.forecast = function forecast(it) {
    const u = A.usageStats(it);
    const rate = u.rate;
    const stock = num(it.stock);
    const L = Math.max(0, num(it.leadDays));
    const onOrder = A.openOrders(it.id).reduce((t, o) => t + num(o.qty), 0);
    const safety = 1.65 * u.sd * Math.sqrt(Math.max(1, L)); // ~95 % service level
    const rop = rate * L + safety;
    const days = rate > 0 ? stock / rate : Infinity;
    const reorderAt = Math.max(num(it.min), 0);
    const low = stock <= reorderAt;
    const target = Math.max(num(it.max), rop + rate * 7);
    const raw = low ? Math.ceil(target - stock - onOrder) : 0;
    const suggest = Math.max(0, it.unit === 'pcs' || it.unit === 'cans' ? Math.ceil(raw) : Math.round(raw));
    const trigger = Math.max(reorderAt, rop);
    const daysToReorder = rate > 0 ? Math.max(0, (stock - trigger) / rate) : Infinity;
    const orderBy = Number.isFinite(daysToReorder) ? Date.now() + Math.max(0, daysToReorder - L) * DAY : null;
    const stockoutTs = Number.isFinite(days) ? Date.now() + days * DAY : null;
    return { rate, days, suggest, daysToReorder, orderBy, rop, safety, onOrder, stockoutTs, trend: u.trend, n: u.n, sd: u.sd };
  };

  /* ------------------------------------------------------------------ */
  /* production runs and OEE                                              */
  /* ------------------------------------------------------------------ */
  A.oee = function oee(r = A.S.conveyor.run, now = Date.now()) {
    if (!r || !r.startedAt) return null;
    const end = r.active ? now : r.stoppedAt || now;
    const planned = Math.max(1, end - r.startedAt);
    const paused = num(r.pausedMs) + (r.active && r.pauseAt ? now - r.pauseAt : 0);
    const availability = Math.max(0, Math.min(1, (planned - paused) / planned));
    const slots = num(r.tracked) + num(r.lost);
    const performance = slots ? num(r.tracked) / slots : 1;
    const good = Math.max(0, num(r.tracked) - num(r.rejects));
    const quality = num(r.tracked) ? good / num(r.tracked) : 1;
    return { availability, performance, quality, oee: availability * performance * quality, planned, running: planned - paused, good, slots };
  };
  A.hooks.runStop.push((r) => {
    const o = A.oee(r);
    const S = A.S;
    S.runs.unshift({ no: r.no, start: r.startedAt, stop: r.stoppedAt, tracked: r.tracked, lost: r.lost, rejects: num(r.rejects), takt: A.intervalMs(), itemId: S.conveyor.itemId, a: o ? A.round(o.availability, 3) : 1, p: o ? A.round(o.performance, 3) : 1, q: o ? A.round(o.quality, 3) : 1, oee: o ? A.round(o.oee, 3) : 1 });
    if (S.runs.length > 20) S.runs.length = 20;
  });

  A.extOps.reject = (a) => {
    const S = A.S;
    const it = S.items[S.conveyor.itemId];
    if (!it) return false;
    const n = Math.max(1, Math.min(50, Math.round(num(a.qty, 1))));
    it.stock = Math.max(0, num(it.stock) - n); it.updated = Date.now();
    if (S.conveyor.run.active) S.conveyor.run.rejects = num(S.conveyor.run.rejects) + n;
    A.addLedger({ type: 'REJECT', itemId: it.id, name: it.name, qty: -n, after: it.stock, unit: it.unit, note: `${n} failed QC (${String(a.reason || 'visual inspection').slice(0, 40)}), by ${String(a.by || 'Operator').slice(0, 30)}`, section: 'conveyor' });
    return true;
  };
  A.extOps.autoRecon = (a) => { A.S.tray.autoRecon = !!a.on; return true; };
  A.extOps.setSupplier = (a) => { const o = (A.S.orders || []).find((x) => x.id === a.id); if (!o) return false; o.supplier = String(a.supplier || '').slice(0, 40); return true; };

  /* ------------------------------------------------------------------ */
  /* automatic tray reconciliation                                        */
  /* ------------------------------------------------------------------ */
  // a tray mismatch that holds the same count for 4 s is booked automatically
  let recon = { key: '', since: 0 };
  A.hooks.tick.push(() => {
    const S = A.S;
    if (!S.tray.autoRecon) return;
    const it = S.items[S.tray.itemId];
    const m = S.tray.meas;
    if (!it || !m || m.itemId !== it.id || !it.discrepancy) { recon = { key: '', since: 0 }; return; }
    const key = `${it.id}:${m.count}`;
    if (recon.key !== key) { recon = { key, since: Date.now() }; return; }
    if (Date.now() - recon.since >= 4000) {
      recon = { key: '', since: 0 };
      A.acceptStocktake('auto-reconciliation');
      A.commit();
    }
  });

  /* ------------------------------------------------------------------ */
  /* live sensor series and diagnostics (every screen)                    */
  /* ------------------------------------------------------------------ */
  const SERIES_MAX = 240; // ~4 min at 1 Hz
  A.series = { dist_mm: [], temp_c: [], hum: [], rssi: [], loop_ms: [], msg: [] };
  let lastTele = 0;
  A.teleGaps = [];
  A.hooks.telemetry.push((t) => {
    const now = Date.now();
    const push = (k, v) => { if (v === undefined || v === null || !Number.isFinite(+v)) return; const s = A.series[k]; s.push([now, +v]); if (s.length > SERIES_MAX) s.shift(); };
    push('dist_mm', t.dist_mm >= 0 ? t.dist_mm : undefined);
    push('temp_c', t.temp_c); push('hum', t.hum); push('rssi', t.rssi);
    push('loop_ms', t.loop_max_us !== undefined ? t.loop_max_us / 1000 : undefined);
    if (lastTele) { A.teleGaps.push(now - lastTele); if (A.teleGaps.length > 60) A.teleGaps.shift(); }
    lastTele = now;
  });

  // rules: each returns null or {sev, title, text}
  let irBlockedSince = { a: 0, b: 0 };
  A.diagnose = function diagnose() {
    const t = A.dev.tele || {};
    const out = [];
    const fresh = A.deviceFresh();
    const add = (sev, part, title, text) => out.push({ sev, part, title, text });
    if (!A.dev.everSeen) { add('info', 'Controller', 'Controller not seen yet', 'Power the ARGUS board and join the Wi-Fi hotspot.'); return out; }
    if (!fresh) { add('bad', 'Controller', 'Controller offline', `No telemetry for ${Math.round((Date.now() - A.dev.teleTs) / 1000)} s. Check power, Wi-Fi and the broker.`); return out; }
    const now = Date.now();
    for (const k of ['a', 'b']) {
      const on = !!t[`ir_${k}`];
      if (on && !irBlockedSince[k]) irBlockedSince[k] = now;
      if (!on) irBlockedSince[k] = 0;
      if (irBlockedSince[k] && now - irBlockedSince[k] > 30000) add('warn', `IR-${k.toUpperCase()}`, `IR-${k.toUpperCase()} blocked for ${Math.round((now - irBlockedSince[k]) / 1000)} s`, 'A part is stuck in the gate, or the sensor pot is turned too far.');
      const st = t[`ir${k.toUpperCase()}`];
      if (st && num(st.blocks) > 0 && num(st.chatter) / Math.max(1, num(st.blocks)) > 20 && !t.debounce_ms) add('warn', `IR-${k.toUpperCase()}`, `IR-${k.toUpperCase()} output chatters`, `${st.chatter} raw bounces for ${st.blocks} blocks. Turn the module pot, or flash firmware v1.4 (filters it).`);
    }
    if (t.dist_mm !== undefined && num(t.dist_mm) < 0) add('warn', 'Ultrasonic', 'Ultrasonic: no echo', 'Check the HC-SR04 wiring (TRIG IO2, ECHO IO21 via the divider) and that the tray is within 2-400 cm.');
    if (t.dist_mm !== undefined && num(t.dist_mm) > 0 && num(t.dist_mm) < 20) add('warn', 'Ultrasonic', 'Ultrasonic too close', 'Under 2 cm the HC-SR04 is unreliable. Lower the stack or raise the sensor.');
    if (t.rfid === false) add('bad', 'RFID', 'RFID reader not found', 'The Si512 is not answering on I2C (0x28). Check J8 and 3V3.');
    if (t.oled === false) add('info', 'OLED', 'OLED not found', 'Display missing at 0x3C. Counting still works.');
    if (t.dht === false) add('warn', 'DHT11', 'DHT11 not reading', 'Check DATA on IO8, 3V3 and GND.');
    if (num(t.rssi) && num(t.rssi) < -75) add('warn', 'Wi-Fi', `Weak Wi-Fi (${t.rssi} dBm)`, 'Move the hotspot closer; MQTT may drop.');
    if (num(t.loop_max_us) > 250000) add('warn', 'Firmware', `Slow firmware loop (${Math.round(num(t.loop_max_us) / 1000)} ms)`, 'Something blocks the loop (Wi-Fi reconnect, I2C). Sensors are still sampled by the timer in v1.4.');
    if (num(t.dropped) > 0) add('warn', 'Firmware', `${t.dropped} edges dropped`, 'The edge queue overflowed. Usually IR chatter on old firmware.');
    if (num(t.heap) && num(t.heap) < 40000) add('warn', 'Firmware', `Low memory (${Math.round(num(t.heap) / 1024)} kB)`, 'Free heap is low; reboot the board if it misbehaves.');
    if (num(t.temp_c) > 40) add('warn', 'Climate', `Hot (${t.temp_c} °C)`, 'Check ventilation around the line.');
    if (num(t.buffered) > 0) add('info', 'MQTT', `${t.buffered} events buffered on the board`, 'The board kept these while offline and is sending them now.');
    const covered = ['us_noecho', 'rfid_missing', 'oled_missing', 'dht_fail', 'ir_a_stuck', 'ir_b_stuck', 'edge_overflow'];
    if (Array.isArray(t.faults)) {
      for (const k of ['a', 'b']) if (t.faults.includes(`ir_${k}_stuck`) && !out.some((o) => o.part === `IR-${k.toUpperCase()}` && /blocked/.test(o.title))) add('warn', `IR-${k.toUpperCase()}`, `IR-${k.toUpperCase()} blocked for over 30 s`, 'Reported by the board self-check. A part is stuck in the gate, or the pot is turned too far.');
      for (const f of t.faults) if (!covered.includes(f)) add('warn', 'Board', `Board reports: ${String(f).replace(/_/g, ' ')}`, 'Raised by the firmware self-check.');
    }
    return out;
  };

  /* ------------------------------------------------------------------ */
  /* cloud sync (optional Vercel API + PostgreSQL)                        */
  /* ------------------------------------------------------------------ */
  A.cloud = { state: 'checking', db: false, sent: 0, last: 0, error: '', restored: 0, savedRev: 0, orders: 0 };
  const canApi = /^https?:$/.test(location.protocol);
  const t0 = Date.now();
  let gateOpen = !canApi;
  // the hub election waits (max 7 s) for the first database check + restore
  A.hubGate = () => gateOpen || Date.now() - t0 > 7000;
  const openGate = () => { if (!gateOpen) { gateOpen = true; setTimeout(() => A.hub.tick(), 50); } };
  const apiHeaders = (json) => {
    const h = json ? { 'content-type': 'application/json' } : {};
    if (A.settings.apiToken) h['x-argus-token'] = A.settings.apiToken;
    return h;
  };

  async function restoreFromDb() {
    try {
      const r = await fetch(`/api/state?prefix=${encodeURIComponent(A.settings.prefix)}`, { cache: 'no-store', headers: apiHeaders(false) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      if (j.state && num(j.rev) > num(A.S.rev)) {
        if (A.applyRemoteState(j.state)) { A.cloud.restored = Date.now(); A.cloud.savedRev = num(j.rev); }
      } else if (j.state) A.cloud.savedRev = num(j.rev);
    } catch (e) { A.cloud.error = 'restore: ' + e.message; }
  }

  let firstCheck = true;
  async function checkCloud() {
    if (!canApi) { A.cloud.state = 'off'; openGate(); return; }
    try {
      const r = await fetch('/api/health', { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      A.cloud.db = !!j.db; A.cloud.state = j.db ? 'ok' : 'nodb'; A.cloud.error = j.error || '';
      A.cloud.orders = num(j.orders);
      if (j.db && firstCheck) await restoreFromDb();
    } catch (e) { A.cloud.state = 'off'; A.cloud.error = e.message; }
    firstCheck = false;
    openGate();
    A.emit('cloud');
  }
  setTimeout(checkCloud, 300);
  setInterval(checkCloud, 60000);

  const SYNC_KEY = () => `argus.cloud.last.${A.settings.prefix}`;
  let syncing = false;
  async function syncCloud() {
    if (!A.hub.isHub || A.cloud.state !== 'ok' || syncing) return;
    syncing = true;
    const since = num(localStorage.getItem(SYNC_KEY()), 0);
    const fresh = A.S.ledger.filter((e) => e.ts > since && e.eid).slice(0, 200).reverse();
    const S = A.S;
    const sendState = num(S.rev) > num(A.cloud.savedRev);
    const body = {
      prefix: A.settings.prefix,
      events: fresh.map((e) => ({ eid: e.eid, ts: e.ts, type: e.type, item_id: e.itemId || null, name: e.name || null, qty: num(e.qty), after: e.after === undefined ? null : num(e.after), unit: e.unit || null, section: e.section || null, note: e.note || null, lots: e.lots || [] })),
      items: Object.values(S.items).map((i) => ({ id: i.id, sku: i.sku, name: i.name, industry: i.industry, category: i.category, method: i.method, unit: i.unit, stock: num(i.stock), min: num(i.min), max: num(i.max), location: i.location || null })),
      lots: S.lots.slice(0, 60).map((l) => ({ id: l.id, item_id: l.itemId, qty: l.qty, left: l.left, src: l.src, ref: l.ref, ts: l.ts, parents: l.parents })),
      orders: (S.orders || []).slice(0, 60),
      state: sendState ? S : undefined,
    };
    const rev = num(S.rev);
    try {
      const r = await fetch('/api/ingest', { method: 'POST', headers: apiHeaders(true), body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      if (fresh.length) localStorage.setItem(SYNC_KEY(), String(fresh[fresh.length - 1].ts));
      if (sendState) A.cloud.savedRev = Math.max(num(A.cloud.savedRev), rev);
      A.cloud.sent += num(j.inserted); A.cloud.last = Date.now(); A.cloud.error = '';
    } catch (e) { A.cloud.error = e.message; }
    syncing = false;
    A.emit('cloud');
  }
  setInterval(syncCloud, 10000);
  // save within ~2 s of any change made by the hub (orders, receipts, stock edits...)
  let syncTimer = null;
  A.onChange((kind) => {
    if (kind !== 'state' || !A.hub.isHub || A.cloud.state !== 'ok') return;
    clearTimeout(syncTimer); syncTimer = setTimeout(syncCloud, 1500);
  });
  A.cloudSyncNow = syncCloud;
  A.cloudHistory = async (params = {}) => {
    const qs = new URLSearchParams({ prefix: A.settings.prefix, ...params });
    const r = await fetch(`/api/history?${qs}`, { headers: apiHeaders(false) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };
}());

/* ---------------------------------------------------------------------- */
/* Demo mode: drives every part of ARGUS with realistic random data from    */
/* this browser. The simulated board talks over MQTT exactly like the real  */
/* one, so every open screen sees the same demo.                            */
/* ---------------------------------------------------------------------- */
(function () {
  const A = window.ARGUS;
  const num = A.num;
  const timers = [];
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const every = (lo, hi, fn) => {
    const go = () => { const t = setTimeout(() => { try { fn(); } catch (e) { console.error('demo', e); } if (A.demo.on) go(); }, lo + Math.random() * (hi - lo)); timers.push(t); };
    go();
  };
  const REASONS = ['solder bridge', 'missing part', 'scratched mask', 'wrong orientation', 'failed flash test'];
  A.demo = {
    on: false,
    since: 0,
    start() {
      if (this.on) return;
      this.on = true; this.since = Date.now();
      localStorage.setItem('argus.demo', '1');
      A.sim.dropPct = 8;
      A.sim.start();
      const S = A.S;
      if (num(S.conveyor.targetCount) / Math.max(1, num(S.conveyor.windowSec)) < 0.2) A.op('conveyorConfig', { targetCount: 10, windowSec: 30 });
      if (!S.conveyor.run.active) A.op('runStart');
      if (!S.conveyor.motor.run) { A.op('motor', { run: true }); A.sendCmd({ cmd: 'motor', run: true, speed: S.conveyor.motor.speed }); }
      // QC rejects
      every(35000, 70000, () => A.op('reject', { qty: 1, by: 'QC station', reason: pick(REASONS) }));
      // shop-floor consumption of manual items
      every(15000, 30000, () => {
        const items = Object.values(A.S.items).filter((i) => i.method === 'manual' && !i.scrap && num(i.dailyUse) > 0 && num(i.stock) > 0);
        if (!items.length) return;
        const it = pick(items);
        const take = Math.max(1, Math.round(num(it.dailyUse) * (0.1 + Math.random() * 0.25)));
        A.op('adjustStock', { id: it.id, delta: -Math.min(take, num(it.stock)), by: 'Issued to production' });
      });
      // a demand spike pushes one item under its reorder point now and then
      every(70000, 110000, () => {
        const items = Object.values(A.S.items).filter((i) => i.method === 'manual' && !i.scrap && num(i.min) > 0 && A.itemStatus(i).key === 'ok' && !A.openOrders(i.id).length);
        if (!items.length) return;
        const it = pick(items);
        A.op('setStock', { id: it.id, value: Math.max(1, Math.floor(num(it.min) * (0.55 + Math.random() * 0.35))), by: 'Demand spike' });
      });
      // planner: order low items, goods arrive ~40 s later
      every(20000, 30000, () => {
        const S2 = A.S;
        for (const it of Object.values(S2.items)) {
          if (['low', 'crit', 'out'].includes(A.itemStatus(it).key) && !A.openOrders(it.id).length && !it.scrap) {
            const f = A.forecast(it);
            A.op('order', { itemId: it.id, qty: f.suggest || Math.max(1, num(it.max) - num(it.stock)), by: 'Demo planner' });
            break;
          }
        }
        for (const o of A.openOrders()) if (Date.now() - o.ts > 40000) { A.op('receiveOrder', { id: o.id }); break; }
      });
      A.emit('demo');
    },
    stop() {
      if (!this.on) return;
      this.on = false;
      localStorage.removeItem('argus.demo');
      while (timers.length) clearTimeout(timers.pop());
      A.sim.stop();
      if (A.S.conveyor.run.active) A.op('runStop');
      A.emit('demo');
    },
  };
  // resume after a reload of the demo screen
  if (localStorage.getItem('argus.demo') === '1') setTimeout(() => A.demo.start(), 4500);
}());
