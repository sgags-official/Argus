/* ARGUS UI: router, chrome (nav, theme, alerts, toasts) and every page. */
'use strict';

(function () {
  const A = window.ARGUS;
  const ART = window.ARGUS_ART;
  const S = () => A.S;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = A.num;
  const q = A.fmtQty;
  const inr = (v) => `₹${Math.round(num(v)).toLocaleString('en-IN')}`;
  const inrShort = (v) => { v = num(v); if (v >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`; if (v >= 1e5) return `₹${(v / 1e5).toFixed(2)} L`; return inr(v); };
  const time = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dateTime = (ts) => new Date(ts).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const ago = (ts) => {
    if (!ts) return '–';
    const s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 5) return 'just now';
    if (s < 60) return `${Math.round(s)}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
  };
  const tagHtml = (cls, label) => `<span class="tag ${cls}">${esc(label)}</span>`;
  const statusTag = (it) => { const s = A.itemStatus(it); return tagHtml(s.cls === 'muted' ? 'plain' : s.cls, s.label); };
  const methodLabel = { conveyor: 'Conveyor count', stack: 'Ultrasonic + RFID', roller: 'Roller (Hall)', manual: 'Manual / ERP' };

  /* ---------------- icons ---------------- */
  const P = {
    overview: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    conveyor: '<rect x="2" y="14" width="20" height="5" rx="2.5"/><circle cx="6" cy="16.5" r="1"/><circle cx="18" cy="16.5" r="1"/><rect x="5" y="6" width="6" height="6" rx="1"/><rect x="13" y="8" width="5" height="4" rx="1"/>',
    stack: '<path d="M12 3 2 8l10 5 10-5-10-5Z"/><path d="m2 13 10 5 10-5"/><path d="m2 18 10 5 10-5" opacity=".5"/>',
    filament: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    materials: '<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    ledger: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
    replenish: '<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    devices: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    admin: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z"/><rect x="9" y="11" width="6" height="5" rx="1"/><path d="M10 11V9a2 2 0 0 1 4 0v2"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
    leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    rupee: '<path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3a5 5 0 0 0 0-10"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    play: '<path d="m6 4 14 8-14 8V4Z"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    download: '<path d="M12 3v12m0 0-5-5m5 5 5-5M4 21h16"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    lost: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
    tagi: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    camera: '<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  };
  const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[k] || ''}</svg>`;

  /* ---------------- pages ---------------- */
  const PAGES = {};
  const NAV = [
    ['Monitor', ['overview', 'floor', 'conveyor', 'stack', 'filament']],
    ['Inventory', ['materials', 'trace', 'ledger', 'replenish']],
    ['Insights', ['analytics', 'reports']],
    ['System', ['devices', 'admin']],
  ];

  function hero(key, kicker, title, text, tint) {
    return `<section class="hero" style="--hero-tint:${tint || 'var(--accent)'}">
      <div class="hero-text"><div class="hero-kicker">${esc(kicker)}</div><h1>${esc(title)}</h1><p>${esc(text)}</p></div>
      <div class="hero-art">${ART[key] || ''}</div></section>`;
  }
  function kpi(id, ico, label, cls = '') {
    return `<div class="card kpi c-3"><div class="kpi-top"><span class="kpi-ico ${cls}">${icon(ico)}</span>${esc(label)}</div><div class="kpi-val" id="${id}">–</div><div class="kpi-foot" id="${id}-f">&nbsp;</div></div>`;
  }
  const setText = (id, v) => { const el = document.getElementById(id); if (el && el.textContent !== String(v)) el.textContent = v; };
  const setHtml = (id, v) => { const el = document.getElementById(id); if (el && el.innerHTML !== v) el.innerHTML = v; };

  function ledgerRows(list, { flashId } = {}) {
    const cls = { IN: 'ok', OUT: 'warn', CONSUME: 'info', STOCKTAKE: 'acc', MISMATCH: 'bad', LOST: 'bad', UNKNOWN: 'warn', ADJUST: 'acc', RUN: 'plain', MOTOR: 'plain', SCAN: 'info', TAG: 'info', REGISTER: 'info', RESET: 'plain', ORDER: 'info', RECEIVE: 'ok', REJECT: 'bad' };
    return list.map((e) => {
      const qv = num(e.qty);
      const qty = e.type === 'LOST' ? `<span class="neg">−${e.count || 1} item${(e.count || 1) > 1 ? 's' : ''}</span>` : qv ? `<span class="${qv > 0 ? 'pos' : 'neg'}">${qv > 0 ? '+' : '−'}${esc(q(Math.abs(qv), e.unit))}</span>` : '<span class="muted">–</span>';
      const label = e.count > 1 && e.type !== 'LOST' ? `${e.type} ×${e.count}` : e.type;
      const lots = (e.lots || []).map((l) => `<a class="lot-chip" href="#/trace/${encodeURIComponent(l)}">${esc(l)}</a>`).join('');
      return `<tr class="${e.id === flashId ? 'flash' : ''}"><td class="muted nowrap" title="${esc(new Date(e.ts).toLocaleString())}">${esc(time(e.ts))}${e.eid ? `<span class="sub2 mono">${esc(e.eid)}</span>` : ''}</td>
        <td>${tagHtml(cls[e.type] || 'plain', label)}</td>
        <td><span class="name">${esc(e.name || '—')}</span></td>
        <td class="num">${qty}</td>
        <td class="num">${e.after !== undefined ? esc(q(e.after, e.unit)) : '<span class="muted">–</span>'}</td>
        <td class="wrap muted">${esc(e.note || '')}${lots ? `<div class="lot-chips">${lots}</div>` : ''}</td></tr>`;
    }).join('');
  }
  const ledgerTable = (id, h = 'h-md') => `<div class="table-wrap ${h}"><table class="t"><thead><tr><th>Time</th><th>Event</th><th>Material</th><th class="num">Change</th><th class="num">Balance</th><th>Detail</th></tr></thead><tbody id="${id}"></tbody></table><div class="empty" id="${id}-empty">No events yet.</div></div>`;
  function fillLedger(id, list) {
    setHtml(id, ledgerRows(list.slice(0, 120)));
    const em = document.getElementById(`${id}-empty`);
    if (em) em.style.display = list.length ? 'none' : '';
  }

  /* throughput chart: per-minute IN (accent) and LOST (critical), last 30 min */
  function throughputChart(id) {
    const c = S().conveyor;
    const now = Math.floor(Date.now() / 60000) * 60000;
    const map = new Map(c.minutes.map((m) => [m[0], m]));
    const data = [];
    for (let i = 29; i >= 0; i--) { const t = now - i * 60000; const m = map.get(t); data.push({ t, in: m ? m[1] : 0, lost: m ? m[2] : 0 }); }
    const max = Math.max(4, ...data.map((d) => d.in + d.lost));
    const W = 600; const H = 170; const L = 28; const B = 20; const bw = (W - L) / data.length;
    const y = (v) => H - B - (v / max) * (H - B - 8);
    let g = '';
    const ticks = [0, Math.round(max / 2), max];
    for (const t of ticks) g += `<line class="grid-l" x1="${L}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text class="axis-t" x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`;
    data.forEach((d, i) => {
      const x = L + i * bw + 2; const w = Math.max(2, bw - 4);
      if (d.in) g += `<rect class="bar" data-tip="${esc(new Date(d.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}: ${d.in} in${d.lost ? `, ${d.lost} lost` : ''}" x="${x}" y="${y(d.in)}" width="${w}" height="${Math.max(0, y(0) - y(d.in) - (d.lost ? 1 : 0))}" rx="3"/>`;
      if (d.lost) g += `<rect class="bar lost" data-tip="${esc(new Date(d.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}: ${d.lost} lost, ${d.in} in" x="${x}" y="${y(d.in + d.lost)}" width="${w}" height="${Math.max(2, y(d.in) - y(d.in + d.lost) - 2)}" rx="3"/>`;
      if (i % 5 === 0) g += `<text class="axis-t" x="${x + w / 2}" y="${H - 4}" text-anchor="middle">${i === 29 ? 'now' : `-${29 - i}m`}</text>`;
    });
    const total = data.reduce((s, d) => s + d.in, 0);
    setHtml(id, `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Items per minute, last 30 minutes: ${total} counted">${g}</svg>`);
  }

  /* ---------------- OVERVIEW ---------------- */
  PAGES.overview = {
    title: 'Overview', nav: 'Overview', icon: 'overview',
    build: () => `${hero('overview', 'Command centre', 'The whole floor, at a glance', 'ARGUS watches every station live. Conveyor counts, tray stocktakes and filament usage flow into one ledger, so stock, losses and reorders are always current.')}
      <div class="grid">
        ${kpi('ov-value', 'rupee', 'Inventory value')}
        ${kpi('ov-in', 'conveyor', 'Conveyor today', 'info')}
        ${kpi('ov-alerts', 'alert', 'Replenishment alerts', 'warn')}
        ${kpi('ov-acc', 'check', 'Tray count accuracy')}
        <a class="card c-4" href="#/conveyor" style="text-decoration:none;color:inherit"><div class="card-h"><h2>Conveyor line</h2><span class="right" id="ov-conv-tag"></span></div><div class="split"><div class="mini"><span>Tracked</span><b id="ov-c-tr">–</b></div><div class="mini"><span>Expected</span><b id="ov-c-ex">–</b></div><div class="mini"><span>Lost</span><b id="ov-c-lost">–</b></div><div class="mini"><span>Belt</span><b id="ov-c-belt">–</b></div></div></a>
        <a class="card c-4" href="#/stack" style="text-decoration:none;color:inherit"><div class="card-h"><h2>Smart tray</h2><span class="right" id="ov-tray-tag"></span></div><div class="stat-list" id="ov-tray"></div></a>
        <a class="card c-4" href="#/filament" style="text-decoration:none;color:inherit"><div class="card-h"><h2>Filament</h2><span class="right" id="ov-fil-tag"></span></div><div class="stat-list" id="ov-fil"></div></a>
        <div class="card c-8"><div class="card-h"><h2>Conveyor throughput</h2><span class="sub">items per minute, last 30 min</span><span class="right legend"><span><i style="background:var(--accent)"></i>Counted</span><span><i style="background:var(--crit)"></i>Lost</span></span></div><div class="chart" id="ov-chart"></div></div>
        <div class="card c-4"><div class="card-h"><h2>Active alerts</h2><span class="right"><a class="btn sm ghost" href="#/replenish">Replenishment</a></span></div><div class="alert-list scroll" id="ov-alerts-list"></div></div>
        <div class="card c-6"><div class="card-h"><h2>Stock by industry</h2></div><div class="stat-list" id="ov-ind"></div></div>
        <div class="card c-6"><div class="card-h"><h2>Recent activity</h2><span class="right"><a class="btn sm ghost" href="#/ledger">Full ledger</a></span></div>${ledgerTable('ov-led', 'h-sm')}</div>
      </div>`,
    update() {
      const s = S();
      const items = Object.values(s.items);
      const value = items.filter((i) => !i.scrap).reduce((t, i) => t + num(i.stock) * num(i.unitCost), 0);
      setText('ov-value', inrShort(value));
      setText('ov-value-f', `${items.length} SKUs across ${window.INDUSTRIES.length} industries`);
      setText('ov-in', s.conveyor.today.in);
      setText('ov-in-f', `${s.conveyor.today.lost} lost today`);
      const al = A.alerts();
      const repl = al.filter((a) => a.section === 'replenish');
      setText('ov-alerts', repl.length);
      setText('ov-alerts-f', repl.length ? `${repl.filter((a) => a.sev === 'bad').length} critical` : 'All stock above reorder point');
      const stack = items.filter((i) => i.method === 'stack');
      const disc = stack.filter((i) => i.discrepancy).length;
      setText('ov-acc', `${Math.round(((stack.length - disc) / Math.max(1, stack.length)) * 100)}%`);
      setText('ov-acc-f', disc ? `${disc} mismatch to resolve` : 'Records match the tray');
      // conveyor
      const r = s.conveyor.run;
      setText('ov-c-tr', r.tracked); setText('ov-c-ex', A.runExpected()); setText('ov-c-lost', r.lost);
      setText('ov-c-belt', s.conveyor.motor.run ? `${s.conveyor.motor.speed}%` : 'Off');
      setHtml('ov-conv-tag', r.active ? tagHtml('ok', 'Run active') : tagHtml('plain', 'Idle'));
      // tray
      const it = s.items[s.tray.itemId];
      const m = s.tray.meas;
      setHtml('ov-tray-tag', it ? statusTag(it) : tagHtml('plain', 'No tag'));
      setHtml('ov-tray', it ? `<div class="stat-row"><span>Material</span><b>${esc(it.name)}</b></div><div class="stat-row"><span>Tray count</span><b>${m && m.itemId === it.id ? `${m.count} ± ${m.unc}` : '–'}</b></div><div class="stat-row"><span>Records</span><b>${esc(q(it.stock, it.unit))}</b></div><div class="stat-row"><span>Last reading</span><b>${s.tray.last ? ago(s.tray.last.ts) : '–'}</b></div>` : '<p class="muted" style="margin:0">Place a tagged tray on the reader.</p>');
      // filament
      const f = s.items[s.filament.itemId];
      if (f) {
        const pct = Math.max(0, Math.min(100, (num(f.stock) / num(f.spoolG, 1000)) * 100));
        const st = A.itemStatus(f);
        setHtml('ov-fil-tag', statusTag(f));
        setHtml('ov-fil', `<div class="stat-row"><span>Spool</span><b>${esc(f.name)}</b></div><div class="stat-row"><span>Remaining</span><b>${esc(q(f.stock, 'g'))} · ${Math.round(pct)}%</b></div><div class="meter ${st.cls === 'bad' ? 'bad' : st.cls === 'warn' ? 'warn' : ''}"><i style="width:${pct}%"></i></div><div class="stat-row"><span>Used</span><b>${(num(f.usedMm) / 1000).toFixed(2)} m</b></div>`);
      }
      throughputChart('ov-chart');
      setHtml('ov-alerts-list', alertList(al.slice(0, 5)));
      // by industry
      setHtml('ov-ind', window.INDUSTRIES.map((ind) => {
        const list = items.filter((i) => i.industry === ind);
        const low = list.filter((i) => ['low', 'crit', 'out'].includes(A.itemStatus(i).key)).length;
        const v = list.filter((i) => !i.scrap).reduce((t, i) => t + num(i.stock) * num(i.unitCost), 0);
        const healthy = Math.round(((list.length - low) / Math.max(1, list.length)) * 100);
        return `<div><div class="stat-row"><span><b style="color:var(--ink)">${esc(ind)}</b> · ${list.length} SKUs</span><b>${inrShort(v)} ${low ? `<span class="tag warn" style="margin-left:6px">${low} low</span>` : ''}</b></div><div class="meter ${low ? 'warn' : ''}" style="margin-top:6px" title="${healthy}% of SKUs above reorder point"><i style="width:${healthy}%"></i></div></div>`;
      }).join(''));
      fillLedger('ov-led', s.ledger.slice(0, 8));
    },
  };

  function alertList(list) {
    if (!list.length) return `<div class="alert"><span class="ai" style="background:var(--ok-soft);color:var(--ok)">${icon('check')}</span><div><b>All clear</b><span>No stock or line alerts right now.</span></div><span></span></div>`;
    return list.map((a) => `<div class="alert ${a.sev}"><span class="ai">${icon(a.section === 'conveyor' ? 'lost' : 'alert')}</span><div><b>${esc(a.title)}</b><span>${esc(a.text)}</span></div><a class="btn xs ghost" href="#/${a.section === 'replenish' ? 'replenish' : a.section}">${a.section === 'replenish' && a.sev !== 'info' ? 'Order' : 'View'}</a></div>`).join('');
  }

  /* ---------------- CONVEYOR ---------------- */
  PAGES.conveyor = {
    title: 'Conveyor', nav: 'Conveyor line', icon: 'conveyor', fast: true,
    build: () => `${hero('conveyor', 'Station 1 · IR gate', 'Conveyor line counting', 'Two IR beams count every part that rides the belt into stores. ARGUS knows the takt time, so a gap on the belt is reported as lost items the moment it happens.', 'var(--art-2)')}
      <div class="grid">
        ${kpi('cv-today', 'conveyor', 'Counted today', 'info')}
        ${kpi('cv-lost', 'lost', 'Lost today', 'bad')}
        ${kpi('cv-acc', 'check', 'Run accuracy')}
        ${kpi('cv-takt', 'clock', 'Takt time')}
        <div class="card c-8"><div class="card-h"><h2>Production run</h2><span class="sub" id="cv-run-sub"></span><span class="right"><button class="btn sm" id="cv-start" type="button">${icon('play')}Start run</button><button class="btn sm sec" id="cv-stop" type="button">${icon('stop')}Stop</button><button class="btn sm ghost" id="cv-rej" type="button" title="Record one part that failed quality inspection">${icon('lost')}QC reject</button></span></div>
          <div class="ring-wrap">
            <div class="ring" id="cv-ring"><svg viewBox="0 0 120 120"><circle class="bgc" cx="60" cy="60" r="52" fill="none" stroke-width="10"/><circle class="fgc" id="cv-ring-fg" cx="60" cy="60" r="52" fill="none" stroke-width="10" stroke-linecap="round" stroke-dasharray="326.7" stroke-dashoffset="326.7"/></svg><div class="lbl"><div><b id="cv-ring-t">–</b><span>since last item</span></div></div></div>
            <div style="display:grid;gap:12px">
              <div class="split" style="grid-template-columns:repeat(4,1fr)"><div class="mini"><span>Expected</span><b id="cv-ex">0</b></div><div class="mini ok"><span>Tracked</span><b id="cv-tr">0</b></div><div class="mini bad"><span>Lost</span><b id="cv-lo">0</b></div><div class="mini warn"><span>Shortfall</span><b id="cv-sf">0</b></div></div>
              <div class="stat-list"><div class="stat-row"><span>Product on the line</span><b id="cv-prod">–</b></div><div class="stat-row"><span>Rule</span><b id="cv-rule">–</b></div><div class="stat-row"><span>IR gate</span><b id="cv-ir">–</b></div><div class="stat-row"><span>OEE (A × P × Q)</span><b id="cv-oee">–</b></div></div>
            </div>
          </div>
        </div>
        <div class="card c-4"><div class="card-h"><h2>Belt motor</h2><span class="right" id="cv-motor-tag"></span></div>
          <div><div class="speed-val"><span id="cv-speed">60</span><small class="muted" style="font-size:16px"> %</small></div><div class="muted small" id="cv-speed-sub">Set point</div></div>
          <input type="range" id="cv-slider" min="0" max="100" step="5" aria-label="Belt speed">
          <div style="display:flex;gap:8px"><button class="btn" id="cv-motor-on" type="button" style="flex:1">${icon('play')}Run belt</button><button class="btn sec" id="cv-motor-off" type="button" style="flex:1">${icon('stop')}Stop belt</button></div>
          <div class="muted small" id="cv-motor-fb">Board feedback: –</div>
        </div>
        <div class="card c-6"><div class="card-h"><h2>Throughput</h2><span class="sub">per minute</span><span class="right legend"><span><i style="background:var(--accent)"></i>Counted</span><span><i style="background:var(--crit)"></i>Lost</span></span></div><div class="chart" id="cv-chart"></div></div>
        <div class="card c-6"><div class="card-h"><h2>How loss detection works</h2><span class="right"><a class="btn sm ghost admin-link" href="#/admin/line">Change target</a></span></div>
          <div class="stat-list" id="cv-explain"></div>
          <div id="cv-admin" hidden style="margin-top:12px;border-top:1px solid var(--line);padding-top:12px">
            <div class="field-row"><label class="field">Items expected<input id="cv-a-count" type="number" min="1"></label><label class="field">In seconds<input id="cv-a-win" type="number" min="1"></label><label class="field">Grace %<input id="cv-a-tol" type="number" min="0" max="100"></label></div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn sm" id="cv-a-save" type="button">Save takt time</button><span class="muted small" id="cv-a-hint"></span></div>
          </div></div>
        <div class="card c-12"><div class="card-h"><h2>Line log</h2></div>${ledgerTable('cv-led')}</div>
      </div>`,
    bind() {
      $('#cv-start').onclick = () => A.op('runStart');
      $('#cv-rej').onclick = () => { A.op('reject', { qty: 1, by: localStorage.getItem('argus.name') || (A.isAdmin() ? 'Admin' : 'Operator') }); toast('warn', 'Part rejected', 'Removed from finished stock and counted against Quality.'); };
      const fillTakt = () => { const c = S().conveyor; $('#cv-a-count').value = c.targetCount; $('#cv-a-win').value = c.windowSec; $('#cv-a-tol').value = c.tolerancePct; };
      const taktHint = () => { const iv = num($('#cv-a-win').value, 30) / Math.max(1, num($('#cv-a-count').value, 10)); setText('cv-a-hint', `= one item every ${iv.toFixed(1)} s`); };
      fillTakt(); taktHint();
      ['cv-a-count', 'cv-a-win', 'cv-a-tol'].forEach((id) => { $(`#${id}`).oninput = taktHint; });
      $('#cv-a-save').onclick = () => {
        const cnt = +$('#cv-a-count').value, win = +$('#cv-a-win').value;
        if (!(cnt >= 1) || !(win >= 1)) { toast('warn', 'Check the numbers', 'Items and seconds must be 1 or more.'); return; }
        A.op('conveyorConfig', { targetCount: cnt, windowSec: win, tolerancePct: +$('#cv-a-tol').value || 0 });
        toast('ok', 'Takt time saved', `1 item every ${(win / cnt).toFixed(1)} s, live on every screen.`);
      };
      $('#cv-stop').onclick = () => A.op('runStop');
      const sl = $('#cv-slider');
      sl.value = S().conveyor.motor.speed;
      sl.oninput = () => setText('cv-speed', sl.value);
      sl.onchange = () => { A.op('motor', { speed: +sl.value }); A.sendCmd({ cmd: 'motor', run: S().conveyor.motor.run, speed: +sl.value }); };
      $('#cv-motor-on').onclick = () => { A.op('motor', { run: true, speed: +sl.value }); A.sendCmd({ cmd: 'motor', run: true, speed: +sl.value }); };
      $('#cv-motor-off').onclick = () => { A.op('motor', { run: false }); A.sendCmd({ cmd: 'motor', run: false, speed: +sl.value }); };
    },
    update() {
      const s = S(); const c = s.conveyor; const r = c.run;
      const iv = A.intervalMs(); const eff = A.effIntervalMs();
      setText('cv-today', c.today.in); setText('cv-today-f', `into ${s.items[c.itemId] ? s.items[c.itemId].name : 'stores'}`);
      setText('cv-lost', c.today.lost); setText('cv-lost-f', c.today.lost ? 'items missed the gate' : 'no gaps today');
      const ex = A.runExpected();
      const acc = ex ? Math.min(100, Math.round((r.tracked / ex) * 100)) : 100;
      setText('cv-acc', r.startedAt ? `${acc}%` : '–'); setText('cv-acc-f', r.startedAt ? `tracked ${r.tracked} of ${ex} expected` : 'start a run to measure');
      const at = document.querySelector('.art-takt'); if (at) at.textContent = `takt ${(iv / 1000).toFixed(1)} s`;
      setText('cv-takt', `${(iv / 1000).toFixed(1)} s`); setText('cv-takt-f', `${c.targetCount} items per ${c.windowSec} s`);
      setText('cv-ex', ex); setText('cv-tr', r.tracked); setText('cv-lo', r.lost); setText('cv-sf', Math.max(0, ex - r.tracked));
      setText('cv-run-sub', r.active ? (r.pauseAt ? `Run #${r.no} · paused, belt stopped` : `Run #${r.no} · started ${time(r.startedAt)}`) : r.startedAt ? `Run #${r.no} stopped ${ago(r.stoppedAt)}` : 'No run yet');
      const adm = $('#cv-admin'); if (adm) adm.hidden = !A.isAdmin();
      const oe = A.oee ? A.oee(r) : null;
      setText('cv-oee', oe ? `${Math.round(oe.availability * 100)}% × ${Math.round(oe.performance * 100)}% × ${Math.round(oe.quality * 100)}% = ${Math.round(oe.oee * 100)}%` : '–');
      $('#cv-start').disabled = r.active; $('#cv-stop').disabled = !r.active;
      const it = s.items[c.itemId];
      setText('cv-prod', it ? it.name : '–');
      setText('cv-rule', `1 item every ${(iv / 1000).toFixed(1)} s${c.tolerancePct ? ` (+${c.tolerancePct}% grace)` : ''}`);
      const t = A.dev.tele || {};
      setHtml('cv-ir', A.deviceFresh() ? `${A.dev.boardItems === false ? '<span class="muted small" title="This firmware sends no item events, so this screen counts from the raw IR edges. Flash argus_v1_4_live for on-board filtering.">old firmware · </span>' : ''}IR-A ${t.ir_a ? '<span class="tag warn">blocked</span>' : '<span class="tag ok">clear</span>'} &nbsp; IR-B ${t.ir_b ? '<span class="tag warn">blocked</span>' : '<span class="tag ok">clear</span>'}` : '<span class="muted">board offline</span>');
      // ring
      const paused = r.active && !!r.pauseAt;
      const since = r.active && !paused ? Date.now() - (r.lastItemAt > r.timerAt ? r.lastItemAt : r.timerAt) : 0;
      const frac = r.active && !paused ? Math.min(1, since / eff) : 0;
      const fg = $('#cv-ring-fg');
      if (fg) fg.style.strokeDashoffset = String(326.7 * (1 - frac));
      $('#cv-ring').classList.toggle('late', frac > 0.8);
      setText('cv-ring-t', paused ? 'Paused' : r.active ? `${(since / 1000).toFixed(1)} s` : '–');
      // motor
      const m = c.motor;
      if (document.activeElement !== $('#cv-slider')) { $('#cv-slider').value = m.speed; setText('cv-speed', m.speed); }
      setHtml('cv-motor-tag', m.run ? tagHtml('ok', 'Running') : tagHtml('plain', 'Stopped'));
      setText('cv-speed-sub', m.run ? 'Belt running at this set point' : 'Set point (belt stopped)');
      setText('cv-motor-fb', A.deviceFresh() && t.motor !== undefined ? `Board feedback: ${t.motor}% PWM` : (A.deviceFresh() ? 'Board feedback: this firmware has no motor output yet' : 'Board feedback: waiting for the controller'));
      throughputChart('cv-chart');
      const lostEx = Math.round(3 * iv / 1000);
      setHtml('cv-explain', `<div class="stat-row"><span>Target</span><b>${c.targetCount} items in ${c.windowSec} s = 1 every ${(iv / 1000).toFixed(1)} s</b></div>
        <div class="stat-row"><span>Timer</span><b>Resets each time both IR beams see a part</b></div>
        <div class="stat-row"><span>Loss</span><b>Every ${(eff / 1000).toFixed(1)} s with nothing seen = 1 item lost</b></div>
        <div class="stat-row"><span>Example</span><b>A ${lostEx} s gap after item 4 → items 5, 6, 7 lost</b></div>
        <div class="stat-row"><span>Expected vs tracked</span><b>expected = counted + lost takt slots</b></div>
        <div class="stat-row"><span>Belt stopped</span><b>Timer and expected count pause</b></div>`);
      fillLedger('cv-led', s.ledger.filter((e) => e.section === 'conveyor'));
    },
  };

  /* ---------------- STACK TRAY ---------------- */
  PAGES.stack = {
    title: 'Stack tray', nav: 'Smart tray', icon: 'stack',
    build: () => `${hero('stack', 'Station 2 · RFID + ultrasonic', 'Smart tray stock count', 'The RFID tag on a tray tells ARGUS what is stacked and how thick one piece is. The ultrasonic sensor measures the stack height, so sheets and billets are counted without touching them.', 'var(--art-2)')}
      <div class="grid">
        ${kpi('st-mat', 'tagi', 'Material on tray', 'info')}
        ${kpi('st-count', 'stack', 'Tray count')}
        ${kpi('st-rec', 'ledger', 'Records say')}
        ${kpi('st-stat', 'check', 'Reconciliation')}
        <div class="card c-5"><div class="card-h"><h2>Live tray</h2><span class="right" id="st-tag"></span></div>
          <div class="tray-vis"><div class="tray-col" id="st-col"><div class="sensor"></div></div>
            <div class="stat-list" id="st-meas"></div></div>
          <div class="uid-card" id="st-uid"></div>
        </div>
        <div class="card c-7"><div class="card-h"><h2>Reconcile</h2><span class="sub">tray vs records</span></div>
          <div id="st-banner"></div>
          <div class="split" style="grid-template-columns:repeat(3,1fr)"><div class="mini"><span>Counted</span><b id="st-c">–</b></div><div class="mini"><span>Records</span><b id="st-r">–</b></div><div class="mini" id="st-d-box"><span>Difference</span><b id="st-d">–</b></div></div>
          <div class="stat-list" id="st-how"></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="st-accept" type="button">${icon('check')}Accept tray count</button><span class="muted small" style="align-self:center">Or long-press the button on the ARGUS board.</span></div>
        </div>
        <div class="card c-6"><div class="card-h"><h2>Registered tray tags</h2><span class="right"><a class="btn sm ghost admin-link" href="#/admin/tags">Manage</a></span></div>
          <div class="table-wrap h-sm"><table class="t"><thead><tr><th>Tag UID</th><th>SKU</th><th>Material</th><th class="num">Stock</th></tr></thead><tbody id="st-tags"></tbody></table></div></div>
        <div class="card c-6"><div class="card-h"><h2>Stackable stock</h2><span class="sub">standard thickness SKUs</span></div>
          <div class="table-wrap h-sm"><table class="t"><thead><tr><th>Material</th><th class="num">Piece</th><th class="num">Stock</th><th>Status</th></tr></thead><tbody id="st-items"></tbody></table></div></div>
        <div class="card c-12"><div class="card-h"><h2>Tray log</h2></div>${ledgerTable('st-led')}</div>
      </div>`,
    bind() { $('#st-accept').onclick = () => A.op('stocktake', { by: 'Dashboard' }); },
    update() {
      const s = S(); const it = s.items[s.tray.itemId]; const m = s.tray.meas && it && s.tray.meas.itemId === it.id ? s.tray.meas : null;
      setText('st-mat', it ? `${it.thicknessMm} mm` : '–'); setText('st-mat-f', it ? it.name : 'scan a tray tag');
      setText('st-count', m ? `${m.count}` : '–'); setText('st-count-f', m ? `± ${m.unc} pcs · ${m.height} mm stack` : 'waiting for a reading');
      setText('st-rec', it ? q(it.stock, it.unit) : '–'); setText('st-rec-f', it ? `reorder at ${q(it.min, it.unit)}` : ' ');
      const disc = it && it.discrepancy;
      setText('st-stat', !m ? '–' : disc ? 'Mismatch' : 'Matched');
      setText('st-stat-f', !m ? 'no measurement yet' : disc ? 'accept the count or investigate' : `within ± ${m.unc} pcs`);
      $('#st-stat').style.color = !m ? '' : disc ? 'var(--crit)' : 'var(--ok)';
      setHtml('st-tag', it ? statusTag(it) : s.tray.unknown ? tagHtml('warn', 'Unknown tag') : tagHtml('plain', 'Empty'));
      // stack drawing
      const col = $('#st-col');
      if (col) {
        const shown = m ? Math.min(m.count, 22) : 0;
        const rec = it ? Math.min(num(it.stock), 22) : 0;
        const key = `${shown}:${rec}:${it ? it.id : ''}`;
        if (col.dataset.k !== key) {
          col.dataset.k = key;
          let html = '<div class="sensor"></div>';
          for (let i = 0; i < Math.max(shown, rec); i++) html += `<div class="sheet ${i >= shown ? 'missing' : ''}" style="animation-delay:${i * 0.03}s;height:${it ? Math.max(4, Math.min(12, it.thicknessMm * 2.2)) : 7}px"></div>`;
          col.innerHTML = html;
        }
      }
      setHtml('st-meas', `<div class="stat-row"><span>Echo distance</span><b>${s.tray.last ? `${s.tray.last.mm} mm` : '–'}</b></div><div class="stat-row"><span>Empty tray</span><b>${s.tray.emptyMm} mm</b></div><div class="stat-row"><span>Stack height</span><b>${m ? `${m.height} mm` : '–'}</b></div><div class="stat-row"><span>Piece thickness</span><b>${it ? `${it.thicknessMm} mm` : '–'}</b></div><div class="stat-row"><span>Read</span><b>${s.tray.last ? ago(s.tray.last.ts) : '–'}</b></div>`);
      const tag = s.tags[s.tray.uid];
      setHtml('st-uid', s.tray.uid ? `<span class="chip">${icon('tagi')}</span><div><div class="mono" style="font-weight:700;font-size:16px">${esc(s.tray.uid)}</div><div class="muted small">${tag ? `${esc(tag.kind)} · ${esc(tag.label)}` : 'Not registered: assign it in Admin'}</div></div>` : `<span class="chip">${icon('tagi')}</span><div><b>No tag read yet</b><div class="muted small">Hold the card or keyfob on the reader</div></div>`);
      setText('st-c', m ? `${m.count} ± ${m.unc}` : '–');
      setText('st-r', it ? num(it.stock) : '–');
      const d = m && it ? m.count - num(it.stock) : null;
      setText('st-d', d === null ? '–' : `${d > 0 ? '+' : ''}${d}`);
      $('#st-d-box').className = `mini ${d === null ? '' : disc ? 'bad' : 'ok'}`;
      setHtml('st-banner', s.tray.unknown ? `<div class="banner warn">${icon('alert')} Tag ${esc(s.tray.unknown.uid)} is not linked to a material. An admin can link it.</div>` : disc ? `<div class="banner bad">${icon('alert')} ${d < 0 ? `${-d} piece${d < -1 ? 's are' : ' is'} missing from the tray without a record.` : `${d} more piece${d > 1 ? 's' : ''} on the tray than recorded.`}</div>` : '');
      setHtml('st-how', it ? `<div class="stat-row"><span>Count</span><b>(${s.tray.emptyMm} − ${s.tray.last ? s.tray.last.mm : '…'}) mm ÷ ${it.thicknessMm} mm</b></div><div class="stat-row"><span>Uncertainty</span><b>HC-SR04 ±3 mm → ± ${m ? m.unc : A.round(3 / it.thicknessMm, 1)} pcs</b></div>` : '');
      $('#st-accept').disabled = !(m && disc);
      setHtml('st-tags', Object.entries(s.tags).map(([uid, t]) => { const x = s.items[t.itemId]; return `<tr><td class="mono">${esc(uid)}</td><td class="mono small">${esc(x && x.sku ? x.sku : '–')}</td><td class="name">${esc(x ? x.name : '—')}</td><td class="num">${x ? esc(q(x.stock, x.unit)) : '–'}</td></tr>`; }).join(''));
      setHtml('st-items', Object.values(s.items).filter((x) => x.method === 'stack').sort((a, b) => a.name.localeCompare(b.name)).map((x) => `<tr><td class="name" style="white-space:normal">${esc(x.name)}<span class="sub2 mono">${esc(x.sku || '')}</span></td><td class="num">${x.thicknessMm} mm</td><td class="num">${esc(q(x.stock, x.unit))}</td><td>${statusTag(x)}</td></tr>`).join(''));
      fillLedger('st-led', s.ledger.filter((e) => e.section === 'stack'));
    },
  };

  /* ---------------- FILAMENT ---------------- */
  PAGES.filament = {
    title: 'Filament', nav: 'Filament spools', icon: 'filament',
    build: () => `${hero('filament', 'Station 3 · Hall roller', 'Filament spool usage', 'Filament drives a measuring wheel with two magnets. Each Hall pulse is 40 mm, which ARGUS turns into metres and grams, so you always know what is left on the spool.', 'var(--art-3)')}
      <div class="grid">
        ${kpi('fl-left', 'filament', 'Left on active spool')}
        ${kpi('fl-today', 'clock', 'Used today', 'info')}
        ${kpi('fl-len', 'ledger', 'Length measured', 'info')}
        ${kpi('fl-days', 'replenish', 'Days of filament', 'warn')}
        <div class="card c-5"><div class="card-h"><h2>Active spool</h2><span class="right" id="fl-tag"></span></div>
          <div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap"><div class="gauge"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="var(--bg-2)" stroke-width="14"/><circle id="fl-arc" cx="60" cy="60" r="50" fill="none" stroke="var(--art-3)" stroke-width="14" stroke-linecap="round" stroke-dasharray="314.2" stroke-dashoffset="314.2" transform="rotate(-90 60 60)" style="transition:stroke-dashoffset .6s"/></svg><div class="lbl"><div><b id="fl-pct">–</b><span>remaining</span></div></div></div>
          <div class="stat-list" style="flex:1;min-width:180px" id="fl-stats"></div></div>
        </div>
        <div class="card c-7"><div class="card-h"><h2>Spools</h2><span class="sub">choose the spool on the roller</span></div>
          <div class="table-wrap h-sm"><table class="t"><thead><tr><th>Spool</th><th class="num">Left</th><th></th><th>Status</th><th></th></tr></thead><tbody id="fl-spools"></tbody></table></div></div>
        <div class="card c-12"><div class="card-h"><h2>Consumption log</h2></div>${ledgerTable('fl-led')}</div>
      </div>`,
    bind() {
      $('#fl-spools').onclick = (e) => { const b = e.target.closest('[data-spool]'); if (b) A.op('filament', { itemId: b.dataset.spool }); };
    },
    update() {
      const s = S(); const f = s.items[s.filament.itemId];
      if (!f) return;
      const pct = Math.max(0, Math.min(100, (num(f.stock) / num(f.spoolG, 1000)) * 100));
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const usedToday = s.ledger.filter((e) => e.type === 'CONSUME' && e.ts >= start.getTime() && e.itemId === f.id).reduce((t, e) => t - num(e.qty), 0);
      const fc = A.forecast(f);
      setText('fl-left', q(f.stock, 'g')); setText('fl-left-f', f.name);
      setText('fl-today', q(usedToday, 'g')); setText('fl-today-f', `≈ ${(usedToday / num(f.gPerM, 2.98)).toFixed(1)} m of filament`);
      setText('fl-len', `${(num(f.usedMm) / 1000).toFixed(2)} m`); setText('fl-len-f', `${Math.round(num(f.usedMm) / num(f.mmPerPulse, 40))} Hall pulses`);
      setText('fl-days', Number.isFinite(fc.days) ? `${fc.days.toFixed(1)} d` : '–'); setText('fl-days-f', `at ${q(f.dailyUse, 'g')} per day`);
      setHtml('fl-tag', statusTag(f));
      const arc = $('#fl-arc');
      if (arc) { arc.style.strokeDashoffset = String(314.2 * (1 - pct / 100)); arc.style.stroke = pct < 15 ? 'var(--crit)' : 'var(--art-3)'; }
      setText('fl-pct', `${Math.round(pct)}%`);
      setHtml('fl-stats', `<div class="stat-row"><span>Remaining</span><b>${esc(q(f.stock, 'g'))} of ${esc(q(f.spoolG, 'g'))}</b></div><div class="stat-row"><span>Linear density</span><b>${f.gPerM} g/m</b></div><div class="stat-row"><span>Wheel</span><b>${f.mmPerPulse} mm per pulse</b></div><div class="stat-row"><span>Low alert at</span><b>${esc(q(f.min, 'g'))}</b></div><div class="stat-row"><span>Last update</span><b>${ago(f.updated)}</b></div>${(() => { const env = A.climate(); return `<div class="stat-row"><span>Storage climate</span><b${env && env.warn ? ' style="color:var(--warn)"' : ''}>${env ? `${env.t.toFixed(1)} °C · ${Math.round(env.h)}% RH` : '–'}</b></div>${env && env.h > 60 ? '<div class="muted small" style="margin-top:6px">Humid air: keep open spools in a dry box (PLA/TPU absorb moisture).</div>' : ''}`; })()}`);
      setHtml('fl-spools', Object.values(s.items).filter((x) => x.method === 'roller').map((x) => {
        const p = Math.max(0, Math.min(100, (num(x.stock) / num(x.spoolG, 1000)) * 100));
        const st = A.itemStatus(x);
        const active = x.id === s.filament.itemId;
        return `<tr><td class="name">${esc(x.name)}<span class="sub2">${esc(x.location)}</span></td><td class="num">${esc(q(x.stock, 'g'))}</td><td style="width:120px"><div class="meter ${st.cls === 'bad' ? 'bad' : st.cls === 'warn' ? 'warn' : ''}"><i style="width:${p}%"></i></div></td><td>${statusTag(x)}</td><td class="num">${active ? tagHtml('acc', 'On roller') : `<button class="btn xs sec" data-spool="${esc(x.id)}" type="button">Use</button>`}</td></tr>`;
      }).join(''));
      fillLedger('fl-led', s.ledger.filter((e) => e.section === 'filament'));
    },
  };

  /* ---------------- MATERIALS ---------------- */
  const matFilter = { ind: 'All', text: '', method: 'all' };
  PAGES.materials = {
    title: 'Materials', nav: 'Materials', icon: 'materials',
    build: () => `${hero('materials', 'Catalog', 'Every material, every industry', 'Raw material, work in progress, consumables, remnants and finished goods for PCB, CNC, laser cutting, 3D printing and spinning, each with its own way of being measured.', 'var(--art-1)')}
      <div class="grid">
        ${kpi('mt-skus', 'materials', 'SKUs')}
        ${kpi('mt-val', 'rupee', 'Stock value')}
        ${kpi('mt-auto', 'devices', 'Sensor tracked', 'info')}
        ${kpi('mt-low', 'alert', 'Below reorder point', 'warn')}
        <div class="card c-12">
          <div class="toolbar"><input type="search" id="mt-q" placeholder="Search material, SKU or location" aria-label="Search">
            <div class="chips" id="mt-chips">${['All', ...window.INDUSTRIES].map((i) => `<button type="button" data-ind="${esc(i)}" class="${i === matFilter.ind ? 'on' : ''}">${esc(i)}</button>`).join('')}</div>
            <select id="mt-method" aria-label="Measurement method"><option value="all">All methods</option><option value="conveyor">Conveyor count</option><option value="stack">Ultrasonic + RFID</option><option value="roller">Roller (Hall)</option><option value="manual">Manual / ERP</option></select>
          </div>
          <div class="table-wrap h-lg"><table class="t"><thead><tr><th>Material</th><th>Industry</th><th>Category</th><th>Measured by</th><th class="num">Stock</th><th class="num">Reorder at</th><th>Status</th><th>Location</th><th class="num">Value</th></tr></thead><tbody id="mt-body"></tbody></table><div class="empty" id="mt-empty">No materials match.</div></div>
        </div>
      </div>`,
    bind() {
      $('#mt-q').value = matFilter.text; $('#mt-method').value = matFilter.method;
      $('#mt-q').oninput = (e) => { matFilter.text = e.target.value; this.update(); };
      $('#mt-method').onchange = (e) => { matFilter.method = e.target.value; this.update(); };
      $('#mt-chips').onclick = (e) => { const b = e.target.closest('[data-ind]'); if (!b) return; matFilter.ind = b.dataset.ind; $$('#mt-chips button').forEach((x) => x.classList.toggle('on', x === b)); this.update(); };
    },
    update() {
      const all = Object.values(S().items);
      setText('mt-skus', all.length); setText('mt-skus-f', `${new Set(all.map((i) => i.category)).size} categories`);
      setText('mt-val', inrShort(all.filter((i) => !i.scrap).reduce((t, i) => t + num(i.stock) * num(i.unitCost), 0))); setText('mt-val-f', 'at standard cost');
      const auto = all.filter((i) => i.method !== 'manual').length;
      setText('mt-auto', auto); setText('mt-auto-f', `${Math.round((auto / all.length) * 100)}% measured by ARGUS sensors`);
      const low = all.filter((i) => ['low', 'crit', 'out'].includes(A.itemStatus(i).key)).length;
      setText('mt-low', low); setText('mt-low-f', low ? 'see Replenishment' : 'all healthy');
      const t = matFilter.text.trim().toLowerCase();
      const list = all.filter((i) => (matFilter.ind === 'All' || i.industry === matFilter.ind) && (matFilter.method === 'all' || i.method === matFilter.method) && (!t || `${i.name} ${i.id} ${i.location} ${i.category}`.toLowerCase().includes(t)))
        .sort((a, b) => a.industry.localeCompare(b.industry) || a.name.localeCompare(b.name));
      setHtml('mt-body', list.map((i) => `<tr><td class="name">${esc(i.name)}<span class="sub2 mono">${esc(i.sku || i.id)}</span></td><td>${esc(i.industry)}</td><td>${esc(i.category)}</td><td>${tagHtml(i.method === 'manual' ? 'plain' : 'info', methodLabel[i.method])}</td><td class="num"><b>${esc(q(i.stock, i.unit))}</b></td><td class="num muted">${i.min ? esc(q(i.min, i.unit)) : '–'}</td><td>${statusTag(i)}</td><td class="muted">${esc(i.location)}</td><td class="num">${i.scrap ? '<span class="muted">scrap</span>' : inr(num(i.stock) * num(i.unitCost))}</td></tr>`).join(''));
      $('#mt-empty').style.display = list.length ? 'none' : '';
    },
  };

  /* ---------------- LEDGER ---------------- */
  const ledFilter = { text: '', type: 'all', section: 'all' };
  PAGES.ledger = {
    title: 'Ledger', nav: 'Traceability ledger', icon: 'ledger',
    build: () => `${hero('ledger', 'Traceability', 'Every movement, on the record', 'Each count, consumption, stocktake, loss and manual change is written to the ledger with its time and source, so any balance can be traced back to the events that made it.', 'var(--art-2)')}
      <div class="grid">
        ${kpi('lg-total', 'ledger', 'Events kept')}
        ${kpi('lg-in', 'plus', 'Inbound today', 'info')}
        ${kpi('lg-cons', 'filament', 'Consumed today', 'warn')}
        ${kpi('lg-exc', 'alert', 'Exceptions today', 'bad')}
        <div class="card c-12">
          <div class="toolbar"><input type="search" id="lg-q" placeholder="Search material, UID or detail" aria-label="Search ledger">
            <select id="lg-type" aria-label="Event type"><option value="all">All events</option>${['IN', 'OUT', 'CONSUME', 'STOCKTAKE', 'MISMATCH', 'LOST', 'ADJUST', 'SCAN', 'RUN', 'MOTOR', 'TAG', 'UNKNOWN', 'ORDER', 'RECEIVE'].map((t) => `<option>${t}</option>`).join('')}</select>
            <select id="lg-sec" aria-label="Station"><option value="all">All stations</option><option value="conveyor">Conveyor</option><option value="stack">Smart tray</option><option value="filament">Filament</option><option value="admin">Admin</option></select>
            <span style="margin-left:auto"></span><button class="btn sec" id="lg-csv" type="button">${icon('download')}Export CSV</button></div>
          ${ledgerTable('lg-body', 'h-lg')}
        </div>
      </div>`,
    bind() {
      $('#lg-q').value = ledFilter.text; $('#lg-type').value = ledFilter.type; $('#lg-sec').value = ledFilter.section;
      $('#lg-q').oninput = (e) => { ledFilter.text = e.target.value; this.update(); };
      $('#lg-type').onchange = (e) => { ledFilter.type = e.target.value; this.update(); };
      $('#lg-sec').onchange = (e) => { ledFilter.section = e.target.value; this.update(); };
      $('#lg-csv').onclick = exportCsv;
    },
    update() {
      const L = S().ledger;
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const td = L.filter((e) => e.ts >= start.getTime());
      setText('lg-total', L.length); setText('lg-total-f', L.length ? `since ${dateTime(L[L.length - 1].ts)}` : ' ');
      setText('lg-in', td.filter((e) => e.type === 'IN').reduce((t, e) => t + (e.count || 1), 0)); setText('lg-in-f', 'inbound events');
      setText('lg-cons', q(td.filter((e) => e.type === 'CONSUME').reduce((t, e) => t - num(e.qty), 0), 'g')); setText('lg-cons-f', 'filament');
      setText('lg-exc', td.filter((e) => ['LOST', 'MISMATCH', 'UNKNOWN'].includes(e.type)).length); setText('lg-exc-f', 'losses, mismatches, unknown tags');
      const t = ledFilter.text.trim().toLowerCase();
      fillLedger('lg-body', L.filter((e) => (ledFilter.type === 'all' || e.type === ledFilter.type) && (ledFilter.section === 'all' || e.section === ledFilter.section) && (!t || `${e.name} ${e.note} ${e.type} ${e.itemId}`.toLowerCase().includes(t))));
    },
  };
  function exportCsv() {
    const head = ['time', 'event', 'station', 'item_id', 'material', 'change', 'balance', 'unit', 'count', 'detail'];
    const c = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [...S().ledger].reverse().map((e) => [new Date(e.ts).toISOString(), e.type, e.section, e.itemId, e.name, e.qty, e.after, e.unit, e.count || 1, e.note].map(c).join(','));
    const blob = new Blob([[head.join(','), ...rows].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `argus-ledger-${A.today()}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---------------- REPLENISHMENT ---------------- */
  PAGES.replenish = {
    title: 'Replenishment', nav: 'Replenishment', icon: 'replenish',
    build: () => `${hero('replenish', 'Forecast', 'Reorder before you run out', 'ARGUS compares live stock with each item’s daily use and supplier lead time. It warns when stock drops below the reorder point, and anyone on the floor can raise a purchase order in one tap.', 'var(--art-3)')}
      <div class="grid">
        ${kpi('rp-low', 'alert', 'Below reorder point', 'warn')}
        ${kpi('rp-crit', 'lost', 'Critical or out', 'bad')}
        ${kpi('rp-open', 'replenish', 'Open purchase orders', 'info')}
        ${kpi('rp-next', 'clock', 'Next stock-out')}
        <div class="card c-12"><div class="card-h"><h2>Reorder plan</h2><span class="sub">sorted by urgency</span>
          <span class="right" style="display:flex;gap:8px;align-items:center"><label class="muted small" for="rp-name">Ordering as</label><input id="rp-name" style="width:160px;height:32px" maxlength="40" placeholder="Your name"></span></div>
          <div class="table-wrap h-lg"><table class="t"><thead><tr><th>Material</th><th class="num">Stock</th><th style="min-width:120px">Level</th><th class="num">Cover</th><th>Order by</th><th>Status</th><th style="min-width:210px">Order</th></tr></thead><tbody id="rp-body"></tbody></table></div></div>
        <div class="card c-12"><div class="card-h"><h2>Purchase orders</h2><span class="sub" id="rp-po-sub"></span></div>
          <div class="table-wrap h-md"><table class="t"><thead><tr><th>PO</th><th>Material</th><th class="num">Qty</th><th class="num">Value</th><th>Ordered by</th><th>Placed</th><th>Expected</th><th>Status</th><th></th></tr></thead><tbody id="rp-po"></tbody></table></div></div>
        <div class="card c-6"><div class="card-h"><h2>Alerts</h2></div><div class="alert-list scroll" id="rp-alerts"></div></div>
        <div class="card c-6"><div class="card-h"><h2>Notifications</h2></div>
          <label class="switch"><input type="checkbox" id="rp-sound"> Alert sound on this device</label>
          <button class="btn sec" id="rp-notif" type="button">${icon('bell')}Enable desktop notifications</button>
          <p class="muted small" style="margin:0">Every open screen gets a pop-up when any stock falls below its reorder point, including changes made from the admin page on another device.</p>
        </div>
      </div>`,
    sig: '',
    bind() {
      this.sig = '';
      const snd = $('#rp-sound'); snd.checked = localStorage.getItem('argus.sound') !== '0';
      snd.onchange = () => localStorage.setItem('argus.sound', snd.checked ? '1' : '0');
      const nm = $('#rp-name'); nm.value = localStorage.getItem('argus.name') || (A.isAdmin() ? 'Admin' : '');
      nm.onchange = () => localStorage.setItem('argus.name', nm.value.trim());
      $('#rp-notif').onclick = async () => {
        if (!('Notification' in window)) { toast('info', 'Not supported', 'This browser cannot show desktop notifications.'); return; }
        const p = await Notification.requestPermission();
        toast(p === 'granted' ? 'ok' : 'warn', p === 'granted' ? 'Notifications on' : 'Notifications blocked', p === 'granted' ? 'You will be notified about low stock.' : 'Allow notifications in the browser settings.');
        this.update();
      };
      $('#rp-body').onclick = (e) => {
        const b = e.target.closest('[data-order]'); if (!b) return;
        const tr = b.closest('tr'); const it = S().items[b.dataset.order]; if (!it) return;
        const qty = num(tr.querySelector('.rp-qty').value);
        if (!(qty > 0)) { toast('warn', 'Enter a quantity', 'The order quantity must be more than 0.'); return; }
        const by = ($('#rp-name').value.trim() || (A.isAdmin() ? 'Admin' : 'Floor staff')) + (A.isAdmin() ? ' (admin)' : '');
        A.op('order', { itemId: it.id, qty, by });
        toast('ok', 'Purchase order raised', `${q(qty, it.unit)} of ${it.name}. Admin receives it when it arrives.`);
        this.sig = '';
      };
      $('#rp-po').onclick = (e) => {
        const b = e.target.closest('[data-po]'); if (!b) return;
        if (!A.isAdmin()) { toast('warn', 'Admin only', 'Sign in on the Admin page to receive or cancel orders.'); return; }
        A.op(b.dataset.act === 'recv' ? 'receiveOrder' : 'cancelOrder', { id: b.dataset.po });
        if (b.dataset.act === 'recv') toast('ok', 'Goods received', 'Stock updated on every screen.');
      };
    },
    update() {
      const s = S();
      const items = Object.values(s.items).filter((i) => !i.scrap && num(i.min) > 0);
      const rows = items.map((i) => ({ i, f: A.forecast(i), st: A.itemStatus(i), po: A.openOrders(i.id) }));
      const rank = { out: 0, crit: 1, low: 2, disc: 3, ok: 4 };
      rows.sort((a, b) => (rank[a.st.key] ?? 5) - (rank[b.st.key] ?? 5) || a.f.days - b.f.days);
      const low = rows.filter((r) => ['low', 'crit', 'out'].includes(r.st.key));
      setText('rp-low', low.length); setText('rp-low-f', `of ${rows.length} replenishable SKUs`);
      setText('rp-crit', rows.filter((r) => ['crit', 'out'].includes(r.st.key)).length); setText('rp-crit-f', 'at or below half the reorder point');
      const open = A.openOrders();
      setText('rp-open', open.length); setText('rp-open-f', open.length ? `${inrShort(open.reduce((t, o) => t + num(o.cost), 0))} on order` : 'nothing on order');
      const soon = rows.filter((r) => Number.isFinite(r.f.days)).sort((a, b) => a.f.days - b.f.days)[0];
      setText('rp-next', soon ? `${soon.f.days.toFixed(1)} d` : '–'); setText('rp-next-f', soon ? soon.i.name : ' ');
      // Rebuild the plan only when something in it changed and nobody is typing a quantity.
      const body = $('#rp-body');
      const sig = rows.map((r) => `${r.i.id}:${r.i.stock}:${r.i.min}:${r.st.key}:${r.po.length}:${r.f.suggest}`).join('|');
      if (sig !== this.sig && !(document.activeElement && body.contains(document.activeElement))) {
        this.sig = sig;
        body.innerHTML = rows.map(({ i, f, st, po }) => {
          const pct = Math.min(100, (num(i.stock) / Math.max(1, num(i.max))) * 100);
          const mk = Math.min(100, (num(i.min) / Math.max(1, num(i.max))) * 100);
          const isLow = ['low', 'crit', 'out'].includes(st.key);
          const ob = f.orderBy ? (f.orderBy <= Date.now() ? (isLow ? '<span class="neg">Order now</span>' : '<span style="color:var(--warn);font-weight:650">Order soon</span>') : new Date(f.orderBy).toLocaleDateString([], { day: 'numeric', month: 'short' })) : '–';
          const defQty = f.suggest || Math.max(num(i.max) - num(i.stock), num(i.min)) || 1;
          const poTxt = po.length ? `<span class="tag info">${esc(po.map(A.poName).join(', '))} on order</span>` : '';
          return `<tr><td class="name">${esc(i.name)}<span class="sub2"><span class="mono">${esc(i.sku || i.id)}</span> · lead ${i.leadDays} d</span></td><td class="num"><b>${esc(q(i.stock, i.unit))}</b></td>
            <td style="min-width:120px"><div class="meter ${st.cls === 'bad' ? 'bad' : st.cls === 'warn' ? 'warn' : ''}" title="Reorder point ${esc(q(i.min, i.unit))}, max ${esc(q(i.max, i.unit))}"><i style="width:${pct}%"></i><span class="mark" style="left:${mk}%"></span></div></td>
            <td class="num">${Number.isFinite(f.days) ? `${f.days.toFixed(1)} d` : '–'}</td><td>${ob}</td><td>${tagHtml(st.cls === 'muted' ? 'plain' : st.cls, st.label)}</td>
            <td><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><input class="rp-qty" type="number" min="0" step="any" value="${esc(String(A.round(defQty, 2)))}" style="width:76px;height:30px;text-align:right" aria-label="Order quantity"><span class="muted small">${esc(i.unit)}</span><button class="btn sm ${isLow && !po.length ? '' : 'sec'}" data-order="${esc(i.id)}" type="button">${po.length ? 'Order more' : 'Order'}</button>${poTxt}</div></td></tr>`;
        }).join('');
      }
      const pos = s.orders || [];
      setText('rp-po-sub', A.isAdmin() ? 'admin: receive goods to add them to stock' : 'admin receives goods when they arrive');
      setHtml('rp-po', pos.length ? pos.slice(0, 30).map((o) => {
        const stTag = o.status === 'open' ? (o.eta < Date.now() ? tagHtml('warn', 'Overdue') : tagHtml('info', 'On order')) : o.status === 'received' ? tagHtml('ok', 'Received') : tagHtml('plain', 'Cancelled');
        const act = o.status === 'open' && A.isAdmin() ? `<button class="btn sm" data-po="${esc(o.id)}" data-act="recv" type="button">${icon('check')}Receive</button> <button class="btn sm ghost" data-po="${esc(o.id)}" data-act="cancel" type="button">Cancel</button>` : '';
        return `<tr><td class="mono">${esc(A.poName(o))}</td><td class="name">${esc(o.name)}<span class="sub2 mono">${esc(o.sku || o.itemId)}</span></td><td class="num"><b>${esc(q(o.qty, o.unit))}</b></td><td class="num">${esc(inrShort(num(o.cost)))}</td><td>${esc(o.by)}</td><td>${esc(ago(o.ts))}</td><td>${esc(new Date(o.eta).toLocaleDateString([], { day: 'numeric', month: 'short' }))}</td><td>${stTag}</td><td style="white-space:nowrap">${act}</td></tr>`;
      }).join('') : '<tr><td colspan="9" class="muted" style="text-align:center;padding:18px">No purchase orders yet. Use the Order button above.</td></tr>');
      setHtml('rp-alerts', alertList(A.alerts().filter((a) => a.section === 'replenish').slice(0, 6)));
      const nb = $('#rp-notif');
      if (nb && 'Notification' in window && Notification.permission === 'granted') { nb.disabled = true; nb.innerHTML = `${icon('check')}Desktop notifications on`; }
    },
  };

  /* ---------------- DEVICES ---------------- */
  PAGES.devices = {
    title: 'Devices', nav: 'Devices', icon: 'devices',
    build: () => `${hero('devices', 'Hardware', 'ARGUS controller and sensors', 'One ESP32-C3 controller on the ARGUS board reads the IR gate, RFID reader, ultrasonic sensor and Hall wheel, and streams everything here over Wi-Fi and MQTT.', 'var(--art-1)')}
      <div class="grid">
        ${kpi('dv-state', 'devices', 'Controller')}
        ${kpi('dv-rssi', 'devices', 'Wi-Fi signal', 'info')}
        ${kpi('dv-up', 'clock', 'Uptime', 'info')}
        ${kpi('dv-sync', 'check', 'This screen')}
        <div class="card c-8"><div class="card-h"><h2>Live sensors</h2><span class="sub" id="dv-age"></span><span class="right"><a class="btn sm sec" href="sensors.html">Open diagnostics</a></span></div><div class="sensor-grid" id="dv-sensors"></div></div>
        <div class="card c-4"><div class="card-h"><h2>Connection</h2></div>
          <label class="field">Broker (WebSocket)<input id="dv-broker" class="mono"></label>
          <label class="field">Topic prefix (same as the ESP)<input id="dv-prefix" class="mono"></label>
          <div style="display:flex;gap:8px"><button class="btn" id="dv-save" type="button">Save and reconnect</button><button class="btn sec" id="dv-beep" type="button">Beep board</button></div>
          <div class="stat-list" id="dv-conn"></div></div>
        <div class="card c-6"><div class="card-h"><h2>Diagnostics</h2><span class="sub">automatic fault detection</span><span class="right" id="dv-diag-n"></span></div><div class="alert-list scroll" id="dv-diag"></div></div>
        <div class="card c-6"><div class="card-h"><h2>Sensor trends</h2><span class="sub">last 4 minutes</span></div><div id="dv-trends"></div></div>
        <div class="card c-6"><div class="card-h"><h2>Calibration</h2><span class="sub">sent to the board over MQTT</span><span class="right">${A.isAdmin() ? '' : '<span class="tag plain">admin</span>'}</span></div>
          <div class="field-row"><label class="field">IR filter (ms)<input id="cal-ir" type="number" min="3" max="100" value="15"></label><label class="field">Both-beam window (ms)<input id="cal-pass" type="number" min="200" max="10000" value="2000"></label><label class="field">Ultrasonic offset (mm)<input id="cal-off" type="number" step="0.5" min="-50" max="50" value="0"></label></div>
          <label class="switch"><input type="checkbox" id="cal-tc" checked> Temperature-compensate the ultrasonic (uses the DHT11)</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="cal-send" type="button">Send to board</button><a class="btn sec" href="#/admin/tags">Tare the tray</a></div>
          <p class="muted small" style="margin:0" id="cal-note">Needs firmware v1.4.1 or newer. Values are kept on the board until it restarts.</p></div>
        <div class="card c-6"><div class="card-h"><h2>Link quality</h2></div><div class="stat-list" id="dv-link"></div></div>
        <div class="card c-6"><div class="card-h"><h2>MQTT topics</h2></div><div class="stat-list" id="dv-topics"></div></div>
        <div class="card c-6"><div class="card-h"><h2>Message log</h2></div><pre class="raw" id="dv-raw"></pre></div>
      </div>`,
    bind() {
      $('#dv-broker').value = A.settings.broker; $('#dv-prefix').value = A.settings.prefix;
      $('#dv-save').onclick = () => { A.saveSettings({ broker: $('#dv-broker').value.trim(), prefix: $('#dv-prefix').value.trim().replace(/\/+$/, '') }); toast('ok', 'Saved', 'Reconnecting with the new settings.'); setTimeout(() => location.reload(), 600); };
      $('#dv-beep').onclick = () => A.sendCmd({ cmd: 'beep', ms: 200 });
      $('#cal-send').onclick = () => {
        if (!A.isAdmin()) { toast('warn', 'Admin only', 'Sign in on the Admin page to calibrate the board.'); return; }
        const ir = Math.round(num($('#cal-ir').value)); const pass = Math.round(num($('#cal-pass').value)); const off = num($('#cal-off').value);
        if (!(ir >= 3 && ir <= 100) || !(pass >= 200 && pass <= 10000) || !(off >= -50 && off <= 50)) { toast('warn', 'Out of range', 'IR filter 3-100 ms, window 200-10000 ms, offset -50 to 50 mm.'); return; }
        A.sendCmd({ cmd: 'cfg', ir_ms: ir, pass_ms: pass, us_off: off, us_tc: $('#cal-tc').checked });
        toast('ok', 'Calibration sent', 'The board confirms it in its next telemetry.');
      };
      const t0 = A.dev.tele || {};
      if (t0.debounce_ms) $('#cal-ir').value = t0.debounce_ms;
      if (t0.pass_ms) $('#cal-pass').value = t0.pass_ms;
      if (t0.us_off !== undefined) $('#cal-off').value = t0.us_off;
    },
    update() {
      const t = A.dev.tele || {}; const fresh = A.deviceFresh(); const info = A.dev.info || {};
      setText('dv-state', fresh ? 'Online' : A.dev.everSeen ? 'Offline' : 'Waiting'); $('#dv-state').style.color = fresh ? 'var(--ok)' : A.dev.everSeen ? 'var(--crit)' : '';
      setText('dv-state-f', fresh ? `${info.fw || 'firmware'} · ${info.ip || ''}` : A.dev.everSeen ? `last seen ${ago(A.dev.teleTs)}` : 'power the board and join Wi-Fi');
      setText('dv-rssi', fresh && t.rssi !== undefined ? `${t.rssi} dBm` : '–'); setText('dv-rssi-f', fresh && t.rssi !== undefined ? (t.rssi > -60 ? 'excellent' : t.rssi > -70 ? 'good' : 'weak') : ' ');
      setText('dv-up', fresh && t.uptime !== undefined ? `${Math.floor(t.uptime / 3600)}h ${Math.floor((t.uptime % 3600) / 60)}m` : '–'); setText('dv-up-f', info.boot ? `boot ${info.boot}` : ' ');
      setText('dv-sync', A.hub.isHub ? 'Hub' : 'Synced'); setText('dv-sync-f', A.hub.isHub ? 'this browser processes board events' : 'mirrors the hub browser');
      setText('dv-age', fresh ? `updated ${ago(A.dev.teleTs)}` : '');
      const tile = (label, val, cls = '') => `<div class="sensor-tile ${cls}"><span>${esc(label)}</span><b>${esc(val)}</b></div>`;
      const has = (k) => fresh && t[k] !== undefined && t[k] !== null;
      setHtml('dv-sensors', [
        tile('IR-A entry', has('ir_a') ? (t.ir_a ? 'Blocked' : 'Clear') : '–', has('ir_a') ? (t.ir_a ? 'on' : 'good') : ''),
        tile('IR-B exit', has('ir_b') ? (t.ir_b ? 'Blocked' : 'Clear') : '–', has('ir_b') ? (t.ir_b ? 'on' : 'good') : ''),
        tile('RFID reader', has('rfid') ? (t.rfid ? 'OK' : 'Not found') : '–', has('rfid') ? (t.rfid ? 'good' : 'badv') : ''),
        tile('Last tag', A.dev.lastUid || (has('uid') && t.uid !== '--' ? t.uid : '–')),
        tile('Ultrasonic', has('dist_mm') ? (t.dist_mm < 0 ? 'No echo' : `${t.dist_mm} mm`) : '–'),
        tile('Hall pulses', has('hall') ? String(t.hall) : '–'),
        tile('Belt motor', has('motor') ? `${t.motor}%` : '–'),
        tile('Temperature', has('temp_c') ? `${(+t.temp_c).toFixed(1)} °C` : (fresh && t.dht === false ? 'No DHT11' : '–'), has('temp_c') ? (t.temp_c > 35 ? 'badv' : 'good') : ''),
        tile('Humidity', has('hum') ? `${Math.round(t.hum)}% RH` : '–', has('hum') ? (t.hum > 60 ? 'badv' : 'good') : ''),
        tile('OLED', has('oled') ? (t.oled ? 'OK' : 'Not found') : '–', has('oled') ? (t.oled ? 'good' : 'badv') : ''),
      ].join(''));
      setHtml('dv-conn', `<div class="stat-row"><span>Broker</span><b>${A.broker.state === 'ok' ? 'Connected' : esc(A.broker.state)}</b></div><div class="stat-row"><span>Browser id</span><b class="mono small">${esc(A.clientId.slice(-8))}</b></div><div class="stat-row"><span>Hub</span><b class="mono small">${A.hub.holder ? esc(A.hub.holder.id.slice(-8)) : '–'}</b></div>`);
      const P0 = A.settings.prefix;
      setHtml('dv-topics', [['status', 'board → all, retained, last will'], ['telemetry', 'board → all, live sensors'], ['event', 'board → hub: item, tag, stack, roller, button'], ['cmd', 'web → board: motor, beep, time'], ['state', 'hub → all, retained inventory snapshot'], ['op', 'any screen → hub: changes']].map(([k, v]) => `<div class="stat-row"><span class="mono small">${esc(P0)}/${k}</span><b style="font-weight:500;color:var(--ink-2)">${esc(v)}</b></div>`).join(''));
      const dg = A.diagnose();
      setHtml('dv-diag-n', dg.some((x) => x.sev === 'bad') ? tagHtml('bad', `${dg.length} fault${dg.length > 1 ? 's' : ''}`) : dg.length ? tagHtml('warn', `${dg.length} warning${dg.length > 1 ? 's' : ''}`) : tagHtml('ok', 'All healthy'));
      setHtml('dv-diag', dg.length ? dg.map((x) => `<div class="alert ${x.sev}"><span class="ai">${icon(x.sev === 'info' ? 'devices' : 'alert')}</span><div><b>${esc(x.title)}</b><span>${esc(x.text)}</span></div><span class="tag plain">${esc(x.part)}</span></div>`).join('') : `<div class="alert"><span class="ai" style="background:var(--ok-soft);color:var(--ok)">${icon('check')}</span><div><b>All sensors healthy</b><span>IR gate, RFID, ultrasonic, Hall, DHT11, Wi-Fi and firmware checks passed.</span></div><span></span></div>`);
      const sp = (k, label, unit, color) => {
        const ser = A.series[k] || [];
        if (ser.length < 2) return `<div class="trend-row"><span>${esc(label)}</span><span class="muted small">waiting for data</span><b>–</b></div>`;
        const vs = ser.map((x) => x[1]); const lo = Math.min(...vs); const hi = Math.max(...vs); const span = Math.max(1e-6, hi - lo);
        const t0 = ser[0][0]; const t1 = ser[ser.length - 1][0];
        const pts = ser.map(([t, v]) => `${((t - t0) / Math.max(1, t1 - t0)) * 300},${34 - ((v - lo) / span) * 30}`).join(' ');
        return `<div class="trend-row"><span>${esc(label)}<span class="sub2">${esc(`${A.round(lo, 1)} – ${A.round(hi, 1)} ${unit}`)}</span></span><svg viewBox="0 0 300 38" preserveAspectRatio="none" class="trend-svg"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg><b>${esc(`${A.round(vs[vs.length - 1], 1)} ${unit}`)}</b></div>`;
      };
      setHtml('dv-trends', [sp('dist_mm', 'Tray echo distance', 'mm', 'var(--accent)'), sp('temp_c', 'Temperature', '°C', 'var(--art-3)'), sp('hum', 'Humidity', '% RH', 'var(--art-2)'), sp('rssi', 'Wi-Fi signal', 'dBm', 'var(--ink-2)'), sp('loop_ms', 'Slowest firmware loop', 'ms', 'var(--warn)')].join(''));
      const gaps = A.teleGaps; const avg = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0; const mx = gaps.length ? Math.max(...gaps) : 0;
      setHtml('dv-link', `<div class="stat-row"><span>Telemetry interval</span><b>${gaps.length ? `${(avg / 1000).toFixed(2)} s avg, ${(mx / 1000).toFixed(1)} s worst` : '–'}</b></div>
        <div class="stat-row"><span>Board counts items</span><b>${A.dev.boardItems === false ? 'No (old firmware, web counts edges)' : A.dev.boardItems ? 'Yes' : '–'}</b></div>
        <div class="stat-row"><span>Events buffered on the board</span><b>${t.buffered !== undefined ? t.buffered : '–'}</b></div>
        <div class="stat-row"><span>Changes waiting to sync (this screen)</span><b>${A.pendingOps()}</b></div>
        <div class="stat-row"><span>Cloud database</span><b>${A.cloud.state === 'ok' ? `Connected · last save ${A.cloud.last ? ago(A.cloud.last) : 'pending'}${A.cloud.restored ? ' · restored on load' : ''}` : A.cloud.state === 'nodb' ? 'API up, no DATABASE_URL' : 'Not set up (optional)'}</b></div>
        <div class="stat-row"><span>Duplicate protection</span><b>seq + boot id on every board event</b></div>`);
      const raw = $('#dv-raw');
      if (raw) raw.textContent = A.rawLog.slice(0, 40).map((r) => `${time(r.ts)} ${r.dir === 'out' ? '→' : '←'} ${r.t}\n   ${r.text}`).join('\n');
    },
  };

  /* ---------------- ADMIN ---------------- */
  let adminTab = 'stock';
  let adminQuery = '';
  PAGES.admin = {
    title: 'Admin', nav: 'Admin', icon: 'admin',
    build() {
      if (!A.isAdmin()) {
        return `${hero('admin', 'Restricted', 'Admin console', 'Stock corrections, tag assignment, line targets and the demo simulator. Sign in with the admin password.', 'var(--art-2)')}
          <div class="lock"><form class="card" id="ad-login"><div class="card-h"><h2>Sign in</h2></div><label class="field">Admin password<input type="password" id="ad-pw" autocomplete="current-password" required autofocus></label><div class="err" id="ad-err"></div><button class="btn" type="submit">Unlock admin</button></form></div>`;
      }
      const tabs = [['stock', 'Stock control'], ['tags', 'Tags and tray'], ['line', 'Conveyor'], ['fil', 'Filament'], ['sim', 'Simulator'], ['sys', 'System']];
      return `${hero('admin', 'Admin console', 'Control every stock value', 'Changes here reach every open screen in about a second. Push any item below its reorder point and all viewers get a low-stock alert.', 'var(--art-2)')}
        <div class="admin-tabs" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><div class="seg" id="ad-tabs">${tabs.map(([k, l]) => `<button type="button" data-tab="${k}" class="${k === adminTab ? 'on' : ''}">${l}</button>`).join('')}</div><span style="margin-left:auto"></span><button class="btn sm ${A.demo && A.demo.on ? '' : 'sec'}" id="ad-demo" type="button" title="Drive every part of ARGUS with realistic random data">${icon('play')}<span>${A.demo && A.demo.on ? 'Demo mode: ON' : 'Demo mode'}</span></button><button class="btn sm ghost" id="ad-out" type="button">${icon('logout')}Sign out</button></div>
        <div id="ad-body">${adminBody()}</div>`;
    },
    bind() {
      const login = $('#ad-login');
      if (login) {
        login.onsubmit = async (e) => {
          e.preventDefault();
          if (await A.checkPassword($('#ad-pw').value)) { A.setAdmin(true); render(); toast('ok', 'Admin unlocked', 'You can now change stock and settings.'); } else setText('ad-err', 'Wrong password.');
        };
        return;
      }
      $('#ad-tabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; adminTab = b.dataset.tab; location.hash = `#/admin/${adminTab}`; };
      $('#ad-out').onclick = () => { A.setAdmin(false); render(); };
      $('#ad-demo').onclick = () => {
        if (A.demo.on) { A.demo.stop(); toast('info', 'Demo mode off', 'The simulated board stopped. Real board data takes over.'); } else { A.demo.start(); toast('ok', 'Demo mode on', 'Conveyor, tray, filament, climate, QC, orders and receipts now run on demo data on every screen.'); }
        const b = $('#ad-demo'); b.classList.toggle('sec', !A.demo.on); b.lastElementChild.textContent = A.demo.on ? 'Demo mode: ON' : 'Demo mode';
      };
      bindAdminBody();
    },
    update() { if (A.isAdmin()) updateAdminBody(); },
  };

  function adminBody() {
    const s = S();
    if (adminTab === 'stock') {
      return `<div class="card"><div class="card-h"><h2>Stock control</h2><span class="sub">buttons change stock instantly on every device</span><span class="right"><input type="search" id="ad-q" placeholder="Filter" style="width:200px" aria-label="Filter items"></span></div>
        <div class="table-wrap h-lg"><table class="t"><thead><tr><th>Material</th><th class="num">Stock</th><th>Quick change</th><th>Set exact</th><th>Reorder at</th><th>Demo</th></tr></thead><tbody id="ad-stock"></tbody></table></div></div>`;
    }
    if (adminTab === 'tags') {
      const famOpts = window.STACK_FAMILIES.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
      return `<div class="grid"><div class="card c-8"><div class="card-h"><h2>Tray RFID tags</h2><span class="sub">each tag = one material and thickness</span></div>
        <div class="table-wrap"><table class="t"><thead><tr><th>Tag UID</th><th>Type</th><th>Material family</th><th>Thickness</th><th></th></tr></thead><tbody id="ad-tags"></tbody></table></div>
        <div class="card-h"><h2>Add a tag</h2></div>
        <div class="field-row"><label class="field">UID<input id="nt-uid" class="mono" placeholder="e.g. 27DF4C01"></label><label class="field">Type<select id="nt-kind"><option>Card</option><option>Keyfob</option><option>Sticker</option></select></label><label class="field">Family<select id="nt-fam">${famOpts}</select></label><label class="field">Thickness<select id="nt-th"></select></label></div>
        <div><button class="btn" id="nt-add" type="button">${icon('plus')}Link tag</button></div></div>
        <div class="card c-4"><div class="card-h"><h2>Tray calibration</h2></div>
          <label class="field">Empty tray distance (mm)<input id="tr-empty" type="number" step="0.5" min="20"></label>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sec" id="tr-save" type="button">Save</button><button class="btn sec" id="tr-tare" type="button">Tare from last reading</button></div>
          <p class="muted small" style="margin:0" id="tr-last"></p>
          <label class="field">Material on tray (override)<select id="tr-item"></select></label>
        </div></div>`;
    }
    if (adminTab === 'line') {
      const opts = Object.values(s.items).filter((i) => i.method === 'conveyor' || i.method === 'manual').map((i) => `<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('');
      return `<div class="grid"><div class="card c-6"><div class="card-h"><h2>Production target</h2></div>
        <label class="field">Product counted by the conveyor<select id="ln-item">${opts}</select></label>
        <div class="field-row"><label class="field">Items expected<input id="ln-count" type="number" min="1"></label><label class="field">In seconds<input id="ln-win" type="number" min="1"></label><label class="field">Grace %<input id="ln-tol" type="number" min="0" max="100"></label></div>
        <p class="muted small" style="margin:0" id="ln-hint"></p>
        <div><button class="btn" id="ln-save" type="button">Save target</button></div></div>
        <div class="card c-6"><div class="card-h"><h2>Run control</h2></div><div class="split"><div class="mini"><span>Run</span><b id="ln-run">–</b></div><div class="mini"><span>Belt</span><b id="ln-belt">–</b></div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="ln-start" type="button">${icon('play')}Start run</button><button class="btn sec" id="ln-stop" type="button">${icon('stop')}Stop run</button><a class="btn ghost" href="#/conveyor">Open conveyor page</a></div></div></div>`;
    }
    if (adminTab === 'fil') {
      return `<div class="grid"><div class="card c-6"><div class="card-h"><h2>Filament roller</h2></div>
        <label class="field">Spool on the roller<select id="fl-item"></select></label>
        <div class="field-row"><label class="field">Grams per metre<input id="fl-gpm" type="number" step="0.01"></label><label class="field">mm per Hall pulse<input id="fl-mmp" type="number" step="0.1"></label><label class="field">Full spool (g)<input id="fl-spool" type="number" step="50"></label></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="fl-save" type="button">Save</button><button class="btn sec" id="fl-new" type="button">Load a new full spool</button></div></div>
        <div class="card c-6"><div class="card-h"><h2>Reference</h2></div><div class="stat-list"><div class="stat-row"><span>PLA 1.75 mm</span><b>2.98 g/m</b></div><div class="stat-row"><span>PETG 1.75 mm</span><b>3.02 g/m</b></div><div class="stat-row"><span>ABS 1.75 mm</span><b>2.50 g/m</b></div><div class="stat-row"><span>TPU 1.75 mm</span><b>2.89 g/m</b></div><div class="stat-row"><span>Wheel 80 mm round, 2 magnets</span><b>40 mm per pulse</b></div></div></div></div>`;
    }
    if (adminTab === 'sim') {
      return `<div class="grid"><div class="card c-6"><div class="card-h"><h2>Demo simulator</h2><span class="right"><label class="switch"><input type="checkbox" id="sm-on"> Pretend to be the board</label></span></div>
        <p class="muted small" style="margin:0">Sends the same MQTT messages as the real ARGUS board, through the live broker, so every screen reacts. Turn it off when the board is online.</p>
        <label class="switch"><input type="checkbox" id="sm-conv"> Conveyor items (when the belt is running)</label>
        <label class="field">Chance an item goes missing: <span id="sm-drop-v"></span>%<input type="range" id="sm-drop" min="0" max="60" step="5"></label>
        <label class="switch"><input type="checkbox" id="sm-tray"> Tray: swap tags and read the stack every 9 s</label>
        <label class="switch"><input type="checkbox" id="sm-fil"> Filament: feed every 4 s</label></div>
        <div class="card c-6"><div class="card-h"><h2>Single events</h2></div><div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn sec" data-s="item" type="button">Conveyor item</button>
          ${Object.keys(s.tags).map((u) => `<button class="btn sec" data-s="tap" data-uid="${esc(u)}" type="button">Tap ${esc(s.tags[u].kind)} ${esc(u)}</button>`).join('')}
          <button class="btn sec" data-s="tap" data-uid="DEADBEEF" type="button">Tap unknown tag</button>
          <button class="btn sec" data-s="read" type="button">Tray reading (matches)</button>
          <button class="btn sec" data-s="read2" type="button">Tray reading (2 missing)</button>
          <button class="btn sec" data-s="feed" type="button">Feed 500 mm filament</button>
          <button class="btn sec" data-s="long" type="button">Long-press board button</button></div></div></div>`;
    }
    return `<div class="grid"><div class="card c-6"><div class="card-h"><h2>Admin password</h2></div>
      <label class="field">New password<input type="password" id="sy-pw" autocomplete="new-password"></label><div><button class="btn" id="sy-pw-save" type="button">Change password</button></div>
      <p class="muted small" style="margin:0">Shared by every screen on this topic. Default: <span class="mono">${esc(A.DEFAULT_ADMIN_PASSWORD)}</span>.</p></div>
      <div class="card c-6"><div class="card-h"><h2>Data</h2></div><div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn sec" id="sy-export" type="button">${icon('download')}Download backup (JSON)</button>
        <button class="btn sec" id="sy-clear" type="button">Clear ledger</button>
        <button class="btn danger" id="sy-reset" type="button">Restore demo stock</button></div>
        <p class="muted small" style="margin:0">“Restore demo stock” puts every item back to its starting quantity on every screen.</p></div></div>`;
  }

  function bindAdminBody() {
    const s = S();
    if (adminTab === 'stock') {
      const qi = $('#ad-q'); qi.value = adminQuery; qi.oninput = () => { adminQuery = qi.value; updateAdminBody(true); };
      $('#ad-stock').onclick = (e) => {
        const b = e.target.closest('button[data-act]'); if (!b) return;
        const id = b.dataset.id; const it = S().items[id]; if (!it) return;
        const act = b.dataset.act;
        if (act === 'd') A.op('adjustStock', { id, delta: +b.dataset.d, by: 'Admin', note: 'Admin quick change' });
        if (act === 'set') { const v = $(`#set-${CSS.escape(id)}`).value; if (v !== '') A.op('setStock', { id, value: +v, by: 'Admin' }); }
        if (act === 'low') A.op('setStock', { id, value: Math.max(0, Math.floor(num(it.min) * 0.8)), by: 'Admin (low-stock demo)' });
        if (act === 'full') A.op('setStock', { id, value: num(it.max), by: 'Admin (refill)' });
        if (act === 'min') { const v = $(`#min-${CSS.escape(id)}`).value; if (v !== '') A.op('updateItem', { id, fields: { min: +v } }); }
      };
      $('#ad-stock').onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('input')) { if (e.target.classList.contains('min-in')) e.target.blur(); else e.target.closest('tr').querySelector('[data-act="set"]').click(); } };
      $('#ad-stock').onchange = (e) => { if (e.target.classList.contains('min-in') && e.target.value !== '') { A.op('updateItem', { id: e.target.dataset.id, fields: { min: +e.target.value } }); toast('ok', 'Reorder point saved', `${S().items[e.target.dataset.id].name}: ${e.target.value}`); } };
    }
    if (adminTab === 'tags') {
      const fam = $('#nt-fam'); const th = $('#nt-th');
      const fill = () => { const f = window.STACK_FAMILIES.find((x) => x.id === fam.value); th.innerHTML = f.sizes.map((t) => `<option value="${t}">${t} mm</option>`).join(''); };
      fam.onchange = fill; fill();
      $('#nt-add').onclick = () => {
        const uid = A.cleanUid($('#nt-uid').value);
        if (uid.length < 8) { toast('warn', 'Check the UID', 'Use the 8 hex characters printed by the reader.'); return; }
        A.op('assignTag', { uid, kind: $('#nt-kind').value, family: fam.value, thickness: +th.value, label: 'Tray tag' });
        toast('ok', 'Tag linked', `${uid} → ${fam.options[fam.selectedIndex].text} ${th.value} mm`);
      };
      $('#ad-tags').onchange = (e) => {
        const tr = e.target.closest('tr'); if (!tr) return;
        if (e.target.matches('.t-fam')) { const f = window.STACK_FAMILIES.find((x) => x.id === e.target.value); tr.querySelector('.t-th').innerHTML = f.sizes.map((t) => `<option value="${t}">${t} mm</option>`).join(''); }
      };
      $('#ad-tags').onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return; const tr = b.closest('tr'); const uid = tr.dataset.uid;
        if (b.dataset.act === 'save') { A.op('assignTag', { uid, kind: tr.querySelector('.t-kind').value, family: tr.querySelector('.t-fam').value, thickness: +tr.querySelector('.t-th').value }); toast('ok', 'Tag updated', `${uid} now points to ${tr.querySelector('.t-fam').selectedOptions[0].text} ${tr.querySelector('.t-th').value} mm`); }
        if (b.dataset.act === 'del') A.op('removeTag', { uid });
      };
      $('#tr-empty').value = s.tray.emptyMm;
      $('#tr-save').onclick = () => A.op('trayConfig', { emptyMm: +$('#tr-empty').value });
      $('#tr-tare').onclick = () => { if (!S().tray.last) { toast('warn', 'No reading yet', 'Put the empty tray under the sensor first.'); return; } A.op('trayConfig', { tare: true }); };
      $('#tr-item').onchange = (e) => A.op('trayConfig', { itemId: e.target.value });
    }
    if (adminTab === 'line') {
      const c = s.conveyor;
      $('#ln-item').value = c.itemId; $('#ln-count').value = c.targetCount; $('#ln-win').value = c.windowSec; $('#ln-tol').value = c.tolerancePct;
      const hint = () => { const iv = num($('#ln-win').value, 30) / Math.max(1, num($('#ln-count').value, 10)); setText('ln-hint', `One item every ${iv.toFixed(1)} s. Nothing for ${(iv * (1 + num($('#ln-tol').value) / 100)).toFixed(1)} s counts one lost item, and the timer restarts.`); };
      ['ln-count', 'ln-win', 'ln-tol'].forEach((id) => { $(`#${id}`).oninput = hint; }); hint();
      $('#ln-save').onclick = () => { A.op('conveyorConfig', { itemId: $('#ln-item').value, targetCount: +$('#ln-count').value, windowSec: +$('#ln-win').value, tolerancePct: +$('#ln-tol').value }); toast('ok', 'Target saved', 'The new takt time applies immediately.'); };
      $('#ln-start').onclick = () => A.op('runStart');
      $('#ln-stop').onclick = () => A.op('runStop');
    }
    if (adminTab === 'fil') {
      const sel = $('#fl-item');
      sel.innerHTML = Object.values(s.items).filter((i) => i.method === 'roller').map((i) => `<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('');
      const load = () => { const f = S().items[sel.value]; if (!f) return; $('#fl-gpm').value = f.gPerM; $('#fl-mmp').value = f.mmPerPulse; $('#fl-spool').value = f.spoolG; };
      sel.value = s.filament.itemId; load();
      sel.onchange = () => { A.op('filament', { itemId: sel.value }); load(); };
      $('#fl-save').onclick = () => { A.op('updateItem', { id: sel.value, fields: { gPerM: +$('#fl-gpm').value, mmPerPulse: +$('#fl-mmp').value, spoolG: +$('#fl-spool').value } }); toast('ok', 'Saved', 'Filament settings updated.'); };
      $('#fl-new').onclick = () => A.op('filament', { itemId: sel.value, newSpool: true });
    }
    if (adminTab === 'sim') {
      const sim = A.sim;
      $('#sm-on').checked = sim.on; $('#sm-conv').checked = sim.conveyor; $('#sm-tray').checked = sim.tray; $('#sm-fil').checked = sim.filament;
      $('#sm-drop').value = sim.dropPct; setText('sm-drop-v', sim.dropPct);
      $('#sm-on').onchange = (e) => (e.target.checked ? sim.start() : sim.stop());
      $('#sm-conv').onchange = (e) => { sim.conveyor = e.target.checked; };
      $('#sm-tray').onchange = (e) => { sim.tray = e.target.checked; };
      $('#sm-fil').onchange = (e) => { sim.filament = e.target.checked; };
      $('#sm-drop').oninput = (e) => { sim.dropPct = +e.target.value; setText('sm-drop-v', e.target.value); };
      $('#ad-body').onclick = (e) => {
        const b = e.target.closest('[data-s]'); if (!b) return;
        if (!sim.on) { sim.start(); $('#sm-on').checked = true; }
        const k = b.dataset.s;
        if (k === 'item') sim.item();
        if (k === 'tap') sim.tap(b.dataset.uid);
        if (k === 'read') sim.reading(0);
        if (k === 'read2') sim.reading(-2);
        if (k === 'feed') sim.feed(500);
        if (k === 'long') sim.longPress();
      };
    }
    if (adminTab === 'sys') {
      $('#sy-pw-save').onclick = async () => { const pw = $('#sy-pw').value; if (pw.length < 4) { toast('warn', 'Too short', 'Use at least 4 characters.'); return; } A.op('setPassword', { hash: await A.sha256(pw) }); $('#sy-pw').value = ''; toast('ok', 'Password changed', 'Use the new password next time.'); };
      $('#sy-export').onclick = () => { const blob = new Blob([JSON.stringify(S(), null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `argus-backup-${A.today()}.json`; a.click(); };
      $('#sy-clear').onclick = () => { if (confirm('Clear the whole ledger on every screen?')) A.op('clearLedger'); };
      $('#sy-reset').onclick = () => { if (confirm('Restore all demo stock values on every screen?')) A.op('resetAll'); };
    }
  }

  function updateAdminBody(force) {
    const s = S();
    if (adminTab === 'stock') {
      const body = $('#ad-stock'); if (!body) return;
      if (!force && body.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
      const t = adminQuery.trim().toLowerCase();
      const list = Object.values(s.items).filter((i) => !t || `${i.name} ${i.id} ${i.industry}`.toLowerCase().includes(t)).sort((a, b) => a.industry.localeCompare(b.industry) || a.name.localeCompare(b.name));
      const step = (i) => (i.unit === 'g' ? [-100, -10, 10, 100] : num(i.max) >= 1000 ? [-100, -10, 10, 100] : [-10, -1, 1, 10]);
      body.innerHTML = list.map((i) => `<tr><td class="name">${esc(i.name)} ${statusTag(i)}<span class="sub2"><span class="mono">${esc(i.sku || i.id)}</span> · ${esc(i.industry)} · ${esc(methodLabel[i.method])}</span></td><td class="num"><b>${esc(q(i.stock, i.unit))}</b></td>
        <td><span class="qty-ctl">${step(i).map((d) => `<button class="btn xs ${d < 0 ? 'sec' : ''}" data-act="d" data-d="${d}" data-id="${esc(i.id)}" type="button">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}</span></td>
        <td><span class="qty-ctl"><input id="set-${esc(i.id)}" type="number" step="any" min="0" style="width:64px" placeholder="${esc(i.stock)}" aria-label="Set stock for ${esc(i.name)}"><button class="btn xs sec" data-act="set" data-id="${esc(i.id)}" type="button">Set</button></span></td>
        <td><input id="min-${esc(i.id)}" class="min-in" data-id="${esc(i.id)}" type="number" step="any" min="0" value="${esc(i.min)}" style="width:76px;height:30px;text-align:right" title="Reorder point: change and press Enter" aria-label="Reorder point"></td>
        <td><span class="qty-ctl"><button class="btn xs warnb" data-act="low" data-id="${esc(i.id)}" type="button" ${num(i.min) > 0 ? '' : 'disabled'}>Make low</button><button class="btn xs ghost" data-act="full" data-id="${esc(i.id)}" type="button">Refill</button></span></td></tr>`).join('');
    }
    if (adminTab === 'tags') {
      const body = $('#ad-tags'); if (!body) return;
      if (!body.contains(document.activeElement)) {
        body.innerHTML = Object.entries(s.tags).map(([uid, t]) => {
          const it = s.items[t.itemId] || {};
          const fam = it.family || 'ACR';
          const F = window.STACK_FAMILIES.find((x) => x.id === fam) || window.STACK_FAMILIES[0];
          return `<tr data-uid="${esc(uid)}"><td class="mono"><b>${esc(uid)}</b></td>
            <td><select class="t-kind">${['Card', 'Keyfob', 'Sticker'].map((k) => `<option ${k === t.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></td>
            <td><select class="t-fam">${window.STACK_FAMILIES.map((f) => `<option value="${f.id}" ${f.id === fam ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></td>
            <td><select class="t-th">${F.sizes.map((x) => `<option value="${x}" ${x === it.thicknessMm ? 'selected' : ''}>${x} mm</option>`).join('')}</select></td>
            <td><span class="qty-ctl"><button class="btn xs" data-act="save" type="button">Save</button><button class="btn xs ghost" data-act="del" type="button">Remove</button></span></td></tr>`;
        }).join('');
      }
      const sel = $('#tr-item');
      if (sel && document.activeElement !== sel) sel.innerHTML = '<option value="">— from tag —</option>' + Object.values(s.items).filter((i) => i.method === 'stack').map((i) => `<option value="${esc(i.id)}" ${i.id === s.tray.itemId ? 'selected' : ''}>${esc(i.name)}</option>`).join('');
      setText('tr-last', s.tray.last ? `Last echo ${s.tray.last.mm} mm, ${ago(s.tray.last.ts)}.` : 'No ultrasonic reading yet.');
    }
    if (adminTab === 'line') {
      const r = s.conveyor.run;
      setText('ln-run', r.active ? `#${r.no} active` : 'Idle'); setText('ln-belt', s.conveyor.motor.run ? `${s.conveyor.motor.speed}%` : 'Stopped');
      $('#ln-start').disabled = r.active; $('#ln-stop').disabled = !r.active;
    }
  }

  /* ---------------- chrome ---------------- */
  function buildNav() {
    const al = A.alerts();
    const counts = { replenish: al.filter((a) => a.section === 'replenish').length, conveyor: al.filter((a) => a.section === 'conveyor').length, stack: al.filter((a) => a.section === 'stack').length };
    $('#nav').innerHTML = NAV.map(([label, keys]) => `<div class="nav-label">${label}</div>${keys.map((k) => `<a href="#/${k}" data-k="${k}" class="${current === k ? 'active' : ''}">${icon(PAGES[k].icon)}<span>${esc(PAGES[k].nav)}</span>${counts[k] ? `<span class="count">${counts[k]}</span>` : ''}</a>`).join('')}${label === 'Monitor' ? `<a href="camera.html">${icon('camera')}<span>Camera counter</span></a>` : ''}`).join('');
  }
  let navSig = '';
  function updateChrome() {
    const al = A.alerts();
    const sig = `${current}|${al.map((a) => a.section).join(',')}`;
    if (sig !== navSig) { navSig = sig; buildNav(); }
    // sync pill
    const ps = $('#pill-sync');
    const st = A.broker.state;
    ps.querySelector('.dot').className = `dot ${st === 'ok' ? 'ok live' : st === 'error' ? 'bad' : 'warn'}`;
    ps.lastElementChild.textContent = st === 'ok' ? (A.hub.isHub ? 'Live · hub' : 'Live') : st === 'error' ? 'Offline' : 'Connecting';
    ps.title = `${A.settings.broker}\nprefix ${A.settings.prefix}`;
    const pd = $('#pill-dev');
    const fresh = A.deviceFresh();
    pd.querySelector('.dot').className = `dot ${fresh ? 'ok' : A.dev.everSeen ? 'bad' : ''}`;
    const simDev = fresh && A.dev.info.fw === 'ARGUS simulator';
    if (simDev) pd.querySelector('.dot').className = 'dot warn live';
    pd.lastElementChild.textContent = simDev ? 'Demo mode · simulated board' : fresh ? 'Board online' : A.dev.everSeen ? 'Board offline' : 'Board waiting';
    // climate pill (DHT11)
    const pe = $('#pill-env'); const env = A.climate();
    if (pe) {
      pe.style.display = env ? '' : 'none';
      if (env) { pe.querySelector('.dot').className = `dot ${env.warn ? 'warn' : 'ok'}`; pe.lastElementChild.textContent = `${env.t.toFixed(1)} °C · ${Math.round(env.h)}% RH`; pe.title = `Workshop climate (DHT11)\n${env.note}`; }
    }
    // bell
    const bell = $('#bell');
    bell.innerHTML = `${icon('bell')}${al.length ? `<span class="badge-n">${al.length}</span>` : ''}`;
    const panel = $('#bell-panel');
    if (!panel.hidden) panel.innerHTML = `<div class="card-h" style="margin-bottom:10px"><h2>Alerts</h2><span class="sub">${al.length} active</span></div><div class="alert-list">${alertList(al)}</div>`;
    setText('foot-sync', `Prefix ${A.settings.prefix} · ${A.hub.isHub ? 'this screen is the hub' : 'synced'}`);
  }

  /* toasts + sound + notifications */
  function toast(sev, title, text, ms = 6000, group = '') {
    const box = $('#toasts');
    let el = group ? box.querySelector(`[data-group="${group}"]`) : null;
    const fill = () => { el.className = `toast ${sev}`; el.innerHTML = `<div><b>${esc(title)}</b><span>${esc(text)}</span></div><button type="button" aria-label="Dismiss">×</button>`; el.querySelector('button').onclick = () => close(el); };
    const close = (node) => { node.classList.add('out'); setTimeout(() => node.remove(), 300); };
    if (el) { fill(); clearTimeout(el._t); } else {
      el = document.createElement('div');
      if (group) el.dataset.group = group;
      fill();
      box.prepend(el);
      while (box.children.length > 3) box.lastElementChild.remove();
    }
    el._t = setTimeout(() => close(el), ms);
  }
  let audioCtx = null;
  function chime(sev) {
    if (localStorage.getItem('argus.sound') === '0') return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const t0 = audioCtx.currentTime;
      (sev === 'bad' ? [880, 660, 880] : [660, 880]).forEach((f, i) => {
        const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
        o.frequency.value = f; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, t0 + i * 0.16); g.gain.exponentialRampToValueAtTime(0.12, t0 + i * 0.16 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.16 + 0.14);
        o.connect(g).connect(audioCtx.destination); o.start(t0 + i * 0.16); o.stop(t0 + i * 0.16 + 0.15);
      });
    } catch { /* audio blocked until the first click */ }
  }
  let knownAlerts = null;
  let lastChime = 0;
  function checkAlerts() {
    const al = A.alerts();
    const keys = new Set(al.map((a) => a.key));
    if (knownAlerts === null) {
      knownAlerts = keys;
      const repl = al.filter((a) => a.section === 'replenish');
      if (repl.length) toast('warn', `${repl.length} item${repl.length > 1 ? 's' : ''} need replenishment`, repl.slice(0, 3).map((a) => a.title.replace(/^.*?: /, '')).join(', '), 8000);
      return;
    }
    const fresh = al.filter((a) => !knownAlerts.has(a.key));
    knownAlerts = keys;
    if (!fresh.length) return;
    for (const a of fresh.slice(0, 3)) {
      toast(a.sev, a.title, a.text, 9000, a.key.split(':')[0] === 'lost' ? 'lost' : a.key);
      if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
        try { new Notification(`ARGUS · ${a.title}`, { body: a.text, tag: a.key }); } catch { /* ignore */ }
      }
    }
    if (Date.now() - lastChime > 4000) { lastChime = Date.now(); chime(fresh.some((a) => a.sev === 'bad') ? 'bad' : 'warn'); }
  }

  /* ---------------- router ---------------- */
  let current = 'overview';
  function render() {
    const parts = (location.hash.replace(/^#\/?/, '') || 'overview').split('/');
    const key = PAGES[parts[0]] ? parts[0] : 'overview';
    if (key === 'admin' && parts[1]) adminTab = parts[1];
    if (PAGES[key].route) PAGES[key].route(parts.slice(1).map(decodeURIComponent));
    current = key;
    const page = PAGES[key];
    $('#crumb').innerHTML = `ARGUS <span>/</span> ${esc(page.title)}`;
    document.title = `${page.title} · ARGUS`;
    $('#view').innerHTML = page.build();
    if (page.bind) page.bind.call(page);
    if (page.update) page.update.call(page);
    navSig = '';
    updateChrome();
    document.body.classList.remove('nav-open');
    window.scrollTo({ top: 0 });
  }
  window.addEventListener('hashchange', render);

  let pending = false;
  A.onChange((kind) => {
    if (kind === 'admin') return;
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const p = PAGES[current];
      if (p.update) p.update.call(p);
      updateChrome();
      checkAlerts();
    });
  });
  setInterval(() => { const p = PAGES[current]; if (p.fast && p.update) p.update.call(p); }, 250);
  setInterval(() => { const p = PAGES[current]; if (!p.fast && p.update && current !== 'admin') p.update.call(p); updateChrome(); checkAlerts(); }, 1500);

  /* chrome controls */
  $('#menu-btn').innerHTML = icon('menu');
  $('#menu-btn').onclick = () => document.body.classList.toggle('nav-open');
  document.addEventListener('click', (e) => { if (document.body.classList.contains('nav-open') && !e.target.closest('.side') && !e.target.closest('#menu-btn')) document.body.classList.remove('nav-open'); });
  $('#admin-btn').innerHTML = icon('admin');
  const themeBtn = $('#theme-btn');
  const THEMES = [
    { id: 'natural', name: 'Natural', note: 'Default · warm stone and forest green', sw: ['#f3f0e8', '#3b6a4e', '#a54d29'], ic: 'leaf' },
    { id: 'light', name: 'Light', note: 'Cool white and teal', sw: ['#f3f5f8', '#0d9488', '#1d4ed8'], ic: 'sun' },
    { id: 'dark', name: 'Dark', note: 'Night shift, low glare', sw: ['#0a0f14', '#2dd4bf', '#fbbf24'], ic: 'moon' },
  ];
  const themeMenu = document.createElement('div');
  themeMenu.className = 'theme-menu'; themeMenu.hidden = true; themeMenu.setAttribute('role', 'menu');
  themeMenu.innerHTML = THEMES.map((t) => `<button type="button" role="menuitemradio" data-t="${t.id}"><span class="sw" aria-hidden="true">${t.sw.map((c) => `<i style="background:${c}"></i>`).join('')}</span><span>${t.name}<small>${t.note}</small></span></button>`).join('');
  const wrap = document.createElement('span'); wrap.className = 'theme-wrap';
  themeBtn.parentNode.insertBefore(wrap, themeBtn); wrap.appendChild(themeBtn); wrap.appendChild(themeMenu);
  const paintTheme = () => {
    const cur = THEMES.find((t) => t.id === document.documentElement.dataset.theme) || THEMES[0];
    themeBtn.innerHTML = icon(cur.ic);
    themeBtn.setAttribute('aria-label', 'Theme: ' + cur.name + '. Change theme');
    themeBtn.title = 'Theme: ' + cur.name;
    themeMenu.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.t === cur.id)));
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = cur.sw[cur.id === 'dark' ? 0 : 1];
  };
  themeBtn.setAttribute('aria-haspopup', 'menu');
  themeBtn.onclick = (e) => { e.stopPropagation(); themeMenu.hidden = !themeMenu.hidden; themeBtn.setAttribute('aria-expanded', String(!themeMenu.hidden)); };
  themeMenu.onclick = (e) => {
    const b = e.target.closest('button[data-t]'); if (!b) return;
    document.documentElement.dataset.theme = b.dataset.t;
    try { localStorage.setItem('argus.theme', b.dataset.t); } catch (_) {}
    themeMenu.hidden = true; paintTheme();
    if (PAGES[current] && PAGES[current].update) PAGES[current].update.call(PAGES[current]);
  };
  document.addEventListener('click', (e) => { if (!e.target.closest('.theme-wrap')) themeMenu.hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') themeMenu.hidden = true; });
  paintTheme();
  $('#bell').onclick = (e) => { e.stopPropagation(); const p = $('#bell-panel'); p.hidden = !p.hidden; updateChrome(); };
  document.addEventListener('click', (e) => { if (!e.target.closest('#bell-panel') && !e.target.closest('#bell')) $('#bell-panel').hidden = true; });

  /* tooltips for chart marks */
  const tip = $('#tip');
  document.addEventListener('mousemove', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tip.classList.remove('on'); return; }
    tip.textContent = t.dataset.tip;
    tip.style.left = `${Math.min(window.innerWidth - tip.offsetWidth - 10, e.clientX + 12)}px`;
    tip.style.top = `${e.clientY - 36}px`;
    tip.classList.add('on');
  });

  window.ARGUS_UI = { toast, render };
  // extension pages (floor, analytics, trace, reports) register here
  const X = { A, PAGES, NAV, P, icon, esc, num, q, inr, inrShort, time, dateTime, ago, tagHtml, statusTag, methodLabel, hero, kpi, setText, setHtml, ledgerRows, ledgerTable, fillLedger, alertList, toast, $, $$, S };
  for (const fn of window.ARGUS_EXT || []) { try { fn(X); } catch (e) { console.error('extension', e); } }
  render();
  A.start();
  setTimeout(checkAlerts, 3500);
})();
