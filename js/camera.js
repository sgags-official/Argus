/*
  ARGUS camera counter.

  Phone camera tab: the phone's camera counts items in view and sends the count
  to the dashboard over MQTT. Two ways to count:
    AI objects       COCO-SSD (TensorFlow.js, runs on the phone) finds everyday
                     objects (bottles, cups, scissors, phones, books ...) and
                     counts each kind.
    Parts on a sheet Classic image processing for any small part (washers, PCBs,
                     acrylic offcuts ...) laid on a plain contrasting sheet:
                     threshold (Otsu) -> clean-up -> connected shapes -> count.
  Live view tab: the laptop / dashboard screen shows the latest photo, counts
  and history.

  MQTT topics under <prefix> (default argus/team64), same broker as the dashboard:
    vision       retained  {"v":1,"device","mode":"ai"|"parts","label","sku","counts":{name:n},"total","ts"}
    vision/snap  retained  JPEG data URL of the latest photo with boxes drawn
    vision/log   not kept  same JSON as vision plus "thumb" (small JPEG), one per send
*/
'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = ['#14b8a6', '#f59e0b', '#6366f1', '#ef4444', '#22c55e', '#ec4899', '#0ea5e9', '#a855f7', '#84cc16', '#f97316'];
  const colorOf = (() => { const m = new Map(); return (k) => { if (!m.has(k)) m.set(k, COLORS[m.size % COLORS.length]); return m.get(k); }; })();
  const COCO = ['person', 'bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat', 'traffic light', 'fire hydrant', 'stop sign', 'parking meter', 'bench', 'bird', 'cat', 'dog', 'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra', 'giraffe', 'backpack', 'umbrella', 'handbag', 'tie', 'suitcase', 'frisbee', 'skis', 'snowboard', 'sports ball', 'kite', 'baseball bat', 'baseball glove', 'skateboard', 'surfboard', 'tennis racket', 'bottle', 'wine glass', 'cup', 'fork', 'knife', 'spoon', 'bowl', 'banana', 'apple', 'sandwich', 'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake', 'chair', 'couch', 'potted plant', 'bed', 'dining table', 'toilet', 'tv', 'laptop', 'mouse', 'remote', 'keyboard', 'cell phone', 'microwave', 'oven', 'toaster', 'sink', 'refrigerator', 'book', 'clock', 'vase', 'scissors', 'teddy bear', 'hair drier', 'toothbrush'];

  /* ---------------- settings (shared with the dashboard) ---------------- */
  const settings = (() => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('argus.settings') || '{}'); } catch { /* ignore */ }
    const s = { broker: saved.broker || 'wss://broker.hivemq.com:8884/mqtt', username: saved.username || '', password: saved.password || '', prefix: saved.prefix || 'argus/team64' };
    const q = new URLSearchParams(location.search);
    if (q.get('broker')) s.broker = q.get('broker');
    if (q.get('prefix')) s.prefix = q.get('prefix');
    s.prefix = s.prefix.replace(/\/+$/, '');
    return s;
  })();
  const T = (sub) => `${settings.prefix}/${sub}`;

  const PREF_KEY = 'argus.cam';
  const prefs = {
    mode: 'ai', conf: 50, only: '', sku: '', custom: '', polarity: 'auto', minsz: 6, split: true, edge: true,
    devname: `Phone ${Math.floor(Math.random() * 90 + 10)}`, facing: 'environment', autoSend: false,
  };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREF_KEY) || '{}')); } catch { /* ignore */ }
  const savePrefs = () => localStorage.setItem(PREF_KEY, JSON.stringify(prefs));

  let toastTimer = 0;
  function toast(text) {
    const t = $('#toast'); t.textContent = text; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
  }

  /* ---------------- MQTT ---------------- */
  let client = null;
  let items = []; // inventory items from the dashboard's retained state
  function setPill(cls, text) { const p = $('#pill-mqtt'); p.className = `pill hide-sm ${cls}`; p.lastElementChild.textContent = text; }
  function connect() {
    if (typeof mqtt === 'undefined') { setPill('bad', 'No MQTT'); return; }
    client = mqtt.connect(settings.broker, {
      clientId: `argus-cam-${Math.random().toString(16).slice(2, 10)}`,
      username: settings.username || undefined, password: settings.password || undefined,
      clean: true, keepalive: 30, reconnectPeriod: 3000, connectTimeout: 10000,
    });
    client.on('connect', () => {
      setPill('ok', 'Live');
      client.subscribe([T('vision'), T('vision/snap'), T('vision/log'), T('state')], { qos: 0 });
    });
    client.on('reconnect', () => setPill('warn', 'Reconnecting'));
    client.on('offline', () => setPill('bad', 'Offline'));
    client.on('error', () => setPill('bad', 'Error'));
    client.on('message', (t, p) => onMessage(t.slice(settings.prefix.length + 1), p.toString()));
  }
  function onMessage(sub, text) {
    if (sub === 'vision/snap') { live.snap = text.startsWith('data:image/') ? text : ''; renderLive(); return; }
    let d; try { d = JSON.parse(text); } catch { return; }
    if (sub === 'state') { setItems(d); return; }
    if (sub === 'vision' && d && d.counts) { live.cur = d; renderLive(); return; }
    if (sub === 'vision/log' && d && d.counts) { live.sends++; addHistory(d); renderLive(); }
  }
  function publish(sub, payload, retain) {
    if (!client || !client.connected) return false;
    client.publish(T(sub), typeof payload === 'string' ? payload : JSON.stringify(payload), { qos: 0, retain });
    return true;
  }

  function setItems(state) {
    if (!state || !state.items) return;
    items = Object.values(state.items)
      .filter((i) => i && i.name && !i.scrap && i.method !== 'roller')
      .map((i) => ({ id: i.id, sku: i.sku || i.id, name: i.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    fillSkus();
  }
  function fillSkus() {
    const sel = $('#sku');
    const opts = items.map((i) => `<option value="${esc(i.id)}">${esc(i.name)} · ${esc(i.sku)}</option>`).join('');
    sel.innerHTML = `${opts}<option value="__custom">Something else (type a name)</option>`;
    sel.value = items.some((i) => i.id === prefs.sku) ? prefs.sku : (prefs.sku === '__custom' || !items.length ? '__custom' : items[0].id);
    $('#custom-wrap').hidden = sel.value !== '__custom';
  }
  function currentLabel() {
    if (prefs.mode === 'ai') return { label: prefs.only ? prefs.only : 'AI objects', sku: null };
    if (prefs.sku !== '__custom') {
      const it = items.find((i) => i.id === prefs.sku);
      if (it) return { label: it.name, sku: it.sku, itemId: it.id };
    }
    return { label: (prefs.custom || 'Parts').trim(), sku: null };
  }

  /* ================= PHONE CAMERA ================= */
  const video = $('#video');
  const overlay = $('#overlay');
  const work = document.createElement('canvas'); // small frame for parts mode
  let stream = null;
  let running = false;
  let frozen = false;
  let model = null;
  let modelLoading = null;
  let last = { counts: {}, boxes: [] }; // last processed frame
  const histFrames = []; // recent per-frame counts, for a steady number
  let stable = {};
  let fpsT = 0; let fpsN = 0;

  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(`load ${src}`)); document.head.appendChild(s); });
  }
  function loadModel() {
    if (model) return Promise.resolve(model);
    if (modelLoading) return modelLoading;
    modelLoading = (async () => {
      stageMsg('Loading the AI model (about 18 MB, first time only)…');
      if (typeof tf === 'undefined') await loadScript('js/vendor/tf.min.js');
      if (typeof cocoSsd === 'undefined') await loadScript('js/vendor/coco-ssd.min.js');
      try { await tf.setBackend('webgl'); } catch { /* falls back to cpu */ }
      await tf.ready();
      try { model = await cocoSsd.load({ base: 'lite_mobilenet_v2', modelUrl: 'models/ssdlite/model.json' }); }
      catch { model = await cocoSsd.load({ base: 'lite_mobilenet_v2' }); } // Google's copy
      stageMsg('');
      return model;
    })();
    modelLoading.catch((e) => { modelLoading = null; stageMsg(`Could not load the AI model: ${e.message}. Use "Parts on a sheet" instead.`); });
    return modelLoading;
  }
  function stageMsg(text) { const m = $('#stage-msg'); m.hidden = !text; m.innerHTML = text; }

  async function startCamera() {
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      stageMsg('The camera needs a secure page. Open the https:// (Vercel) address of the dashboard, not a plain http:// one.');
      return;
    }
    stopCamera();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: prefs.facing }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    } catch (e) {
      stageMsg(`Camera blocked: ${esc(e.message || e.name)}. Allow camera access for this site in the browser settings, then try again.`);
      return;
    }
    video.srcObject = stream;
    await video.play().catch(() => {});
    frozen = false; running = true;
    $('#btn-start').textContent = 'Stop camera';
    $('#btn-freeze').disabled = false; $('#btn-freeze').textContent = 'Freeze';
    $('#btn-send').disabled = false;
    $('#fps').hidden = false; $('#big-total').hidden = false;
    stageMsg('');
    if (prefs.mode === 'ai') loadModel().catch(() => {});
    loop();
  }
  function stopCamera() {
    running = false;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; video.srcObject = null;
    $('#btn-start').textContent = 'Start camera';
    $('#btn-freeze').disabled = true; $('#btn-send').disabled = true;
    $('#fps').hidden = true; $('#big-total').hidden = true;
    clearOverlay();
  }

  async function loop() {
    while (running) {
      const t0 = performance.now();
      if (!frozen && video.readyState >= 2 && video.videoWidth) {
        try {
          if (prefs.mode === 'ai') { if (model) last = await detectAI(); }
          else last = countParts();
          pushFrame(last.counts);
          draw();
          fpsN++;
          if (t0 - fpsT > 1000) { $('#fps').textContent = `${fpsN} fps · ${prefs.mode === 'ai' ? (model ? 'AI' : 'loading') : 'parts'}`; fpsN = 0; fpsT = t0; }
        } catch (e) { console.warn(e); }
      }
      const spent = performance.now() - t0;
      await new Promise((r) => setTimeout(r, Math.max(15, 110 - spent)));
    }
  }

  /* ---- AI objects (COCO-SSD) ---- */
  async function detectAI() {
    const preds = await model.detect(video, 40, prefs.conf / 100);
    const boxes = []; const counts = {};
    for (const p of preds) {
      if (prefs.only && p.class !== prefs.only) continue;
      counts[p.class] = (counts[p.class] || 0) + 1;
      const [x, y, w, h] = p.bbox;
      boxes.push({ x, y, w, h, label: p.class, text: `${p.class} ${Math.round(p.score * 100)}%`, n: 1 });
    }
    return { counts, boxes };
  }

  /* ---- Parts on a sheet (threshold + connected shapes) ---- */
  function countParts() {
    const W = 320; const H = Math.round((W * video.videoHeight) / video.videoWidth);
    work.width = W; work.height = H;
    const cx = work.getContext('2d', { willReadFrequently: true });
    cx.drawImage(video, 0, 0, W, H);
    const px = cx.getImageData(0, 0, W, H).data;
    const N = W * H;
    let g = new Uint8Array(N);
    for (let i = 0, j = 0; i < N; i++, j += 4) g[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
    g = boxBlur(g, W, H);
    // Otsu threshold
    const hist = new Uint32Array(256); for (let i = 0; i < N; i++) hist[g[i]]++;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, best = 0, thr = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue; const wF = N - wB; if (!wF) break;
      sumB += t * hist[t];
      const mB = sumB / wB, mF = (sum - sumB) / wF, v = wB * wF * (mB - mF) ** 2;
      if (v > best) { best = v; thr = t; }
    }
    let dark = prefs.polarity === 'dark';
    if (prefs.polarity === 'auto') { let below = 0; for (let t = 0; t <= thr; t++) below += hist[t]; dark = below < N / 2; }
    let m = new Uint8Array(N);
    for (let i = 0; i < N; i++) m[i] = dark ? (g[i] <= thr ? 1 : 0) : (g[i] > thr ? 1 : 0);
    m = morph(morph(m, W, H, false), W, H, true); // open: erode then dilate
    // connected shapes (8-neighbour)
    const lab = new Int32Array(N); const stack = new Int32Array(N); const comps = [];
    const minArea = Math.max(4, (prefs.minsz / 2000) * N);
    for (let s = 0; s < N; s++) {
      if (!m[s] || lab[s]) continue;
      const id = comps.length + 1; let sp = 0; stack[sp++] = s; lab[s] = id;
      let area = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
      while (sp) {
        const p = stack[--sp]; const x = p % W, y = (p / W) | 0; area++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx; if (xx < 0 || xx >= W) continue;
            const q = yy * W + xx; if (m[q] && !lab[q]) { lab[q] = id; stack[sp++] = q; }
          }
        }
      }
      comps.push({ area, x0, y0, x1, y1, edge: x0 === 0 || y0 === 0 || x1 === W - 1 || y1 === H - 1 });
    }
    let keep = comps.filter((c) => c.area >= minArea && !(prefs.edge && c.edge) && c.area < N * 0.6);
    // touching parts: a shape much bigger than the typical one counts as several
    const areas = keep.map((c) => c.area).sort((a, b) => a - b);
    const med = areas.length ? areas[Math.floor((areas.length - 1) / 2)] : 0;
    const sx = video.videoWidth / W, sy = video.videoHeight / H;
    const { label } = currentLabel();
    let total = 0; const boxes = [];
    keep = keep.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
    for (const c of keep) {
      const n = prefs.split && keep.length >= 3 && c.area > med * 1.6 ? Math.max(1, Math.round(c.area / med)) : 1;
      total += n;
      boxes.push({ x: c.x0 * sx, y: c.y0 * sy, w: (c.x1 - c.x0 + 1) * sx, h: (c.y1 - c.y0 + 1) * sy, label, text: n > 1 ? `×${n}` : '', n });
    }
    return { counts: total ? { [label]: total } : {}, boxes };
  }
  function boxBlur(src, W, H) {
    const tmp = new Uint8Array(src.length); const out = new Uint8Array(src.length);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; const l = x ? i - 1 : i; const r = x < W - 1 ? i + 1 : i;
      tmp[i] = (src[l] + src[i] + src[r]) / 3;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; const u = y ? i - W : i; const d = y < H - 1 ? i + W : i;
      out[i] = (tmp[u] + tmp[i] + tmp[d]) / 3;
    }
    return out;
  }
  function morph(src, W, H, dilate) {
    const out = new Uint8Array(src.length);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = dilate ? 0 : 1;
      for (let dy = -1; dy <= 1 && (dilate ? !v : v); dy++) {
        const yy = Math.min(H - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const xx = Math.min(W - 1, Math.max(0, x + dx)); const s = src[yy * W + xx];
          if (dilate && s) { v = 1; break; } if (!dilate && !s) { v = 0; break; }
        }
      }
      out[y * W + x] = v;
    }
    return out;
  }

  /* ---- steady count: most common value over the last 9 frames ---- */
  function pushFrame(counts) {
    histFrames.push(counts); if (histFrames.length > 9) histFrames.shift();
    const keys = new Set(); histFrames.forEach((c) => Object.keys(c).forEach((k) => keys.add(k)));
    const out = {};
    for (const k of keys) {
      const tally = new Map(); let bestV = 0, bestN = -1;
      for (const c of histFrames) { const v = c[k] || 0; tally.set(v, (tally.get(v) || 0) + 1); }
      for (const [v, n] of tally) if (n > bestN || (n === bestN && v > bestV)) { bestV = v; bestN = n; }
      if (bestV > 0) out[k] = bestV;
    }
    stable = out;
    renderCounts();
  }
  const totalOf = (c) => Object.values(c).reduce((a, b) => a + b, 0);
  function renderCounts() {
    const keys = Object.keys(stable).sort((a, b) => stable[b] - stable[a]);
    const tot = totalOf(stable);
    $('#big-total').textContent = tot;
    $('#counts').innerHTML = keys.length
      ? `<table class="counts">${keys.map((k) => `<tr><td><span class="sw" style="background:${colorOf(k)}"></span>${esc(k)}</td><td class="n">${stable[k]}</td></tr>`).join('')}<tr class="total"><td>Total</td><td class="n">${tot}</td></tr></table>`
      : `<div class="empty">${running ? (prefs.mode === 'ai' && !model ? 'Loading the AI model…' : 'Nothing counted yet.') : 'Camera is off.'}</div>`;
  }

  /* ---- drawing ---- */
  function fitRect(cw, ch, vw, vh) { const s = Math.min(cw / vw, ch / vh); return { s, ox: (cw - vw * s) / 2, oy: (ch - vh * s) / 2 }; }
  function clearOverlay() { const c = overlay.getContext('2d'); c.clearRect(0, 0, overlay.width, overlay.height); }
  function draw() {
    const r = overlay.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
    const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (overlay.width !== W || overlay.height !== H) { overlay.width = W; overlay.height = H; }
    const c = overlay.getContext('2d'); c.clearRect(0, 0, W, H);
    const f = fitRect(W, H, video.videoWidth, video.videoHeight);
    drawBoxes(c, last.boxes, f, dpr);
  }
  function drawBoxes(c, boxes, f, unit) {
    c.lineWidth = 2.5 * unit; c.font = `600 ${12 * unit}px system-ui, sans-serif`; c.textBaseline = 'top';
    boxes.forEach((b, i) => {
      const x = f.ox + b.x * f.s, y = f.oy + b.y * f.s, w = b.w * f.s, h = b.h * f.s;
      const col = colorOf(b.label);
      c.strokeStyle = col; c.strokeRect(x, y, w, h);
      const text = prefs.mode === 'parts' || !b.text ? `${i + 1}${b.text ? ` ${b.text}` : ''}` : b.text;
      const tw = c.measureText(text).width + 8 * unit;
      c.fillStyle = col; c.fillRect(x, Math.max(0, y - 16 * unit), tw, 16 * unit);
      c.fillStyle = '#fff'; c.fillText(text, x + 4 * unit, Math.max(0, y - 16 * unit) + 2 * unit);
    });
  }
  function snapshot(maxW, q) {
    const vw = video.videoWidth, vh = video.videoHeight; const W = Math.min(maxW, vw); const H = Math.round((W * vh) / vw);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.drawImage(video, 0, 0, W, H);
    drawBoxes(x, last.boxes, { s: W / vw, ox: 0, oy: 0 }, W / 480);
    return c.toDataURL('image/jpeg', q);
  }

  /* ---- send ---- */
  let lastSentKey = ''; let lastSentAt = 0;
  function send(manual) {
    if (!running || !video.videoWidth) return;
    const counts = { ...stable }; const { label, sku, itemId } = currentLabel();
    const msg = { v: 1, device: prefs.devname || 'Phone', mode: prefs.mode, label, sku, itemId: itemId || null, counts, total: totalOf(counts), ts: Date.now() };
    const key = JSON.stringify([msg.mode, msg.label, counts]);
    if (!manual && key === lastSentKey && Date.now() - lastSentAt < 15000) return;
    const okA = publish('vision', msg, true);
    if (!okA) { if (manual) toast('Not connected to the broker yet'); return; }
    publish('vision/snap', snapshot(480, 0.62), true);
    publish('vision/log', { ...msg, thumb: snapshot(160, 0.5) }, false);
    lastSentKey = key; lastSentAt = Date.now();
    if (manual) toast(`Sent: ${msg.total} item${msg.total === 1 ? '' : 's'}`);
  }
  setInterval(() => { if (prefs.autoSend && running && !frozen) send(false); }, 3000);

  /* ---- controls ---- */
  function setMode(m) {
    prefs.mode = m; savePrefs();
    document.querySelectorAll('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
    $('#opts-ai').hidden = m !== 'ai'; $('#opts-parts').hidden = m !== 'parts';
    $('#mode-help').textContent = m === 'ai'
      ? 'Finds and counts everyday objects (bottles, cups, phones, scissors, books, laptops and more) using an AI model that runs on this phone.'
      : 'For any part (washers, PCBs, offcuts): lay the parts apart on a plain sheet that contrasts with them (white paper for dark parts), hold the phone straight above.';
    histFrames.length = 0; last = { counts: {}, boxes: [] }; stable = {}; renderCounts(); clearOverlay();
    if (m === 'ai' && running) loadModel().catch(() => {});
  }
  function bind() {
    document.querySelectorAll('#mode button').forEach((b) => { b.onclick = () => setMode(b.dataset.m); });
    $('#btn-start').onclick = () => (running ? stopCamera() : startCamera());
    $('#btn-flip').onclick = () => { prefs.facing = prefs.facing === 'environment' ? 'user' : 'environment'; savePrefs(); if (running) startCamera(); };
    $('#btn-freeze').onclick = () => {
      frozen = !frozen;
      if (frozen) video.pause(); else { video.play().catch(() => {}); histFrames.length = 0; }
      $('#btn-freeze').textContent = frozen ? 'Resume' : 'Freeze';
    };
    $('#btn-send').onclick = () => send(true);
    const conf = $('#conf'); conf.value = prefs.conf; $('#conf-v').textContent = `${prefs.conf}%`;
    conf.oninput = () => { prefs.conf = +conf.value; $('#conf-v').textContent = `${prefs.conf}%`; savePrefs(); };
    const only = $('#only'); only.innerHTML += COCO.slice().sort().map((c) => `<option>${esc(c)}</option>`).join(''); only.value = prefs.only;
    only.onchange = () => { prefs.only = only.value; savePrefs(); histFrames.length = 0; };
    $('#sku').onchange = (e) => { prefs.sku = e.target.value; savePrefs(); $('#custom-wrap').hidden = prefs.sku !== '__custom'; histFrames.length = 0; };
    const custom = $('#custom'); custom.value = prefs.custom; custom.oninput = () => { prefs.custom = custom.value; savePrefs(); histFrames.length = 0; };
    const pol = $('#polarity'); pol.value = prefs.polarity; pol.onchange = () => { prefs.polarity = pol.value; savePrefs(); histFrames.length = 0; };
    const minsz = $('#minsz'); minsz.value = prefs.minsz;
    const showMin = () => { $('#minsz-v').textContent = `${(prefs.minsz / 20).toFixed(2)}% of view`; };
    showMin(); minsz.oninput = () => { prefs.minsz = +minsz.value; savePrefs(); showMin(); histFrames.length = 0; };
    const split = $('#split'); split.checked = prefs.split; split.onchange = () => { prefs.split = split.checked; savePrefs(); };
    const edge = $('#edge'); edge.checked = prefs.edge; edge.onchange = () => { prefs.edge = edge.checked; savePrefs(); };
    const dn = $('#devname'); dn.value = prefs.devname; dn.oninput = () => { prefs.devname = dn.value.slice(0, 24); savePrefs(); };
    const au = $('#auto-send'); au.checked = prefs.autoSend; au.onchange = () => { prefs.autoSend = au.checked; savePrefs(); if (au.checked) send(false); };
    try { setItems(JSON.parse(localStorage.getItem(`argus.v2.state.${settings.prefix}`) || 'null')); } catch { /* ignore */ }
    fillSkus();
    setMode(prefs.mode);
  }

  /* ================= LIVE VIEW ================= */
  const HIST_KEY = `argus.cam.hist.${settings.prefix}`;
  const live = { cur: null, snap: '', sends: 0, hist: [] };
  try { live.hist = JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); } catch { live.hist = []; }
  function addHistory(d) {
    live.hist.unshift({ ts: d.ts || Date.now(), device: String(d.device || '').slice(0, 24), mode: d.mode, label: String(d.label || '').slice(0, 60), sku: d.sku || '', counts: d.counts, total: +d.total || 0, thumb: typeof d.thumb === 'string' && d.thumb.startsWith('data:image/') ? d.thumb : '' });
    if (live.hist.length > 40) live.hist.length = 40;
    try { localStorage.setItem(HIST_KEY, JSON.stringify(live.hist)); } catch { live.hist.length = 10; }
  }
  const ago = (ts) => { const s = Math.max(0, Math.round((Date.now() - ts) / 1000)); return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(ts).toLocaleString(); };
  const countsLine = (c) => Object.entries(c || {}).map(([k, v]) => `${v} ${k}`).join(', ') || 'nothing';
  function renderLive() {
    const d = live.cur;
    const img = $('#live-img');
    if (live.snap) { if (img.getAttribute('src') !== live.snap) img.src = live.snap; img.hidden = false; } else img.hidden = true;
    $('#live-msg').hidden = !!(live.snap || d);
    if (d) {
      const c = d.counts || {}; const keys = Object.keys(c).sort((a, b) => c[b] - c[a]);
      $('#k-total').textContent = +d.total || totalOf(c); $('#k-kinds').textContent = keys.length;
      $('#live-total').hidden = false; $('#live-total').textContent = +d.total || totalOf(c);
      $('#live-src').textContent = `${d.device || 'Phone'} · ${d.mode === 'parts' ? 'parts on a sheet' : 'AI objects'}${d.sku ? ` · ${d.sku}` : ''}`;
      $('#live-counts').innerHTML = keys.length
        ? `<table class="counts">${keys.map((k) => `<tr><td><span class="sw" style="background:${colorOf(k)}"></span>${esc(k)}</td><td class="n">${+c[k]}</td></tr>`).join('')}</table>`
        : '<div class="empty">The phone sees nothing to count.</div>';
    }
    $('#k-sends').textContent = live.sends;
    $('#hist').innerHTML = live.hist.length
      ? live.hist.map((h) => `<div class="it">${h.thumb ? `<img src="${esc(h.thumb)}" alt="">` : ''}<div><b>${h.total} · ${esc(h.label)}</b><div>${esc(countsLine(h.counts))}</div><div class="muted">${esc(h.device)} · ${new Date(h.ts).toLocaleTimeString()}</div></div></div>`).join('')
      : '<div class="empty">Counts will appear here.</div>';
    tickAge();
  }
  function tickAge() { $('#live-age').textContent = live.cur && live.cur.ts ? `from ${live.cur.device || 'phone'}, ${ago(live.cur.ts)}` : ''; }
  setInterval(tickAge, 1000);
  function exportCsv() {
    const rows = [['time', 'device', 'mode', 'label', 'sku', 'total', 'counts']];
    for (const h of live.hist) rows.push([new Date(h.ts).toISOString(), h.device, h.mode, h.label, h.sku, h.total, countsLine(h.counts)]);
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `argus-camera-counts-${Date.now()}.csv`; a.click();
  }

  /* ================= tabs ================= */
  function show(view) {
    $('#view-cam').hidden = view !== 'cam'; $('#view-live').hidden = view !== 'live';
    $('#tab-cam').classList.toggle('on', view === 'cam'); $('#tab-live').classList.toggle('on', view === 'live');
    if (view !== 'cam' && running) stopCamera();
    history.replaceState(null, '', `${location.pathname}${(() => { const q = new URLSearchParams(location.search); q.set('view', view); return `?${q}`; })()}`);
  }

  bind();
  $('#tab-cam').onclick = () => show('cam');
  $('#tab-live').onclick = () => show('live');
  $('#btn-csv').onclick = exportCsv;
  $('#btn-clear').onclick = () => { live.hist = []; localStorage.removeItem(HIST_KEY); renderLive(); };
  const q = new URLSearchParams(location.search).get('view');
  const phone = matchMedia('(pointer: coarse)').matches && innerWidth < 900;
  show(q === 'cam' || q === 'live' ? q : phone ? 'cam' : 'live');
  renderLive();
  connect();
})();
