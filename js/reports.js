/* ARGUS reports: Excel workbook and PDF report built in the browser, plus the
   list of automated alerts. The libraries load only when a report is made. */
'use strict';

(window.ARGUS_EXT = window.ARGUS_EXT || []).push((X) => {
  const { A, PAGES, P, esc, num, q, inrShort, dateTime, hero, kpi, setText, setHtml, tagHtml, toast, $, S } = X;
  P.reports = '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z"/><path d="M14 3v6h6M8 17v-3M12 17v-6M16 17v-2"/>';

  const loaded = {};
  const load = (src) => loaded[src] || (loaded[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error(`Could not load ${src}`)); }; document.head.appendChild(s);
  }));

  const SECTIONS = [
    ['inventory', 'Inventory snapshot', 'Every SKU with stock, reorder point, status, location and value'],
    ['replenish', 'Replenishment plan', 'Learned usage, safety stock, stock-out date and suggested order'],
    ['orders', 'Purchase orders', 'All POs with who ordered, value and status'],
    ['runs', 'Production runs and OEE', 'Each conveyor run with tracked, lost, rejects and OEE'],
    ['lots', 'Lots and genealogy', 'Every lot with source, quantity left and parent lots'],
    ['ledger', 'Traceability ledger', 'Every transaction with event ID, timestamp, lot and note'],
  ];
  let chosen = new Set(SECTIONS.map((s) => s[0]));
  let range = '7';

  function inRange(ts) { return range === 'all' || ts >= Date.now() - num(range) * 86400000; }

  function data() {
    const s = S();
    const items = Object.values(s.items).sort((a, b) => a.industry.localeCompare(b.industry) || a.name.localeCompare(b.name));
    const out = {};
    out.inventory = items.map((i) => ({ SKU: i.sku || i.id, Material: i.name, Industry: i.industry, Category: i.category, 'Measured by': i.method, Unit: i.unit, Stock: num(i.stock), 'Reorder at': num(i.min), Max: num(i.max), Status: A.itemStatus(i).label, Location: i.location || '', 'Unit cost (INR)': num(i.unitCost), 'Value (INR)': A.round(num(i.stock) * num(i.unitCost), 2) }));
    out.replenish = items.filter((i) => !i.scrap && num(i.min) > 0).map((i) => { const f = A.forecast(i); return { SKU: i.sku || i.id, Material: i.name, Unit: i.unit, Stock: num(i.stock), 'Use per day': A.round(f.rate, 2), 'Safety stock': A.round(f.safety, 2), 'Reorder point': A.round(Math.max(f.rop, num(i.min)), 2), 'Days of cover': Number.isFinite(f.days) ? A.round(f.days, 1) : '', 'Runs out': f.stockoutTs ? new Date(f.stockoutTs).toLocaleDateString() : '', 'Order by': f.orderBy ? new Date(f.orderBy).toLocaleDateString() : '', 'On order': f.onOrder, Suggested: f.suggest }; });
    out.orders = (s.orders || []).filter((o) => inRange(o.ts)).map((o) => ({ PO: A.poName(o), SKU: o.sku || o.itemId, Material: o.name, Qty: num(o.qty), Unit: o.unit, 'Value (INR)': num(o.cost), 'Ordered by': o.by, Placed: new Date(o.ts).toLocaleString(), Expected: new Date(o.eta).toLocaleDateString(), Status: o.status }));
    const r = s.conveyor.run; const cur = A.oee(r);
    const runs = [...(r.active && cur ? [{ no: r.no, start: r.startedAt, stop: Date.now(), tracked: r.tracked, lost: r.lost, rejects: num(r.rejects), a: cur.availability, p: cur.performance, q: cur.quality, oee: cur.oee, takt: A.intervalMs() }] : []), ...(s.runs || [])];
    out.runs = runs.filter((x) => inRange(x.start)).map((x) => ({ Run: `#${x.no}`, Started: new Date(x.start).toLocaleString(), 'Minutes': A.round((x.stop - x.start) / 60000, 1), 'Takt (s)': A.round(num(x.takt) / 1000, 2), Tracked: x.tracked, Lost: x.lost, Rejects: x.rejects || 0, 'Availability %': Math.round(num(x.a) * 100), 'Performance %': Math.round(num(x.p) * 100), 'Quality %': Math.round(num(x.q) * 100), 'OEE %': Math.round(num(x.oee) * 100) }));
    out.lots = (s.lots || []).filter((l) => inRange(l.ts) || l.left > 0).map((l) => ({ Lot: l.id, SKU: l.sku || l.itemId, Material: l.name, Source: l.src, Reference: l.ref, Supplier: l.supplier || '', Qty: l.qty, Left: l.left, Unit: l.unit, Created: new Date(l.ts).toLocaleString(), 'Parent lots': l.parents.map((p) => `${p.lot} (${p.qty})`).join('; ') }));
    out.ledger = s.ledger.filter((e) => inRange(e.ts)).map((e) => ({ 'Event ID': e.eid || e.id, Time: new Date(e.ts).toLocaleString(), Type: e.type, SKU: e.itemId && s.items[e.itemId] ? s.items[e.itemId].sku : '', Material: e.name || '', Change: e.type === 'LOST' ? -(e.count || 1) : num(e.qty), Balance: e.after === undefined ? '' : num(e.after), Unit: e.unit || '', Station: e.section || '', Lots: (e.lots || []).join('; '), Note: e.note || '' }));
    return out;
  }

  const stamp = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`; };

  async function excel() {
    await load('js/vendor/xlsx.full.min.js');
    const XLSX = window.XLSX;
    const d = data();
    const wb = XLSX.utils.book_new();
    const s = S();
    const info = [['ARGUS inventory and traceability report'], ['Generated', new Date().toLocaleString()], ['Topic prefix', A.settings.prefix], ['Range', range === 'all' ? 'All data' : `Last ${range} days`], ['Items', Object.keys(s.items).length], ['Developed by', 'Team 64 electron-4s, PCB Cupid Hardware Hackathon 4.0']];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(info), 'Summary');
    for (const [k, label] of SECTIONS) {
      if (!chosen.has(k)) continue;
      const rows = d[k];
      const ws = rows.length ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet([['No data in this range']]);
      if (rows.length) ws['!cols'] = Object.keys(rows[0]).map((h) => ({ wch: Math.min(48, Math.max(h.length, ...rows.slice(0, 80).map((r) => String(r[h] ?? '').length)) + 2) }));
      XLSX.utils.book_append_sheet(wb, ws, label.slice(0, 31));
    }
    XLSX.writeFile(wb, `ARGUS-report-${stamp()}.xlsx`);
  }

  // jsPDF's built-in fonts are Latin-1 only
  const latin = (v) => String(v ?? '').replace(/₹/g, 'Rs ').replace(/[−–—]/g, '-').replace(/[→]/g, '->').replace(/[▲]/g, '+').replace(/[▼]/g, '-').replace(/[^\x00-\xFF]/g, '');

  async function pdf() {
    await load('js/vendor/jspdf.umd.min.js');
    await load('js/vendor/jspdf.plugin.autotable.min.js');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth();
    const s = S(); const d = data();
    const teal = [13, 148, 136];
    // header band
    doc.setFillColor(15, 23, 42); doc.rect(0, 0, W, 64, 'F');
    doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.text('ARGUS', 36, 38);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text('Inventory and material traceability report', 112, 37);
    doc.text(latin(`${new Date().toLocaleString()} · ${range === 'all' ? 'all data' : `last ${range} days`} · prefix ${A.settings.prefix}`), W - 36, 37, { align: 'right' });
    // KPI tiles
    const items = Object.values(s.items);
    const low = items.filter((i) => ['low', 'crit', 'out'].includes(A.itemStatus(i).key)).length;
    const value = items.reduce((t, i) => t + num(i.stock) * num(i.unitCost), 0);
    const r = s.conveyor.run; const o = A.oee(r) || (s.runs[0] ? { oee: s.runs[0].oee } : null);
    const tiles = [['Inventory value', latin(inrShort(value))], ['SKUs below reorder', String(low)], ['Open purchase orders', String(A.openOrders().length)], ['Open lots', String((s.lots || []).filter((l) => l.left > 0).length)], ['Line OEE', o ? `${Math.round(o.oee * 100)}%` : '-'], ['Counted today', String(s.conveyor.today.in)]];
    const tw = (W - 72 - 5 * 10) / 6;
    tiles.forEach(([k, v], i) => {
      const x = 36 + i * (tw + 10);
      doc.setDrawColor(226, 232, 240); doc.setFillColor(248, 250, 252); doc.roundedRect(x, 82, tw, 54, 6, 6, 'FD');
      doc.setTextColor(100, 116, 139); doc.setFontSize(8.5); doc.text(k.toUpperCase(), x + 10, 98);
      doc.setTextColor(15, 23, 42); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(v, x + 10, 124); doc.setFont('helvetica', 'normal');
    });
    // daily output chart (14 days)
    const h = s.hist || {};
    const ks = []; for (let i = 13; i >= 0; i--) ks.push(A.dayKey(Date.now() - i * 86400000));
    const cx = 36; const cy = 160; const cw = W / 2 - 50; const chh = 130;
    doc.setTextColor(15, 23, 42); doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.text('Daily conveyor output (14 days)', cx, cy); doc.setFont('helvetica', 'normal');
    const vals = ks.map((k) => ({ in: num(h[k] && h[k].in), lost: num(h[k] && h[k].lost), demo: !!(h[k] && h[k].demo) }));
    const mx = Math.max(4, ...vals.map((v) => v.in + v.lost));
    const bw = cw / vals.length;
    doc.setDrawColor(226, 232, 240); doc.line(cx, cy + 10 + chh, cx + cw, cy + 10 + chh);
    vals.forEach((v, i) => {
      const x = cx + i * bw + 2; const base = cy + 10 + chh;
      const hin = (v.in / mx) * chh; const hl = (v.lost / mx) * chh;
      doc.setFillColor(...(v.demo ? [153, 214, 208] : teal)); doc.rect(x, base - hin, bw - 4, hin, 'F');
      doc.setFillColor(...(v.demo ? [240, 170, 170] : [220, 38, 38])); doc.rect(x, base - hin - hl, bw - 4, hl, 'F');
      if (i % 2 === 0) { doc.setFontSize(7); doc.setTextColor(100, 116, 139); doc.text(new Date(`${ks[i]}T00:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' }), x + (bw - 4) / 2, base + 10, { align: 'center' }); }
    });
    doc.setFontSize(7.5); doc.setTextColor(100, 116, 139); doc.text('Teal = counted, red = lost. Pale bars are demo history.', cx, cy + chh + 34);
    // stock health table on the right
    const lowRows = items.filter((i) => ['low', 'crit', 'out', 'disc'].includes(A.itemStatus(i).key)).slice(0, 8).map((i) => [i.sku || i.id, latin(i.name), latin(q(i.stock, i.unit)), latin(q(i.min, i.unit)), A.itemStatus(i).label]);
    doc.setTextColor(15, 23, 42); doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.text('Needs attention', W / 2 + 10, cy); doc.setFont('helvetica', 'normal');
    doc.autoTable({ startY: cy + 8, margin: { left: W / 2 + 10, right: 36 }, head: [['SKU', 'Material', 'Stock', 'Reorder at', 'Status']], body: lowRows.length ? lowRows : [['-', 'All stock is healthy', '', '', '']], styles: { fontSize: 8, cellPadding: 3 }, headStyles: { fillColor: teal } });
    // sections
    for (const [k, label] of SECTIONS) {
      if (!chosen.has(k)) continue;
      const rows = d[k];
      doc.addPage();
      doc.setFillColor(15, 23, 42); doc.rect(0, 0, W, 40, 'F'); doc.setTextColor(255); doc.setFontSize(13); doc.setFont('helvetica', 'bold'); doc.text(latin(label), 36, 26); doc.setFont('helvetica', 'normal');
      doc.setFontSize(9); doc.text(`${rows.length} rows`, W - 36, 26, { align: 'right' });
      if (!rows.length) { doc.setTextColor(100); doc.text('No data in this range.', 36, 70); continue; }
      const cols = Object.keys(rows[0]);
      doc.autoTable({ startY: 54, head: [cols.map(latin)], body: rows.slice(0, 400).map((r) => cols.map((c) => latin(r[c]))), styles: { fontSize: 7, cellPadding: 2.5, overflow: 'linebreak' }, headStyles: { fillColor: teal, fontSize: 7 }, alternateRowStyles: { fillColor: [248, 250, 252] }, margin: { left: 24, right: 24 } });
    }
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) { doc.setPage(i); doc.setFontSize(7.5); doc.setTextColor(120); doc.text(`ARGUS · Team 64 electron-4s · page ${i} of ${pages}`, W / 2, doc.internal.pageSize.getHeight() - 14, { align: 'center' }); }
    doc.save(`ARGUS-report-${stamp()}.pdf`);
  }

  function csvLedger() {
    const rows = data().ledger;
    if (!rows.length) { toast('info', 'Nothing to export', 'The ledger is empty for this range.'); return; }
    const cols = Object.keys(rows[0]);
    const cell = (v) => { const t = String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const blob = new Blob([[cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `ARGUS-ledger-${stamp()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  const RULES = [
    ['Low stock', 'Any SKU at or below its reorder point', 'replenish'],
    ['Critical or out of stock', 'At or below half the reorder point', 'replenish'],
    ['Conveyor loss', 'No part seen within one takt time', 'conveyor'],
    ['Tray count mismatch', 'Ultrasonic count differs from records beyond ±3 mm', 'stack'],
    ['Unregistered RFID tag', 'A tag that is not linked to a material', 'stack'],
    ['Controller offline', 'No telemetry for 8 s', 'devices'],
    ['Sensor faults', 'Stuck IR beam, no echo, missing RFID / DHT11, weak Wi-Fi', 'devices'],
  ];

  PAGES.reports = {
    title: 'Reports', nav: 'Reports', icon: 'reports',
    build: () => `${hero('reports', 'Reporting', 'Reports and automated alerts', 'Download the full picture as an Excel workbook or a formatted PDF: inventory, replenishment plan, purchase orders, OEE, lots and the complete traceability ledger with event IDs.', 'var(--art-3)')}
      <div class="grid">
        ${kpi('rp2-ev', 'ledger', 'Ledger events in range')}
        ${kpi('rp2-lots', 'stack', 'Lots in range', 'info')}
        ${kpi('rp2-po', 'replenish', 'Purchase orders in range', 'info')}
        ${kpi('rp2-cloud', 'devices', 'Cloud database')}
        <div class="card c-7"><div class="card-h"><h2>Build a report</h2><span class="right"><div class="seg" id="rp2-range">${[['1', 'Today'], ['7', '7 days'], ['30', '30 days'], ['all', 'All']].map(([v, l]) => `<button type="button" data-r="${v}" class="${v === range ? 'on' : ''}">${l}</button>`).join('')}</div></span></div>
          <div class="check-list" id="rp2-secs">${SECTIONS.map(([k, l, d]) => `<label class="check"><input type="checkbox" value="${k}" ${chosen.has(k) ? 'checked' : ''}><span><b>${esc(l)}</b><span class="muted small">${esc(d)}</span></span></label>`).join('')}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px"><button class="btn" id="rp2-xlsx" type="button">${X.icon('download')}Excel workbook (.xlsx)</button><button class="btn sec" id="rp2-pdf" type="button">${X.icon('download')}PDF report</button><button class="btn ghost" id="rp2-csv" type="button">Ledger CSV</button></div>
          <p class="muted small" style="margin:0" id="rp2-note">Files are built in your browser from the live data; nothing is uploaded.</p></div>
        <div class="card c-5"><div class="card-h"><h2>Automated alerts</h2><span class="sub">on every open screen</span></div>
          <div class="stat-list">${RULES.map(([t, d, sec]) => `<div class="stat-row"><span>${esc(t)}<span class="sub2">${esc(d)}</span></span><b><a class="btn xs ghost" href="#/${sec}">View</a></b></div>`).join('')}</div>
          <p class="muted small" style="margin:8px 0 0">Channels: pop-up and sound on every screen, desktop notifications (enable on the Replenishment page), and the board's buzzer for line losses and tray mismatches.</p></div>
      </div>`,
    bind() {
      $('#rp2-range').onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; range = b.dataset.r; for (const x of $('#rp2-range').children) x.classList.toggle('on', x === b); this.update(); };
      $('#rp2-secs').onchange = (e) => { if (e.target.checked) chosen.add(e.target.value); else chosen.delete(e.target.value); };
      const run = (fn, label) => async (ev) => {
        const b = ev.currentTarget; b.disabled = true;
        try { await fn(); toast('ok', `${label} ready`, 'Check your downloads.'); } catch (e) { console.error(e); toast('bad', `${label} failed`, e.message); } finally { b.disabled = false; }
      };
      $('#rp2-xlsx').onclick = run(excel, 'Excel report');
      $('#rp2-pdf').onclick = run(pdf, 'PDF report');
      $('#rp2-csv').onclick = () => csvLedger();
    },
    update() {
      const d = data();
      setText('rp2-ev', d.ledger.length); setText('rp2-ev-f', 'with event IDs and timestamps');
      setText('rp2-lots', d.lots.length); setText('rp2-lots-f', 'open or created in range');
      setText('rp2-po', d.orders.length); setText('rp2-po-f', `${A.openOrders().length} still open`);
      const c = A.cloud;
      setText('rp2-cloud', c.state === 'ok' ? 'Connected' : c.state === 'nodb' ? 'API only' : c.state === 'checking' ? '…' : 'Not set up');
      setText('rp2-cloud-f', c.state === 'ok' ? `saved ${c.last ? X.ago(c.last) : 'soon'} · ${c.sent} events this session` : c.state === 'nodb' ? 'set DATABASE_URL in Vercel' : 'reports use live data');
    },
  };
});
