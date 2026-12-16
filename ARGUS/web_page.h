// Generated from web/index.html by web/make_header.py
#pragma once
#include <pgmspace.h>
static const char INDEX_HTML[] PROGMEM = R"ARGUSHTML(<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ARGUS</title>
<style>
:root{--bg:#0b0e11;--panel:#141a20;--line:#26303a;--txt:#e6edf3;--mut:#8b98a5;--acc:#f5a623;--ok:#2ecc71;--bad:#ff4d4f;--blue:#3aa0ff}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--txt);font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
header{display:flex;align-items:center;gap:14px;padding:12px 16px;border-bottom:2px solid var(--acc);background:var(--panel);flex-wrap:wrap}
.logo{font-weight:800;letter-spacing:6px;font-size:22px}
.tag{color:var(--acc);font-size:12px;letter-spacing:2px;text-transform:uppercase}
.status{margin-left:auto;display:flex;align-items:center;gap:8px;color:var(--mut);font-size:12px}
.dot{width:12px;height:12px;border-radius:50%;background:var(--bad)}
.dot.on{background:var(--ok);box-shadow:0 0 10px var(--ok)}
.dot.poll{background:var(--acc)}
main{padding:14px;display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr))}
.card{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:12px;min-width:0}
.card.wide{grid-column:1/-1}
h2{margin:0 0 10px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:var(--mut)}
.big{font:700 30px/1.1 ui-monospace,SFMono-Regular,Menlo,monospace}
.mut{color:var(--mut);font-size:12px}
.badge{display:inline-block;padding:2px 7px;border-radius:3px;font-size:10px;font-weight:700;letter-spacing:1px;background:var(--line)}
.b-ok{background:#123d25;color:var(--ok)}.b-bad{background:#4a1718;color:var(--bad)}
.b-warn{background:#4a3710;color:var(--acc)}.b-blue{background:#10304d;color:var(--blue)}
.stock{margin-bottom:13px}
.stock .row{display:flex;justify-content:space-between;gap:8px;margin-bottom:4px}
.bar{height:9px;background:var(--bg);border-radius:5px;position:relative}
.bar i{display:block;height:100%;border-radius:5px;background:var(--ok);transition:width .3s}
.bar i.low{background:var(--bad)}
.bar b{position:absolute;top:-3px;width:2px;height:15px;background:var(--acc)}
.item{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)}
.item:last-child{border:0}
.item .r{margin-left:auto}
.kv{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0}
button,input,select{font:inherit;color:var(--txt);background:var(--bg);border:1px solid var(--line);border-radius:4px;padding:8px 10px;min-width:0}
button{cursor:pointer}
button:hover{border-color:var(--acc)}
button.pri{background:var(--acc);border-color:var(--acc);color:#111;font-weight:600}
.btns{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:12px;white-space:nowrap}
th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line)}
th{color:var(--mut);font-weight:600}
dialog{background:var(--panel);color:var(--txt);border:1px solid var(--acc);border-radius:6px;width:min(440px,calc(100vw - 24px))}
dialog::backdrop{background:#000a}
.form{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
.form label{display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--mut)}
.form .full{grid-column:1/-1}
#toast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:var(--acc);color:#111;padding:9px 14px;border-radius:5px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .25s}
#toast.show{opacity:1}
</style>
</head>
<body>
<header>
  <span class="logo">ARGUS</span>
  <span class="tag">Identify. Monitor. Trace.</span>
  <span class="status"><span id="net"></span><span class="dot" id="dot"></span><span id="link">offline</span></span>
</header>
<main>
  <section class="card"><h2>Current material</h2><div id="current"></div></section>
  <section class="card"><h2>Stock per material</h2><div id="stock"></div></section>
  <section class="card"><h2>Live gate events</h2><div id="gate"></div></section>
  <section class="card"><h2>Stack measurement</h2><div id="stack"></div>
    <div class="btns"><button id="tare">Tare tray</button></div></section>
  <section class="card"><h2>Roller</h2><div id="roller"></div>
    <div class="btns"><button id="rreset">Reset roller</button></div></section>
  <section class="card"><h2>Alerts</h2><div id="alerts"></div>
    <div class="btns"><button id="ackall">Acknowledge all</button></div></section>
  <section class="card"><h2>Discrepancy: gate vs. stack</h2><div id="disc"></div></section>
  <section class="card"><h2>Depletion estimate</h2><div id="depl"></div></section>
  <section class="card"><h2>Demo mode: simulate event</h2>
    <select id="simMat" style="width:100%"></select>
    <div class="btns">
      <button data-sim="IN">Simulate IN</button>
      <button data-sim="OUT">Simulate OUT</button>
      <button data-sim="USE">Simulate 0.5 m roller use</button>
    </div>
    <p class="mut">Simulated events are logged with source SIM. USE goes to the active roller material.</p>
  </section>
  <section class="card"><h2>Settings</h2>
    <div class="form">
      <label>Roller circumference (mm)<input id="circ" type="number" step="any" min="1"></label>
      <label>Magnets per revolution<input id="mags" type="number" min="1"></label>
      <label class="full">Events used for depletion rate (2-20)<input id="rateN" type="number" min="2" max="20"></label>
    </div>
    <div class="btns"><button id="saveCfg">Save</button></div>
    <div class="form" style="margin-top:14px">
      <label>Wi-Fi name (2.4 GHz)<input id="ssid" autocapitalize="off"></label>
      <label>Wi-Fi password<input id="pass" type="password"></label>
    </div>
    <div class="btns"><button id="saveWifi">Save Wi-Fi and reboot</button></div>
  </section>
  <section class="card wide"><h2>Material registry</h2>
    <div class="scroll"><table>
      <thead><tr><th>ID</th><th>UID</th><th>Name</th><th>Mode</th><th>Category</th><th>Industry</th><th>Batch</th><th>Threshold</th><th></th></tr></thead>
      <tbody id="reg"></tbody></table></div>
    <div class="btns"><button class="pri" id="add">Add material</button><button id="scanReg">Scan to register</button></div>
  </section>
  <section class="card wide"><h2>Event history (latest 100)</h2>
    <div class="btns" style="margin:0 0 8px">
      <select id="fType"><option value="">All types</option><option>IN</option><option>OUT</option><option>USE</option><option>UNASSIGNED</option><option>UNREG</option><option>TARE</option><option>RESET</option></select>
      <input id="fText" placeholder="Filter material or source">
      <button id="csv">Export CSV</button>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>#</th><th>Time</th><th>Material</th><th>Type</th><th>Qty</th><th>Source</th></tr></thead>
      <tbody id="hist"></tbody></table></div>
  </section>
</main>

<dialog id="dlg">
  <h2 id="dlgTitle"></h2>
  <form id="form" class="form">
    <label>Material ID<input name="id" required maxlength="15"></label>
    <label>Mode<select name="mode"><option>STACK</option><option>GATE</option><option>ROLLER</option><option>FILL</option></select></label>
    <label class="full">RFID UID<span style="display:flex;gap:6px"><input name="uid" maxlength="20" style="flex:1"><button type="button" id="grab">Scan</button></span></label>
    <label class="full">Name<input name="name" required maxlength="31"></label>
    <label>Category<input name="category" maxlength="19"></label>
    <label>Industry<input name="industry" maxlength="19"></label>
    <label class="full">Batch<input name="batch" maxlength="19"></label>
    <label>Thickness (mm)<input name="thickness" type="number" step="any" min="0"></label>
    <label>Initial qty (pcs)<input name="initialQty" type="number" step="any" min="0"></label>
    <label>Initial length (m)<input name="lengthM" type="number" step="any" min="0"></label>
    <label>Initial mass (g)<input name="massG" type="number" step="any" min="0"></label>
    <label>Linear density (g/m)<input name="density" type="number" step="any" min="0"></label>
    <label>Full height, FILL (mm)<input name="fillHeight" type="number" step="any" min="0"></label>
    <label class="full"><span id="thLabel"></span><input name="threshold" type="number" step="any" min="0"></label>
    <div class="btns full"><button class="pri">Save</button><button type="button" id="cancel">Cancel</button></div>
  </form>
</dialog>
<div id="toast"></div>

<script>
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let S = null, events = [], evSeq = -1, lastMsg = 0, ws = null, regWaiting = false;
const html = {};
function put(id, h){ if (html[id] !== h){ html[id] = h; $('#'+id).innerHTML = h; } }
function toast(m){ const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2500); }
async function api(path, method='GET', body){
  try {
    const r = await fetch(path, {method, headers: body ? {'Content-Type':'application/json'} : {}, body: body ? JSON.stringify(body) : undefined});
    const j = await r.json();
    if (!r.ok) { toast(j.error || 'Request failed'); return null; }
    return j;
  } catch(e) { toast('ARGUS is not reachable'); return null; }
}
function when(e){
  if (e.epoch) return new Date(e.epoch*1000).toLocaleString();
  const s = e.up, p = n => String(n).padStart(2,'0');
  return `boot ${e.boot ?? '-'} +${p(s/3600|0)}:${p(s/60%60|0)}:${p(s%60)}`;
}
function dur(s){
  if (s < 60) return s + ' s';
  if (s < 3600) return (s/60|0) + ' min ' + (s%60) + ' s';
  if (s < 86400) return (s/3600|0) + ' h ' + (s/60%60|0) + ' min';
  return (s/86400).toFixed(1) + ' days';
}
const unit = m => ({ROLLER:'m', FILL:'%'}[m.mode] || 'pcs');
const fmt = (m, v) => m.mode === 'ROLLER' ? v.toFixed(2) : Math.round(v);
const badge = (cls, t) => `<span class="badge ${cls}">${t}</span>`;

function render(){
  const M = S.materials, by = id => M.find(m => m.id === id);
  $('#net').textContent = (S.ap ? 'AP ' : 'WiFi ') + S.ip;

  let m = by(S.scanned), h = '';
  if (m) h = `<div class="big">${esc(m.name)}</div>
    <div class="kv"><span>${esc(m.id)} &middot; ${esc(m.batch)}</span>${badge('b-blue', m.mode)}</div>
    <div class="kv"><span class="mut">${esc(m.category)} / ${esc(m.industry)}</span></div>
    <div class="kv"><span>Scan valid for</span><b>${S.scanLeft} s</b></div>`;
  else if (S.lastUid && !S.lastUidKnown) h = `<div class="big" style="color:var(--bad)">UNREGISTERED</div><div class="mut">UID ${esc(S.lastUid)}</div>`;
  else h = `<div class="big" style="color:var(--mut)">--</div><div class="mut">Scan an RFID tag to select a material</div>`;
  if (!S.rfidOk) h += `<div class="kv">${badge('b-bad','RC522 NOT DETECTED')}</div>`;
  put('current', h);

  put('stock', M.map(m => {
    const max = m.mode === 'ROLLER' ? m.lengthM : m.mode === 'FILL' ? 100 : Math.max(m.initialQty + m.in, 1);
    const w = Math.max(0, Math.min(100, 100*m.current/max)), t = Math.min(100, 100*m.threshold/max);
    const val = m.mode === 'FILL' && !m.fillValid ? 'not measured' : `${fmt(m, m.current)} ${unit(m)}`;
    return `<div class="stock"><div class="row"><span>${esc(m.name)}</span><span>${val}</span></div>
      <div class="bar"><i class="${m.low?'low':''}" style="width:${w}%"></i><b style="left:${t}%" title="threshold ${m.threshold}"></b></div></div>`;
  }).join('') || '<div class="mut">No materials</div>');

  put('gate', `<div class="kv"><span class="mut">State</span>${badge(S.gate==='IDLE'?'b-ok':'b-warn', S.gate)}</div>` +
    (S.gateFault ? `<div class="kv"><span class="mut">Last abort: ${esc(S.gateFault)}</span></div>` : '') +
    (S.gateEvents.map(e => `<div class="item">${badge(e.type==='IN'?'b-ok':e.type==='OUT'?'b-warn':'b-bad', e.type)}
      <span>${esc(e.material)}</span><span class="r mut">${esc(e.source)} &middot; ${esc(when(e))}</span></div>`).join('') || '<div class="mut">No gate events yet</div>'));

  const u = S.us, t = by(S.tray);
  if (!t) h = '<div class="mut">Scan a STACK or FILL material to assign the tray</div>';
  else {
    h = `<div class="kv"><span>${esc(t.name)}</span>${badge('b-blue', t.mode)}</div>`;
    if (!u.valid) h += `<div class="kv">${badge('b-bad','NO ECHO YET')}</div>`;
    else if (!u.tared) h += `<div class="big">${u.distMm.toFixed(0)} mm</div><div class="mut">Empty the tray, wait 2 s, press Tare</div>`;
    else h += (t.mode === 'FILL'
        ? `<div class="big">${u.pct.toFixed(0)} % full</div>`
        : `<div class="big">${u.count} sheet${u.count===1?'':'s'}</div>`) +
      `<div class="kv"><span>Confidence</span>${badge(u.conf==='OK'?'b-ok':'b-warn', u.conf)}</div>
       <div class="kv"><span class="mut">Height (measured)</span><span>${u.heightMm.toFixed(1)} mm</span></div>
       ${t.mode === 'FILL' ? '' : `<div class="kv"><span class="mut">Residual</span><span>${u.residualMm.toFixed(1)} mm</span></div>`}
       <div class="kv"><span class="mut">Noise (IQR of 9)</span><span>${u.spreadMm.toFixed(1)} mm</span></div>`;
  }
  put('stack', h);

  const r = by(S.roller);
  if (!r) h = '<div class="mut">No ROLLER material</div>';
  else {
    const used = r.consumedMm/1000, mu = used*r.density;
    h = `<div class="kv"><span>${esc(r.name)}</span><span class="mut">${S.hall.circMm} mm/rev, ${S.hall.magnets} magnet(s)</span></div>
      <div class="kv"><span>Length used ${badge('b-ok','MEASURED')}</span><b>${used.toFixed(2)} m</b></div>
      <div class="kv"><span>Length left ${badge('b-blue','CALCULATED')}</span><b>${r.current.toFixed(2)} m</b></div>
      <div class="kv"><span>Mass used ${badge('b-warn','ESTIMATED')}</span><b>~${mu.toFixed(1)} g</b></div>
      <div class="kv"><span>Mass left ${badge('b-warn','ESTIMATED')}</span><b>~${Math.max(0, r.massG-mu).toFixed(1)} g</b></div>`;
  }
  put('roller', h);

  h = '';
  for (const m of M) {
    if (m.low) h += `<div class="item">${badge(m.lowAck?'':'b-bad', m.mode==='FILL'?'BIN FULL':'LOW STOCK')}<span>${esc(m.name)}</span>
      ${m.lowAck ? '<span class="r mut">acknowledged</span>' : `<button class="r" data-ack="${esc(m.id)}">Ack</button>`}</div>`;
    if (m.disc) h += `<div class="item">${badge(m.discAck?'':'b-bad', 'MISMATCH')}<span>${esc(m.name)}</span>
      ${m.discAck ? '<span class="r mut">acknowledged</span>' : `<button class="r" data-ack="${esc(m.id)}">Ack</button>`}</div>`;
  }
  put('alerts', h || `<div class="mut">All clear</div>`);

  put('disc', M.filter(m => m.mode === 'STACK').map(m => {
    if (m.measured < 0) return `<div class="item"><span>${esc(m.name)}</span><span class="r mut">waiting for a stable reading</span></div>`;
    const d = m.measured - Math.round(m.current);
    return `<div class="item"><span>${esc(m.name)}<br><span class="mut">ledger ${Math.round(m.current)} &middot; measured ${m.measured}</span></span>
      <span class="r">${m.disc ? badge('b-bad', 'DIFF ' + (d>0?'+':'') + d) : badge('b-ok', 'MATCH')}</span></div>`;
  }).join('') || '<div class="mut">No STACK materials</div>');

  put('depl', M.filter(m => m.mode !== 'FILL').map(m => `<div class="item"><span>${esc(m.name)}</span>
    <span class="r">${m.depletion < 0 ? '<span class="mut">needs 2+ outgoing events</span>' : m.depletion === 0 ? badge('b-bad','EMPTY') : '~' + dur(m.depletion)}</span></div>`).join('')
    + `<p class="mut">Estimated from the last ${S.rateN} consumption events since boot.</p>`);

  put('reg', M.map(m => `<tr><td>${esc(m.id)}</td><td>${esc(m.uid) || '<span class="mut">none</span>'}</td><td>${esc(m.name)}</td><td>${m.mode}</td>
    <td>${esc(m.category)}</td><td>${esc(m.industry)}</td><td>${esc(m.batch)}</td><td>${m.threshold} ${unit(m)}</td>
    <td><button data-edit="${esc(m.id)}">Edit</button> <button data-del="${esc(m.id)}">Delete</button></td></tr>`).join(''));

  const sel = $('#simMat'), ids = M.filter(m => m.mode==='STACK'||m.mode==='GATE').map(m => m.id);
  if (sel.dataset.ids !== ids.join()) {
    const keep = sel.value;
    sel.dataset.ids = ids.join();
    sel.innerHTML = ids.map(i => `<option value="${esc(i)}">${esc(i)} - ${esc(by(i).name)}</option>`).join('');
    if (ids.includes(keep)) sel.value = keep;
  }
  if (!render.cfg) { render.cfg = 1; $('#circ').value = S.hall.circMm; $('#mags').value = S.hall.magnets; $('#rateN').value = S.rateN; $('#ssid').value = S.ssid; }

  if (regWaiting && S.regUid) {
    regWaiting = false;
    if (!$('#dlg').open) openForm();
    $('#form').uid.value = S.regUid;
    toast('Tag captured: ' + S.regUid);
  }
  if (S.evSeq !== evSeq) { evSeq = S.evSeq; loadEvents(); }
}

function filtered(){
  const t = $('#fType').value, q = $('#fText').value.toLowerCase();
  return events.filter(e => (!t || e.type === t) && (!q || (e.material + ' ' + e.source).toLowerCase().includes(q))).reverse();
}
function renderHist(){
  $('#hist').innerHTML = filtered().map(e => `<tr><td>${e.seq}</td><td>${esc(when(e))}</td><td>${esc(e.material)}</td><td>${esc(e.type)}</td>
    <td>${e.type === 'UNASSIGNED' ? esc(e.unit) : +e.qty.toFixed(2) + ' ' + esc(e.unit)}</td><td>${esc(e.source)}</td></tr>`).join('')
    || '<tr><td colspan="6" class="mut">No events</td></tr>';
}
async function loadEvents(){ const j = await api('/api/events'); if (j) { events = j; renderHist(); } }

function onState(j){ S = j; lastMsg = Date.now(); render(); }
function connect(){
  ws = new WebSocket(`ws://${location.host}/ws`);
  ws.onmessage = e => { onState(JSON.parse(e.data)); setLink('on', 'live'); };
  ws.onclose = () => setTimeout(connect, 3000);
}
function setLink(cls, t){ $('#dot').className = 'dot ' + cls; $('#link').textContent = t; }
let polling = false;
setInterval(async () => {
  if (Date.now() - lastMsg < 1800 || polling) return;
  polling = true;
  try {
    const r = await fetch('/api/state', {signal: AbortSignal.timeout ? AbortSignal.timeout(2500) : undefined});
    onState(await r.json()); lastMsg = Date.now() - 900; setLink('poll', 'polling');
  } catch(e) { setLink('', 'offline'); }
  polling = false;
}, 1000);
connect();

function openForm(m){
  const f = $('#form'); f.reset();
  $('#dlgTitle').textContent = m ? 'Edit ' + m.id : 'Add material';
  f.id.readOnly = !!m;
  f.dataset.edit = m ? '1' : '';
  if (m) for (const k of ['id','mode','uid','name','category','industry','batch','thickness','initialQty','lengthM','massG','density','fillHeight','threshold']) f[k].value = m[k];
  thLabel();
  $('#dlg').showModal();
}
function thLabel(){
  $('#thLabel').textContent = {ROLLER:'Low-stock threshold (m left)', FILL:'Alert when fill reaches (%)'}[$('#form').mode.value] || 'Low-stock threshold (pcs)';
}
async function armScan(){
  if (await api('/api/register', 'POST')) { S.regUid = ''; regWaiting = true; toast('Tap a tag on the reader within 15 s'); }
}
$('#form').mode.onchange = thLabel;
$('#add').onclick = () => openForm();
$('#cancel').onclick = () => $('#dlg').close();
$('#scanReg').onclick = armScan;
$('#grab').onclick = armScan;
$('#form').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, o = {};
  for (const k of ['id','mode','uid','name','category','industry','batch']) o[k] = f[k].value.trim();
  for (const k of ['thickness','initialQty','lengthM','massG','density','fillHeight','threshold']) o[k] = parseFloat(f[k].value) || 0;
  if (!f.dataset.edit && S.materials.some(m => m.id === o.id)) return toast('That ID already exists');
  if (await api('/api/materials', 'POST', o)) { $('#dlg').close(); toast('Saved'); }
};
document.addEventListener('click', async e => {
  const d = e.target.dataset;
  if (d.edit) openForm(S.materials.find(m => m.id === d.edit));
  if (d.del && confirm('Delete ' + d.del + '?')) { if (await api('/api/materials?id=' + encodeURIComponent(d.del), 'DELETE')) toast('Deleted'); }
  if (d.ack) api('/api/ack?id=' + encodeURIComponent(d.ack), 'POST');
  if (d.sim) { if (await api(`/api/simulate?type=${d.sim}&id=${encodeURIComponent($('#simMat').value)}`, 'POST')) toast('Simulated ' + d.sim); }
});
$('#ackall').onclick = () => api('/api/ack', 'POST');
$('#tare').onclick = async () => { if (await api('/api/tare', 'POST')) toast('Tray tared'); };
$('#rreset').onclick = async () => { if (confirm('Reset used length to 0 (new spool)?') && await api('/api/roller/reset', 'POST')) toast('Roller reset'); };
$('#saveCfg').onclick = async () => {
  if (await api('/api/config', 'POST', {circMm: +$('#circ').value, magnets: +$('#mags').value, rateN: +$('#rateN').value})) toast('Settings saved');
};
$('#saveWifi').onclick = async () => {
  if (!confirm('ARGUS will reboot and try this network. If it fails, it comes back as ARGUS-Setup.')) return;
  if (await api('/api/config', 'POST', {ssid: $('#ssid').value, pass: $('#pass').value})) toast('Rebooting...');
};
$('#fType').onchange = renderHist;
$('#fText').oninput = renderHist;
$('#csv').onclick = () => {
  const q = v => { let s = String(v ?? ''); if (/^[=+@-]/.test(s) && isNaN(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const rows = [['seq','time','material','type','qty','unit','source']].concat(filtered().map(e => [e.seq, when(e), e.material, e.type, e.qty, e.unit, e.source]));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(q).join(',')).join('\r\n')], {type:'text/csv'}));
  a.download = 'argus-events.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
</script>
</body>
</html>
)ARGUSHTML";
