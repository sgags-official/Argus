/*
  ARGUS core: settings, shared state, MQTT, hub election, operations,
  device-event processing, conveyor lost-item timer, alerts, simulator.

  Topics under <prefix> (default argus/team64):
    status     device -> all   retained; LWT {"online":false}
    telemetry  device -> all   live sensor snapshot (~1-2 per s)
    event      device -> hub   {"type":"item"|"tag"|"stack"|"roller"|"button", seq, boot}
    cmd        web -> device   {"cmd":"motor","run":true,"speed":60} {"cmd":"beep"} {"cmd":"time"}
    state      hub -> all      retained full snapshot (inventory, ledger, config)
    op         any -> hub      change requests (admin edits, run start/stop, motor ...)
    hub        browsers        retained hub lock {"id","ts"}

  Exactly one open browser is the "hub". It turns device events into stock
  changes and publishes the snapshot. Every other browser mirrors it and sends
  changes as ops. If the hub closes, another browser takes over within ~12 s.
*/
'use strict';

const A = (window.ARGUS = {});

/* ---------------- helpers ---------------- */
/* Extension points used by engine.js (batches, history, OEE, cloud sync). */
A.hooks = { ledger: [], commit: [], tick: [], item: [], runStop: [], telemetry: [] };
A.extOps = {};
const runHooks = (k, ...args) => { for (const h of A.hooks[k]) { try { h(...args); } catch (e) { console.error(`hook ${k}`, e); } } };
A.runHooks = runHooks;
let eidSeq = 0;
/* Event IDs: EV-<time base36>-<seq>, unique per hub and sortable. */
A.newEid = () => `EV-${Date.now().toString(36).toUpperCase()}-${(eidSeq = (eidSeq + 1) % 1296).toString(36).toUpperCase().padStart(2, '0')}`;
A.rid = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => (b % 16).toString(16)).join('');
A.num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
A.round = (v, dp = 0) => { const f = 10 ** dp; return Math.round(v * f) / f; };
A.cleanUid = (u) => String(u ?? '').toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 20);
A.today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
A.clone = (o) => JSON.parse(JSON.stringify(o));

async function sha256(text) {
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381; for (const c of text) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; // fallback (http only)
  return `djb2-${h.toString(16)}`;
}
A.sha256 = sha256;

/* ---------------- settings (per browser) ---------------- */
const DEFAULTS = { broker: 'wss://broker.hivemq.com:8884/mqtt', username: '', password: '', prefix: 'argus/team64' };
A.loadSettings = function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('argus.settings') || '{}'); } catch { /* ignore */ }
  const s = { ...DEFAULTS, broker: saved.broker || DEFAULTS.broker, username: saved.username || '', password: saved.password || '', prefix: saved.prefix || DEFAULTS.prefix };
  const q = new URLSearchParams(location.search);
  if (q.get('broker')) s.broker = q.get('broker');
  if (q.get('prefix')) s.prefix = q.get('prefix');
  s.prefix = s.prefix.replace(/\/+$/, '');
  return s;
};
A.settings = A.loadSettings();
A.saveSettings = (s) => {
  A.settings = { ...A.settings, ...s };
  localStorage.setItem('argus.settings', JSON.stringify(A.settings));
};
const topic = (sub) => `${A.settings.prefix}/${sub}`;
A.topic = topic;

/* ---------------- state ---------------- */
A.blankState = function blankState() {
  return {
    v: 2,
    rev: 0,
    by: '',
    items: window.seedInventory(),
    tags: {
      '27DF4C01': { itemId: 'ACR-3', kind: 'Card', label: 'Tray tag A' },
      '99C36B05': { itemId: 'EN8-40', kind: 'Keyfob', label: 'Tray tag B' },
    },
    conveyor: {
      itemId: 'PCB-FIN-ARG',
      targetCount: 10,
      windowSec: 30,
      tolerancePct: 0,
      motor: { run: false, speed: 60 },
      run: { active: false, startedAt: 0, timerAt: 0, lastItemAt: 0, lastLostAt: 0, tracked: 0, lost: 0, stoppedAt: 0, no: 0, pausedMs: 0, pauseAt: 0 },
      today: { date: A.today(), in: 0, lost: 0 },
      minutes: [], // [minuteStartMs, in, lost]
    },
    tray: { emptyMm: 150, uid: '', itemId: '', last: null, meas: null, unknown: null },
    filament: { itemId: 'FIL-PLA-BLK' },
    ledger: [],
    orders: [],
    orderNo: 1000,
    mig: 3,
    seen: {},
    adminHash: '',
    created: Date.now(),
  };
};

/* SKU numbers: stable pseudo-random per item id, same on every screen. */
const IND_CODE = { 'PCB manufacturing': 'PC', 'CNC and VMC': 'CN', 'Laser cutting': 'LC', '3D printing': '3D', 'Spinning mills': 'SM' };
A.makeSku = function makeSku(it, used) {
  let h = 2166136261;
  for (const ch of String(it.id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const code = IND_CODE[it.industry] || 'GN';
  let n = 10000 + (h % 89999);
  let sku = `ARG-${code}-${n}`;
  while (used && used.has(sku)) { n = n >= 99999 ? 10000 : n + 1; sku = `ARG-${code}-${n}`; }
  if (used) used.add(sku);
  return sku;
};
/* Upgrades a saved/remote state in place. Returns true if anything changed. */
A.migrate = function migrate(S) {
  if (!S || !S.items) return false;
  let changed = false;
  const used = new Set(Object.values(S.items).map((i) => i.sku).filter(Boolean));
  for (const it of Object.values(S.items)) if (!it.sku) { it.sku = A.makeSku(it, used); changed = true; }
  if (!Array.isArray(S.orders)) { S.orders = []; changed = true; }
  if (S.orderNo === undefined) { S.orderNo = 1000; changed = true; }
  const r = S.conveyor && S.conveyor.run;
  if (r && r.pausedMs === undefined) { r.pausedMs = 0; r.pauseAt = 0; changed = true; }
  if (A.num(S.mig) < 3) {
    // Tags requested on 18 Dec: card = PMMA 3 mm, keyfob = EN8 40 mm square billet.
    if (!S.items['ACR-3']) S.items['ACR-3'] = { ...window.makeStackItem('ACR', 3, { stock: 22, min: 8, max: 50, dailyUse: 1.5, leadDays: 3 }), updated: Date.now() };
    if (!S.items['EN8-40']) S.items['EN8-40'] = { ...window.makeStackItem('EN8', 40, { stock: 3, min: 2, max: 6, dailyUse: 0.5, leadDays: 7 }), updated: Date.now() };
    for (const id of ['ACR-3', 'EN8-40']) if (!S.items[id].sku) S.items[id].sku = A.makeSku(S.items[id], used);
    S.items['ACR-3'].location = 'Smart tray';
    Object.assign(S.items['EN8-40'], { location: 'Smart tray', stock: Math.min(A.num(S.items['EN8-40'].stock), 3), min: 2, max: 6 });
    if (S.items['ACR-2'] && S.items['ACR-2'].location === 'Smart tray') S.items['ACR-2'].location = 'Rack L-2';
    if (S.items['AL-10'] && S.items['AL-10'].location === 'Smart tray') S.items['AL-10'].location = 'Rack C-1';
    S.tags = S.tags || {};
    S.tags['27DF4C01'] = { ...(S.tags['27DF4C01'] || {}), itemId: 'ACR-3', kind: 'Card', label: 'Tray tag A' };
    S.tags['99C36B05'] = { ...(S.tags['99C36B05'] || {}), itemId: 'EN8-40', kind: 'Keyfob', label: 'Tray tag B' };
    if (S.tray && (S.tray.uid === '27DF4C01' || S.tray.uid === '99C36B05')) { S.tray.itemId = S.tags[S.tray.uid].itemId; S.tray.meas = null; }
    S.mig = 3;
    changed = true;
  }
  return changed;
};

const stateKey = () => `argus.v2.state.${A.settings.prefix}`;
function loadLocal() {
  try {
    const s = JSON.parse(localStorage.getItem(stateKey()) || 'null');
    if (s && s.v === 2 && s.items) return s;
  } catch { /* ignore */ }
  return null;
}
A.S = loadLocal() || A.blankState();
A.migrate(A.S);

const listeners = new Set();
A.onChange = (fn) => listeners.add(fn);
function emit(kind) { for (const fn of listeners) { try { fn(kind); } catch (e) { console.error(e); } } }
A.emit = emit;

/* ---------------- ledger ---------------- */
const LEDGER_MAX = 300;
A.addLedger = function addLedger(e, mergeKey) {
  const S = A.S;
  const now = Date.now();
  const top = S.ledger[0];
  if (mergeKey && top && top.mergeKey === mergeKey && now - top.ts < 60000) {
    top.qty = A.round(A.num(top.qty) + A.num(e.qty), 3);
    top.count = (top.count || 1) + 1;
    top.ts = now;
    if (e.after !== undefined) top.after = e.after;
    if (e.note) top.note = e.note;
    runHooks('ledger', top, e);
    return top;
  }
  const entry = { id: A.rid(10), eid: A.newEid(), ts: now, ...e };
  if (mergeKey) entry.mergeKey = mergeKey;
  S.ledger.unshift(entry);
  runHooks('ledger', entry, e);
  if (S.ledger.length > LEDGER_MAX) S.ledger.length = LEDGER_MAX;
  return entry;
};

/* ---------------- derived values ---------------- */
A.itemStatus = function itemStatus(it) {
  if (!it) return { key: 'none', label: '–', cls: 'muted' };
  if (it.discrepancy) return { key: 'disc', label: 'Discrepancy', cls: 'bad' };
  if (it.scrap) return { key: 'scrap', label: 'Scrap', cls: 'muted' };
  if (A.num(it.stock) <= 0 && A.num(it.min) > 0) return { key: 'out', label: 'Out of stock', cls: 'bad' };
  if (A.num(it.min) > 0 && A.num(it.stock) <= A.num(it.min) / 2) return { key: 'crit', label: 'Critical', cls: 'bad' };
  if (A.num(it.min) > 0 && A.num(it.stock) <= A.num(it.min)) return { key: 'low', label: 'Low', cls: 'warn' };
  return { key: 'ok', label: 'Healthy', cls: 'ok' };
};
A.intervalMs = () => (A.num(A.S.conveyor.windowSec, 30) * 1000) / Math.max(1, A.num(A.S.conveyor.targetCount, 10));
A.effIntervalMs = () => A.intervalMs() * (1 + A.num(A.S.conveyor.tolerancePct, 0) / 100);
A.runExpected = () => {
  const r = A.S.conveyor.run;
  if (!r.startedAt) return 0;
  // Every takt slot is either a part that arrived (tracked) or a gap (lost).
  return A.num(r.tracked) + A.num(r.lost);
};
A.observedDailyUse = function observedDailyUse(id) {
  const since = Date.now() - 24 * 3600 * 1000;
  let used = 0;
  for (const e of A.S.ledger) {
    if (e.ts < since) break;
    if (e.itemId === id && A.num(e.qty) < 0 && ['OUT', 'CONSUME', 'STOCKTAKE'].includes(e.type)) used += -A.num(e.qty);
  }
  return used;
};
A.forecast = function forecast(it) {
  const seeded = A.num(it.dailyUse);
  const rate = Math.max(seeded, 0);
  const days = rate > 0 ? A.num(it.stock) / rate : Infinity;
  const reorderAt = A.num(it.min);
  const suggest = A.num(it.stock) <= reorderAt ? Math.max(0, Math.ceil(A.num(it.max) - A.num(it.stock))) : 0;
  const daysToReorder = rate > 0 ? Math.max(0, (A.num(it.stock) - reorderAt) / rate) : Infinity;
  const orderBy = Number.isFinite(daysToReorder) ? Date.now() + Math.max(0, daysToReorder - A.num(it.leadDays)) * 86400000 : null;
  return { rate, days, suggest, daysToReorder, orderBy };
};

/* Tray measurement for the active stackable */
A.trayMeasure = function trayMeasure(itemId, mm) {
  const it = A.S.items[itemId];
  if (!it || !Number.isFinite(mm) || mm <= 0) return null;
  const height = Math.max(0, A.num(A.S.tray.emptyMm, 150) - mm);
  const t = Math.max(0.1, A.num(it.thicknessMm, 2));
  const count = Math.max(0, Math.round(height / t));
  const uncReal = 3 / t; // HC-SR04 is about +/-3 mm
  const unc = A.round(uncReal, uncReal < 1 ? 1 : 1);
  return { itemId, count, unc, height: A.round(height, 1), mm, ts: Date.now() };
};

/* ---------------- alerts (derived, every browser) ---------------- */
A.openOrders = (itemId) => (A.S.orders || []).filter((o) => o.status === 'open' && (!itemId || o.itemId === itemId));
A.poName = (o) => `PO-${o.no}`;
A.alerts = function alerts() {
  const S = A.S;
  const out = [];
  for (const it of Object.values(S.items)) {
    const st = A.itemStatus(it);
    if (st.key === 'disc') {
      const m = S.tray.meas && S.tray.meas.itemId === it.id ? S.tray.meas : null;
      out.push({ key: `disc:${it.id}`, sev: 'bad', section: 'stack', title: `Count mismatch: ${it.name}`, text: m ? `Tray counts ${m.count} ± ${m.unc}, records say ${it.stock}.` : 'Tray count does not match the records.' });
    } else if (['out', 'crit', 'low'].includes(st.key)) {
      const po = A.openOrders(it.id)[0];
      out.push({ key: `${st.key}:${it.id}`, sev: po ? 'info' : st.key === 'low' ? 'warn' : 'bad', section: 'replenish', itemId: it.id, title: `${st.label} stock: ${it.name}`, text: `${A.fmtQty(it.stock, it.unit)} left, reorder point ${A.fmtQty(it.min, it.unit)}.${po ? ` ${A.poName(po)} for ${A.fmtQty(po.qty, it.unit)} is on order.` : ''}` });
    }
  }
  const r = S.conveyor.run;
  if (r.lost > 0 && r.lastLostAt && Date.now() - r.lastLostAt < 120000) {
    out.push({ key: `lost:${r.no}:${r.lost}`, sev: 'bad', section: 'conveyor', title: `${r.lost} item${r.lost > 1 ? 's' : ''} lost on the conveyor`, text: `Expected about ${A.runExpected()}, tracked ${r.tracked} in this run.` });
  }
  if (S.tray.unknown && Date.now() - S.tray.unknown.ts < 300000) {
    out.push({ key: `tag:${S.tray.unknown.uid}:${S.tray.unknown.ts}`, sev: 'warn', section: 'stack', title: 'Unregistered tag on the tray', text: `UID ${S.tray.unknown.uid} is not linked to a material. Assign it in Admin.` });
  }
  if (A.dev.everSeen && !A.deviceFresh()) {
    out.push({ key: `dev:${A.dev.lastTs}`, sev: 'warn', section: 'devices', title: 'ARGUS controller offline', text: 'No data from the board. Check power and Wi-Fi.' });
  }
  return out;
};

A.fmtQty = function fmtQty(v, unit) {
  v = A.num(v);
  const abs = Math.abs(v);
  const dp = unit === 'g' || unit === 'kg' ? (abs < 10 ? 1 : 0) : abs % 1 ? 1 : 0;
  return `${v.toLocaleString('en-IN', { maximumFractionDigits: dp, minimumFractionDigits: 0 })}${unit ? ` ${unit}` : ''}`;
};

/* ---------------- MQTT ---------------- */
A.clientId = `argus-ui-${A.rid(10)}`;
A.broker = { state: 'connecting', why: '' };
A.dev = { online: null, info: {}, tele: null, teleTs: 0, lastTs: 0, everSeen: false };
A.deviceFresh = () => A.dev.teleTs && Date.now() - A.dev.teleTs < 8000;
// Workshop climate from the DHT11 on the board (null when not available).
A.climate = () => {
  const t = A.dev.tele;
  if (!A.deviceFresh() || !t || !Number.isFinite(+t.temp_c) || !Number.isFinite(+t.hum) || t.temp_c === null) return null;
  const T = +t.temp_c, H = +t.hum;
  const warn = H > 60 || T > 35;
  const note = H > 60 ? 'Humidity above 60%: filament and MDF absorb moisture.' : T > 35 ? 'Hot: check ventilation.' : 'Within storage limits (≤ 35 °C, ≤ 60% RH).';
  return { t: T, h: H, warn, note };
};
let client = null;
let hadRemoteState = false;

A.connect = function connect() {
  if (client) { try { client.end(true); } catch { /* ignore */ } }
  setBroker('connecting');
  if (typeof mqtt === 'undefined') { setBroker('error', 'MQTT library missing'); return; }
  try {
    client = mqtt.connect(A.settings.broker, {
      clientId: A.clientId,
      username: A.settings.username || undefined,
      password: A.settings.password || undefined,
      clean: true, keepalive: 30, reconnectPeriod: 3000, connectTimeout: 10000,
    });
  } catch (e) { setBroker('error', e.message); return; }
  client.on('connect', () => {
    setBroker('ok');
    hub.connectedAt = Date.now();
    client.subscribe([topic('status'), topic('telemetry'), topic('event'), topic('state'), topic('op'), topic('hub')], { qos: 1 });
    client.subscribe(topic('edge'), { qos: 0 });
    sendCmd({ cmd: 'time', epoch: Math.floor(Date.now() / 1000) });
    setTimeout(() => A.flushOps(), 1500);
  });
  client.on('reconnect', () => setBroker('connecting'));
  client.on('offline', () => setBroker('error', 'offline'));
  client.on('error', (e) => setBroker('error', e && e.message));
  client.on('message', (t, p) => onMessage(t, p.toString()));
};
function setBroker(state, why = '') { A.broker = { state, why }; emit('broker'); }
A.isConnected = () => !!(client && client.connected);

const rawLog = [];
A.rawLog = rawLog;
function logRaw(dir, t, text) {
  rawLog.unshift({ ts: Date.now(), dir, t, text: text.length > 400 ? `${text.slice(0, 400)}…` : text });
  if (rawLog.length > 60) rawLog.length = 60;
}

function onMessage(t, text) {
  const sub = t.slice(A.settings.prefix.length + 1);
  if (sub !== 'state') logRaw('in', t, text);
  let d;
  try { d = JSON.parse(text); } catch { return; }
  switch (sub) {
    case 'state': onRemoteState(d); break;
    case 'hub': hub.onMessage(d); break;
    case 'op': if (hub.isHub && d && d.from !== A.clientId) applyOp(d.op, d.a || {}, d.from); break;
    case 'status':
      A.dev.online = d.online !== false;
      if (d.online !== false) A.dev.info = d;
      if (d.fw && /^argus-live|simulator/i.test(String(d.fw))) A.dev.boardItems = true;
      else if (d.fw) A.dev.boardItems = false;
      A.dev.lastTs = Date.now();
      emit('device');
      break;
    case 'telemetry':
      A.dev.tele = d; A.dev.teleTs = Date.now(); A.dev.lastTs = Date.now(); A.dev.everSeen = true; A.dev.online = true;
      if (hub.isHub) hubTelemetry(d);
      runHooks('telemetry', d);
      emit('telemetry');
      break;
    case 'edge':
      if (hub.isHub && !A.dev.boardItems) edgeFallback(d);
      break;
    case 'event':
      if (d && d.type === 'item') A.dev.boardItems = true;
      if (d && d.uid) A.dev.lastUid = A.cleanUid(d.uid);
      if (hub.isHub) handleDeviceEvent(d);
      emit('event');
      break;
    default: break;
  }
}

function onRemoteState(d, fromDb) {
  if (!d || d.v !== 2 || !d.items) return false;
  hadRemoteState = true;
  if (d.by === A.clientId && d.rev <= A.S.rev) return false;
  if (A.num(d.rev) <= A.num(A.S.rev)) {
    // Ours is newer (we were offline as hub?): the hub republishes.
    if (hub.isHub && A.num(d.rev) < A.num(A.S.rev)) publishState(true);
    return false;
  }
  A.S = d;
  const upgraded = A.migrate(A.S);
  saveLocal();
  if (upgraded && hub.isHub) commit();
  else if (fromDb && hub.isHub) publishState(true); // share the restored data with every screen
  emit('state');
  return true;
}
// Used by the database restore (engine.js): applies a snapshot only if it is newer.
A.applyRemoteState = (d) => onRemoteState(d, true);

function saveLocal() { try { localStorage.setItem(stateKey(), JSON.stringify(A.S)); } catch { /* quota */ } }

let pubTimer = null;
let lastPub = 0;
function publishState(force) {
  if (!A.isConnected()) return;
  const doPub = () => { lastPub = Date.now(); client.publish(topic('state'), JSON.stringify(A.S), { qos: 1, retain: true }); };
  clearTimeout(pubTimer);
  if (force || Date.now() - lastPub > 400) doPub();
  else pubTimer = setTimeout(doPub, 400);
}

/* commit: called by the hub after any change */
function commit() {
  runHooks('commit');
  A.S.rev = Date.now();
  A.S.by = A.clientId;
  saveLocal();
  publishState();
  emit('state');
}

A.commit = () => commit();
function sendCmd(obj) {
  const text = JSON.stringify(obj);
  if (A.isConnected()) client.publish(topic('cmd'), text, { qos: 0 });
  logRaw('out', topic('cmd'), text);
}
A.sendCmd = sendCmd;

/* ---------------- hub election ---------------- */
const HUB_STALE = 12000;
const hub = {
  isHub: false,
  holder: null, // {id, ts}
  connectedAt: 0,
  claimTimer: null,
  onMessage(d) {
    if (!d || !d.id) return;
    this.holder = { id: d.id, ts: A.num(d.ts) };
    if (d.id !== A.clientId && this.isHub && Date.now() - this.holder.ts < HUB_STALE) {
      // two hubs: the smaller id keeps the role
      if (d.id < A.clientId) { this.isHub = false; emit('hub'); }
    }
    if (d.id === A.clientId && !this.isHub && Date.now() - this.holder.ts < HUB_STALE) { this.isHub = true; emit('hub'); }
    if (Date.now() - this.holder.ts < HUB_STALE) setTimeout(() => A.flushOps(), 50);
  },
  tick() {
    if (!A.isConnected()) return;
    const now = Date.now();
    if (this.isHub) {
      client.publish(topic('hub'), JSON.stringify({ id: A.clientId, ts: now }), { qos: 0, retain: true });
      return;
    }
    const stale = !this.holder || now - this.holder.ts > HUB_STALE;
    // wait for the database restore (if any) before taking charge, so a fresh
    // screen never overwrites saved data with the starter inventory
    if (A.hubGate && !A.hubGate()) return;
    if (stale && now - this.connectedAt > 2500 && !this.claimTimer) {
      this.claimTimer = setTimeout(() => {
        this.claimTimer = null;
        const stillStale = !this.holder || Date.now() - this.holder.ts > HUB_STALE;
        if (!stillStale || !A.isConnected()) return;
        this.isHub = true;
        client.publish(topic('hub'), JSON.stringify({ id: A.clientId, ts: Date.now() }), { qos: 0, retain: true });
        if (!hadRemoteState) commit(); else publishState(true);
        A.flushOps();
        emit('hub');
      }, 200 + Math.random() * 1800);
    }
  },
};
A.hub = hub;
setInterval(() => hub.tick(), 4000);
setTimeout(() => hub.tick(), 2600);

/* ---------------- operations (applied by the hub) ---------------- */
/* Ops made while this screen is offline are applied locally and replayed to
   the hub when the broker comes back, so no change is lost. */
const OPQ_KEY = 'argus.opq';
const readOpq = () => { try { return JSON.parse(localStorage.getItem(OPQ_KEY) || '[]'); } catch { return []; } };
const hubAlive = () => hub.isHub || (hub.holder && Date.now() - hub.holder.ts < HUB_STALE);
A.flushOps = function flushOps() {
  const q = readOpq();
  if (!q.length) return;
  if (hub.isHub) { localStorage.removeItem(OPQ_KEY); for (const o of q) if (o.queued) applyOp(o.op, o.a || {}, A.clientId); return; }
  if (!A.isConnected() || !hubAlive()) return;
  for (const o of q) client.publish(topic('op'), JSON.stringify({ op: o.op, a: o.a, id: o.id, from: A.clientId }), { qos: 1 });
  localStorage.removeItem(OPQ_KEY);
};
A.pendingOps = () => readOpq().length;
A.op = function op(name, a = {}) {
  if (!hub.isHub && (!A.isConnected() || !hubAlive())) {
    // nobody to apply it yet: keep it, apply locally for instant feedback, replay later
    const q = readOpq(); q.push({ op: name, a, id: A.rid(6), ts: Date.now(), queued: A.isConnected() });
    try { localStorage.setItem(OPQ_KEY, JSON.stringify(q.slice(-100))); } catch { /* quota */ }
    if (A.isConnected()) { hub.tick(); return; }
  }
  if (hub.isHub || !A.isConnected()) { applyOp(name, a, A.clientId); return; }
  const text = JSON.stringify({ op: name, a, from: A.clientId, id: A.rid(6) });
  client.publish(topic('op'), text, { qos: 1 });
  logRaw('out', topic('op'), text);
};

function applyOp(name, a, from) {
  const S = A.S;
  const it = a.id ? S.items[a.id] : null;
  const who = a.by || 'Dashboard';
  switch (name) {
    case 'setStock': {
      if (!it) return;
      const before = A.num(it.stock);
      const after = Math.max(0, A.round(A.num(a.value), 3));
      if (after === before) return;
      it.stock = after; it.updated = Date.now();
      if (it.method === 'stack') it.discrepancy = false;
      A.addLedger({ type: 'ADJUST', itemId: it.id, name: it.name, qty: A.round(after - before, 3), after, unit: it.unit, note: `${who} set stock`, section: 'admin' });
      break;
    }
    case 'adjustStock': {
      if (!it) return;
      const before = A.num(it.stock);
      const after = Math.max(0, A.round(before + A.num(a.delta), 3));
      if (after === before) return;
      it.stock = after; it.updated = Date.now();
      const type = a.delta > 0 ? 'IN' : 'OUT';
      A.addLedger({ type, itemId: it.id, name: it.name, qty: A.round(after - before, 3), after, unit: it.unit, note: a.note || `${who} adjustment`, section: a.section || 'admin' }, `${type}:${it.id}:adm`);
      break;
    }
    case 'updateItem': {
      if (!it) return;
      for (const k of ['name', 'min', 'max', 'dailyUse', 'leadDays', 'unitCost', 'location', 'unit', 'gPerM', 'mmPerPulse', 'spoolG', 'thicknessMm']) {
        if (a.fields && a.fields[k] !== undefined) it[k] = typeof it[k] === 'number' || typeof a.fields[k] === 'number' ? A.num(a.fields[k], it[k]) : String(a.fields[k]).slice(0, 80);
      }
      it.updated = Date.now();
      break;
    }
    case 'addItem': {
      if (!a.item || !a.item.id || S.items[a.item.id]) return;
      S.items[a.item.id] = { ...a.item, updated: Date.now() };
      if (!S.items[a.item.id].sku) S.items[a.item.id].sku = A.makeSku(S.items[a.item.id], new Set(Object.values(S.items).map((i) => i.sku).filter(Boolean)));
      A.addLedger({ type: 'REGISTER', itemId: a.item.id, name: a.item.name, qty: A.num(a.item.stock), after: A.num(a.item.stock), unit: a.item.unit, note: 'Added to catalog', section: 'admin' });
      break;
    }
    case 'assignTag': {
      const uid = A.cleanUid(a.uid);
      if (uid.length < 8) return;
      let itemId = a.itemId;
      if (a.family && a.thickness) {
        itemId = window.stackItemId(a.family, a.thickness);
        if (!S.items[itemId]) {
          S.items[itemId] = { ...window.makeStackItem(a.family, A.num(a.thickness)), updated: Date.now() };
          S.items[itemId].sku = A.makeSku(S.items[itemId], new Set(Object.values(S.items).map((i) => i.sku).filter(Boolean)));
        }
      }
      if (!S.items[itemId]) return;
      S.tags[uid] = { ...(S.tags[uid] || {}), itemId, kind: a.kind || (S.tags[uid] && S.tags[uid].kind) || 'Tag', label: a.label || (S.tags[uid] && S.tags[uid].label) || 'Tray tag' };
      if (S.tray.uid === uid) { S.tray.itemId = itemId; remeasure(); }
      if (S.tray.unknown && S.tray.unknown.uid === uid) S.tray.unknown = null;
      A.addLedger({ type: 'TAG', itemId, name: S.items[itemId].name, qty: 0, note: `Tag ${uid} linked`, section: 'stack' });
      break;
    }
    case 'removeTag': { delete S.tags[A.cleanUid(a.uid)]; break; }
    case 'conveyorConfig': {
      const c = S.conveyor;
      if (a.itemId && S.items[a.itemId]) c.itemId = a.itemId;
      if (a.targetCount !== undefined) c.targetCount = Math.max(1, Math.round(A.num(a.targetCount, 10)));
      if (a.windowSec !== undefined) c.windowSec = Math.max(1, A.num(a.windowSec, 30));
      if (a.tolerancePct !== undefined) c.tolerancePct = Math.min(100, Math.max(0, A.num(a.tolerancePct, 0)));
      break;
    }
    case 'motor': {
      const m = S.conveyor.motor;
      if (a.speed !== undefined) m.speed = Math.min(100, Math.max(0, Math.round(A.num(a.speed, 60))));
      if (a.run !== undefined && !!a.run !== m.run) {
        m.run = !!a.run;
        const r = S.conveyor.run; const now = Date.now();
        if (r.active && !m.run && !r.pauseAt) r.pauseAt = now;                  // belt stopped: pause loss timer
        if (r.active && m.run && r.pauseAt) { r.pausedMs = A.num(r.pausedMs) + (now - r.pauseAt); r.timerAt += now - r.pauseAt; r.pauseAt = 0; }
      }
      A.addLedger({ type: 'MOTOR', qty: 0, note: `Belt ${m.run ? 'running' : 'stopped'} at ${m.speed}%`, section: 'conveyor' }, 'MOTOR');
      break;
    }
    case 'runStart': {
      const r = S.conveyor.run;
      const now = Date.now();
      Object.assign(r, { active: true, startedAt: now, timerAt: now, lastItemAt: 0, lastLostAt: 0, tracked: 0, lost: 0, rejects: 0, stoppedAt: 0, pausedMs: 0, pauseAt: 0, no: A.num(r.no) + 1 });
      if (!S.conveyor.motor.run) { S.conveyor.motor.run = true; sendCmd({ cmd: 'motor', run: true, speed: S.conveyor.motor.speed }); }
      A.addLedger({ type: 'RUN', qty: 0, note: `Production run #${r.no} started: ${S.conveyor.targetCount} items per ${S.conveyor.windowSec} s`, section: 'conveyor' });
      break;
    }
    case 'runStop': {
      const r = S.conveyor.run;
      if (!r.active) return;
      if (r.pauseAt) { r.pausedMs = A.num(r.pausedMs) + (Date.now() - r.pauseAt); r.pauseAt = 0; }
      r.active = false; r.stoppedAt = Date.now();
      runHooks('runStop', r);
      A.addLedger({ type: 'RUN', qty: 0, note: `Run #${r.no} stopped: expected ${A.runExpected()}, tracked ${r.tracked}, lost ${r.lost}`, section: 'conveyor' });
      break;
    }
    case 'order': {
      const it = S.items[a.itemId];
      const qty = A.round(A.num(a.qty), 3);
      if (!it || !(qty > 0)) return;
      S.orderNo = A.num(S.orderNo, 1000) + 1;
      const o = { id: A.rid(8), no: S.orderNo, itemId: it.id, sku: it.sku, name: it.name, unit: it.unit, qty, by: String(a.by || 'Floor staff').slice(0, 40), ts: Date.now(), eta: Date.now() + A.num(it.leadDays, 1) * 86400000, status: 'open', cost: A.round(qty * A.num(it.unitCost), 2) };
      S.orders.unshift(o);
      if (S.orders.length > 60) S.orders.length = 60;
      A.addLedger({ type: 'ORDER', itemId: it.id, name: it.name, qty: 0, after: it.stock, unit: it.unit, note: `${A.poName(o)}: ${A.fmtQty(qty, it.unit)} ordered by ${o.by}`, section: 'replenish' });
      break;
    }
    case 'receiveOrder': {
      const o = S.orders.find((x) => x.id === a.id);
      if (!o || o.status !== 'open') return;
      const it = S.items[o.itemId];
      o.status = 'received'; o.doneTs = Date.now();
      if (it) {
        it.stock = A.round(A.num(it.stock) + A.num(o.qty), 3); it.updated = Date.now();
        if (it.method === 'stack') it.discrepancy = false;
        A.addLedger({ type: 'RECEIVE', itemId: it.id, name: it.name, qty: o.qty, after: it.stock, unit: it.unit, note: `${A.poName(o)} received`, section: 'replenish' });
      }
      break;
    }
    case 'cancelOrder': {
      const o = S.orders.find((x) => x.id === a.id);
      if (!o || o.status !== 'open') return;
      o.status = 'cancelled'; o.doneTs = Date.now();
      A.addLedger({ type: 'ORDER', itemId: o.itemId, name: o.name, qty: 0, unit: o.unit, note: `${A.poName(o)} cancelled`, section: 'replenish' });
      break;
    }
    case 'trayConfig': {
      if (a.emptyMm !== undefined && A.num(a.emptyMm) >= 20) S.tray.emptyMm = A.num(a.emptyMm);
      if (a.tare && S.tray.last) S.tray.emptyMm = A.round(S.tray.last.mm, 1);
      if (a.itemId !== undefined && (a.itemId === '' || S.items[a.itemId])) S.tray.itemId = a.itemId;
      remeasure();
      break;
    }
    case 'stocktake': { acceptStocktake(a.by || 'Dashboard'); break; }
    case 'filament': {
      if (a.itemId && S.items[a.itemId]) S.filament.itemId = a.itemId;
      if (a.newSpool && S.items[S.filament.itemId]) {
        const f = S.items[S.filament.itemId];
        const before = f.stock;
        f.stock = A.num(f.spoolG, 1000); f.usedMm = 0; f.updated = Date.now();
        A.addLedger({ type: 'IN', itemId: f.id, name: f.name, qty: A.round(f.stock - before, 1), after: f.stock, unit: 'g', note: 'New spool loaded', section: 'filament' });
      }
      break;
    }
    case 'setPassword': { if (a.hash) S.adminHash = a.hash; break; }
    case 'clearLedger': { S.ledger = []; break; }
    case 'resetAll': {
      const keepHash = S.adminHash;
      A.S = A.blankState();
      A.S.adminHash = keepHash;
      A.addLedger({ type: 'RESET', qty: 0, note: 'Demo data restored', section: 'admin' });
      break;
    }
    case 'dismissTag': { S.tray.unknown = null; break; }
    default: {
      const fn = A.extOps[name];
      if (!fn || fn(a, from) === false) return;
    }
  }
  commit();
}

/* ---------------- device events (hub only) ---------------- */
function acceptSeq(ev) {
  if (ev.seq === undefined || !ev.boot) return true;
  const S = A.S;
  const last = S.seen[ev.boot];
  if (last !== undefined && A.num(ev.seq) <= last) return false;
  S.seen[ev.boot] = A.num(ev.seq);
  const k = Object.keys(S.seen);
  if (k.length > 6) delete S.seen[k[0]];
  return true;
}

A.handleEvent = (ev) => handleDeviceEvent(ev);
function handleDeviceEvent(ev) {
  if (!ev || typeof ev !== 'object' || !acceptSeq(ev)) return;
  switch (String(ev.type || '').toLowerCase()) {
    case 'item': conveyorItem(ev); break;
    case 'move': if (String(ev.dir || 'IN').toUpperCase() === 'IN') conveyorItem(ev); break; // older firmware
    case 'tag': trayTag(A.cleanUid(ev.uid)); break;
    case 'stack': trayReading(A.num(ev.mm, NaN)); break;
    case 'roller': filamentPulses(A.num(ev.pulses, 0)); break;
    case 'button': if (ev.press === 'long') acceptStocktake('Board button'); break;
    default: return;
  }
  commit();
}

function rollDay() {
  const c = A.S.conveyor;
  if (c.today.date !== A.today()) c.today = { date: A.today(), in: 0, lost: 0 };
}
function minuteBucket(kind) {
  const c = A.S.conveyor;
  const m = Math.floor(Date.now() / 60000) * 60000;
  let b = c.minutes[c.minutes.length - 1];
  if (!b || b[0] !== m) { b = [m, 0, 0]; c.minutes.push(b); }
  if (kind === 'in') b[1] += 1; else b[2] += 1;
  while (c.minutes.length > 60) c.minutes.shift();
}

function conveyorItem() {
  const S = A.S;
  const c = S.conveyor;
  rollDay();
  const it = S.items[c.itemId];
  const now = Date.now();
  c.today.in += 1;
  minuteBucket('in');
  if (c.run.active) { c.run.tracked += 1; c.run.timerAt = now; c.run.lastItemAt = now; }
  if (it) {
    it.stock = A.num(it.stock) + 1; it.updated = now;
    A.addLedger({ type: 'IN', itemId: it.id, name: it.name, qty: 1, after: it.stock, unit: it.unit, note: 'Counted by conveyor IR gate', section: 'conveyor' }, `IN:${it.id}:conv`);
  }
  runHooks('item', it);
}

/* Older firmware (v1.3 sensor monitor) sends raw IR edges but no "item"
   events. The hub then builds items itself: a burst of edges after 150 ms of
   quiet = one block (soaks up comparator chatter); IR-A and IR-B blocks
   within 2 s = one item IN. Firmware v1.4+ does this on the board instead. */
const fb = { boot: '', last: { A: 0, B: 0 }, arm: { A: 0, B: 0 } };
A.edgeFallbackState = fb;
function edgeFallback(d) {
  if (!d || !Array.isArray(d.e)) return;
  if (d.boot !== fb.boot) { fb.boot = d.boot; fb.last = { A: 0, B: 0 }; fb.arm = { A: 0, B: 0 }; }
  let changed = false;
  for (const e of d.e) {
    const [k, level, t] = e;
    if (k !== 'A' && k !== 'B') continue;
    const tu = A.num(t);
    if (A.num(level) === 1 && (!fb.last[k] || tu - fb.last[k] > 150000)) fb.arm[k] = tu;
    fb.last[k] = tu;
    if (fb.arm.A && fb.arm.B && Math.abs(fb.arm.A - fb.arm.B) <= 2000000) {
      fb.arm = { A: 0, B: 0 };
      conveyorItem();
      changed = true;
    }
  }
  if (changed) commit();
}

function hubTick() {
  if (!hub.isHub) return;
  runHooks('tick');
  const c = A.S.conveyor;
  const r = c.run;
  if (A.migrate(A.S)) commit();
  if (!r.active || r.pauseAt) return;
  const eff = A.effIntervalMs();
  const now = Date.now();
  let changed = false;
  let guard = 0;
  while (now - r.timerAt >= eff && guard++ < 50) {
    r.timerAt += eff;
    r.lost += 1;
    r.lastLostAt = now;
    rollDay();
    c.today.lost += 1;
    minuteBucket('lost');
    const it = A.S.items[c.itemId];
    const n = r.tracked + r.lost;
    A.addLedger({ type: 'LOST', itemId: c.itemId, name: it ? it.name : '', qty: 0, note: `Item #${n} not detected within ${(eff / 1000).toFixed(1)} s`, section: 'conveyor', lostCount: 1 }, `LOST:${r.no}`);
    const top = A.S.ledger[0];
    if (top && top.mergeKey === `LOST:${r.no}` && top.count > 1) {
      top.note = `${top.count} items missing (#${n - top.count + 1} to #${n}): nothing detected for ${(top.count * eff / 1000).toFixed(1)} s`;
    }
    changed = true;
  }
  if (changed) { sendCmd({ cmd: 'beep', ms: 120 }); commit(); }
}
setInterval(hubTick, 200);

function trayTag(uid) {
  const S = A.S;
  if (!uid) return;
  const tag = S.tags[uid];
  S.tray.uid = uid;
  if (!tag || !S.items[tag.itemId]) {
    S.tray.unknown = { uid, ts: Date.now() };
    S.tray.itemId = '';
    S.tray.meas = null;
    A.addLedger({ type: 'UNKNOWN', qty: 0, note: `Unregistered tag ${uid} on the tray`, section: 'stack' });
    sendCmd({ cmd: 'beep', ms: 500 });
    return;
  }
  const changed = S.tray.itemId !== tag.itemId;
  S.tray.itemId = tag.itemId;
  S.tray.unknown = null;
  if (changed) {
    S.tray.last = null; // the old height belongs to the previous tray
    S.tray.meas = null;
    const it = S.items[tag.itemId];
    A.addLedger({ type: 'SCAN', itemId: it.id, name: it.name, qty: 0, after: it.stock, unit: it.unit, note: `${tag.kind || 'Tag'} ${uid}: ${it.thicknessMm} mm per piece`, section: 'stack' });
  }
  remeasure();
}

function remeasure() {
  const S = A.S;
  const it = S.items[S.tray.itemId];
  if (!it || !S.tray.last) { S.tray.meas = null; return; }
  const m = A.trayMeasure(it.id, S.tray.last.mm);
  S.tray.meas = m;
  const disc = Math.abs(m.count - A.num(it.stock)) > Math.max(m.unc, 0.5);
  if (disc && !it.discrepancy) {
    A.addLedger({ type: 'MISMATCH', itemId: it.id, name: it.name, qty: 0, after: it.stock, unit: it.unit, note: `Tray counts ${m.count} ± ${m.unc}, records say ${it.stock}`, section: 'stack' });
    sendCmd({ cmd: 'beep', ms: 300 });
  }
  it.discrepancy = disc;
}

function trayReading(mm) {
  if (!Number.isFinite(mm) || mm <= 0) return;
  A.S.tray.last = { mm, ts: Date.now() };
  remeasure();
}

A.acceptStocktake = (by) => acceptStocktake(by);
function acceptStocktake(by) {
  const S = A.S;
  const it = S.items[S.tray.itemId];
  const m = S.tray.meas;
  if (!it || !m || m.itemId !== it.id) return;
  const before = A.num(it.stock);
  it.stock = m.count; it.discrepancy = false; it.updated = Date.now();
  A.addLedger({ type: 'STOCKTAKE', itemId: it.id, name: it.name, qty: m.count - before, after: m.count, unit: it.unit, note: `Counted ${m.count} ± ${m.unc} on the tray (${m.height} mm). Confirmed by ${by}`, section: 'stack' });
}

function filamentPulses(pulses) {
  if (pulses <= 0) return;
  const S = A.S;
  const f = S.items[S.filament.itemId];
  if (!f) return;
  const mm = pulses * A.num(f.mmPerPulse, 40);
  const g = (mm / 1000) * A.num(f.gPerM, 2.98);
  f.stock = Math.max(0, A.round(A.num(f.stock) - g, 2));
  f.usedMm = A.round(A.num(f.usedMm) + mm, 1);
  f.updated = Date.now();
  A.addLedger({ type: 'CONSUME', itemId: f.id, name: f.name, qty: -A.round(g, 2), after: f.stock, unit: 'g', note: 'Measured by roller wheel', section: 'filament', mm }, `CONSUME:${f.id}`);
  const top = S.ledger[0];
  if (top && top.mergeKey === `CONSUME:${f.id}`) { top.mmTotal = A.round(A.num(top.mmTotal) + mm, 1); top.note = `${A.round(top.mmTotal / 1000, 2)} m measured by the roller wheel`; }
}

function hubTelemetry() { /* reserved: device-side counters could be reconciled here */ }

/* ---------------- admin auth ---------------- */
A.DEFAULT_ADMIN_PASSWORD = 'team64';
A.checkPassword = async function checkPassword(pw) {
  const h = await sha256(pw);
  const expected = A.S.adminHash || (await sha256(A.DEFAULT_ADMIN_PASSWORD));
  return h === expected;
};
A.isAdmin = () => sessionStorage.getItem('argus.admin') === '1';
A.setAdmin = (on) => { if (on) sessionStorage.setItem('argus.admin', '1'); else sessionStorage.removeItem('argus.admin'); emit('admin'); };

/* ---------------- simulator (admin, pretends to be the ESP) ---------------- */
const sim = {
  on: false,
  boot: '',
  seq: 0,
  hall: 0,
  ira: false,
  irb: false,
  dist: 150,
  uid: '',
  t0: 0,
  timers: [],
  conveyor: true,
  dropPct: 15,
  filament: true,
  tray: true,
  start() {
    if (this.on) return;
    this.on = true; this.boot = A.rid(4); this.seq = 0; this.t0 = Date.now();
    this.dist = A.num(A.S.tray.emptyMm, 150) - 20;
    this.pub('status', { online: true, fw: 'ARGUS simulator', ip: '192.168.137.64', boot: this.boot }, true);
    this.timers.push(setInterval(() => this.telemetry(), 1000));
    this.scheduleItem();
    this.timers.push(setInterval(() => { if (this.filament) this.feed(); }, 4000));
    this.timers.push(setInterval(() => { if (this.tray) this.trayCycle(); }, 9000));
    emit('sim');
  },
  stop() {
    this.on = false;
    this.timers.forEach((t) => { clearInterval(t); clearTimeout(t); });
    this.timers = [];
    this.pub('status', { online: false }, true);
    emit('sim');
  },
  pub(sub, obj, retain = false) {
    const text = JSON.stringify(obj);
    if (A.isConnected()) client.publish(topic(sub), text, { qos: sub === 'event' ? 1 : 0, retain });
    else onMessage(topic(sub), text);
  },
  event(obj) { this.seq += 1; this.pub('event', { ...obj, seq: this.seq, boot: this.boot }); },
  telemetry() {
    const m = A.S.conveyor.motor;
    this.pub('telemetry', {
      ir_a: this.ira, ir_b: this.irb, dist_mm: Math.round(this.dist), hall: this.hall, rfid: true, uid: this.uid || '--',
      temp_c: Math.round((27 + Math.sin(Date.now() / 60000) * 1.5) * 10) / 10, hum: Math.round(55 + Math.sin(Date.now() / 90000) * 6), dht: true,
      motor: m.run ? m.speed : 0, rssi: -50 - Math.round(Math.random() * 12), uptime: Math.round((Date.now() - this.t0) / 1000), boot: this.boot, oled: true,
    });
  },
  scheduleItem() {
    if (!this.on) return;
    const base = A.intervalMs();
    const t = setTimeout(() => {
      if (this.conveyor && A.S.conveyor.motor.run) {
        if (Math.random() * 100 >= this.dropPct) this.item();
      }
      this.scheduleItem();
    }, base * (0.9 + Math.random() * 0.08));
    this.timers.push(t);
  },
  item() {
    this.ira = true; this.telemetry();
    setTimeout(() => { this.irb = true; this.telemetry(); }, 120);
    setTimeout(() => { this.ira = false; this.irb = false; this.event({ type: 'item' }); this.telemetry(); }, 380);
  },
  tap(uid) {
    this.uid = uid; this.event({ type: 'tag', uid });
  },
  trayCycle() {
    const uids = Object.keys(A.S.tags);
    if (!uids.length) return;
    const uid = uids[Math.floor(Math.random() * uids.length)];
    this.tap(uid);
    setTimeout(() => this.reading(Math.random() < 0.3 ? -(1 + Math.floor(Math.random() * 2)) : 0), 600);
  },
  reading(offset = 0) {
    const tag = A.S.tags[this.uid];
    const it = tag && A.S.items[tag.itemId];
    const t = it ? A.num(it.thicknessMm, 2) : 2;
    const pcs = Math.max(0, (it ? A.num(it.stock) : 5) + offset);
    this.dist = Math.max(25, A.num(A.S.tray.emptyMm, 150) - pcs * t + (Math.random() * 2 - 1) * 0.8);
    this.event({ type: 'stack', mm: A.round(this.dist, 1) });
  },
  feed(mm = 300 + Math.random() * 500) {
    const f = A.S.items[A.S.filament.itemId];
    const pulses = Math.max(1, Math.round(mm / A.num(f ? f.mmPerPulse : 40, 40)));
    this.hall += pulses;
    this.event({ type: 'roller', pulses });
  },
  longPress() { this.event({ type: 'button', press: 'long' }); },
};
A.sim = sim;

/* ---------------- boot ---------------- */
A.start = function start() {
  if (A.S.conveyor.today.date !== A.today()) A.S.conveyor.today = { date: A.today(), in: 0, lost: 0 };
  A.connect();
  // offline fallback: if no broker after 6 s, act as a local hub so the page still works
  setTimeout(() => { if (!A.isConnected() && !hub.isHub) { hub.isHub = true; emit('hub'); } }, 6000);
};
