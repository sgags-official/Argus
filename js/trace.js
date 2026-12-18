/* ARGUS traceability: lots (batches), genealogy and stock reconciliation. */
'use strict';

(window.ARGUS_EXT = window.ARGUS_EXT || []).push((X) => {
  const { A, PAGES, P, esc, num, q, ago, dateTime, hero, kpi, setText, setHtml, tagHtml, toast, $, S } = X;
  P.trace = '<circle cx="5" cy="6" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="12" r="2.5"/><path d="M7.5 6c5 0 4 6 9 6M7.5 18c5 0 4-6 9-6"/>';
  const SRC = { PO: ['ok', 'Purchase'], RUN: ['info', 'Production'], OPEN: ['plain', 'Opening'], COUNT: ['acc', 'Stock count'], ADJ: ['warn', 'Adjustment'] };
  let sel = '';
  let filter = '';

  function tree(g) {
    const W = 470; const rowH = 52;
    const n = Math.max(1, g.parents.length, g.children.length);
    const H = Math.max(140, n * rowH + 30);
    const node = (x, y, lot, label, sub, cls) => `<g class="gn ${cls}" data-lot="${esc(lot)}"><rect x="${x - 74}" y="${y - 21}" width="148" height="42" rx="10"/><text x="${x - 64}" y="${y - 3}" class="gn-t">${esc(label)}</text><text x="${x - 64}" y="${y + 13}" class="gn-s">${esc(sub)}</text></g>`;
    const cy = H / 2;
    let out = '';
    g.parents.forEach((p, i) => {
      const y = 20 + (i + 0.5) * ((H - 40) / Math.max(1, g.parents.length));
      out += `<path d="M154 ${y} C 190 ${y}, 200 ${cy}, 231 ${cy}" class="gn-l"/>`;
      out += node(80, y, p.lot, p.lot, `${p.info ? p.info.name.slice(0, 13) : p.itemId} · ${q(p.qty, p.info ? p.info.unit : '')}`, 'par');
    });
    g.children.forEach((c, i) => {
      const y = 20 + (i + 0.5) * ((H - 40) / Math.max(1, g.children.length));
      out += `<path d="M379 ${cy} C 400 ${cy}, 410 ${y}, 420 ${y}" class="gn-l"/>`;
      out += node(W + 24, y, c.lot, c.lot, `${c.name.slice(0, 13)} · ${c.qty}`, 'chi');
    });
    out += node(305, cy, g.lot.id, g.lot.id, `${g.lot.name.slice(0, 20)}`, 'me');
    if (!g.parents.length) out += `<text x="80" y="${cy + 4}" text-anchor="middle" class="gn-s">${esc(SRC[g.lot.src] ? SRC[g.lot.src][1] : g.lot.src)}: ${esc(String(g.lot.ref).slice(0, 20))}</text>`;
    if (!g.children.length) out += `<text x="${W + 24}" y="${cy + 4}" text-anchor="middle" class="gn-s">${g.lot.uses.length ? 'consumed, see below' : 'not used yet'}</text>`;
    return `<svg class="gen" viewBox="0 0 ${W + 104} ${H}" role="img" aria-label="Genealogy of ${esc(g.lot.id)}">${out}</svg>`;
  }

  PAGES.trace = {
    title: 'Batches and genealogy', nav: 'Batches and genealogy', icon: 'trace',
    route(parts) { if (parts[0]) sel = parts[0]; },
    build: () => `${hero('trace', 'Traceability', 'Batches, genealogy and reconciliation', 'Every receipt, production run and count becomes a lot. Stock leaves lots first-in, first-out, and finished boards remember which component lots they were built from, so any part can be traced back to its purchase order.', 'var(--art-2)')}
      <div class="grid">
        ${kpi('tr-open', 'stack', 'Open lots')}
        ${kpi('tr-recv', 'replenish', 'Lots received (7 days)', 'info')}
        ${kpi('tr-fg', 'conveyor', 'Production lots', 'info')}
        ${kpi('tr-rec', 'check', 'Book vs lots', 'warn')}
        <div class="card c-7"><div class="card-h"><h2>Lots</h2><span class="sub">newest first</span><span class="right"><input type="search" id="tr-q" placeholder="Lot, SKU or material" style="width:220px" aria-label="Search lots"></span></div>
          <div class="table-wrap h-lg"><table class="t"><thead><tr><th>Lot</th><th>Material</th><th>Source</th><th class="num">Left</th></tr></thead><tbody id="tr-body"></tbody></table></div></div>
        <div class="card c-5"><div class="card-h"><h2 id="tr-gh">Genealogy</h2><span class="sub" id="tr-gs"></span></div><div id="tr-gen"></div><div id="tr-uses"></div></div>
        <div class="card c-12"><div class="card-h"><h2>Stock reconciliation</h2><span class="sub">book stock vs open lots vs last physical count</span><span class="right" id="tr-auto"></span></div>
          <div class="table-wrap h-md"><table class="t"><thead><tr><th>Material</th><th class="num">Book</th><th class="num">In lots</th><th class="num">Last count</th><th>Counted</th><th>Status</th></tr></thead><tbody id="tr-recon"></tbody></table></div></div>
      </div>`,
    bind() {
      $('#tr-q').value = filter;
      $('#tr-q').oninput = (e) => { filter = e.target.value.trim().toLowerCase(); this.update(); };
      $('#tr-body').onclick = (e) => { const tr = e.target.closest('[data-lot]'); if (tr) { location.hash = `#/trace/${encodeURIComponent(tr.dataset.lot)}`; } };
      $('#tr-gen').onclick = (e) => { const g = e.target.closest('[data-lot]'); if (g && g.dataset.lot !== sel) location.hash = `#/trace/${encodeURIComponent(g.dataset.lot)}`; };
      $('#tr-auto').onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (!A.isAdmin()) { toast('warn', 'Admin only', 'Sign in on the Admin page to change this.'); return; }
        A.op('autoRecon', { on: !S().tray.autoRecon });
      };
    },
    update() {
      const s = S(); const lots = s.lots || [];
      const open = lots.filter((l) => l.left > 0.0001);
      setText('tr-open', open.length); setText('tr-open-f', `${lots.length} lots tracked`);
      const wk = Date.now() - 7 * 86400000;
      setText('tr-recv', lots.filter((l) => l.src === 'PO' && l.ts > wk).length); setText('tr-recv-f', 'from purchase orders');
      setText('tr-fg', lots.filter((l) => l.src === 'RUN').length); setText('tr-fg-f', 'one per conveyor run');
      const list = lots.filter((l) => !filter || `${l.id} ${l.sku} ${l.name} ${l.ref}`.toLowerCase().includes(filter));
      if (!sel && lots[0]) sel = (lots.find((l) => l.src === 'RUN') || lots[0]).id;
      setHtml('tr-body', list.slice(0, 120).map((l) => `<tr data-lot="${esc(l.id)}" class="${l.id === sel ? 'sel' : ''}" style="cursor:pointer"><td class="mono">${esc(l.id)}<span class="sub2">${esc(ago(l.ts))}</span></td><td class="name" style="white-space:normal">${esc(l.name)}<span class="sub2 mono">${esc(l.sku || l.itemId)}</span></td><td>${tagHtml(...(SRC[l.src] || ['plain', l.src]))}<span class="sub2">${esc(String(l.ref).slice(0, 26))}</span></td><td class="num">${l.left > 0.0001 ? `<b>${esc(q(l.left, l.unit))}</b>` : '<span class="muted">used up</span>'}<span class="sub2">of ${esc(q(l.qty, l.unit))}</span></td></tr>`).join('') || '<tr><td colspan="4" class="muted" style="text-align:center;padding:16px">No lots match.</td></tr>');
      const g = sel ? A.genealogy(sel) : null;
      if (g) {
        setText('tr-gh', g.lot.id); setText('tr-gs', `${g.lot.name} · ${q(g.lot.left, g.lot.unit)} of ${q(g.lot.qty, g.lot.unit)} left`);
        setHtml('tr-gen', tree(g));
        const uses = g.lot.uses.map((u) => `<div class="stat-row"><span>${esc(u.why)}${u.eid ? `<span class="sub2 mono">${esc(u.eid)}</span>` : ''}</span><b>−${esc(q(u.qty, g.lot.unit))} · ${esc(ago(u.ts))}</b></div>`).join('');
        const evs = g.events.slice(0, 8).map((e) => `<div class="stat-row"><span><span class="mono small">${esc(e.eid || '')}</span> ${esc(e.type)}</span><b>${esc(dateTime(e.ts))}</b></div>`).join('');
        setHtml('tr-uses', `<div class="stat-list"><div class="stat-row"><span>Source</span><b>${esc(SRC[g.lot.src] ? SRC[g.lot.src][1] : g.lot.src)} · ${esc(g.lot.ref)}${g.lot.supplier ? ` · ${esc(g.lot.supplier)}` : ''}</b></div><div class="stat-row"><span>Created</span><b>${esc(dateTime(g.lot.ts))}</b></div>${uses ? `<div class="card-h" style="margin:8px 0 2px"><h2 style="font-size:13px">Consumption</h2></div>${uses}` : ''}${evs ? `<div class="card-h" style="margin:8px 0 2px"><h2 style="font-size:13px">Ledger events</h2></div>${evs}` : ''}</div>`);
      } else { setHtml('tr-gen', '<p class="muted">Pick a lot to see where it came from and where it went.</p>'); setHtml('tr-uses', ''); }
      // reconciliation
      let bad = 0;
      const rows = Object.values(s.items).map((it) => {
        const inLots = A.round(lots.filter((l) => l.itemId === it.id).reduce((t, l) => t + num(l.left), 0), 3);
        const lastCount = s.ledger.find((e) => e.itemId === it.id && e.type === 'STOCKTAKE');
        const diff = Math.abs(inLots - num(it.stock)) > 0.01;
        const st = it.discrepancy ? ['bad', 'Tray mismatch'] : diff ? ['warn', 'Lots differ'] : ['ok', 'Reconciled'];
        if (st[0] !== 'ok') bad++;
        return { it, inLots, lastCount, st };
      }).sort((a, b) => (a.st[0] === 'ok') - (b.st[0] === 'ok') || (b.it.method === 'stack') - (a.it.method === 'stack'));
      setText('tr-rec', bad); setText('tr-rec-f', bad ? 'items need a look' : 'all items reconciled');
      setHtml('tr-recon', rows.map(({ it, inLots, lastCount, st }) => `<tr><td class="name">${esc(it.name)}<span class="sub2 mono">${esc(it.sku || it.id)}</span></td><td class="num"><b>${esc(q(it.stock, it.unit))}</b></td><td class="num">${esc(q(inLots, it.unit))}</td><td class="num">${lastCount ? esc(q(lastCount.after, it.unit)) : '–'}</td><td class="muted">${lastCount ? `${esc(ago(lastCount.ts))}${/auto/.test(lastCount.note || '') ? ' · auto' : ''}` : it.method === 'stack' ? 'not yet' : 'n/a'}</td><td>${tagHtml(...st)}</td></tr>`).join(''));
      setHtml('tr-auto', `<span class="muted small" style="margin-right:8px">Tray auto-reconciliation: <b>${s.tray.autoRecon ? 'on' : 'off'}</b></span><button class="btn sm sec" type="button">${s.tray.autoRecon ? 'Turn off' : 'Turn on'}</button>`);
    },
  };
});
