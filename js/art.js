/* ARGUS hero illustrations: one animated SVG per section. Colours come from CSS variables,
   so they follow light and dark mode. Animations stop when the user prefers reduced motion. */
'use strict';

(function () {
  const css = `
  .art * { transform-box: fill-box; }
  .art .stroke { fill: none; stroke: var(--art-line); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .art .soft { fill: var(--art-soft); }
  .art .card { fill: var(--art-fill); stroke: var(--art-line); stroke-width: 1.5; }
  .art .a1 { fill: var(--art-1); } .art .a2 { fill: var(--art-2); } .art .a3 { fill: var(--art-3); }
  .art .s1 { stroke: var(--art-1); } .art .s2 { stroke: var(--art-2); } .art .s3 { stroke: var(--art-3); }
  .art .spin { animation: art-spin 6s linear infinite; transform-box: view-box; transform-origin: 0 0; }
  .art .spin-fast { animation: art-spin 1.6s linear infinite; transform-box: view-box; transform-origin: 0 0; }
  .art .spin-rev { animation: art-spin 9s linear infinite reverse; transform-box: view-box; transform-origin: 0 0; }
  .art .dash { stroke-dasharray: 6 8; animation: art-dash 1.2s linear infinite; }
  .art .dash-slow { stroke-dasharray: 4 10; animation: art-dash 2.4s linear infinite; }
  .art .blink { animation: art-blink 1.6s ease-in-out infinite; }
  .art .bob { animation: art-bob 3.2s ease-in-out infinite; }
  .art .ping { animation: art-ping 2.4s ease-out infinite; transform-origin: center; }
  .art .box { animation: art-belt 6s linear infinite; }
  .art .beam { animation: art-beam 3s linear infinite; }
  .art .drop { animation: art-drop 5.6s cubic-bezier(.3,.6,.3,1) infinite; }
  .art .bar-drain { animation: art-drain 6s ease-in-out infinite; transform-origin: bottom; }
  .art .slide { animation: art-slide 5s linear infinite; }
  .art .pop { animation: art-pop 3s ease-in-out infinite; transform-origin: center; }
  .art .sweep { animation: art-spin 4s linear infinite; transform-origin: 50% 100%; }
  .art .flow { animation: art-flow 2.2s linear infinite; }
  @keyframes art-spin { to { transform: rotate(360deg); } }
  @keyframes art-dash { to { stroke-dashoffset: -28; } }
  @keyframes art-blink { 0%,100% { opacity: .25; } 50% { opacity: 1; } }
  @keyframes art-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
  @keyframes art-ping { 0% { transform: scale(.4); opacity: .9; } 100% { transform: scale(1.6); opacity: 0; } }
  @keyframes art-belt { from { transform: translateX(-120px); } to { transform: translateX(380px); } }
  @keyframes art-beam { 0%, 38%, 62%, 100% { opacity: .2; } 45%, 55% { opacity: 1; } }
  @keyframes art-drop { 0% { transform: translateY(-70px); opacity: 0; } 12% { opacity: 1; } 22%, 86% { transform: translateY(0); opacity: 1; } 100% { transform: translateY(0); opacity: 0; } }
  @keyframes art-drain { 0%, 100% { transform: scaleY(1); } 45% { transform: scaleY(.22); } 60% { transform: scaleY(.22); } }
  @keyframes art-slide { from { transform: translateX(0); } to { transform: translateX(-96px); } }
  @keyframes art-pop { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.08); } }
  @keyframes art-flow { from { transform: translateX(0); } to { transform: translateX(60px); } }
  @media (prefers-reduced-motion: reduce) { .art * { animation: none !important; } }
  `;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const W = (inner) => `<svg class="art" viewBox="0 0 460 196" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid meet">${inner}</svg>`;

  const ART = {};

  ART.overview = W(`
    <g transform="translate(230 98)">
      <circle r="78" class="stroke" opacity=".35"/>
      <circle r="54" class="stroke" opacity=".5"/>
      <circle r="30" class="stroke" opacity=".7"/>
      <g class="spin" style="animation-duration:5s"><path d="M0 0 L0 -78 A78 78 0 0 1 55 -55 Z" class="a1" opacity=".18"/><line x1="0" y1="0" x2="0" y2="-78" class="s1" stroke-width="2"/></g>
      <circle r="13" class="a1"/><circle r="6" fill="var(--art-fill)"/><circle r="3" class="a1"/>
    </g>
    <g class="stroke dash-slow" opacity=".7"><path d="M230 98 L86 52"/><path d="M230 98 L380 46"/><path d="M230 98 L100 156"/><path d="M230 98 L372 152"/></g>
    <g class="bob"><rect x="52" y="34" width="68" height="36" rx="9" class="card"/><rect x="62" y="50" width="16" height="10" rx="2" class="a1"/><rect x="82" y="50" width="16" height="10" rx="2" class="a1" opacity=".6"/><line x1="60" y1="64" x2="112" y2="64" class="stroke"/></g>
    <g class="bob" style="animation-delay:.6s"><rect x="346" y="28" width="68" height="36" rx="9" class="card"/><rect x="358" y="48" width="44" height="4" rx="2" class="a2"/><rect x="358" y="42" width="44" height="4" rx="2" class="a2" opacity=".7"/><rect x="358" y="36" width="44" height="4" rx="2" class="a2" opacity=".45"/></g>
    <g class="bob" style="animation-delay:1.1s"><rect x="66" y="138" width="68" height="36" rx="9" class="card"/><g transform="translate(100 156)"><g class="spin"><circle r="11" class="stroke s3"/><circle r="4" class="a3"/><line x1="0" y1="-11" x2="0" y2="-4" class="stroke s3"/></g></g></g>
    <g class="bob" style="animation-delay:1.6s"><rect x="338" y="134" width="68" height="36" rx="9" class="card"/><path d="M352 160 l8 -10 8 6 10 -14 12 8" class="stroke s1"/></g>
  `);

  ART.conveyor = W(`
    <rect x="30" y="118" width="400" height="22" rx="11" class="soft"/>
    ${[50, 110, 170, 230, 290, 350, 410].map((x) => `<g transform="translate(${x} 129)"><g class="spin-fast"><circle r="8" class="card"/><line x1="-8" y1="0" x2="8" y2="0" class="stroke"/></g></g>`).join('')}
    <clipPath id="beltclip"><rect x="30" y="40" width="400" height="80"/></clipPath>
    <g clip-path="url(#beltclip)">
      ${[0, 2, 4].map((d) => `<g class="box" style="animation-delay:-${d}s"><rect x="0" y="80" width="44" height="38" rx="6" class="a1"/><rect x="8" y="88" width="28" height="6" rx="2" fill="var(--art-fill)" opacity=".7"/></g>`).join('')}
    </g>
    <g><rect x="176" y="40" width="10" height="78" rx="3" class="card"/><circle cx="181" cy="52" r="4" class="a3 blink"/>
       <line x1="186" y1="98" x2="270" y2="98" class="s3 beam" stroke-width="3" stroke-dasharray="4 5"/>
       <rect x="270" y="40" width="10" height="78" rx="3" class="card"/><circle cx="275" cy="52" r="4" class="a3 blink" style="animation-delay:.4s"/></g>
    <g class="pop"><rect x="300" y="14" width="88" height="34" rx="10" class="card"/><text x="344" y="36" text-anchor="middle" font-size="15" font-weight="700" fill="var(--art-1)">+1 IN</text></g>
    <g><rect x="34" y="18" width="116" height="34" rx="10" class="card"/><circle cx="52" cy="35" r="7" class="a1 blink"/><text class="art-takt" x="66" y="39" font-size="12" font-weight="650" fill="var(--hero-ink)">takt 3.0 s</text></g>
  `);

  ART.stack = W(`
    <rect x="150" y="160" width="160" height="12" rx="4" class="soft"/>
    <rect x="160" y="40" width="140" height="122" rx="10" class="stroke" stroke-dasharray="5 6" opacity=".6"/>
    ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="172" y="${150 - i * 11}" width="116" height="8" rx="3" class="a1 drop" style="animation-delay:${i * 0.45}s;opacity:${0.55 + i * 0.06}"/>`).join('')}
    <g><rect x="204" y="14" width="52" height="16" rx="5" class="card"/><circle cx="220" cy="22" r="4.5" class="a2"/><circle cx="240" cy="22" r="4.5" class="a2"/></g>
    <g transform="translate(230 34)"><circle r="14" class="stroke s2 ping"/><circle r="14" class="stroke s2 ping" style="animation-delay:.8s"/><circle r="14" class="stroke s2 ping" style="animation-delay:1.6s"/></g>
    <g class="bob"><rect x="44" y="70" width="80" height="52" rx="10" class="card"/><rect x="56" y="82" width="24" height="18" rx="4" class="a3"/><path d="M90 86 h22 M90 94 h16 M56 110 h56" class="stroke"/><text x="84" y="138" text-anchor="middle" font-size="11" font-weight="650" fill="var(--ink-3)">RFID</text></g>
    <g class="bob" style="animation-delay:.8s"><rect x="336" y="76" width="92" height="44" rx="10" class="card"/><text x="382" y="96" text-anchor="middle" font-size="11" fill="var(--ink-3)">2 mm × 10</text><text x="382" y="112" text-anchor="middle" font-size="13" font-weight="700" fill="var(--art-1)">= 20 mm</text></g>
  `);

  ART.filament = W(`
    <g transform="translate(110 98)"><g class="spin"><circle r="62" class="card"/><circle r="50" class="stroke s3" stroke-width="7" opacity=".85"/><circle r="40" class="stroke s3" stroke-width="7" opacity=".6"/><circle r="18" class="soft"/>
      <line x1="0" y1="-18" x2="0" y2="-62" class="stroke"/><line x1="16" y1="9" x2="54" y2="31" class="stroke"/><line x1="-16" y1="9" x2="-54" y2="31" class="stroke"/></g><circle r="6" fill="var(--art-line)"/></g>
    <path d="M160 58 C 220 30, 250 70, 300 74 L 440 74" class="stroke s3" stroke-width="3"/>
    <path d="M160 58 C 220 30, 250 70, 300 74 L 440 74" class="stroke dash" stroke="var(--art-fill)" stroke-width="2"/>
    <g transform="translate(330 104)"><g class="spin-fast" style="animation-duration:2.4s"><circle r="28" class="card"/><circle cx="0" cy="-20" r="5" class="a2"/><circle cx="0" cy="20" r="5" class="a2"/></g><circle r="5" fill="var(--art-line)"/></g>
    <g><rect x="372" y="118" width="40" height="22" rx="6" class="card"/><circle cx="392" cy="129" r="5" class="a1 blink" style="animation-duration:.8s"/></g>
    <g class="bob"><rect x="352" y="18" width="92" height="34" rx="10" class="card"/><text x="398" y="40" text-anchor="middle" font-size="13" font-weight="700" fill="var(--art-1)">−2.98 g/m</text></g>
  `);

  ART.materials = W(`
    ${[
      [70, 28, 'sheet'], [170, 28, 'billet'], [270, 28, 'spool'], [370, 28, 'cone'],
      [120, 112, 'chip'], [220, 112, 'box'], [320, 112, 'drill'],
    ].map(([x, y, k], i) => `<g class="bob" style="animation-delay:${i * 0.35}s"><rect x="${x - 34}" y="${y}" width="68" height="62" rx="14" class="card"/>${icon(k, x, y + 31)}</g>`).join('')}
  `);
  function icon(k, x, y) {
    switch (k) {
      case 'sheet': return `<rect x="${x - 20}" y="${y - 10}" width="40" height="5" rx="2" class="a1"/><rect x="${x - 20}" y="${y - 2}" width="40" height="5" rx="2" class="a1" opacity=".75"/><rect x="${x - 20}" y="${y + 6}" width="40" height="5" rx="2" class="a1" opacity=".5"/>`;
      case 'billet': return `<path d="M${x - 18} ${y - 4} l10 -8 h26 l-10 8 z" class="a2" opacity=".7"/><rect x="${x - 18}" y="${y - 4}" width="26" height="16" class="a2"/><path d="M${x + 8} ${y - 4} l10 -8 v16 l-10 8 z" class="a2" opacity=".5"/>`;
      case 'spool': return `<circle cx="${x}" cy="${y}" r="16" class="a3"/><circle cx="${x}" cy="${y}" r="6" fill="var(--art-fill)"/>`;
      case 'cone': return `<path d="M${x - 8} ${y - 16} h16 l8 32 h-32 z" class="a1" opacity=".85"/><path d="M${x - 10} ${y - 6} h20 M${x - 12} ${y + 4} h24" class="stroke" stroke="var(--art-fill)"/>`;
      case 'chip': return `<path d="M${x - 16} ${y + 10} q6 -22 14 -4 q6 -18 18 4 z" class="soft"/><path d="M${x - 10} ${y + 6} q4 -10 8 -2" class="stroke"/>`;
      case 'box': return `<rect x="${x - 16}" y="${y - 12}" width="32" height="26" rx="3" class="a2" opacity=".85"/><path d="M${x - 16} ${y - 4} h32 M${x} ${y - 12} v8" class="stroke" stroke="var(--art-fill)"/>`;
      case 'drill': return `<path d="M${x - 18} ${y} h22 l14 -4 v8 l-14 -4" class="stroke s1" stroke-width="3"/><path d="M${x - 14} ${y - 4} l4 8 M${x - 6} ${y - 4} l4 8" class="stroke"/>`;
      default: return '';
    }
  }

  ART.ledger = W(`
    <clipPath id="ledclip"><rect x="20" y="0" width="420" height="196"/></clipPath><g clip-path="url(#ledclip)">
      <g class="slide">
        ${[0, 1, 2, 3, 4, 5, 6].map((i) => {
          const x = 40 + i * 96;
          const c = ['a1', 'a2', 'a3', 'a1', 'a2', 'a3', 'a1'][i];
          return `<rect x="${x}" y="64" width="72" height="68" rx="12" class="card"/><rect x="${x + 12}" y="78" width="18" height="18" rx="5" class="${c}"/><path d="M${x + 12} 108 h48 M${x + 12} 118 h34" class="stroke"/><line x1="${x + 72}" y1="98" x2="${x + 96}" y2="98" class="stroke dash"/>`;
        }).join('')}
      </g></g>
    <g class="bob"><rect x="300" y="16" width="130" height="34" rx="10" class="card"/><circle cx="318" cy="33" r="6" class="a1"/><text x="332" y="38" font-size="12" font-weight="650" fill="var(--hero-ink)">IN · OUT · LOST</text></g>
  `);

  ART.replenish = W(`
    <line x1="60" y1="166" x2="330" y2="166" class="stroke"/>
    <line x1="60" y1="120" x2="330" y2="120" class="stroke s3" stroke-dasharray="5 6" opacity=".8"/>
    <text x="336" y="124" font-size="11" font-weight="650" fill="var(--art-3)">reorder</text>
    <rect x="86" y="46" width="44" height="120" rx="8" class="a1 bar-drain"/>
    <rect x="160" y="70" width="44" height="96" rx="8" class="a2 bar-drain" style="animation-delay:1.2s"/>
    <rect x="234" y="58" width="44" height="108" rx="8" class="a1 bar-drain" style="animation-delay:2.4s;opacity:.7"/>
    <g class="flow"><g transform="translate(350 122)"><rect x="0" y="0" width="46" height="28" rx="5" class="card"/><path d="M46 8 h16 l10 10 v10 h-26 z" class="card"/><circle cx="12" cy="32" r="7" class="a2"/><circle cx="58" cy="32" r="7" class="a2"/></g></g>
    <g class="bob"><rect x="352" y="30" width="84" height="40" rx="10" class="card"/><path d="M372 56 l9 -16 9 16 z" class="a3"/><text x="400" y="56" font-size="12" font-weight="700" fill="var(--hero-ink)">LOW</text></g>
  `);

  ART.devices = W(`
    <g class="stroke dash-slow"><path d="M230 104 L90 50"/><path d="M230 104 L90 150"/><path d="M230 104 L370 150"/><path d="M230 104 L370 52"/></g>
    <g transform="translate(230 104)"><rect x="-38" y="-30" width="76" height="60" rx="10" class="card"/><rect x="-22" y="-16" width="44" height="32" rx="5" class="a1"/>
      ${[-24, -12, 0, 12, 24].map((x) => `<line x1="${x}" y1="-30" x2="${x}" y2="-38" class="stroke"/><line x1="${x}" y1="30" x2="${x}" y2="38" class="stroke"/>`).join('')}
      <text y="5" text-anchor="middle" font-size="11" font-weight="800" fill="var(--art-fill)">C3</text></g>
    <g transform="translate(370 52)"><circle r="22" class="card"/><path d="M-10 4 a10 10 0 0 1 20 0 M-5 4 a5 5 0 0 1 10 0" class="stroke s1"/><circle r="22" class="stroke s1 ping"/></g>
    ${[[90, 50, 'IR'], [90, 150, 'RFID'], [370, 150, 'US']].map(([x, y, t], i) => `<g class="bob" style="animation-delay:${i * 0.5}s"><rect x="${x - 30}" y="${y - 16}" width="60" height="32" rx="9" class="card"/><circle cx="${x - 16}" cy="${y}" r="5" class="a2 blink" style="animation-delay:${i * 0.3}s"/><text x="${x + 4}" y="${y + 4}" font-size="11" font-weight="700" fill="var(--hero-ink)">${t}</text></g>`).join('')}
  `);

  ART.admin = W(`
    <g transform="translate(140 98)"><g class="pop"><path d="M0 -62 L48 -42 V0 C48 32 24 52 0 62 C-24 52 -48 32 -48 0 V-42 Z" class="card"/><path d="M0 -44 L32 -30 V0 C32 22 16 36 0 44 Z" class="a1" opacity=".25"/>
      <rect x="-14" y="-6" width="28" height="22" rx="5" class="a1"/><path d="M-8 -6 v-8 a8 8 0 0 1 16 0 v8" class="stroke s1" stroke-width="3"/></g></g>
    ${[0, 1, 2].map((i) => `<g transform="translate(250 ${56 + i * 40})"><line x1="0" y1="0" x2="170" y2="0" class="stroke" opacity=".6"/><circle cx="${[60, 120, 90][i]}" cy="0" r="9" class="${['a1', 'a2', 'a3'][i]} bob" style="animation-delay:${i * 0.5}s"/></g>`).join('')}
  `);

  /* factory floor: isometric-ish plan with moving parts and blinking nodes */
  ART.floor = W(`
    <rect x="24" y="30" width="412" height="140" rx="14" class="soft"/>
    ${[0, 1, 2].map((i) => `<rect x="${44 + i * 34}" y="48" width="26" height="40" rx="4" class="card"/><rect x="${48 + i * 34}" y="${54 + (i % 2) * 8}" width="18" height="6" rx="2" class="a${i + 1}"/>`).join('')}
    <rect x="160" y="112" width="200" height="16" rx="8" class="card"/>
    <clipPath id="flclip"><rect x="160" y="86" width="200" height="30"/></clipPath>
    <g clip-path="url(#flclip)">${[0, 1.5, 3].map((d) => `<g class="box" style="animation-delay:-${d}s;animation-duration:4.5s"><rect x="0" y="94" width="20" height="18" rx="4" class="a1"/></g>`).join('')}</g>
    <rect x="236" y="80" width="6" height="34" rx="2" class="card"/><circle cx="239" cy="86" r="3" class="a3 blink"/>
    <rect x="290" y="80" width="6" height="34" rx="2" class="card"/><circle cx="293" cy="86" r="3" class="a3 blink" style="animation-delay:.5s"/>
    <rect x="376" y="54" width="44" height="58" rx="6" class="card"/>${[0, 1, 2, 3].map((i) => `<rect x="382" y="${96 - i * 9}" width="32" height="6" rx="2" class="a2"/>`).join('')}
    <g transform="translate(214 56)"><g class="spin"><circle r="16" class="card"/><circle r="10" class="stroke s3"/><circle r="3" class="a3"/></g></g>
    <path d="M150 68 H200" class="stroke dash"/><path d="M360 120 H372" class="stroke dash"/>
    <g class="bob"><rect x="300" y="38" width="56" height="26" rx="7" class="card"/><circle cx="314" cy="51" r="5" class="a1 ping"/><circle cx="314" cy="51" r="3" class="a1"/><rect x="324" y="48" width="24" height="5" rx="2" class="a1" opacity=".6"/></g>
    <path d="M60 150 H400" class="stroke dash-slow" opacity=".6"/>
  `);

  /* analytics: OEE ring + trend bars */
  ART.analytics = W(`
    <g transform="translate(120 98)"><circle r="58" class="stroke" opacity=".25" stroke-width="14"/>
      <circle r="58" fill="none" stroke="var(--art-1)" stroke-width="14" stroke-linecap="round" stroke-dasharray="290 365"/>
      <circle r="40" class="stroke" opacity=".2" stroke-width="10"/>
      <circle r="40" fill="none" stroke="var(--art-2)" stroke-width="10" stroke-linecap="round" stroke-dasharray="210 252"/>
      <text y="7" text-anchor="middle" font-size="20" font-weight="750" fill="var(--hero-ink)">OEE</text></g>
    ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${236 + i * 28}" y="${150 - [50, 70, 58, 86, 74, 102, 92][i]}" width="18" height="${[50, 70, 58, 86, 74, 102, 92][i]}" rx="4" class="${i === 6 ? 'a1' : 'a2'} bar-drain" style="animation-delay:${i * 0.25}s;animation-duration:7s" opacity="${i === 6 ? 1 : 0.55}"/>`).join('')}
    <path d="M236 70 L264 56 L292 62 L320 40 L348 48 L376 26 L404 32" class="stroke s3" stroke-width="2.5"/>
    <circle cx="404" cy="32" r="5" class="a3 blink"/>
    <line x1="230" y1="152" x2="430" y2="152" class="stroke" opacity=".5"/>
  `);

  /* traceability: lot tree */
  ART.trace = W(`
    <path d="M110 60 C170 60 170 98 230 98 M110 136 C170 136 170 98 230 98 M290 98 C340 98 340 60 380 60 M290 98 C340 98 340 136 380 136" class="stroke dash"/>
    ${[[60, 60, 'a2', 'LOT A'], [60, 136, 'a3', 'LOT B'], [260, 98, 'a1', 'RUN'], [410, 60, 'a2', 'SHIP'], [410, 136, 'a3', 'FG']].map(([x, y, c, t], i) => `<g class="bob" style="animation-delay:${i * 0.4}s"><rect x="${x - 40}" y="${y - 18}" width="80" height="36" rx="10" class="card"/><circle cx="${x - 24}" cy="${y}" r="6" class="${c}"/><text x="${x - 12}" y="${y + 4}" font-size="11" font-weight="700" fill="var(--hero-ink)">${t}</text></g>`).join('')}
    <g class="pop"><circle cx="260" cy="98" r="30" class="stroke s1" opacity=".5"/></g>
  `);

  /* reports: documents with charts sliding out */
  ART.reports = W(`
    <g class="bob"><rect x="70" y="24" width="120" height="150" rx="10" class="card"/>
      <rect x="86" y="42" width="60" height="8" rx="3" class="a1"/>
      ${[0, 1, 2, 3].map((i) => `<rect x="86" y="${62 + i * 14}" width="${88 - i * 12}" height="6" rx="3" class="soft"/>`).join('')}
      ${[0, 1, 2, 3, 4].map((i) => `<rect x="${90 + i * 16}" y="${160 - [20, 34, 26, 44, 38][i]}" width="10" height="${[20, 34, 26, 44, 38][i]}" rx="2" class="a2"/>`).join('')}</g>
    <g class="bob" style="animation-delay:.8s"><rect x="210" y="40" width="110" height="134" rx="10" class="card"/>
      <rect x="226" y="56" width="40" height="8" rx="3" class="a3"/>
      ${[0, 1, 2, 3, 4, 5].map((r) => [0, 1, 2].map((c) => `<rect x="${226 + c * 28}" y="${76 + r * 14}" width="22" height="8" rx="2" class="${(r + c) % 3 === 0 ? 'a1' : 'soft'}" opacity="${(r + c) % 3 === 0 ? 0.7 : 1}"/>`).join('')).join('')}</g>
    <g class="drop" style="animation-duration:4s"><circle cx="380" cy="120" r="24" class="a1"/><path d="M380 108 v20 m-8 -8 l8 8 8 -8" stroke="var(--art-fill)" stroke-width="3" fill="none" stroke-linecap="round"/></g>
  `);

  window.ARGUS_ART = ART;
})();
