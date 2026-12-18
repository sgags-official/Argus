/*
  ARGUS sensor monitor
  ---------------------------------------------------------------
  Live view of every sensor on the board, made to debug the hardware.
  Listens to the topics that argus_v1_3_sensor_mqtt.ino publishes:

    <prefix>/status     retained, {"online":true,"ip":..,"boot":..} / LWT {"online":false}
    <prefix>/telemetry  every 0.5 s: pins, counters, IR timing stats, OLED text
    <prefix>/edge       batches of interrupt edges {"boot":"ab12","e":[["A",1,t_us,lag_us],...]}
                        sensor A = IR-A, B = IR-B, H = Hall; level 1 = active (blocked / magnet)
    <prefix>/event      {"type":"tag","uid":"04A1B2C3"} when a tag is read
    <prefix>/cmd        web -> board {"cmd":"beep","ms":150}
*/
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const rid = (n = 6) => Math.random().toString(16).slice(2, 2 + n);
const fmtClock = (ms) => {
  const d = new Date(ms);
  const p2 = (n) => String(n).padStart(2, '0');
  return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`;
};
const ago = (ts) => {
  if (!ts) return '–';
  const s = (Date.now() - ts) / 1000;
  if (s < 1) return 'just now';
  if (s < 60) return `${Math.round(s)}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
};
const fmtUs = (us) => {
  us = num(us);
  if (us < 1000) return `${Math.round(us)} µs`;
  if (us < 1e6) return `${(us / 1000).toFixed(us < 10000 ? 1 : 0)} ms`;
  return `${(us / 1e6).toFixed(2)} s`;
};
const fmtMs = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);

// Thresholds used for the verdicts
const LAG_WARN_US = 20000;     // 20 ms: you start to notice it
const LAG_BAD_US = 100000;     // 100 ms: looks "slow"
const CHATTER_MS = 5;          // edges closer than this = chatter

/* ---------------- settings (shared with the inventory page) ---------------- */
const DEFAULTS = { broker: 'wss://broker.hivemq.com:8884/mqtt', username: '', password: '', prefix: 'argus/team64', operator: false };
function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('argus.settings') || '{}'); } catch { /* ignore */ }
  const s = { ...DEFAULTS, ...saved };
  const q = new URLSearchParams(location.search);
  if (q.get('broker')) s.broker = q.get('broker');
  if (q.get('prefix')) s.prefix = q.get('prefix');
  s.prefix = s.prefix.replace(/\/+$/, '');
  return s;
}
let settings = loadSettings();
const topic = (sub) => `${settings.prefix}/${sub}`;

/* ---------------- live state ---------------- */
const SENSORS = {
  A: { key: 'A', name: 'IR-A', role: 'entry', color: '#e08a1e' },
  B: { key: 'B', name: 'IR-B', role: 'exit', color: '#2f6fb3' },
  H: { key: 'H', name: 'Hall', role: 'magnet', color: '#0e7c66' },
};
let device = { online: null, info: {}, ts: 0 };
let tele = null;
let teleTs = 0;
let bootId = '';
let clockOffset = null;          // local_ms = t_us / 1000 + clockOffset
const edges = [];                // { s, level, at (local ms), lag, held }
const edgeLog = [];              // newest first, for the table
const tags = [];                 // { uid, ts }
const lastActive = { A: null, B: null };   // local ms when the sensor went active
const lastEdgeAt = { A: null, B: null, H: null };
const chatterCount = { A: 0, B: 0 };
const blockCount = { A: 0, B: 0 };
const lastHeld = { A: null, B: null };
const lagStats = { A: { last: null, max: 0 }, B: { last: null, max: 0 } };
let gate = null;                 // last gate pass
let hallHistory = [];            // [ts, count]
let paused = false;
let pausedAt = 0;

function resetForBoot(newBoot) {
  bootId = newBoot;
  clockOffset = null;
  for (const k of ['A', 'B']) { lagStats[k] = { last: null, max: 0 }; chatterCount[k] = 0; blockCount[k] = 0; }
}

function updateClock(tUs) {
  // Best (smallest) offset = least network delay; keeps edge times honest.
  const off = Date.now() - tUs / 1000;
  if (clockOffset === null || off < clockOffset || off - clockOffset > 5000) clockOffset = off;
}
const toLocal = (tUs) => (clockOffset === null ? Date.now() : tUs / 1000 + clockOffset);

/* ---------------- MQTT ---------------- */
let client = null;
let brokerState = 'connecting';
const clientId = `argus-mon-${rid(8)}`;

function connect() {
  if (client) { try { client.end(true); } catch { /* ignore */ } }
  setBroker('connecting');
  if (typeof mqtt === 'undefined') { setBroker('error', 'MQTT library failed to load'); return; }
  client = mqtt.connect(settings.broker, {
    clientId, username: settings.username || undefined, password: settings.password || undefined,
    clean: true, keepalive: 30, reconnectPeriod: 3000, connectTimeout: 10000,
  });
  client.on('connect', () => {
    setBroker('ok');
    client.subscribe([topic('status'), topic('telemetry'), topic('edge'), topic('event')], { qos: 0 });
    if (sim.on) sim.announce();
  });
  client.on('reconnect', () => setBroker('connecting'));
  client.on('offline', () => setBroker('error', 'offline'));
  client.on('error', (e) => setBroker('error', e && e.message));
  client.on('message', (t, p) => onMessage(t, p.toString()));
}

function onMessage(t, text) {
  logRaw(t, text);
  let d;
  try { d = JSON.parse(text); } catch { return; }
  const sub = t.slice(settings.prefix.length + 1);
  if (sub === 'status') {
    device = { online: d.online !== false, info: d.online === false ? device.info : d, ts: Date.now() };
    if (d.boot && d.boot !== bootId) resetForBoot(d.boot);
  } else if (sub === 'telemetry') {
    if (d.t_us !== undefined) updateClock(num(d.t_us));
    tele = d;
    teleTs = Date.now();
    hallHistory.push([Date.now(), num(d.hall)]);
    hallHistory = hallHistory.filter(([ts]) => Date.now() - ts < 5000);
  } else if (sub === 'edge') {
    if (d.boot && d.boot !== bootId) resetForBoot(d.boot);
    for (const e of Array.isArray(d.e) ? d.e : []) addEdge(e);
  } else if (sub === 'event') {
    if (d.type === 'tag' && d.uid) {
      tags.unshift({ uid: String(d.uid).toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 20), ts: Date.now() });
      if (tags.length > 20) tags.length = 20;
    }
  }
  scheduleRender();
}

function addEdge(raw) {
  if (!Array.isArray(raw) || raw.length < 3) return;
  const s = String(raw[0]);
  if (!SENSORS[s]) return;
  const level = num(raw[1]) ? 1 : 0;
  const tUs = num(raw[2]);
  const lag = num(raw[3]);
  if (clockOffset === null) updateClock(tUs + lag);
  const at = toLocal(tUs);
  const e = { s, level, at, lag, held: null, note: '' };

  if (s === 'A' || s === 'B') {
    const prev = lastEdgeAt[s];
    if (prev !== null && at - prev < CHATTER_MS) { chatterCount[s]++; e.note = 'chatter (bounce)'; }
    lagStats[s].last = lag;
    lagStats[s].max = Math.max(lagStats[s].max, lag);
    if (level) {
      if (!e.note) blockCount[s]++;
      lastActive[s] = at;
      checkGate(s, at);
    } else if (lastActive[s] !== null) {
      e.held = at - lastActive[s];
      lastHeld[s] = e.held;
    }
  }
  lastEdgeAt[s] = at;
  edges.push(e);
  while (edges.length && edges[0].at < Date.now() - 60000) edges.shift();
  if (edges.length > 3000) edges.splice(0, edges.length - 3000);
  edgeLog.unshift(e);
  if (edgeLog.length > 150) edgeLog.length = 150;
}

function checkGate(s, at) {
  const other = s === 'A' ? 'B' : 'A';
  const o = lastActive[other];
  if (o !== null && at - o < 3000 && at >= o) {
    gate = { first: other, second: s, gap: at - o, at, dir: other === 'A' ? 'IN' : 'OUT' };
  }
}

function sendCmd(obj) {
  if (client && client.connected) client.publish(topic('cmd'), JSON.stringify(obj));
  logRaw(`${topic('cmd')} (sent)`, JSON.stringify(obj));
}

const rawLines = [];
function logRaw(t, text) {
  rawLines.unshift(`${fmtClock(Date.now())}  ${t}\n  ${text.length > 300 ? text.slice(0, 300) + '…' : text}`);
  if (rawLines.length > 40) rawLines.length = 40;
}

/* ---------------- rendering ---------------- */
let renderQueued = false;
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; renderAll(); });
}

function setBroker(state, why) {
  brokerState = state;
  const pill = $('#pill-broker');
  pill.className = `pill ${state === 'ok' ? 'ok' : state === 'error' ? 'bad' : 'warn'}`;
  let host = settings.broker;
  try { host = new URL(settings.broker).hostname; } catch { /* keep */ }
  pill.querySelector('span').textContent = state === 'ok' ? `Broker: ${host}` : state === 'error' ? `Broker: ${why || 'error'}` : 'Broker: connecting…';
  pill.title = `${settings.broker}\nTopic prefix: ${settings.prefix}`;
}

function deviceFresh() { return teleTs && Date.now() - teleTs < 5000; }

function renderPills() {
  const pill = $('#pill-device');
  let cls = 'warn'; let text = 'Device: waiting';
  if (deviceFresh()) { cls = 'ok'; text = `Device: online${device.info.fw === 'simulator' ? ' (sim)' : ''}`; }
  else if (device.online === false) { cls = 'bad'; text = 'Device: offline'; }
  else if (teleTs) { cls = 'bad'; text = `Device: silent ${ago(teleTs)}`; }
  pill.className = `pill ${cls}`;
  pill.querySelector('span').textContent = text;
}

function tile(name, cls, state, detail) {
  return `<div class="tile ${cls}"><span class="t-name">${esc(name)}</span><span class="t-state">${esc(state)}</span><span class="t-detail" title="${esc(detail)}">${esc(detail)}</span></div>`;
}

function renderHealth() {
  const t = tele || {};
  const fresh = deviceFresh();
  const out = [];
  out.push(fresh
    ? tile('Wi-Fi + MQTT', 'ok', 'ONLINE', `${device.info.ip || ''} · ${t.rssi ?? '?'} dBm`)
    : tile('Wi-Fi + MQTT', teleTs ? 'bad' : 'warn', teleTs ? 'LOST' : 'WAITING', teleTs ? `last data ${ago(teleTs)}` : 'board not seen yet'));
  if (!tele) {
    for (const n of ['OLED', 'RFID', 'IR-A', 'IR-B', 'DHT11', 'Hall']) out.push(tile(n, '', '–', 'no data'));
  } else {
    out.push(t.oled ? tile('OLED', 'ok', 'PASS', 'found at 0x3C') : tile('OLED', 'bad', 'FAIL', 'check J2 order GND/3V3/SCL/SDA'));
    out.push(!t.rfid ? tile('RFID', 'bad', 'FAIL', 'not on I2C: check J8, 3V3, RST')
      : num(t.tags) > 0 ? tile('RFID', 'ok', 'PASS', `0x${num(t.rfid_addr).toString(16).toUpperCase()} · ${t.tags} tags read`)
        : tile('RFID', 'warn', 'READY', 'reader found, scan a tag'));
    for (const k of ['A', 'B']) {
      const st = t[`ir${k}`] || {};
      const v = irVerdict(k);
      const blocks = num(st.blocks, blockCount[k]);
      out.push(blocks > 0 ? tile(SENSORS[k].name, v.cls === 'bad' ? 'bad' : v.cls === 'warn' ? 'warn' : 'ok', v.cls === 'ok' ? 'PASS' : v.short, `${blocks} blocks · ${v.detail}`)
        : tile(SENSORS[k].name, 'warn', 'WAITING', 'block the beam'));
    }
    out.push(t.temp_c !== undefined && t.temp_c !== null ? tile('DHT11', (t.hum > 60 || t.temp_c > 35) ? 'warn' : 'ok', 'PASS', `${num(t.temp_c).toFixed(1)} °C · ${Math.round(num(t.hum))}% RH`)
      : t.dht === false ? tile('DHT11', 'bad', 'FAIL', 'no reading: check IO8 data, 3V3, GND') : tile('DHT11', '', '–', 'firmware without DHT11'));
    out.push(num(t.hall) > 0 ? tile('Hall', 'ok', 'PASS', `${t.hall} pulses`) : tile('Hall', 'warn', 'WAITING', 'bring a magnet'));
  }
  $('#health').innerHTML = out.join('');
}

function irVerdict(k) {
  const st = (tele && tele[`ir${k}`]) || {};
  const maxLag = Math.max(num(st.max_lag_us), lagStats[k].max);
  const lastLag = lagStats[k].last ?? num(st.lag_us, null);
  const chatter = Math.max(num(st.chatter), chatterCount[k]);
  const loopMax = tele ? num(tele.loop_max_us) : 0;
  if (lastLag !== null && lastLag >= LAG_BAD_US) {
    return { cls: 'bad', short: 'SLOW CODE', detail: `lag ${fmtUs(lastLag)}`, text: `The sensor switched on time, but the code noticed it ${fmtUs(lastLag)} later. The loop was busy (slowest loop ${fmtUs(loopMax)}). Look at OLED refresh, RFID polling or Wi-Fi reconnects.` };
  }
  const filtered = !!(tele && tele.debounce_ms);
  if (chatter > 0 && !filtered) {
    return { cls: 'warn', short: 'CHATTER', detail: `${chatter} bounces`, text: `${chatter} extra edges within ${CHATTER_MS} ms. The output flickers as the object comes in. Turn the module's blue potentiometer a little, or the object is at the edge of its range.` };
  }
  if (lastLag !== null && lastLag >= LAG_WARN_US) {
    return { cls: 'warn', short: 'LAGGING', detail: `lag ${fmtUs(lastLag)}`, text: `Code reacted ${fmtUs(lastLag)} after the edge (max ${fmtUs(maxLag)}). Usable, but the loop has a blocking step.` };
  }
  if (filtered && chatter > 0) {
    return { cls: 'ok', short: 'FILTERED', detail: `${chatter} raw bounces`, text: `The module still flickers (${chatter} raw bounces), but the firmware filter (${num(tele.debounce_ms)} ms) turns each pass into one clean block. Fewer bounces = better pot setting.` };
  }
  if (lastLag !== null) {
    return { cls: 'ok', short: 'FAST', detail: `lag ${fmtUs(lastLag)}`, text: `Electrically fast: the code saw each edge within ${fmtUs(maxLag)}. If it still feels slow, the module needs the object closer, or the pot needs adjusting. Dark or shiny objects reflect IR badly.` };
  }
  return { cls: 'info', short: '–', detail: 'no edges yet', text: 'Block the beam with your hand or a carrier.' };
}

function renderIr() {
  for (const card of $$('.ir-card')) {
    const k = card.dataset.ir;
    const S = SENSORS[k];
    const st = (tele && tele[`ir${k}`]) || {};
    const on = tele ? !!tele[k === 'A' ? 'ir_a' : 'ir_b'] : null;
    const v = irVerdict(k);
    const blocks = Math.max(num(st.blocks), blockCount[k]);
    const held = lastHeld[k] ?? (st.last_block_ms ? num(st.last_block_ms) : null);
    card.innerHTML = `
      <div class="card-head"><h2>${esc(S.name)} <span class="muted small">(${esc(S.role)})</span></h2><span class="badge ${v.cls === 'ok' ? 'ok' : v.cls === 'bad' ? 'bad' : v.cls === 'warn' ? 'warn' : 'plain'}">${esc(v.short)}</span></div>
      <div class="ir-state ${on === null ? '' : on ? 'on' : 'off'}">${on === null ? '–' : on ? 'BLOCKED' : 'clear'}</div>
      <div class="station">
        <div class="line"><span>Blocks counted</span><b>${blocks}</b></div>
        <div class="line"><span>Last block lasted</span><b>${held !== null ? fmtMs(held) : '–'}</b></div>
        <div class="line"><span>Last edge</span><b>${lastEdgeAt[k] ? ago(lastEdgeAt[k]) : '–'}</b></div>
        <div class="line"><span>Code lag (last / max)</span><b>${lagStats[k].last !== null ? fmtUs(lagStats[k].last) : (st.lag_us !== undefined ? fmtUs(st.lag_us) : '–')} / ${fmtUs(Math.max(lagStats[k].max, num(st.max_lag_us)))}</b></div>
        <div class="line"><span>${tele && tele.debounce_ms ? 'Raw chatter (filtered)' : 'Chatter edges'}</span><b>${Math.max(chatterCount[k], num(st.chatter))}</b></div>
      </div>
      <div class="verdict ${v.cls}">${esc(v.text)}</div>`;
  }
  const g = $('#gate-box');
  if (gate) {
    g.innerHTML = `
      <div class="big">${gate.dir} <small>${esc(SENSORS[gate.first].name)} → ${esc(SENSORS[gate.second].name)}</small></div>
      <div class="line"><span>Gap between beams</span><b>${fmtMs(gate.gap)}</b></div>
      <div class="line"><span>When</span><b>${esc(fmtClock(gate.at))} · ${ago(gate.at)}</b></div>
      <p class="muted small">The firmware needs the two beams in order. A gap under ~30 ms usually means the beams are too close or both saw the object at once.</p>`;
  }
}

function renderRfid() {
  const t = tele || {};
  $('#rfid-badge').className = `badge ${!tele ? 'plain' : t.rfid ? 'ok' : 'bad'}`;
  $('#rfid-badge').textContent = !tele ? '–' : t.rfid ? 'READER OK' : 'NOT FOUND';
  const last = tags[0];
  $('#rfid-box').innerHTML = `
    <div class="big mono">${esc(last ? last.uid : (t.uid && t.uid !== '--' ? t.uid : '–'))}</div>
    <div class="line"><span>I2C address</span><b>${t.rfid_addr ? '0x' + num(t.rfid_addr).toString(16).toUpperCase() : '–'}</b></div>
    <div class="line"><span>Tags read since boot</span><b>${t.tags ?? '–'}</b></div>
    <div class="line"><span>Last read</span><b>${last ? ago(last.ts) : '–'}</b></div>`;
  $('#tag-table tbody').innerHTML = tags.map((x) => `<tr><td class="muted">${esc(fmtClock(x.ts))}</td><td class="mono">${esc(x.uid)}</td></tr>`).join('');
}

function renderHall() {
  const t = tele || {};
  let rate = 0;
  if (hallHistory.length > 1) {
    const [t0, c0] = hallHistory[0]; const [t1, c1] = hallHistory[hallHistory.length - 1];
    rate = t1 > t0 ? ((c1 - c0) / (t1 - t0)) * 1000 : 0;
  }
  $('#hall-badge').className = `badge ${!tele ? 'plain' : t.hall_pin ? 'warn' : 'ok'}`;
  $('#hall-badge').textContent = !tele ? '–' : t.hall_pin ? 'MAGNET' : 'no magnet';
  $('#hall-box').innerHTML = `
    <div class="big">${t.hall ?? '–'} <small>pulses</small></div>
    <div class="line"><span>Rate (last 5 s)</span><b>${rate.toFixed(1)} /s</b></div>
    <div class="line"><span>Speed at 40 mm/pulse</span><b>${Math.round(rate * 40)} mm/s</b></div>
    <div class="line"><span>Last pulse</span><b>${lastEdgeAt.H ? ago(lastEdgeAt.H) : '–'}</b></div>`;
}

function renderOled() {
  const t = tele || {};
  $('#oled-badge').className = `badge ${!tele ? 'plain' : t.oled ? 'ok' : 'bad'}`;
  $('#oled-badge').textContent = !tele ? '–' : t.oled ? 'PASS' : 'NOT FOUND';
  if (Array.isArray(t.oled_lines) && t.oled_lines.length) {
    const [hdr, ...rest] = t.oled_lines.map((l) => esc(String(l).slice(0, 21)));
    $('#oled').innerHTML = `<div class="hdr">${hdr}</div>${rest.join('\n')}`;
  }
}

function renderBoard() {
  const t = tele || {};
  const i = device.info || {};
  const cell = (k, v) => `<div class="sensor"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
  const loop = num(t.loop_max_us);
  $('#board-box').innerHTML = [
    cell('IP', i.ip || '–'),
    cell('Wi-Fi RSSI', t.rssi !== undefined ? `${t.rssi} dBm` : '–'),
    cell('Uptime', t.uptime !== undefined ? `${Math.floor(t.uptime / 60)}m ${t.uptime % 60}s` : '–'),
    cell('Free heap', t.heap ? `${Math.round(t.heap / 1024)} kB` : '–'),
    cell('Slowest loop', t.loop_max_us !== undefined ? fmtUs(loop) : '–'),
    cell('Dropped edges', t.dropped ?? '–'),
    cell('Firmware', i.fw || '–'),
    cell('Boot id', i.boot || bootId || '–'),
  ].join('');
}

function renderLog() {
  $('#edge-empty').style.display = edgeLog.length ? 'none' : '';
  $('#edge-table tbody').innerHTML = edgeLog.slice(0, 80).map((e) => {
    const S = SENSORS[e.s];
    const what = e.s === 'H' ? 'magnet pulse' : e.level ? 'BLOCKED' : 'clear';
    const lagCls = e.lag >= LAG_BAD_US ? 'delta-neg' : e.lag >= LAG_WARN_US ? 'muted' : '';
    return `<tr>
      <td class="muted mono small">${esc(fmtClock(e.at))}</td>
      <td><span class="badge plain" style="color:${S.color}">${esc(S.name)}</span></td>
      <td>${esc(what)}</td>
      <td class="num">${e.held !== null ? esc(fmtMs(e.held)) : '–'}</td>
      <td class="num ${lagCls}">${esc(fmtUs(e.lag))}</td>
      <td class="muted">${esc(e.note)}</td></tr>`;
  }).join('');
}

/* timeline (logic-analyser style) */
const canvas = $('#timeline');
function drawTimeline() {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth; const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  const ink = css.getPropertyValue('--muted').trim() || '#888';
  const line = css.getPropertyValue('--line').trim() || '#ddd';
  const win = num($('#tl-window').value, 10000);
  const end = paused ? pausedAt : Date.now();
  const start = end - win;
  const left = 64; const right = 10; const plotW = w - left - right;
  const x = (ms) => left + ((ms - start) / win) * plotW;
  const lanes = ['A', 'B', 'H'];
  const laneH = (h - 24) / lanes.length;
  ctx.font = '12px system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  // grid
  const step = win <= 2000 ? 250 : win <= 5000 ? 500 : win <= 10000 ? 1000 : 5000;
  ctx.strokeStyle = line; ctx.fillStyle = ink; ctx.lineWidth = 1;
  for (let t = Math.ceil(start / step) * step; t <= end; t += step) {
    const xx = Math.round(x(t)) + 0.5;
    ctx.beginPath(); ctx.moveTo(xx, 0); ctx.lineTo(xx, h - 20); ctx.stroke();
    const label = `-${((end - t) / 1000).toFixed(step < 1000 ? 2 : 0)}s`;
    ctx.fillText(label, xx - 14, h - 9);
  }

  lanes.forEach((k, i) => {
    const S = SENSORS[k];
    const top = i * laneH + 8; const bot = top + laneH - 16;
    ctx.fillStyle = ink; ctx.fillText(S.name, 8, (top + bot) / 2);
    const laneEdges = edges.filter((e) => e.s === k);
    ctx.strokeStyle = S.color; ctx.fillStyle = S.color; ctx.lineWidth = 2;
    if (k === 'H') {
      for (const e of laneEdges) {
        if (e.at < start || e.at > end) continue;
        const xx = x(e.at);
        ctx.beginPath(); ctx.moveTo(xx, bot); ctx.lineTo(xx, top); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(left, bot); ctx.lineTo(w - right, bot); ctx.globalAlpha = 0.4; ctx.stroke(); ctx.globalAlpha = 1;
      return;
    }
    // level before the window: last edge before start, else current telemetry
    let level = 0;
    const before = laneEdges.filter((e) => e.at <= start).pop();
    if (before) level = before.level;
    else if (!laneEdges.length && tele) level = tele[k === 'A' ? 'ir_a' : 'ir_b'] ? 1 : 0;
    const yOf = (lv) => (lv ? top : bot);
    ctx.beginPath();
    let cx = left; let cy = yOf(level);
    ctx.moveTo(cx, cy);
    for (const e of laneEdges) {
      if (e.at <= start || e.at > end) continue;
      const xx = x(e.at);
      ctx.lineTo(xx, cy);
      cy = yOf(e.level);
      ctx.lineTo(xx, cy);
    }
    ctx.lineTo(w - right, cy);
    ctx.stroke();
    // shade blocked spans
    ctx.globalAlpha = 0.15;
    let spanStart = level ? left : null;
    for (const e of laneEdges) {
      if (e.at <= start || e.at > end) continue;
      if (e.level && spanStart === null) spanStart = x(e.at);
      if (!e.level && spanStart !== null) { ctx.fillRect(spanStart, top, x(e.at) - spanStart, bot - top); spanStart = null; }
    }
    if (spanStart !== null) ctx.fillRect(spanStart, top, w - right - spanStart, bot - top);
    ctx.globalAlpha = 1;
    // lag markers: small red tick above edges handled late
    ctx.fillStyle = '#c0392b';
    for (const e of laneEdges) {
      if (e.at <= start || e.at > end || e.lag < LAG_WARN_US) continue;
      ctx.fillRect(x(e.at) - 1, top - 6, 3, 4);
    }
  });
}

function renderAll() {
  renderPills();
  renderHealth();
  renderIr();
  renderRfid();
  renderHall();
  renderOled();
  renderBoard();
  renderLog();
  $('#raw-log').textContent = rawLines.join('\n');
}

function frame() {
  drawTimeline();
  requestAnimationFrame(frame);
}

/* ---------------- simulator ---------------- */
const sim = {
  on: false, boot: '', t0: 0, hall: 0, a: false, b: false, tags: 0, uid: '--', timer: null,
  stats: { A: { blocks: 0, edges: 0, chatter: 0, last_block_ms: 0, lag_us: 0, max_lag_us: 0, start: 0 }, B: { blocks: 0, edges: 0, chatter: 0, last_block_ms: 0, lag_us: 0, max_lag_us: 0, start: 0 } },
  us() { return Math.round((performance.now() - this.t0) * 1000); },
  pub(sub, obj, retain = false) {
    const text = JSON.stringify(obj);
    if (client && client.connected) client.publish(topic(sub), text, { retain });
    else onMessage(topic(sub), text);
  },
  announce() { this.pub('status', { online: true, fw: 'simulator', ip: '192.168.137.42', boot: this.boot, oled: true }, true); },
  start() {
    this.on = true; this.boot = rid(4); this.t0 = performance.now();
    this.announce();
    this.timer = setInterval(() => this.telemetry(), 500);
    this.telemetry();
  },
  stop() { this.on = false; clearInterval(this.timer); this.pub('status', { online: false }, true); },
  lag() { return $('#sim-busy').checked ? 90000 + Math.round(Math.random() * 60000) : 150 + Math.round(Math.random() * 600); },
  edge(s, level, extraLag) {
    const lag = extraLag ?? this.lag();
    const t = this.us();
    if (s !== 'H') {
      const st = this.stats[s];
      st.edges++; st.lag_us = lag; st.max_lag_us = Math.max(st.max_lag_us, lag);
      if (level) { st.blocks++; st.start = t; } else st.last_block_ms = Math.round((t - st.start) / 1000);
      this[s === 'A' ? 'a' : 'b'] = !!level;
    }
    setTimeout(() => this.pub('edge', { boot: this.boot, e: [[s, level, t, lag]] }), Math.min(lag / 1000, 200));
  },
  pass(first, second) {
    this.edge(first, 1);
    setTimeout(() => this.edge(second, 1), 180);
    setTimeout(() => this.edge(first, 0), 420);
    setTimeout(() => { this.edge(second, 0); this.telemetry(); }, 600);
  },
  chatter() {
    const s = 'A'; let t = 0;
    for (let i = 0; i < 5; i++) { setTimeout(() => this.edge(s, i % 2 ? 0 : 1, 300), t); t += 2; }
    this.stats.A.chatter += 4;
    setTimeout(() => this.edge(s, 0), 500);
  },
  tag() {
    this.uid = Array.from({ length: 4 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('').toUpperCase();
    this.tags++;
    this.pub('event', { type: 'tag', uid: this.uid, seq: this.tags, boot: this.boot });
    this.telemetry();
  },
  magnet() {
    for (let i = 0; i < 12; i++) setTimeout(() => { this.hall++; this.edge('H', 1, 200); }, i * 120);
  },
  telemetry() {
    const lines = [
      'ARGUS ONLINE', `RFID OK  tags ${this.tags}`, `UID ${this.uid}`,
      `IR-A ${this.a ? 'BLOCK' : 'clear'} n=${this.stats.A.blocks}`, `IR-B ${this.b ? 'BLOCK' : 'clear'} n=${this.stats.B.blocks}`, `HALL none  n=${this.hall}`,
    ];
    const pick = ({ start, ...rest }) => rest;
    this.pub('telemetry', {
      t_us: this.us(), uptime: Math.round((performance.now() - this.t0) / 1000), rssi: -48 - Math.round(Math.random() * 8), heap: 182000,
      loop_max_us: $('#sim-busy').checked ? 140000 : 4200 + Math.round(Math.random() * 3000),
      ir_a: this.a, ir_b: this.b, hall_pin: false, hall: this.hall, rfid: true, rfid_addr: 0x28, tags: this.tags, uid: this.uid, oled: true, dropped: 0, temp_c: 27.6, hum: 58, dht: true,
      irA: pick(this.stats.A), irB: pick(this.stats.B), oled_lines: lines,
    });
  },
};

/* ---------------- UI wiring ---------------- */
$('#tl-pause').addEventListener('click', () => {
  paused = !paused; pausedAt = Date.now();
  $('#tl-pause').textContent = paused ? 'Resume' : 'Pause';
});
$('#log-clear').addEventListener('click', () => { edgeLog.length = 0; scheduleRender(); });
$('#btn-beep').addEventListener('click', () => sendCmd({ cmd: 'beep', ms: 150 }));
$('#sim-on').addEventListener('change', (e) => (e.target.checked ? sim.start() : sim.stop()));
$$('[data-sim]').forEach((b) => b.addEventListener('click', () => {
  if (!sim.on) { $('#sim-on').checked = true; sim.start(); }
  const a = b.dataset.sim;
  if (a === 'pass') sim.pass('A', 'B');
  if (a === 'passBA') sim.pass('B', 'A');
  if (a === 'chatter') sim.chatter();
  if (a === 'tag') sim.tag();
  if (a === 'magnet') sim.magnet();
}));

const dlg = $('#dlg-settings');
$('#btn-settings').addEventListener('click', () => {
  const f = $('#set-form').elements;
  f.broker.value = settings.broker; f.username.value = settings.username; f.password.value = settings.password; f.prefix.value = settings.prefix;
  dlg.showModal();
});
dlg.addEventListener('close', () => {
  if (dlg.returnValue !== 'save') return;
  const f = $('#set-form').elements;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('argus.settings') || '{}'); } catch { /* ignore */ }
  settings = { ...DEFAULTS, ...saved, broker: f.broker.value.trim(), username: f.username.value.trim(), password: f.password.value, prefix: f.prefix.value.trim().replace(/\/+$/, '') || DEFAULTS.prefix };
  localStorage.setItem('argus.settings', JSON.stringify(settings));
  if (location.search) history.replaceState(null, '', location.pathname);
  connect();
});

setInterval(scheduleRender, 1000);
renderAll();
requestAnimationFrame(frame);
connect();
