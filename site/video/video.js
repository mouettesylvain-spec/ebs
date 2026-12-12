// "EBS in five minutes": every frame is a pure function of time, render(t), so capture.mjs can
// grab exact frames. Open index.html?play in a browser to watch it live.
/* global DATA */
'use strict';

const D = window.DATA;
const clamp = (x) => Math.max(0, Math.min(1, x));
const eo = (x) => 1 - Math.pow(1 - x, 3);
const eio = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const P = (t, a, d = 0.6) => eo(clamp((t - a) / d));
const lerp = (a, b, x) => a + (b - a) * x;
const pos = (x, y, w, h) => `left:${x}px;top:${y}px;${w ? `width:${w}px;` : ''}${h ? `height:${h}px;` : ''}`;
const short = (d, n = 12) => d.replace('sha256:', 'sha256:').slice(0, 7 + n) + '…';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
// Deterministic pseudo-random numbers (the same frames on every capture).
const rnd = (i) => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const hex = (seed, n) => Array.from({ length: n }, (_, i) => '0123456789abcdef'[Math.floor(rnd(seed * 97 + i) * 16)]).join('');

function fx(el, o, x = 0, y = 0, s = 1) {
  el.style.opacity = o;
  el.style.transform = `translate(${x}px,${y}px) scale(${s})`;
}
function enter(el, t, a, d = 0.6, dy = 24) { const p = P(t, a, d); fx(el, p, 0, (1 - p) * dy); }
function typeIn(el, text, t, a, cps = 50) {
  const n = Math.max(0, Math.min(text.length, Math.floor((t - a) * cps)));
  el.textContent = text.slice(0, n);
}
// Lines of (pre-highlighted) HTML revealed one by one.
function linesIn(el, lines, t, a, per = 0.35) {
  const n = Math.max(0, Math.min(lines.length, Math.floor((t - a) / per) + 1));
  if (t < a) { el.innerHTML = ''; return; }
  if (el._n !== n) { el.innerHTML = lines.slice(0, n).join('\n'); el._n = n; }
}
function draw(path, p) { path.style.strokeDasharray = '1'; path.style.strokeDashoffset = String(1 - p); }
function color(el, bg, border) { el.style.background = bg; el.style.borderColor = border; }

const CVA6_TARGETS = ['cv32a60x', 'cv32a65x', 'cv64a6_openpiton', 'fpga_linux_cv32a6', 'fpga_linux_cv64a6',
  'profile_perf32_axi', 'profile_perf32_obi', 'profile_perf64_axi', 'profile_rva20s64', 'profile_rva22s64',
  'profile_rva23s64', 'profile_rvi20u32', 'profile_rvi20u64', 'profile_rvm23u32', 'profile_tinyc32',
  'summit_barredesecrins', 'summit_dammastock', 'summit_dentblanche', 'summit_dom', 'summit_eiger',
  'summit_finsteraarhorn', 'summit_galenstock', 'summit_grandcombin', 'summit_grandesjorasses',
  'summit_grandparadis', 'summit_lyskamm', 'summit_matterhorn', 'summit_monterosa', 'summit_nadelhorn',
  'summit_oldenhorn', 'summit_pilatus', 'summit_pizpalue', 'summit_saentis', 'summit_titlis', 'summit_toedi',
  'summit_weisshorn'];

const head = (n, chapter, title) =>
  `<div class="abs chapter" data-k="ch">${n} · ${chapter}</div><div class="abs title" data-k="tt">${title}</div>`;
const caption = () => '<div class="abs caption" data-k="cap"></div>';
// Captions: [[start, html], …]; the last one that started is shown, fading in.
function captions(q, t, list) {
  let cur = null;
  for (const c of list) if (t >= c[0]) cur = c;
  const el = q('cap');
  if (!cur) { el.style.opacity = 0; return; }
  if (el._c !== cur) { el.innerHTML = cur[1]; el._c = cur; }
  el.style.opacity = P(t, cur[0], 0.5);
}
function heading(q, t) { enter(q('ch'), t, 0.1); enter(q('tt'), t, 0.25); }

// A grid of 72 squares (36 cva6 targets x 2 linters), 12 columns.
const grid = (x, y, key) => Array.from({ length: 72 }, (_, i) =>
  `<div class="sq" data-k="${key}${i}" style="${pos(x + (i % 12) * 48, y + Math.floor(i / 12) * 48)}"></div>`).join('');

// ---------------------------------------------------------------------------------------------
const SCENES = [];

// 0. Title ------------------------------------------------------------------------------------
SCENES.push({
  dur: 9,
  html: () => `
    <div class="abs mono" data-k="rain" style="${pos(0, 0, 1920, 1080)};color:#1f2a38;font-size:22px;line-height:30px;white-space:pre;overflow:hidden"></div>
    <div class="abs" data-k="logo" style="${pos(0, 330, 1920)};text-align:center;font-size:200px;font-weight:800;letter-spacing:-.04em">EBS</div>
    <div class="abs" data-k="sub" style="${pos(0, 580, 1920)};text-align:center;font-size:46px;color:var(--text-2)">The EDA Build System</div>
    <div class="abs" data-k="sub2" style="${pos(0, 660, 1920)};text-align:center;font-size:30px;color:var(--text-3)">Hash-based builds of EDA flows on SLURM · shared cache · releases · provenance</div>
    <div class="abs" data-k="real" style="${pos(0, 800, 1920)};text-align:center"><span class="pill" style="font-size:24px;color:var(--hit);border-color:var(--hit);background:var(--hit-soft)">Shown on real designs: lowRISC Ibex and OpenHW CVA6</span></div>`,
  update(t, q) {
    const rows = [];
    for (let r = 0; r < 36; r++) rows.push(hex(r * 7 + Math.floor(t * 6 + r), 150));
    q('rain').textContent = rows.join('\n');
    q('rain').style.opacity = 0.9 - 0.5 * P(t, 1, 2);
    const p = P(t, 0.3, 1.2);
    fx(q('logo'), p, 0, 0, lerp(0.85, 1, p));
    enter(q('sub'), t, 1.2);
    enter(q('sub2'), t, 1.8);
    enter(q('real'), t, 3);
  },
});

// 1. The problem ------------------------------------------------------------------------------
SCENES.push({
  dur: 22,
  html: () => `${head(1, 'The problem', 'Timestamps rebuild everything')}
    <div class="abs" data-k="lt" style="${pos(150, 230)};font-size:34px;font-weight:600">make <span class="lbl">decides by timestamps</span></div>
    <div class="abs" data-k="rt" style="${pos(1080, 230)};font-size:34px;font-weight:600">ebs <span class="lbl">decides by content digests</span></div>
    ${grid(150, 300, 'a')}${grid(1080, 300, 'b')}
    <div class="abs" data-k="ev" style="${pos(0, 610, 1920)};text-align:center"><span class="pill mono" style="font-size:26px;background:var(--surface-2)">fresh clone of CVA6 · edit config/target/cv32a60x/rtl_cfg_pkg.sv</span></div>
    <div class="abs" data-k="lc" style="${pos(150, 680, 700)};font-size:30px"></div>
    <div class="abs" data-k="rc" style="${pos(1080, 680, 700)};font-size:30px"></div>
    <div class="abs" data-k="lb" style="${pos(150, 740, 760)};font-size:26px;color:var(--text-2);line-height:1.6">· new checkout = new mtimes → all 72 rerun<br>· tool upgrade is invisible until <span class="mono">make clean</span></div>
    <div class="abs" data-k="rb" style="${pos(1080, 740, 760)};font-size:26px;color:var(--text-2);line-height:1.6">· only the 2 actions that read the file rerun<br>· a colleague's or CI's result is your cache hit</div>
    <div class="abs lbl" data-k="ft" style="${pos(1080, 850)}">real build #10 on CVA6: <span class="mono">cached=70, done=2</span></div>
    ${caption()}`,
  update(t, q) {
    heading(q, t);
    enter(q('lt'), t, 0.8); enter(q('rt'), t, 0.8);
    const changed = new Set([0, 36]); // slang and verilator of cv32a60x
    for (let i = 0; i < 72; i++) {
      const a = q('a' + i), b = q('b' + i);
      const s = 1.2 + i * 0.02;
      enter(a, t, s, 0.4, 10); enter(b, t, s, 0.4, 10);
      const wave = 6 + (i % 12) * 0.08 + Math.floor(i / 12) * 0.12;
      if (t > wave) color(a, 'var(--stale-soft)', 'var(--stale)'); else color(a, 'var(--surface-2)', 'var(--hair)');
      if (t > wave) {
        if (changed.has(i)) color(b, 'var(--accent-soft)', 'var(--accent)');
        else color(b, 'var(--hit-soft)', 'var(--hit)');
      } else color(b, 'var(--surface-2)', 'var(--hair)');
    }
    enter(q('ev'), t, 4.2);
    const n = Math.round(72 * clamp((t - 6) / 1.8));
    q('lc').innerHTML = t > 6 ? `<span class="o">${n} rerun</span>` : '';
    q('rc').innerHTML = t > 6 ? `<span class="a">${Math.min(2, n)} rerun</span> · <span class="g">${Math.max(0, n - 2)} from cache</span>` : '';
    enter(q('lb'), t, 9.5); enter(q('rb'), t, 10.5); enter(q('ft'), t, 12);
    captions(q, t, [[2, 'CVA6 lint: <b>36 targets × 2 linters</b> = 72 actions'],
      [8, 'Make sees new timestamps. EBS sees <b>the same content</b>.'],
      [15, 'EBS reruns an action <b>only when something it depends on really changed</b>']]);
  },
});

// 2. Action keys ------------------------------------------------------------------------------
const KEY_PARTS = [
  ['rule', 'shell (kind + version)'],
  ['command', 'slang -f ebs/lint.f --top ibex_core …'],
  ['params', 'top = ibex_core'],
  ['env', '(none declared)'],
  ['toolchain', 'slang/local 11.0.405 · sha256:8fc3faf9d602…'],
  ['inputs', `${D.cacheRow.inputsCount} files, by content digest`],
];
SCENES.push({
  dur: 26,
  html: () => `${head(2, 'Core idea', 'The action key')}
    ${KEY_PARTS.map(([k, v], i) => `<div class="abs card" data-k="p${i}" style="${pos(96, 220 + i * 96, 700, 80)};padding:12px 22px">
      <div class="lbl">${k}</div><div class="mono" style="font-size:24px;white-space:nowrap;overflow:hidden" data-k="pv${i}">${esc(v)}</div></div>`).join('')}
    <svg class="wires" viewBox="0 0 1920 1080">${KEY_PARTS.map((_, i) => `<path pathLength="1" data-k="w${i}" d="M796 ${260 + i * 96} C 880 ${260 + i * 96}, 860 500, 930 500"/>`).join('')}
      <path pathLength="1" data-k="wk" d="M1230 500 L 1300 500"/><path pathLength="1" data-k="wl" d="M1560 560 L 1560 640"/></svg>
    <div class="abs card" data-k="box" style="${pos(930, 410, 300, 180)};text-align:center;padding-top:26px;border-color:var(--accent)">
      <div style="font-size:24px;color:var(--text-2)">canonical JSON</div><div style="font-size:40px;font-weight:700;margin-top:8px">SHA-256</div>
      <div class="mono" data-k="spin" style="font-size:18px;color:var(--accent);margin-top:12px"></div></div>
    <div class="abs card mono" data-k="key" style="${pos(1300, 440, 520, 120)};padding:16px 22px;font-size:23px;line-height:1.45;word-break:break-all"></div>
    <div class="abs card" data-k="hit" style="${pos(1300, 640, 520, 170)};padding:16px 22px;border-color:var(--hit)">
      <div class="lbl">action_cache[<span class="mono">rtl-designs</span>, key]</div>
      <div style="font-size:40px;font-weight:700;color:var(--hit);margin-top:6px">HIT → reuse</div>
      <div class="mono" style="font-size:20px;color:var(--text-2);margin-top:6px">log ${short(D.cacheRow.log)} · exit 0</div></div>
    <div class="abs" data-k="out" style="${pos(96, 830)};font-size:26px;color:var(--text-2)">Not in the key:</div>
    ${['CPUs', 'memory', 'partition', 'user', 'timestamps', 'absolute paths', 'license server'].map((c, i) =>
      `<div class="chip" data-k="o${i}" style="${pos(300 + i * 205, 822)};font-size:22px;text-decoration:line-through;color:var(--text-3)">${c}</div>`).join('')}
    ${caption()}`,
  update(t, q) {
    heading(q, t);
    for (let i = 0; i < KEY_PARTS.length; i++) {
      enter(q('p' + i), t, 1 + i * 0.6);
      draw(q('w' + i), P(t, 4.6 + i * 0.15, 0.8));
    }
    const ins = Object.entries(D.cacheRow.inputsSample);
    if (t > 4.2 && t < 9) {
      const [f, d] = ins[Math.floor(t * 3) % ins.length];
      q('pv5').textContent = `${f}  ${short(d, 8)}`;
    } else q('pv5').textContent = KEY_PARTS[5][1];
    enter(q('box'), t, 5.4);
    q('spin').textContent = t < 9 ? hex(Math.floor(t * 20), 20) : short(D.cacheRow.key, 12).slice(7);
    draw(q('wk'), P(t, 8.8, 0.5));
    enter(q('key'), t, 9);
    typeIn(q('key'), D.cacheRow.key, t, 9.2, 40);
    draw(q('wl'), P(t, 12.5, 0.4));
    enter(q('hit'), t, 12.8);
    enter(q('out'), t, 16);
    for (let i = 0; i < 7; i++) { const p = P(t, 16.4 + i * 0.25, 0.5); fx(q('o' + i), p * 0.9, 0, (1 - p) * 20); }
    captions(q, t, [[1, 'Everything that can change the result goes into one digest'],
      [9, 'Real key of <b>slang[top=ibex_core]</b>, over 250 input files'],
      [13, 'Same key = same result, <b>whoever built it first</b>: you, a colleague or CI'],
      [17, 'Resources and paths stay out: more memory <b>never</b> invalidates the cache']]);
  },
});

// 3. Flows and matrices -----------------------------------------------------------------------
const FLOW = [
  '<span class="k">project</span>: ibex',
  '<span class="k">domain</span>: rtl-designs',
  '<span class="k">toolchains</span>:',
  '  <span class="k">slang</span>: { <span class="k">module</span>: slang/local }',
  '<span class="k">steps</span>:',
  '  <span class="k">slang</span>:',
  '    <span class="k">kind</span>: shell',
  '    <span class="k">matrix</span>: { <span class="k">table</span>: <span class="v">ebs/tops.csv</span> }',
  '    <span class="k">inputs</span>:',
  '      <span class="k">srcs</span>: [ebs/lint.f, <span class="s">"rtl/*.sv"</span>, …]',
  '    <span class="k">script</span>: slang -f ebs/lint.f --top <span class="a">${row.top}</span> …',
  '    <span class="k">outputs</span>: { <span class="k">log</span>: <span class="s">"lint/slang-${row.top}.log"</span> }',
  '  <span class="k">verilator</span>: …',
  '  <span class="k">summary</span>:',
  '    <span class="k">inputs</span>: { <span class="k">logs</span>: [<span class="s">"${steps.slang.outputs.log[*]}"</span>, …] }',
];
SCENES.push({
  dur: 24,
  html: () => `${head(3, 'Flows', 'A YAML flow, expanded into actions')}
    <div class="abs card" data-k="ed" style="${pos(96, 220, 900, 600)};padding:22px 28px">
      <div class="lbl mono" style="margin-bottom:10px">ibex/flow.yaml</div><div class="code" data-k="code"></div></div>
    <div class="abs card" data-k="csv" style="${pos(1060, 220, 300)};padding:14px 22px"><div class="lbl mono">ebs/tops.csv</div>
      <table class="t"><tr><th>top</th></tr><tr><td class="a">ibex_core</td></tr><tr><td class="a">ibex_top</td></tr></table></div>
    <svg class="wires" viewBox="0 0 1920 1080">
      <path pathLength="1" data-k="e0" d="M1560 470 C 1640 470, 1640 560, 1700 560"/><path pathLength="1" data-k="e1" d="M1560 540 C 1640 540, 1640 560, 1700 560"/>
      <path pathLength="1" data-k="e2" d="M1560 610 C 1640 610, 1640 560, 1700 560"/><path pathLength="1" data-k="e3" d="M1560 680 C 1640 680, 1640 560, 1700 560"/></svg>
    ${['slang[ibex_core]', 'slang[ibex_top]', 'verilator[ibex_core]', 'verilator[ibex_top]'].map((n, i) =>
      `<div class="node" data-k="n${i}" style="${pos(1180, 445 + i * 70, 380)};padding:8px 16px">${n}</div>`).join('')}
    <div class="node" data-k="sum" style="${pos(1700, 530)};padding:8px 16px">summary</div>
    <div class="abs" data-k="cva" style="${pos(1060, 220, 780, 640)}">
      <div style="font-size:30px;font-weight:600">CVA6: <span class="mono a">ebs/targets.csv</span> · 36 targets</div>
      <div class="mono" data-k="tg" style="font-size:20px;color:var(--text-2);margin-top:8px;height:30px"></div>
      ${Array.from({ length: 72 }, (_, i) => `<div class="sq" data-k="c${i}" style="${pos((i % 12) * 50, 90 + Math.floor(i / 12) * 50)};width:42px;height:42px"></div>`).join('')}
      <div class="abs" data-k="cnt" style="${pos(0, 420)};font-size:44px;font-weight:700"></div></div>
    ${caption()}`,
  update(t, q) {
    heading(q, t);
    enter(q('ed'), t, 0.6);
    linesIn(q('code'), FLOW, t, 1, 0.3);
    const first = 1 - P(t, 13, 0.8);
    enter(q('csv'), t, 4); q('csv').style.opacity *= first;
    for (let i = 0; i < 4; i++) { const p = P(t, 5 + i * 0.4); fx(q('n' + i), p * first, (1 - p) * -60, 0); }
    for (let i = 0; i < 4; i++) { draw(q('e' + i), P(t, 7 + i * 0.15, 0.6)); q('e' + i).style.opacity = first; }
    const ps = P(t, 7.8); fx(q('sum'), ps * first, 0, 0, lerp(0.8, 1, ps));
    color(q('sum'), 'var(--surface)', t > 7.8 ? 'var(--accent)' : 'var(--hair)');
    q('cva').style.opacity = P(t, 13.6, 0.6);
    q('tg').textContent = t > 14 ? CVA6_TARGETS.slice(0, 1 + Math.floor(clamp((t - 14) / 4) * 35)).slice(-4).join('  ·  ') : '';
    for (let i = 0; i < 72; i++) {
      const p = P(t, 14.2 + (i % 36) * 0.1 + (i >= 36 ? 0.3 : 0), 0.4);
      fx(q('c' + i), p, 0, (1 - p) * 12);
      color(q('c' + i), i < 36 ? 'var(--accent-soft)' : 'rgba(191,90,242,.16)', i < 36 ? 'var(--accent)' : '#bf5af2');
    }
    const n = Math.round(72 * clamp((t - 14.2) / 4));
    q('cnt').innerHTML = t > 14.2 ? `${n + (t > 18.5 ? 1 : 0)} actions <span class="lbl" style="font-size:26px">· <span class="a">slang</span> · <span style="color:#bf5af2">verilator</span> · summary</span>` : '';
    captions(q, t, [[1, 'You describe steps, their <b>inputs</b>, <b>outputs</b> and a <b>toolchain</b>'],
      [5, 'A <b>matrix</b> table turns one step into one action per row'],
      [9, 'Wiring outputs to inputs gives the <b>graph</b>; Makefiles and Tcl can be wrapped as-is'],
      [14, 'Same shape, bigger table: <b>73 actions</b> for CVA6']]);
  },
});

// 4. Metadata service -------------------------------------------------------------------------
const TABLES = ['builds', 'actions', 'action_cache', 'events', 'blobs', 'releases', 'channels', 'channel_history',
  'release_imports', 'provenance_edges', 'toolchains', 'toolchain_manifests', 'domains', 'pins', 'leases',
  'gc_runs', 'tombstones', 'archives', 'revalidations', 'exports', 'pilot_queue', 'api_tokens'];
const HOT = new Set(['builds', 'actions', 'action_cache', 'releases', 'channels', 'provenance_edges', 'toolchains']);
SCENES.push({
  dur: 27,
  html: () => `${head(4, 'Metadata service', 'Every build is a database record')}
    ${[['ebs CLI', 96], ['ebs-runner ×N', 96 + 330]].map(([n, x], i) => `<div class="node" data-k="m${i}" style="${pos(x, 240, 280)};text-align:center">${n}</div>`).join('')}
    <div class="node" data-k="m2" style="${pos(820, 240, 420)};text-align:center;border-color:var(--accent)">metadata service <span class="lbl">FastAPI</span></div>
    <div class="node" data-k="m3" style="${pos(1400, 240, 360)};text-align:center">PostgreSQL 17</div>
    <svg class="wires" viewBox="0 0 1920 1080"><path pathLength="1" data-k="mw0" d="M376 270 L 426 270"/><path pathLength="1" data-k="mw1" d="M706 270 L 820 270"/><path pathLength="1" data-k="mw2" d="M1240 270 L 1400 270"/></svg>
    <div class="abs lbl" data-k="auth" style="${pos(700, 312)}">MUNGE on the cluster · OIDC in the browser · tokens for CI · per-domain authorization</div>
    <div class="abs" data-k="tabs" style="${pos(96, 380, 520)}">${TABLES.map((n) =>
      `<span class="pill mono" style="font-size:19px;margin:0 8px 10px 0;${HOT.has(n) ? 'color:var(--accent);border-color:var(--accent)' : 'color:var(--text-3)'}">${n}</span>`).join('')}</div>
    <div class="abs card" data-k="sql" style="${pos(680, 380, 1144, 500)};padding:20px 26px;overflow:hidden">
      <div class="mono a" data-k="sqlq" style="font-size:22px;margin-bottom:12px"></div><div data-k="sqlr"></div></div>
    ${caption()}`,
  update(t, q) {
    heading(q, t);
    for (let i = 0; i < 4; i++) enter(q('m' + i), t, 0.8 + i * 0.5);
    for (let i = 0; i < 3; i++) draw(q('mw' + i), P(t, 1.5 + i * 0.5, 0.5));
    enter(q('auth'), t, 3.2);
    enter(q('tabs'), t, 4.2);
    enter(q('sql'), t, 5.5);
    const phase = t < 15 ? 0 : 1;
    const el = q('sqlr');
    if (phase === 0) {
      typeIn(q('sqlq'), 'SELECT id, uuid, project, status, cache_mode FROM ebs.builds;', t, 5.8, 60);
      const n = Math.max(0, Math.min(D.builds.length, Math.floor((t - 7.2) / 0.35)));
      if (el._n !== n) {
        el._n = n;
        const pill = (s) => `<span class="${s === 'passed' ? 'g' : 'o'}">${s}</span>`;
        el.innerHTML = `<table class="t"><tr><th>id</th><th>uuid</th><th>project</th><th>status</th><th>cache_mode</th></tr>${
          D.builds.slice(0, n).map((b) => `<tr><td>${b.id}</td><td>${b.uuid}…</td><td>${b.project}</td><td>${pill(b.status)}</td><td>${b.cache === 'write' ? '<span class="a">write</span>' : b.cache}</td></tr>`).join('')}</table>`;
      }
    } else {
      typeIn(q('sqlq'), 'SELECT key, result FROM ebs.action_cache WHERE domain = \'rtl-designs\' …;', t, 15, 70);
      const r = D.cacheRow;
      const ins = Object.entries(r.inputsSample).slice(0, 3).map(([f, d]) => `      <span class="s">"${f}"</span>: <span class="v">"${short(d, 16)}"</span>,`);
      const lines = [`<span class="k">key</span>    <span class="a">${r.key}</span>`,
        '<span class="k">result</span> {',
        `  <span class="s">"status"</span>: <span class="g">"${r.status}"</span>, <span class="s">"exit_code"</span>: ${r.exit_code},`,
        `  <span class="s">"outputs"</span>: { <span class="s">"log"</span>: { <span class="s">"type"</span>: "file", <span class="s">"size"</span>: ${r.outputs.log.size}, <span class="s">"digest"</span>: <span class="v">"${short(r.outputs.log.digest, 16)}"</span> } },`,
        `  <span class="s">"resources"</span>: { <span class="s">"wall_s"</span>: ${r.resources.wall_s}, <span class="s">"max_rss_kb"</span>: ${r.resources.max_rss_kb} },`,
        '  <span class="s">"inputs"</span>: {', ...ins, `      <span class="c">… ${r.inputsCount - 3} more</span>`, '  }', '}'];
      el._n = -1;
      linesIn(el, lines, t, 16.6, 0.3);
      el.style.fontFamily = 'var(--mono)'; el.style.fontSize = '19px'; el.style.whiteSpace = 'pre'; el.style.lineHeight = '1.5'; el.style.color = 'var(--text-2)';
    }
    if (phase === 0) { el.style.whiteSpace = ''; el.style.fontSize = ''; }
    captions(q, t, [[1, 'Runners and CLIs talk to <b>one small service</b>; none of them holds DB credentials'],
      [6, 'Real rows from the Ibex and CVA6 runs: <b>CI writes</b> the cache, engineers read it'],
      [15, 'The action cache is a table: <b>(domain, action key) → result manifest</b>'],
      [22, 'Outputs are digests: the bytes themselves live in the <b>CAS</b>']]);
  },
});

// 5. CAS and domains --------------------------------------------------------------------------
const ALU = D.cacheRow.inputsSample['rtl/ibex_alu.sv'];
const SEG = ['/cas/', 'rtl-designs/', 'blobs/sha256/', ALU.slice(7, 9) + '/', ALU.slice(9, 11) + '/', ALU.slice(7, 23) + '…'];
SCENES.push({
  dur: 30,
  html: () => `${head(5, 'Storage', 'A content-addressed store, per domain')}
    <div class="node" data-k="f" style="${pos(96, 250)}">rtl/ibex_alu.sv</div>
    <div class="abs" data-k="arr" style="${pos(400, 252)};font-size:34px;color:var(--text-3)">→ SHA-256 →</div>
    <div class="node" data-k="dg" style="${pos(640, 250)};color:var(--accent)">${short(ALU, 24)}</div>
    <div class="abs mono" data-k="path" style="${pos(96, 360)};font-size:34px"></div>
    ${['write to tmp/', 'fsync', 'atomic rename'].map((s, i) => `<div class="chip" data-k="w${i}" style="${pos(96 + i * 300, 450)}">${i + 1}. ${s}</div>`).join('')}
    <div class="abs lbl" data-k="imm" style="${pos(1000, 462)};font-size:24px">objects are immutable · directories are Merkle <span class="mono">trees/</span></div>
    ${[['blobs', D.cas.blobs], ['trees', D.cas.trees], ['MB', Math.round(D.cas.bytes / 1e6)]].map(([l, v], i) =>
      `<div class="abs" data-k="st${i}" style="${pos(96 + i * 260, 540)}"><div data-k="sv${i}" style="font-size:64px;font-weight:700"></div><div class="lbl" style="font-size:24px">${l}</div></div>`).join('')}
    <div class="abs lbl" data-k="stl" style="${pos(900, 570, 900)};font-size:24px">the whole demo store: Ibex + CVA6 sources, logs, plans<br>identical files from every clone and build are stored once</div>
    ${[['rtl-designs', 'group rtl', 'var(--accent)', 96], ['cpu-nda', 'group cpu-nda', '#bf5af2', 700]].map(([n, g, c, x], i) =>
      `<div class="abs card" data-k="d${i}" style="${pos(x, 700, 540, 170)};padding:18px 24px;border-color:${c}">
        <div style="font-size:30px;font-weight:700">${n}</div><div class="mono lbl">/cas/${n}/ · ${g}</div>
        <div class="mono" style="font-size:20px;margin-top:10px;color:var(--text-2)">action_cache scoped by (domain, key)</div></div>`).join('')}
    <div class="abs" data-k="who" style="${pos(1320, 720, 520)};font-size:26px;line-height:1.7"></div>
    ${caption()}`,
  update(t, q) {
    heading(q, t);
    enter(q('f'), t, 0.8); enter(q('arr'), t, 1.4); enter(q('dg'), t, 2);
    const n = Math.max(0, Math.min(SEG.length, Math.floor((t - 3) / 0.5) + 1));
    q('path').innerHTML = t < 3 ? '' : SEG.slice(0, n).map((s, i) => `<span style="color:${['var(--text-3)', 'var(--accent)', 'var(--text-2)', 'var(--hit)', 'var(--hit)', 'var(--text)'][i]}">${s}</span>`).join('');
    for (let i = 0; i < 3; i++) {
      enter(q('w' + i), t, 6.5 + i * 0.7);
      color(q('w' + i), t > 6.5 + i * 0.7 + 0.4 ? 'var(--hit-soft)' : 'var(--surface-2)', t > 6.5 + i * 0.7 + 0.4 ? 'var(--hit)' : 'var(--hair)');
    }
    enter(q('imm'), t, 8.8);
    const vals = [D.cas.blobs, D.cas.trees, Math.round(D.cas.bytes / 1e6)];
    for (let i = 0; i < 3; i++) { enter(q('st' + i), t, 10 + i * 0.3); q('sv' + i).textContent = Math.round(vals[i] * eo(clamp((t - 10) / 2))); }
    enter(q('stl'), t, 11);
    enter(q('d0'), t, 15); enter(q('d1'), t, 15.6);
    const w = [];
    if (t > 17) w.push('<span class="mono">alice</span> ∈ rtl → <span class="g">✓ /cas/rtl-designs</span>');
    if (t > 19) w.push('<span class="mono">alice</span> → <span style="color:var(--bad)">✗ /cas/cpu-nda (denied)</span>');
    if (t > 21.5) w.push('<span class="lbl">copying across = <span class="mono">ebs release export</span>, audited</span>');
    q('who').innerHTML = w.join('<br>');
    captions(q, t, [[1, 'Every file is stored <b>once</b>, under its own digest'],
      [6.5, 'Writes are crash-safe: <b>tmp → fsync → rename</b>; nothing is ever overwritten'],
      [15, '<b>Domains</b> are NDA boundaries: one CAS root and one Unix group each'],
      [24, 'The OS enforces access; cache lookups <b>never cross a domain</b>']]);
  },
});

// 6. Early cutoff -----------------------------------------------------------------------------
SCENES.push({
  dur: 20,
  html: () => `${head(6, 'Early cutoff', 'A comment-only edit stops at the first identical output')}
    <div class="abs card" data-k="ed" style="${pos(96, 240, 720, 190)};padding:18px 24px">
      <div class="lbl mono">rtl/ibex_alu.sv</div>
      <div class="code" style="font-size:22px">  <span class="k">endmodule</span>\n<span class="g" data-k="add"></span></div>
      <div class="mono" data-k="dd" style="font-size:20px;margin-top:10px"></div></div>
    <svg class="wires" viewBox="0 0 1920 1080">${[0, 1, 2, 3].map((i) => `<path pathLength="1" data-k="e${i}" d="M1340 ${300 + i * 110} C 1420 ${300 + i * 110}, 1420 465, 1500 465"/>`).join('')}</svg>
    ${['slang[ibex_core]', 'slang[ibex_top]', 'verilator[ibex_core]', 'verilator[ibex_top]'].map((n, i) =>
      `<div class="node" data-k="n${i}" style="${pos(960, 270 + i * 110, 380)};padding:10px 16px">${n}<div data-k="nl${i}" style="font-size:17px;color:var(--text-2)"></div></div>`).join('')}
    <div class="node" data-k="sum" style="${pos(1500, 430, 330)};padding:10px 16px">summary<div data-k="sl" style="font-size:17px;color:var(--text-2)"></div></div>
    <div class="abs" data-k="res" style="${pos(96, 520, 760)};font-size:30px;line-height:1.7"></div>
    ${caption()}`,
  update(t, q) {
    heading(q, t);
    enter(q('ed'), t, 0.6);
    typeIn(q('add'), '// comment-only edit', t, 2, 18);
    q('dd').innerHTML = t > 3.6 ? `digest <span class="c" style="text-decoration:line-through">${short(ALU, 8)}</span> → <span class="o">new</span>` : '';
    for (let i = 0; i < 4; i++) {
      enter(q('n' + i), t, 1 + i * 0.2);
      const run = t > 4.5 + i * 0.2, done = t > 7.5 + i * 0.3;
      color(q('n' + i), run && !done ? 'var(--accent-soft)' : done ? 'var(--hit-soft)' : 'var(--surface)', run ? (done ? 'var(--hit)' : 'var(--accent)') : 'var(--hair)');
      q('nl' + i).innerHTML = done ? 'log digest <span class="g">unchanged ✓</span>' : run ? '<span class="a">rerunning…</span>' : 'cached';
      draw(q('e' + i), P(t, 1.8 + i * 0.1));
    }
    enter(q('sum'), t, 2);
    const cut = t > 9.2;
    color(q('sum'), cut ? 'var(--hit-soft)' : 'var(--surface)', cut ? 'var(--hit)' : 'var(--hair)');
    q('sl').innerHTML = cut ? '<span class="g">same inputs → from cache</span>' : '';
    const r = [];
    if (t > 10.5) r.push('real build #9 on Ibex: <span class="mono a">done=4, cached=1</span>');
    if (t > 12) r.push('the summary, and everything after it, <span class="g">never ran</span>');
    q('res').innerHTML = r.join('<br>');
    captions(q, t, [[1, 'Change one comment in one RTL file'],
      [4.5, 'Every action that reads the file reruns: its <b>input digest</b> changed'],
      [8, 'Their logs come out <b>byte-identical</b>, so downstream keys do not change'],
      [13, 'Normalize reports (sort, no dates) and rebuilds <b>stop early</b>']]);
  },
});

// 7. Speed-ups --------------------------------------------------------------------------------
const TS = D.toolSeconds;
const RUNS = [
  ['CI build, empty cache', 61.9, TS['6'], 72, 'var(--stale)'],
  ['Engineer rebuild', 13.9, 0, 0, 'var(--hit)'],
  ['Fresh checkout, other path', 20.2, 0, 0, 'var(--hit)'],
  ['Edit one target config', 26.5, TS['10'], 2, 'var(--accent)'],
];
SCENES.push({
  dur: 30,
  html: () => `${head(7, 'Results', 'Measured on CVA6 and Ibex')}
    <div class="abs lbl" data-k="hd" style="${pos(96, 196, 1730)};font-size:21px">CVA6 lint, 72 actions (slang + Verilator × 36 targets) · measured ${D.measured}</div>
    <div class="abs lbl" style="${pos(560, 250)};font-size:22px" data-k="h1">wall-clock</div>
    <div class="abs lbl" style="${pos(1160, 250)};font-size:22px" data-k="h2">tool time (sum of action run times)</div>
    <div class="abs lbl" style="${pos(1680, 250)};font-size:22px" data-k="h3">actions run</div>
    ${RUNS.map((r, i) => `<div class="abs" data-k="r${i}" style="${pos(96, 290 + i * 90, 1760, 70)}">
      <div class="abs" style="${pos(0, 18)};font-size:28px">${r[0]}</div>
      <div class="abs" data-k="b${i}" style="${pos(464, 14, 10, 40)};border-radius:8px;background:${r[4]}"></div>
      <div class="abs mono" data-k="bv${i}" style="${pos(470, 18)};font-size:26px"></div>
      <div class="abs" data-k="c${i}" style="${pos(1064, 14, 10, 40)};border-radius:8px;background:${r[4]};opacity:.7"></div>
      <div class="abs mono" data-k="cv${i}" style="${pos(1070, 18)};font-size:26px"></div>
      <div class="abs mono" data-k="n${i}" style="${pos(1600, 12)};font-size:34px;font-weight:700"></div></div>`).join('')}
    <div class="abs card" data-k="k0" style="${pos(96, 690, 520, 150)};padding:20px 26px;border-color:var(--accent)"><div style="font-size:60px;font-weight:800;color:var(--accent)">−97 %</div><div class="lbl" style="font-size:22px">tool time after editing one target's config</div></div>
    <div class="abs card" data-k="k1" style="${pos(660, 690, 520, 150)};padding:20px 26px;border-color:var(--hit)"><div style="font-size:60px;font-weight:800;color:var(--hit)">72 / 72</div><div class="lbl" style="font-size:22px">cache hits in a fresh checkout at another path</div></div>
    <div class="abs card" data-k="k2" style="${pos(1224, 690, 600, 150)};padding:20px 26px"><div style="font-size:30px;font-weight:700">Ibex · 5 actions</div><div class="mono lbl" style="font-size:22px;line-height:1.6">cold 6.9 s → rebuild 2.0 s<br>comment edit 4.3 s, summary cut off</div></div>
    ${caption()}`,
  update(t, q) {
    heading(q, t);
    enter(q('hd'), t, 0.6); enter(q('h1'), t, 1); enter(q('h2'), t, 1); enter(q('h3'), t, 1);
    for (let i = 0; i < RUNS.length; i++) {
      const s = 1.5 + i * 1.6;
      enter(q('r' + i), t, s);
      const p = eio(clamp((t - s - 0.3) / 1.2));
      const [, wall, tool, n] = RUNS[i];
      q('b' + i).style.width = `${Math.max(6, (wall / 62) * 420 * p)}px`;
      q('bv' + i).style.left = `${484 + Math.max(6, (wall / 62) * 420 * p)}px`;
      q('bv' + i).textContent = `${(wall * p).toFixed(1)} s`;
      q('c' + i).style.width = `${Math.max(6, (tool / 548) * 380 * p)}px`;
      q('cv' + i).style.left = `${1084 + Math.max(6, (tool / 548) * 380 * p)}px`;
      q('cv' + i).textContent = `${Math.round(tool * p)} s`;
      q('n' + i).textContent = Math.round(n * p);
    }
    enter(q('k0'), t, 10); enter(q('k1'), t, 10.6); enter(q('k2'), t, 11.2);
    captions(q, t, [[1.5, 'CI builds with <b>--cache write</b> and fills the shared cache'],
      [5, 'Everyone else starts from it: <b>zero tool time</b>, the rest is hashing and fetching'],
      [12, 'Lint is quick; on simulations and synthesis the same <b>actions avoided</b> are hours'],
      [20, 'Failures are cached too: the same inputs <b>fail the same way</b> (CVA6 has 50 real lint errors)']]);
  },
});

// 8. SLURM ------------------------------------------------------------------------------------
const lanes = (() => { // greedy lane packing of the real action intervals
  const ends = [];
  return D.gantt.map(([step, state, s, e]) => {
    let l = ends.findIndex((x) => x <= s + 0.01);
    if (l < 0) { l = ends.length; ends.push(0); }
    ends[l] = e;
    return { step, state, s, e, l };
  });
})();
const LANES = Math.max(...lanes.map((x) => x.l)) + 1;
const TEND = Math.max(...lanes.map((x) => x.e));
const JOBSCRIPT = [
  '<span class="c">#!/bin/bash</span>',
  '<span class="c"># Generated by ebs. Do not edit.</span>',
  'set -euo pipefail',
  'exec ebs-pilot --domain rtl-designs --pool de731c7e… \\',
  '  --cpus 1 --walltime-s 14400 --idle-s 60 --lease-ttl-s 60 \\',
  '  -- ebs-runner',
];
SCENES.push({
  dur: 28,
  html: () => `${head(8, 'Dispatch', 'On SLURM: arrays, pilots, licenses')}
    <div class="abs card" data-k="term" style="${pos(96, 220, 820, 300)};padding:18px 24px"><div class="code" data-k="tl" style="font-size:21px"></div></div>
    <div class="abs card" data-k="js" style="${pos(96, 545, 820, 250)};padding:18px 24px"><div class="lbl mono">job script (array 1000_[0-35%36])</div><div class="code" data-k="jl" style="font-size:19px;margin-top:8px"></div></div>
    <div class="abs card" data-k="gc" style="${pos(960, 220, 864, 575)};padding:18px 24px">
      <div class="lbl">every CVA6 action on the cluster · real start and end times</div>
      <div class="abs" data-k="gbox" style="${pos(24, 56, 816, 460)}">${lanes.map((x, i) =>
        `<div class="abs" data-k="g${i}" style="${pos((x.s / TEND) * 816, x.l * (460 / LANES), 0, Math.max(3, 460 / LANES - 3))};border-radius:3px;background:${x.state === 'f' ? 'var(--stale)' : x.step === 's' ? 'var(--accent)' : '#bf5af2'}"></div>`).join('')}
        <div class="abs" data-k="cur" style="${pos(0, -6, 2, 472)};background:var(--text)"></div></div>
      <div class="abs lbl" style="${pos(24, 530)};font-size:19px"><span class="a">■</span> slang <span style="color:#bf5af2">■</span> verilator <span class="o">■</span> lint failed (cached like any result) · <span data-k="clock" class="mono"></span></div></div>
    ${['-L feature@server:N · queued until licenses are free', 'OOM · NODE_FAIL · preemption → retried, never cached', 'account / QOS per team', '--detach: the build survives logout'].map((c, i) =>
      `<div class="chip" data-k="k${i}" style="${pos(96 + (i % 2) * 880, 820 + Math.floor(i / 2) * 0)};font-size:21px;${i > 1 ? 'display:none' : ''}">${c}</div>`).join('')}
    ${caption()}`,
  update(t, q) {
    heading(q, t);
    enter(q('term'), t, 0.6);
    linesIn(q('tl'), ['<span class="g">$</span> ebs build --executor slurm',
      'plan_ready actions=73',
      'sbatch <span class="a">--array=0-35%36</span> ebs:cc311d0e:pilot → <span class="v">1000</span>',
      'sbatch <span class="a">--array=0-13%14</span> ebs:cc311d0e:pilot → <span class="v">1037</span>',
      'running slang[target=cv32a60x,…] …',
      'build failed (<span class="g">done=22</span>, <span class="o">failed=50</span>, skipped=1)'], t, 1.2, 0.9);
    enter(q('js'), t, 5);
    linesIn(q('jl'), JOBSCRIPT, t, 5.4, 0.3);
    enter(q('gc'), t, 7);
    const now = clamp((t - 8) / 12) * TEND;
    lanes.forEach((x, i) => {
      const w = Math.max(0, Math.min(x.e, now) - x.s);
      q('g' + i).style.width = `${(w / TEND) * 816}px`;
    });
    q('cur').style.left = `${(now / TEND) * 816}px`;
    q('cur').style.opacity = t > 8 && t < 20.5 ? 0.7 : 0;
    q('clock').textContent = t > 8 ? `t = ${now.toFixed(1)} s` : '';
    const sw = t < 17 ? 0 : 2;
    for (let i = 0; i < 4; i++) q('k' + i).style.display = (i >= sw && i < sw + 2) ? 'block' : 'none';
    enter(q('k' + sw), t, sw ? 17 : 9); enter(q('k' + (sw + 1)), t, sw ? 17.4 : 9.4);
    captions(q, t, [[1, 'One <b>job array</b> per step and resource shape, not one sbatch per action'],
      [7, '<b>Pilot</b> jobs pull actions from a queue: no per-action scheduling latency'],
      [13, 'Licenses are a SLURM resource: jobs wait in the queue, <b>not holding a node</b>'],
      [21, 'Captured on <b>FakeSlurm</b>, the SLURM double EBS is tested against']]);
  },
});

// 9. Releases and provenance -----------------------------------------------------------------
const REL_OUT = [['slang[top=ibex_core].log', 'aecc8e407d99'], ['slang[top=ibex_top].log', 'e31de987e23b'],
  ['verilator[top=ibex_core].log', '4132288e6261'], ['verilator[top=ibex_top].log', 'ebcc4b001ddb'], ['summary.summary', 'f97436222628']];
const WHY = [
  'why rtl-team/ibex-lint@2026.12.1:summary.summary',
  '└── output  sha256:f97436222628  [release …]',
  '    └── summary  shell  passed  build 1',
  '        ├── log/slang[top=ibex_core]/…  sha256:aecc8e407d99',
  '        │   ├── slang[top=ibex_core]  shell  passed',
  '        │   │   toolchain sha256:8fc3faf9d602',
  '        │   │   ├── ebs/lint.f        sha256:246b6e736261 (source)',
  '        │   │   ├── rtl/ibex_alu.sv   sha256:6fb9a6a300bb (source)',
  '        │   │   ├── rtl/ibex_core.sv  sha256:d64156ec4538 (source)',
  '        │   │   └── … 247 more',
];
SCENES.push({
  dur: 27,
  html: () => `${head(9, 'Teams', 'Releases, channels and provenance')}
    <div class="abs card" data-k="rel" style="${pos(96, 220, 760, 360)};padding:20px 26px;border-color:var(--accent)">
      <div style="font-size:34px;font-weight:700">rtl-team/ibex-lint <span class="a">2026.12.1</span></div>
      <div class="lbl">from CI build #${D.release.build} · “${D.release.notes}”</div>
      <div data-k="ro" style="margin-top:14px">${REL_OUT.map(([n, d], i) => `<div class="mono" data-k="o${i}" style="font-size:21px;line-height:1.7"><span class="g">●</span> ${n} <span class="c">${d}…</span></div>`).join('')}</div></div>
    <div class="abs" data-k="chn" style="${pos(96, 610)}"><span class="pill mono" style="font-size:26px;border-color:var(--hit);color:var(--hit)">stable</span> <span data-k="ptr" style="font-size:26px" class="mono"></span></div>
    <div class="abs card" data-k="cons" style="${pos(96, 690, 760, 170)};padding:16px 24px">
      <div class="lbl mono">verification/flow.yaml</div>
      <div class="code" style="font-size:21px"><span class="k">imports</span>:\n  <span class="k">lint</span>: { <span class="k">from</span>: rtl-team/ibex-lint, <span class="k">channel</span>: stable }</div>
      <div class="mono lbl" style="font-size:19px;margin-top:6px"><span class="a">ebs lock update</span> → flow.lock pins 2026.12.1 in git</div></div>
    <div class="abs card" data-k="why" style="${pos(920, 220, 904, 520)};padding:20px 26px"><div class="code" data-k="wl" style="font-size:19px;line-height:1.55"></div></div>
    ${['immutable', 'yank: withdrawn, still reproducible', 'signed SLSA attestation', 'ebs verify: re-plans to the same keys'].map((c, i) =>
      `<div class="chip" data-k="k${i}" style="${pos(920 + (i % 2) * 450, 770 + Math.floor(i / 2) * 64)};font-size:21px">${c}</div>`).join('')}
    ${caption()}`,
  update(t, q) {
    heading(q, t);
    enter(q('rel'), t, 0.6);
    for (let i = 0; i < 5; i++) enter(q('o' + i), t, 1.4 + i * 0.3, 0.4, 10);
    enter(q('chn'), t, 4);
    typeIn(q('ptr'), '──────▶ 2026.12.1', t, 4.4, 20);
    enter(q('cons'), t, 6.5);
    enter(q('why'), t, 10);
    linesIn(q('wl'), WHY.map((l) => esc(l).replace(/sha256:[0-9a-f]{12}/g, (m) => `<span class="v">${m}</span>`).replace(/\(source\)/g, '<span class="c">(source)</span>')), t, 10.4, 0.45);
    for (let i = 0; i < 4; i++) enter(q('k' + i), t, 16.5 + i * 0.4);
    captions(q, t, [[1, 'A <b>release</b> is a named, immutable selection of build outputs'],
      [4, '<b>Channels</b> like stable or nightly move between releases'],
      [6.5, 'Consumers import a channel; <b>flow.lock</b> pins the exact release'],
      [10, '<b>ebs why</b>: from any artifact back to the actions, toolchains and source digests']]);
  },
});

// 10. Dashboard -------------------------------------------------------------------------------
const SHOTS = [
  // [page, caption, [focus x, focus y (fractions of the screenshot), final zoom]]
  ['builds', 'Builds of a domain: status and the cached/done split of each', [0.85, 0.3, 1.5]],
  ['build', 'One build: the step graph, live while it runs', [0, 0.45, 1.4]],
  ['metrics', 'Cache hit rate and CPU-hours saved, per step', [0, 0.22, 1.6]],
  ['releases', 'Releases and where each channel points', [0, 0.3, 1.5]],
];
SCENES.push({
  dur: 26,
  html: () => `${head(10, 'Dashboard', 'The same data, in the browser')}
    <div class="abs card" data-k="win" style="${pos(310, 195, 1300, 720)};overflow:hidden;padding:0">
      <div style="height:44px;background:var(--surface-2);border-bottom:1px solid var(--hair);display:flex;align-items:center;gap:10px;padding:0 18px">
        <span style="width:14px;height:14px;border-radius:7px;background:#ff5f57"></span><span style="width:14px;height:14px;border-radius:7px;background:#febc2e"></span><span style="width:14px;height:14px;border-radius:7px;background:#28c840"></span>
        <span class="mono lbl" style="margin-left:20px;font-size:19px" data-k="url"></span></div>
      <div class="abs" style="${pos(0, 44, 1300, 676)};overflow:hidden">
        ${SHOTS.map(([n], i) => `<img data-k="i${i}" src="assets/${n}.png" class="abs" style="${pos(0, 0, 1300, 813)}">`).join('')}</div></div>
    ${caption()}`,
  update(t, q) {
    heading(q, t);
    enter(q('win'), t, 0.5, 0.8, 40);
    const per = 6.2;
    const k = Math.min(SHOTS.length - 1, Math.floor(Math.max(0, t - 1) / per));
    for (let i = 0; i < SHOTS.length; i++) {
      const lt = t - 1 - i * per;
      const o = i === k ? P(lt, 0, 0.5) : (i === k - 1 ? 1 - P(t - 1 - k * per, 0, 0.5) : 0);
      const [fx0, fy0, s1] = SHOTS[i][2];
      q('i' + i).style.opacity = o;
      q('i' + i).style.transformOrigin = `${fx0 * 1300}px ${fy0 * 813}px`;
      q('i' + i).style.transform = `scale(${lerp(1, s1, eio(clamp((lt - 1.5) / 3.5)))})`;
    }
    q('url').textContent = `ebs-meta.example/ui/#/d/rtl-designs/${['builds', 'builds/10', 'metrics', 'releases'][k]}`;
    captions(q, t, SHOTS.map(([, c], i) => [1 + i * per, c]).concat([[25, '']]).slice(0, 4));
  },
});

// 11. IDE integrations ------------------------------------------------------------------------
const IDES = [
  ['VS Code', 'integrations/vscode/tasks.json', '{ <span class="s">"label"</span>: <span class="v">"ebs: build"</span>,\n  <span class="s">"command"</span>: <span class="v">"ebs build -f ${input:flow} -k"</span>,\n  <span class="s">"group"</span>: { <span class="s">"kind"</span>: <span class="v">"build"</span>, <span class="s">"isDefault"</span>: true },\n  <span class="s">"problemMatcher"</span>: <span class="v">"$ebs-flow"</span> }', 'Ctrl+Shift+B builds · flow errors land in Problems'],
  ['Neovim', 'integrations/nvim/ebs.lua', '<span class="k">vim.lsp.config</span>(<span class="v">\'yamlls\'</span>, { … flow.v1.schema.json … })\n<span class="k">vim.api.nvim_create_user_command</span>(<span class="v">\'EbsBuild\'</span>,\n  <span class="k">function</span>(opts) run(<span class="v">\'ebs build -k \'</span> .. opts.args) <span class="k">end</span>, …)', ':EbsPlan · :EbsBuild · schema completion in flow.yaml'],
  ['JetBrains', 'integrations/jetbrains/ebs_build.run.xml', '&lt;<span class="k">configuration</span> name=<span class="v">"ebs build"</span> type=<span class="v">"ShConfigurationType"</span>&gt;\n  &lt;<span class="k">option</span> name=<span class="v">"SCRIPT_TEXT"</span> value=<span class="v">"ebs build -k"</span> /&gt;', 'run configuration + JSON schema mapping'],
  ['Make · CI', 'integrations/make/ebs.mk · integrations/ci/', '<span class="k">ebs-build</span>:\n\tebs build -f $(EBS_FLOW) --cache $(EBS_CACHE) -k $(EBS_STEPS)\n<span class="c"># CI: ebs build --ci → JUnit, summary, cache write</span>', 'make ebs-build · GitHub Actions and GitLab CI templates'],
];
SCENES.push({
  dur: 22,
  html: () => `${head(11, 'Integrations', 'From the editor you already use')}
    ${IDES.map(([n, f, code, sub], i) => `<div class="abs card" data-k="w${i}" style="${pos(96 + (i % 2) * 880, 220 + Math.floor(i / 2) * 340, 848, 310)};padding:0;overflow:hidden">
      <div style="height:48px;background:var(--surface-2);border-bottom:1px solid var(--hair);display:flex;align-items:center;padding:0 20px;gap:16px">
        <b style="font-size:22px">${n}</b><span class="mono lbl" style="font-size:18px">${f}</span></div>
      <div class="code" style="font-size:19px;padding:16px 22px">${code}</div>
      <div class="abs" style="${pos(22, 250)};font-size:22px;color:var(--accent)">${sub}</div></div>`).join('')}
    ${caption()}`,
  update(t, q) {
    heading(q, t);
    for (let i = 0; i < 4; i++) enter(q('w' + i), t, 1 + i * 2.2, 0.7, 40);
    captions(q, t, [[1, 'Ready-to-copy files in <b>integrations/</b>'],
      [9, 'Every editor validates <b>flow.yaml</b> against the published JSON schema'],
      [15, 'CI runs <b>ebs build --ci</b>: it writes the cache everyone else reads']]);
  },
});

// 12. Outro -----------------------------------------------------------------------------------
const RECAP = [
  ['Action keys', 'rerun only when inputs, params, tools or env change'],
  ['Shared cache', 'CI fills it, everyone hits it, per NDA domain'],
  ['CAS', 'every byte stored once, immutable, crash-safe'],
  ['SLURM', 'job arrays, pilots, license-aware queueing'],
  ['Releases', 'immutable, channels, flow.lock, signed provenance'],
  ['Visibility', 'dashboard, ebs why, debug and reproduce'],
];
SCENES.push({
  dur: 14,
  html: () => `
    <div class="abs" data-k="t" style="${pos(0, 120, 1920)};text-align:center;font-size:64px;font-weight:800">EBS, in one screen</div>
    ${RECAP.map(([a, b], i) => `<div class="abs card" data-k="r${i}" style="${pos(160 + (i % 3) * 540, 270 + Math.floor(i / 3) * 210, 500, 180)};padding:24px 28px">
      <div style="font-size:34px;font-weight:700;color:var(--accent)">${a}</div><div style="font-size:24px;color:var(--text-2);margin-top:10px">${b}</div></div>`).join('')}
    <div class="abs" data-k="u" style="${pos(0, 760, 1920)};text-align:center;font-size:36px">Docs, quickstart and tutorials: <span class="mono a">mouettesylvain-spec.github.io/ebs</span></div>
    <div class="abs lbl" data-k="cr" style="${pos(0, 850, 1920)};text-align:center;font-size:21px;line-height:1.6">Designs: lowRISC Ibex (CHERIoT variant, Apache-2.0) · OpenHW Group CVA6 (Solderpad Hardware License 0.51).<br>Only file names, digests, timings and tool logs are shown; no design source. Tools: slang, Verilator.</div>`,
  update(t, q) {
    enter(q('t'), t, 0.3);
    for (let i = 0; i < RECAP.length; i++) enter(q('r' + i), t, 1 + i * 0.4);
    enter(q('u'), t, 4.5); enter(q('cr'), t, 5.5);
  },
});

// ---------------------------------------------------------------------------------------------
const stage = document.getElementById('stage');
const progress = document.getElementById('progress');
let start = 0;
for (const s of SCENES) {
  s.start = start; start += s.dur;
  s.el = document.createElement('div');
  s.el.className = 'scene';
  s.el.innerHTML = s.html();
  stage.insertBefore(s.el, progress);
  const cache = new Map();
  s.q = (k) => {
    if (!cache.has(k)) cache.set(k, s.el.querySelector(`[data-k="${k}"]`));
    return cache.get(k);
  };
}
window.TOTAL = start;
window.CHAPTERS = SCENES.map((s) => s.start);

window.render = function render(t) {
  for (const s of SCENES) {
    const lt = t - s.start;
    const on = lt >= 0 && lt < s.dur;
    s.el.style.display = on ? 'block' : 'none';
    if (!on) continue;
    s.update(lt, s.q);
    s.el.style.opacity = Math.min(P(lt, 0, 0.5), 1 - clamp((lt - s.dur + 0.5) / 0.5));
  }
  progress.style.width = `${(t / window.TOTAL) * 1920}px`;
};

window.ready = Promise.all([document.fonts.ready,
  ...[...document.images].map((i) => i.decode().catch(() => undefined))]);

if (location.search.includes('play')) {
  const at = Number(new URLSearchParams(location.search).get('t') || 0);
  const t0 = performance.now() - at * 1000;
  const loop = () => { window.render(((performance.now() - t0) / 1000) % window.TOTAL); requestAnimationFrame(loop); };
  window.ready.then(loop);
} else {
  window.render(Number(new URLSearchParams(location.search).get('t') || 0));
}
