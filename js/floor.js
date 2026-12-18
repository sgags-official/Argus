/* ARGUS live factory floor: one SVG plan of the shop with the receiving dock,
   storage locations, the conveyor line, the smart tray, the filament station
   and the controller. Everything is driven by the shared state and the
   board's telemetry, so it moves when the real line moves. */
'use strict';

(window.ARGUS_EXT = window.ARGUS_EXT || []).push((X) => {
  const { A, PAGES, P, esc, num, q, ago, time, hero, setText, setHtml, tagHtml, $, $$, S } = X;
  P.floor = '<path d="M3 21V9l6-4v4l6-4v4l6-4v16H3Z"/><path d="M7 21v-4h4v4M15 14h2"/>';

  const SEV = { ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--crit)', muted: 'var(--ink-3)' };
  const rank = { out: 4, crit: 3, disc: 3, low: 2, ok: 0, scrap: -1, none: -1 };
  let selected = null; // {kind:'loc'|'station', id}
  let lastIn = null;
  let lastFil = { ts: 0, stock: null };

  function locations() {
    const m = new Map();
    for (const it of Object.values(S().items)) {
      const k = it.location || 'Unassigned';
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(it);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  }
  function worst(items) {
    let w = { key: 'ok', cls: 'ok' };
    for (const it of items) { const s = A.itemStatus(it); if ((rank[s.key] ?? 0) > (rank[w.key] ?? 0)) w = s; }
    return w;
  }

  function svg() {
    const locs = locations();
    const cols = 10; const cw = 108; const ch = 58; const gx = 8; const gy = 8;
    const top3 = 484;
    const cells = locs.map(([name, items], i) => {
      const x = 28 + (i % cols) * (cw + gx); const y = top3 + 34 + Math.floor(i / cols) * (ch + gy);
      return `<g class="fl-loc" data-loc="${esc(name)}" tabindex="0" role="button" aria-label="${esc(name)}">
        <rect class="fl-cell" id="fl-c-${i}" x="${x}" y="${y}" width="${cw}" height="${ch}" rx="9"/>
        <rect id="fl-cb-${i}" x="${x}" y="${y}" width="5" height="${ch}" rx="2.5" fill="var(--ok)"/>
        <text class="fl-t sm" x="${x + 13}" y="${y + 23}">${esc(name.length > 13 ? `${name.slice(0, 12)}…` : name)}</text>
        <text class="fl-s" id="fl-cs-${i}" x="${x + 13}" y="${y + 43}">${items.length} SKU</text></g>`;
    }).join('');
    const rows = Math.ceil(locs.length / cols);
    const storeH = 44 + rows * (ch + gy);
    const H = top3 + storeH + 12;
    const rollers = Array.from({ length: 15 }, (_, i) => `<circle class="fl-roller" cx="${452 + i * 39}" cy="166" r="7"/>`).join('');
    const boxes = [0, 1, 2, 3].map((i) => `<g class="fl-box" style="animation-delay:-${i * 1.5}s"><rect x="0" y="128" width="36" height="28" rx="5"/><rect x="8" y="135" width="20" height="5" rx="2" fill="var(--surface)" opacity=".7"/></g>`).join('');
    return `<svg class="floor" id="fl-svg" viewBox="0 0 1200 ${H}" role="img" aria-label="Live factory floor">
      <defs><marker id="fl-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="var(--ink-3)"/></marker>
        <clipPath id="fl-beltclip"><rect x="440" y="110" width="562" height="50"/></clipPath>
        <pattern id="fl-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="var(--line-2)" stroke-width="2"/></pattern></defs>

      <rect class="fl-zone" x="12" y="12" width="280" height="220" rx="16"/><text class="fl-z" x="30" y="40">RECEIVING DOCK</text>
      <rect class="fl-zone" x="306" y="12" width="882" height="220" rx="16"/><text class="fl-z" x="324" y="40">STATION 1 · CONVEYOR LINE</text>
      <rect class="fl-zone" x="12" y="246" width="388" height="224" rx="16"/><text class="fl-z" x="30" y="274">STATION 2 · SMART TRAY</text>
      <rect class="fl-zone" x="414" y="246" width="386" height="224" rx="16"/><text class="fl-z" x="432" y="274">STATION 3 · FILAMENT</text>
      <rect class="fl-zone" x="814" y="246" width="374" height="224" rx="16"/><text class="fl-z" x="832" y="274">CONTROLLER AND NETWORK</text>
      <rect class="fl-zone" x="12" y="${top3}" width="1176" height="${storeH}" rx="16"/><text class="fl-z" x="30" y="${top3 + 24}">STORAGE LOCATIONS</text>

      <g transform="translate(36 60)">
        <rect x="0" y="14" width="124" height="74" rx="8" class="fl-part"/><rect x="124" y="40" width="56" height="48" rx="6" class="fl-part"/>
        <circle cx="30" cy="94" r="12" class="fl-wheel"/><circle cx="146" cy="94" r="12" class="fl-wheel"/>
        <text class="fl-s" x="12" y="40">Inbound POs</text><text class="fl-big" id="fl-po" x="12" y="72">0</text>
      </g>
      <text class="fl-s" id="fl-po-next" x="36" y="190"></text>
      <text class="fl-s" id="fl-recv" x="36" y="210"></text>

      <rect x="440" y="156" width="562" height="20" rx="10" class="fl-belt"/>
      ${rollers}
      <g clip-path="url(#fl-beltclip)"><g id="fl-boxes">${boxes}</g></g>
      <g id="fl-gate-a"><rect x="664" y="84" width="12" height="78" rx="3" class="fl-part"/><circle id="fl-ga" cx="670" cy="96" r="5" fill="var(--ink-3)"/><text class="fl-s" x="656" y="76">IR-A</text></g>
      <g id="fl-gate-b"><rect x="764" y="84" width="12" height="78" rx="3" class="fl-part"/><circle id="fl-gb" cx="770" cy="96" r="5" fill="var(--ink-3)"/><text class="fl-s" x="756" y="76">IR-B</text></g>
      <line id="fl-beam" x1="676" y1="142" x2="764" y2="142" stroke="var(--ink-3)" stroke-width="3" stroke-dasharray="5 5" opacity=".5"/>
      <g id="fl-plus" opacity="0"><rect x="688" y="96" width="64" height="26" rx="8" fill="var(--ok)"/><text x="720" y="114" text-anchor="middle" class="fl-plus">+1 IN</text></g>
      <text class="fl-s" x="324" y="74">Tracked</text><text class="fl-big" id="fl-tr" x="324" y="102">0</text>
      <text class="fl-s" x="324" y="128">Lost</text><text class="fl-big bad" id="fl-lo" x="324" y="156">0</text>
      <text class="fl-s" x="324" y="182">OEE</text><text class="fl-big" id="fl-oee" x="324" y="210">–</text>
      <text class="fl-s" id="fl-belt" x="440" y="212">Belt stopped</text>
      <text class="fl-s" id="fl-takt" x="1002" y="212" text-anchor="end"></text>
      <path d="M1004 166 H1040" class="fl-flow" marker-end="url(#fl-arr)"/>
      <text class="fl-s" x="1052" y="74">Finished stock</text><text class="fl-big" id="fl-fg" x="1052" y="102">0</text><text class="fl-s" id="fl-fg-sub" x="1052" y="124">store</text>
      <rect x="1052" y="140" width="110" height="52" rx="8" class="fl-part"/>${[0, 1, 2].map((i) => `<rect x="${1062 + i * 33}" y="150" width="26" height="32" rx="4" fill="var(--accent)" opacity="${0.35 + i * 0.2}"/>`).join('')}

      <g transform="translate(28 290)">
        <rect x="64" y="0" width="70" height="22" rx="6" class="fl-part"/><circle cx="86" cy="11" r="7" class="fl-wheel"/><circle cx="112" cy="11" r="7" class="fl-wheel"/>
        <g id="fl-ping"><path d="M79 30 q20 12 40 0" class="fl-wave"/><path d="M74 42 q25 14 50 0" class="fl-wave" style="animation-delay:.3s"/></g>
        <rect x="34" y="56" width="130" height="102" rx="6" fill="url(#fl-hatch)" stroke="var(--line-2)"/>
        <rect id="fl-stack" x="42" y="150" width="114" height="0" rx="3" fill="var(--accent)"/>
        <rect x="24" y="158" width="150" height="10" rx="4" class="fl-part"/>
        <text class="fl-s" x="190" y="16">RFID tag</text><text class="fl-t" id="fl-tag" x="190" y="36">no tag</text>
        <text class="fl-s" x="190" y="62">Tray count</text><text class="fl-big" id="fl-cnt" x="190" y="90">–</text>
        <text class="fl-s" id="fl-rec" x="190" y="114"></text>
        <text class="fl-s" id="fl-dist" x="190" y="136"></text>
        <text class="fl-s" id="fl-recon" x="190" y="158"></text>
      </g>

      <g transform="translate(436 290)">
        <g transform="translate(76 82)"><g id="fl-spool" class="fl-spin"><circle r="64" class="fl-part"/><circle id="fl-fil" r="44" fill="none" stroke="var(--art-3)" stroke-width="24" opacity=".85"/><circle r="16" class="fl-wheel"/><line x1="0" y1="-64" x2="0" y2="-20" stroke="var(--line-2)" stroke-width="3"/><line x1="0" y1="64" x2="0" y2="20" stroke="var(--line-2)" stroke-width="3"/></g></g>
        <path d="M140 82 H 200" stroke="var(--art-3)" stroke-width="3"/>
        <g transform="translate(214 82)"><g id="fl-wheel2" class="fl-spin fast"><circle r="16" class="fl-part"/><circle cx="0" cy="-10" r="3.5" fill="var(--accent)"/><circle cx="0" cy="10" r="3.5" fill="var(--accent)"/></g></g>
        <text class="fl-s" x="250" y="66">Left on spool</text><text class="fl-big" id="fl-fl" x="250" y="94">–</text>
        <text class="fl-s" x="250" y="114">Hall wheel</text>
        <text class="fl-s" id="fl-fn" x="0" y="170"></text>
      </g>

      <g transform="translate(832 288)">
        <rect x="0" y="0" width="110" height="84" rx="12" class="fl-part"/><rect x="29" y="23" width="52" height="38" rx="6" id="fl-mcu" fill="var(--ink-3)"/>
        <text x="55" y="47" text-anchor="middle" class="fl-plus">C3</text>
        <g id="fl-chips"></g>
        <text class="fl-s" id="fl-dev" x="0" y="168">waiting</text>
      </g>

      ${cells}
    </svg>`;
  }

  function chipRow(t, fresh) {
    const chip = (label, state) => ({ label, state });
    const list = [
      chip('Wi-Fi', !fresh ? 'muted' : num(t.rssi) > -75 ? 'ok' : 'warn'),
      chip('MQTT', A.broker.state === 'ok' ? 'ok' : 'bad'),
      chip('IR gate', !fresh ? 'muted' : 'ok'),
      chip('RFID', !fresh ? 'muted' : t.rfid === false ? 'bad' : 'ok'),
      chip('Ultrasonic', !fresh ? 'muted' : t.dist_mm !== undefined && num(t.dist_mm) < 0 ? 'warn' : 'ok'),
      chip('Hall', !fresh ? 'muted' : 'ok'),
      chip('DHT11', !fresh ? 'muted' : t.dht === false ? 'warn' : t.temp_c !== undefined ? 'ok' : 'muted'),
      chip('OLED', !fresh ? 'muted' : t.oled === false ? 'warn' : 'ok'),
      chip('Cloud DB', A.cloud.state === 'ok' ? 'ok' : 'muted'),
    ];
    return list.map((c, i) => {
      const x = 124 + (i % 2) * 114; const y = Math.floor(i / 2) * 30;
      return `<g><rect x="${x}" y="${y}" width="106" height="24" rx="12" class="fl-chip"/><circle cx="${x + 13}" cy="${y + 12}" r="4.5" fill="${SEV[c.state]}"/><text class="fl-s" x="${x + 24}" y="${y + 16}">${esc(c.label)}</text></g>`;
    }).join('');
  }

  function details() {
    const s = S();
    if (!selected) return '<p class="muted small" style="margin:0">Click a storage location to see what is stored there. Click a station to open its page.</p>';
    if (selected.kind === 'loc') {
      const items = Object.values(s.items).filter((i) => (i.location || 'Unassigned') === selected.id);
      return `<div class="stat-list">${items.map((i) => `<div class="stat-row"><span>${esc(i.name)}<span class="sub2 mono">${esc(i.sku || i.id)}</span></span><b>${esc(q(i.stock, i.unit))} ${tagHtml(A.itemStatus(i).cls === 'muted' ? 'plain' : A.itemStatus(i).cls, A.itemStatus(i).label)}</b></div>`).join('') || '<p class="muted">Empty</p>'}</div>`;
    }
    return '';
  }

  function feed() {
    return S().ledger.slice(0, 9).map((e) => `<div class="feed-row"><span class="muted small nowrap">${esc(time(e.ts))}</span><span>${tagHtml({ IN: 'ok', LOST: 'bad', CONSUME: 'info', REJECT: 'bad', RECEIVE: 'ok', ORDER: 'info', STOCKTAKE: 'acc', MISMATCH: 'bad' }[e.type] || 'plain', e.type)}</span><span class="small">${esc(e.name || e.note || '')}</span></div>`).join('') || '<p class="muted small">No events yet.</p>';
  }

  PAGES.floor = {
    title: 'Factory floor', nav: 'Factory floor', icon: 'floor', fast: true,
    build: () => `${hero('floor', 'Live view', 'Factory floor, live', 'One plan of the shop: the receiving dock, every storage location coloured by stock health, the conveyor with its IR gate, the smart tray, the filament station and the controller. It moves when the real line moves.', 'var(--art-1)')}
      <div class="grid">
        <div class="card c-12 floor-card"><div class="card-h"><h2>Shop floor</h2><span class="sub" id="fl-sub"></span><span class="right legend"><span><i style="background:var(--ok)"></i>Healthy</span><span><i style="background:var(--warn)"></i>Low</span><span><i style="background:var(--crit)"></i>Critical</span></span></div><div class="floor-wrap" id="fl-wrap">${svg()}</div></div>
        <div class="card c-6"><div class="card-h"><h2 id="fl-sel-h">Details</h2><span class="sub">click a location on the plan</span></div><div id="fl-sel"></div></div>
        <div class="card c-6"><div class="card-h"><h2>Live events</h2></div><div class="feed" id="fl-feed"></div></div>
      </div>`,
    bind() {
      lastIn = null;
      $('#fl-wrap').onclick = (e) => {
        const g = e.target.closest('[data-loc]');
        if (g) { selected = { kind: 'loc', id: g.dataset.loc }; setText('fl-sel-h', g.dataset.loc); setHtml('fl-sel', details()); }
        else if (e.target.closest('#fl-gate-a, #fl-gate-b, #fl-boxes')) location.hash = '#/conveyor';
        else if (e.target.closest('#fl-stack, #fl-ping')) location.hash = '#/stack';
        else if (e.target.closest('#fl-spool, #fl-wheel2')) location.hash = '#/filament';
        else if (e.target.closest('#fl-mcu')) location.hash = '#/devices';
      };
      setHtml('fl-sel', details());
    },
    update() {
      const s = S(); const c = s.conveyor; const r = c.run; const t = A.dev.tele || {}; const fresh = A.deviceFresh();
      // storage cells
      locations().forEach(([name, items], i) => {
        const w = worst(items);
        const col = w.cls === 'bad' ? 'var(--crit)' : w.cls === 'warn' ? 'var(--warn)' : 'var(--ok)';
        const bar = document.getElementById(`fl-cb-${i}`); if (bar) bar.setAttribute('fill', col);
        const cell = document.getElementById(`fl-c-${i}`); if (cell) cell.classList.toggle('sel', !!selected && selected.kind === 'loc' && selected.id === name);
        const low = items.filter((x) => ['low', 'crit', 'out', 'disc'].includes(A.itemStatus(x).key)).length;
        setText(`fl-cs-${i}`, `${items.length} SKU${items.length > 1 ? 's' : ''}${low ? ` · ${low} low` : ''}`);
      });
      if (selected) setHtml('fl-sel', details());
      // receiving
      const open = A.openOrders();
      setText('fl-po', open.length);
      setText('fl-po-next', open[0] ? `${A.poName(open[0])}: ${open[0].name.slice(0, 26)}` : 'Nothing on order');
      const lastRecv = (s.orders || []).find((o) => o.status === 'received');
      setText('fl-recv', lastRecv ? `Last receipt ${ago(lastRecv.doneTs)}` : '');
      // conveyor
      const m = c.motor;
      const boxes = $('#fl-boxes');
      if (boxes) {
        const dur = Math.max(2.2, 12 - num(m.speed) / 10);
        for (const b of boxes.children) { b.style.animationDuration = `${dur}s`; b.style.animationPlayState = m.run ? 'running' : 'paused'; }
      }
      $$('.fl-roller').forEach((el) => el.classList.toggle('on', !!m.run));
      const ga = fresh && t.ir_a; const gb = fresh && t.ir_b;
      $('#fl-ga').setAttribute('fill', !fresh ? 'var(--ink-3)' : ga ? 'var(--warn)' : 'var(--ok)');
      $('#fl-gb').setAttribute('fill', !fresh ? 'var(--ink-3)' : gb ? 'var(--warn)' : 'var(--ok)');
      $('#fl-beam').setAttribute('stroke', ga || gb ? 'var(--warn)' : 'var(--accent)');
      $('#fl-beam').setAttribute('opacity', fresh ? '.9' : '.3');
      if (lastIn !== null && c.today.in > lastIn) { const p = $('#fl-plus'); p.classList.remove('flash-in'); void p.getBBox(); p.classList.add('flash-in'); }
      lastIn = c.today.in;
      setText('fl-tr', r.startedAt ? r.tracked : c.today.in);
      setText('fl-lo', r.startedAt ? r.lost : c.today.lost);
      const o = A.oee();
      setText('fl-oee', o ? `${Math.round(o.oee * 100)}%` : '–');
      setText('fl-belt', `${m.run ? `Belt running ${m.speed}%` : 'Belt stopped'}${r.active ? ` · run #${r.no}${r.pauseAt ? ' paused' : ''}` : ''}`);
      setText('fl-takt', `takt ${(A.intervalMs() / 1000).toFixed(1)} s · ${A.dev.boardItems === false ? 'web counts IR edges' : 'board counts items'}`);
      const fg = s.items[c.itemId];
      setText('fl-fg', fg ? Math.round(num(fg.stock)) : '–'); setText('fl-fg-sub', fg ? fg.location || 'store' : '');
      // tray
      const ti = s.items[s.tray.itemId];
      setText('fl-tag', ti ? `${ti.name.replace(/ sheet| billet| \(square\)| \(PMMA\)/g, '').slice(0, 22)}` : s.tray.unknown ? `unknown ${s.tray.unknown.uid}` : 'no tag');
      const meas = s.tray.meas;
      setText('fl-cnt', meas ? `${meas.count}` : '–');
      setText('fl-rec', ti ? `records ${q(ti.stock, ti.unit)}${ti.discrepancy ? ' · mismatch' : ''}` : '');
      setText('fl-dist', s.tray.last ? `echo ${s.tray.last.mm} mm, ${ago(s.tray.last.ts)}` : 'no echo yet');
      setText('fl-recon', s.tray.autoRecon ? 'auto-reconcile on' : 'auto-reconcile off');
      const h = s.tray.last ? Math.max(0, Math.min(1, (num(s.tray.emptyMm, 150) - num(s.tray.last.mm)) / num(s.tray.emptyMm, 150))) : 0;
      const st = $('#fl-stack'); if (st) { st.setAttribute('height', String(Math.round(h * 92))); st.setAttribute('y', String(150 - Math.round(h * 92))); st.setAttribute('fill', ti && ti.discrepancy ? 'var(--warn)' : 'var(--accent)'); }
      $('#fl-ping').style.opacity = fresh ? '1' : '.25';
      // filament
      const f = s.items[s.filament.itemId];
      if (f) {
        if (lastFil.stock !== null && num(f.stock) < lastFil.stock) lastFil.ts = Date.now();
        lastFil.stock = num(f.stock);
        const pct = Math.max(0, Math.min(1, num(f.stock) / num(f.spoolG, 1000)));
        $('#fl-fil').setAttribute('stroke-width', String(Math.max(3, Math.round(30 * pct))));
        $('#fl-fil').setAttribute('r', String(18 + Math.round(30 * pct) / 2 + 3));
        setText('fl-fl', q(f.stock, 'g')); setText('fl-fn', f.name.slice(0, 34));
        const moving = Date.now() - lastFil.ts < 8000;
        $('#fl-spool').classList.toggle('on', moving); $('#fl-wheel2').classList.toggle('on', moving);
      }
      // controller
      $('#fl-mcu').setAttribute('fill', fresh ? 'var(--ok)' : A.dev.everSeen ? 'var(--crit)' : 'var(--ink-3)');
      setText('fl-dev', fresh ? `Online · ${A.dev.info.fw || 'firmware'}${t.temp_c !== undefined ? ` · ${num(t.temp_c).toFixed(1)} °C ${Math.round(num(t.hum))}% RH` : ''}` : A.dev.everSeen ? `Offline · last seen ${ago(A.dev.teleTs)}` : 'Controller not seen yet');
      setHtml('fl-chips', chipRow(t, fresh));
      setText('fl-sub', `updated ${time(Date.now())}`);
      setHtml('fl-feed', feed());
    },
  };
});
