/* ARGUS analytics: OEE for the conveyor line, run history, daily production,
   consumption trends and predictive replenishment. */
'use strict';

(window.ARGUS_EXT = window.ARGUS_EXT || []).push((X) => {
  const { A, PAGES, P, esc, num, q, inrShort, dateTime, hero, kpi, setText, setHtml, tagHtml, $, S } = X;
  P.analytics = '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-7"/>';
  const pct = (v) => `${Math.round(num(v) * 100)}%`;
  const days = (n) => { const out = []; for (let i = n - 1; i >= 0; i--) out.push(A.dayKey(Date.now() - i * 86400000)); return out; };
  const short = (k) => { const d = new Date(`${k}T00:00:00`); return d.toLocaleDateString([], { day: 'numeric', month: 'short' }); };
  let trendItem = '';

  function meter(label, v, color, hint) {
    return `<div class="oee-row"><div class="oee-l"><b>${esc(label)}</b><span class="muted small">${esc(hint)}</span></div><div class="meter big"><i style="width:${Math.round(num(v) * 100)}%;background:${color}"></i></div><b class="oee-v">${pct(v)}</b></div>`;
  }

  function barChart(rows, { W = 600, H = 190, keys, colors, labels }) {
    const L = 34; const B = 22;
    const max = Math.max(4, ...rows.map((r) => keys.reduce((t, k) => t + num(r[k]), 0)));
    const nice = Math.ceil(max / 4) * 4;
    const y = (v) => H - B - (v / nice) * (H - B - 10);
    const bw = (W - L) / rows.length;
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = (nice / 4) * i; g += `<line class="grid-l" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="axis-t" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`; }
    rows.forEach((r, i) => {
      const x = L + i * bw + 3; const w = Math.max(3, bw - 6);
      let acc = 0;
      keys.forEach((k, j) => {
        const v = num(r[k]); if (!v) return;
        const y0 = y(acc); const y1 = y(acc + v); acc += v;
        g += `<rect x="${x}" y="${y1}" width="${w}" height="${Math.max(1, y0 - y1 - (j ? 2 : 0))}" rx="3" fill="${colors[j]}" ${r.demo ? 'opacity=".45"' : ''} data-tip="${esc(`${r.label}${r.demo ? ' (demo history)' : ''}: ${keys.map((kk, jj) => `${num(r[kk])} ${labels[jj]}`).join(', ')}`)}"/>`;
      });
      if (i % 2 === 0 || rows.length < 10) g += `<text class="axis-t" x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${esc(r.short)}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img">${g}</svg>`;
  }

  function lineChart(series, fc, { W = 600, H = 190, unit }) {
    const L = 40; const B = 22;
    const all = [...series.map((s) => s.v), ...fc.map((s) => s.v)];
    const max = Math.max(1, ...all) * 1.15;
    const n = series.length + fc.length;
    const x = (i) => L + (i / Math.max(1, n - 1)) * (W - L - 10);
    const y = (v) => H - B - (v / max) * (H - B - 10);
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = (max / 4) * i; g += `<line class="grid-l" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="axis-t" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v >= 100 ? Math.round(v) : v.toFixed(1)}</text>`; }
    const pts = series.map((s, i) => `${x(i)},${y(s.v)}`).join(' ');
    g += `<polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>`;
    if (fc.length) {
      const start = series.length - 1;
      const fpts = [`${x(start)},${y(series[start].v)}`, ...fc.map((s, i) => `${x(start + 1 + i)},${y(s.v)}`)].join(' ');
      g += `<polyline points="${fpts}" fill="none" stroke="var(--art-3)" stroke-width="2" stroke-dasharray="5 5"/>`;
      g += `<rect x="${x(start)}" y="6" width="${W - 10 - x(start)}" height="${H - B - 6}" fill="var(--art-3)" opacity=".06"/><text class="axis-t" x="${x(start) + 6}" y="18">forecast</text>`;
    }
    series.forEach((s, i) => { g += `<circle cx="${x(i)}" cy="${y(s.v)}" r="${s.demo ? 3 : 4}" fill="${s.demo ? 'var(--surface)' : 'var(--accent)'}" stroke="var(--accent)" stroke-width="2" data-tip="${esc(`${s.label}${s.demo ? ' (demo history)' : ''}: ${q(s.v, unit)}`)}"/>`; if (i % 2 === 0) g += `<text class="axis-t" x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(s.short)}</text>`; });
    fc.forEach((s, i) => { g += `<circle cx="${x(series.length + i)}" cy="${y(s.v)}" r="3" fill="var(--art-3)" data-tip="${esc(`${s.label} forecast: ${q(s.v, unit)}`)}"/>`; });
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img">${g}</svg>`;
  }

  function spark(vals) {
    if (!vals.length) return '';
    const W = 90; const H = 24; const max = Math.max(1e-6, ...vals);
    const pts = vals.map((v, i) => `${(i / Math.max(1, vals.length - 1)) * W},${H - 2 - (v / max) * (H - 4)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="1.6"/></svg>`;
  }

  PAGES.analytics = {
    title: 'Analytics', nav: 'Analytics', icon: 'analytics',
    build: () => {
      const items = Object.values(S().items).filter((i) => num(i.dailyUse) > 0).sort((a, b) => a.name.localeCompare(b.name));
      if (!trendItem || !S().items[trendItem]) trendItem = S().filament.itemId || (items[0] && items[0].id) || '';
      return `${hero('analytics', 'Insights', 'Production and consumption analytics', 'Overall equipment effectiveness for the conveyor line, run-by-run history, daily output and losses, consumption trends per material and a learned forecast that tells you when to reorder.', 'var(--art-1)')}
      <div class="grid">
        ${kpi('an-oee', 'analytics', 'OEE (current / last run)')}
        ${kpi('an-out', 'conveyor', 'Good output today', 'info')}
        ${kpi('an-loss', 'lost', 'Loss rate (14 days)', 'bad')}
        ${kpi('an-risk', 'replenish', 'Stock-outs within lead time', 'warn')}
        <div class="card c-5"><div class="card-h"><h2>OEE breakdown</h2><span class="sub" id="an-oee-sub"></span></div>
          <div id="an-oee-m"></div>
          <p class="muted small" style="margin:6px 0 0">OEE = Availability × Performance × Quality. Availability counts belt-stopped time as downtime, Performance compares parts seen with takt slots, Quality removes QC rejects.</p></div>
        <div class="card c-7"><div class="card-h"><h2>Production runs</h2><span class="sub">last 20</span></div>
          <div class="table-wrap h-sm"><table class="t"><thead><tr><th>Run</th><th class="num">Minutes</th><th class="num">Tracked</th><th class="num">Lost</th><th class="num">Rejects</th><th style="min-width:130px">OEE</th></tr></thead><tbody id="an-runs"></tbody></table></div></div>
        <div class="card c-6"><div class="card-h"><h2>Daily conveyor output</h2><span class="right legend"><span><i style="background:var(--accent)"></i>Counted</span><span><i style="background:var(--crit)"></i>Lost</span><span><i style="background:var(--warn)"></i>Rejected</span></span></div><div class="chart" id="an-daily"></div><div class="muted small" id="an-demo"></div></div>
        <div class="card c-6"><div class="card-h"><h2>Consumption trend</h2><span class="right"><select id="an-item" aria-label="Material">${items.map((i) => `<option value="${esc(i.id)}" ${i.id === trendItem ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></span></div><div class="chart" id="an-trend"></div><div class="muted small" id="an-trend-f"></div></div>
        <div class="card c-12"><div class="card-h"><h2>Predictive replenishment</h2><span class="sub">usage learned from history, 95 % service level</span></div>
          <div class="table-wrap h-lg"><table class="t"><thead><tr><th>Material</th><th class="num">Stock</th><th class="num">Use / day</th><th>14-day usage</th><th class="num">Trend</th><th class="num">Safety stock</th><th class="num">Reorder point</th><th>Runs out</th><th>Order by</th><th class="num">Suggested</th></tr></thead><tbody id="an-pred"></tbody></table></div></div>
        <div class="card c-6"><div class="card-h"><h2>Inventory value by industry</h2></div><div id="an-val"></div></div>
        <div class="card c-6"><div class="card-h"><h2>Top consumption (7 days)</h2></div><div id="an-top"></div></div>
      </div>`;
    },
    bind() { $('#an-item').onchange = (e) => { trendItem = e.target.value; this.update(); }; },
    update() {
      const s = S(); const r = s.conveyor.run;
      const cur = A.oee(r);
      const last = s.runs && s.runs[0];
      const o = cur || (last ? { availability: last.a, performance: last.p, quality: last.q, oee: last.oee } : null);
      setText('an-oee', o ? pct(o.oee) : '–');
      setText('an-oee-f', cur ? `run #${r.no}${r.active ? ' (live)' : ''}` : last ? `run #${last.no}` : 'start a production run');
      setText('an-oee-sub', o ? (o.oee >= 0.85 ? 'world class (≥ 85 %)' : o.oee >= 0.6 ? 'typical (60-85 %)' : 'needs attention (< 60 %)') : '');
      setHtml('an-oee-m', o ? `${meter('Availability', o.availability, 'var(--accent)', 'belt running / planned time')}${meter('Performance', o.performance, 'var(--art-2)', 'parts seen / takt slots')}${meter('Quality', o.quality, 'var(--art-3)', 'good parts / parts seen')}<div class="oee-total"><span>OEE</span><b>${pct(o.oee)}</b></div>` : '<p class="muted">No run yet. Start one on the Conveyor page.</p>');
      const h = s.hist || {};
      const todayK = A.dayKey(Date.now());
      const td = h[todayK] || { in: 0, rej: 0, lost: 0 };
      setText('an-out', Math.max(0, num(td.in) - num(td.rej))); setText('an-out-f', `${num(td.in)} counted, ${num(td.rej)} rejected`);
      const ks = days(14);
      const tot = ks.reduce((t, k) => ({ in: t.in + num(h[k] && h[k].in), lost: t.lost + num(h[k] && h[k].lost) }), { in: 0, lost: 0 });
      setText('an-loss', tot.in + tot.lost ? `${((tot.lost / (tot.in + tot.lost)) * 100).toFixed(1)}%` : '–'); setText('an-loss-f', `${tot.lost} lost of ${tot.in + tot.lost} takt slots`);
      // runs
      const runs = [...(r.active ? [{ no: r.no, start: r.startedAt, stop: Date.now(), tracked: r.tracked, lost: r.lost, rejects: num(r.rejects), oee: cur ? cur.oee : 1, live: true }] : []), ...(s.runs || [])];
      setHtml('an-runs', runs.length ? runs.map((x) => `<tr><td class="mono">#${x.no}${x.live ? ' ' + tagHtml('ok', 'live') : ''}<span class="sub2">${esc(dateTime(x.start))}</span></td><td class="num">${A.round((x.stop - x.start) / 60000, 1)}</td><td class="num">${x.tracked}</td><td class="num">${x.lost}</td><td class="num">${x.rejects || 0}</td><td><div class="meter ${x.oee < 0.6 ? 'bad' : x.oee < 0.85 ? 'warn' : ''}" style="display:inline-block;width:70px;vertical-align:middle"><i style="width:${Math.round(x.oee * 100)}%"></i></div> <b>${pct(x.oee)}</b></td></tr>`).join('') : '<tr><td colspan="6" class="muted" style="text-align:center;padding:16px">No runs yet.</td></tr>');
      // daily output
      const rows = ks.map((k) => ({ label: short(k), short: String(new Date(`${k}T00:00:00`).getDate()), in: Math.max(0, num(h[k] && h[k].in) - num(h[k] && h[k].rej)), lost: num(h[k] && h[k].lost), rej: num(h[k] && h[k].rej), demo: !!(h[k] && h[k].demo) }));
      setHtml('an-daily', barChart(rows, { keys: ['in', 'lost', 'rej'], colors: ['var(--accent)', 'var(--crit)', 'var(--warn)'], labels: ['good', 'lost', 'rejected'] }));
      const demoN = rows.filter((x) => x.demo).length;
      setText('an-demo', demoN ? `Faded bars are ${demoN} days of demo history created when ARGUS was first set up; real days replace them as the line runs.` : '');
      // trend
      const it = s.items[trendItem];
      if (it) {
        const ser = ks.map((k) => ({ label: short(k), short: String(new Date(`${k}T00:00:00`).getDate()), v: num(h[k] && h[k].cons[it.id]), demo: !!(h[k] && h[k].demo) }));
        const f = A.forecast(it);
        const fc = [1, 2, 3, 4, 5, 6, 7].map((i) => ({ label: short(A.dayKey(Date.now() + i * 86400000)), v: A.round(f.rate * (1 + num(f.trend) * 0.1 * i / 7), 2) }));
        setHtml('an-trend', lineChart(ser, fc, { unit: it.unit }));
        setText('an-trend-f', `Learned usage ${q(f.rate, it.unit)}/day${Number.isFinite(f.days) ? `, ${f.days.toFixed(1)} days of cover` : ''}. Hollow points are demo history; dashed line is the 7-day forecast.`);
      }
      // predictions
      const preds = Object.values(s.items).filter((i) => !i.scrap && num(i.min) > 0).map((i) => ({ i, f: A.forecast(i), u: A.usageStats(i) }));
      preds.sort((a, b) => (a.f.days || 1e9) - (b.f.days || 1e9));
      const risk = preds.filter((p) => Number.isFinite(p.f.days) && p.f.days <= num(p.i.leadDays) && !p.f.onOrder).length;
      setText('an-risk', risk); setText('an-risk-f', risk ? 'run out before a new order arrives' : 'all covered');
      setHtml('an-pred', preds.map(({ i, f, u }) => {
        const tr = num(f.trend);
        const out = f.stockoutTs ? new Date(f.stockoutTs).toLocaleDateString([], { day: 'numeric', month: 'short' }) : '–';
        const ob = f.orderBy ? (f.orderBy <= Date.now() ? '<span class="neg">now</span>' : new Date(f.orderBy).toLocaleDateString([], { day: 'numeric', month: 'short' })) : '–';
        return `<tr><td class="name">${esc(i.name)}<span class="sub2 mono">${esc(i.sku || i.id)}</span></td><td class="num"><b>${esc(q(i.stock, i.unit))}</b></td><td class="num">${esc(q(A.round(f.rate, 2), i.unit))}</td><td>${spark(u.series)}</td>
          <td class="num ${tr > 0.1 ? 'neg' : tr < -0.1 ? 'pos' : ''}">${Math.abs(tr) < 0.02 ? 'flat' : `${tr > 0 ? '▲' : '▼'} ${Math.round(Math.abs(tr) * 100)}%`}</td>
          <td class="num">${esc(q(A.round(f.safety, 1), i.unit))}</td><td class="num">${esc(q(A.round(Math.max(f.rop, num(i.min)), 1), i.unit))}</td><td>${out}</td><td>${ob}</td><td class="num">${f.suggest ? `<b>${esc(q(f.suggest, i.unit))}</b>` : f.onOrder ? tagHtml('info', 'on order') : '<span class="muted">–</span>'}</td></tr>`;
      }).join(''));
      // value by industry
      const byInd = {};
      for (const i of Object.values(s.items)) byInd[i.industry] = num(byInd[i.industry]) + num(i.stock) * num(i.unitCost);
      const vmax = Math.max(1, ...Object.values(byInd));
      setHtml('an-val', Object.entries(byInd).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="hbar"><span>${esc(k)}</span><div class="meter"><i style="width:${(v / vmax) * 100}%"></i></div><b>${esc(inrShort(v))}</b></div>`).join(''));
      // top consumption 7 days (by value)
      const k7 = days(7); const cons = {};
      for (const k of k7) for (const [id, v] of Object.entries((h[k] && h[k].cons) || {})) cons[id] = num(cons[id]) + num(v);
      const top = Object.entries(cons).map(([id, v]) => ({ it: s.items[id], v })).filter((x) => x.it).map((x) => ({ ...x, val: x.v * num(x.it.unitCost) })).sort((a, b) => b.val - a.val).slice(0, 7);
      const tmax = Math.max(1, ...top.map((x) => x.val));
      setHtml('an-top', top.map((x) => `<div class="hbar"><span>${esc(x.it.name)}</span><div class="meter"><i style="width:${(x.val / tmax) * 100}%;background:var(--art-2)"></i></div><b>${esc(q(A.round(x.v, 1), x.it.unit))}</b></div>`).join('') || '<p class="muted">No consumption yet.</p>');
    },
  };
});
