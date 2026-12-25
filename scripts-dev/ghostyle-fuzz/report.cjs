/**
 * @file HTML report of scripts-dev/ghostyle-fuzz.cjs.
 * @description
 * buildReportHtml(data) returns one self-contained page (no network, no
 * external script). The data is embedded as JSON; the views are drawn in the
 * browser with plain SVG and canvas:
 *
 *   1. Two criteria   escapeRate × worstCase for every trial, Pareto front
 *   2. Leaderboard    sortable on escapeRate, worstCase, medianMargin, ...
 *   3. Trial detail   anchor + strokes, palette, evasion profile, pose map
 *   4. Fuzz matrix    trials × imprints, colour = dAtlas
 *   5. What matters   one trial feature against one score, with Pearson r
 *   6. Compare        dAtlas profiles of up to four ticked trials
 *   7. Models         one table for each recognition model; only when there is a
 *                     model other than face-api
 *
 * Views 1 to 6 are of the face-api trials. A recipe that only the other models
 * measured has view 7 only.
 *
 * The colours are the tokens of styles/tokens.css, the bar is
 * styles/tool-bar.css and the no-face stripes are lab-js/no-face.mjs: their
 * text is copied into the page when the report is made. Do not define a
 * colour here. On paper the ground is white.
 *
 * See /docs/guides/localfuzzer-report.html for what each view is for.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

/** The tokens that the report uses, in the order of the file: an alias needs the token that it names. */
const TOKENS = ['--gm-bg', '--gm-bg-deep', '--gm-ink', '--gm-green-soft', '--gm-green', '--gm-green-deep', '--gm-green-night', '--gm-cream', '--gm-yellow',
   '--serif', '--sans', '--mono',
   '--gm-tool-ground', '--gm-tool-panel', '--gm-tool-panel-raised', '--gm-tool-line', '--gm-tool-hairline', '--gm-tool-hairline-soft', '--gm-tool-text', '--gm-tool-muted', '--gm-tool-faint',
   '--gm-tool-bar-height', '--gm-tool-red', '--gm-tool-yellow', '--gm-tool-green', '--gm-tool-grey', '--gm-no-face', '--gm-no-face-fine'];

function tokenCss() {
   const source = read('styles/tokens.css');
   return TOKENS.map((name) => {
      const match = new RegExp(`^\\s*${name}:\\s*([^;]+);`, 'm').exec(source);
      if (!match) throw new Error(`styles/tokens.css has no ${name}`);
      return `  ${name}: ${match[1]};`;
   }).join('\n');
}

function escapeJson(value) {
   return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** The bar of the tools. The comment at the top of the file is for a developer. */
const toolBarCss = () => read('styles/tool-bar.css').replace(/\/\*[\s\S]*?\*\/\s*/g, '').trim();

/** lab-js/no-face.mjs as text for a classic script: the functions without `export`. */
const noFaceSource = () => read('lab-js/no-face.mjs').replace(/^export /gm, '').trim();

/** The same module for this file, which is CommonJS. */
const noFace = new Function(`${noFaceSource()}\nreturn { noFaceSvgPattern };`)();

/** The section of the recognition models. Without measurements of a model other than face-api the page has no section. */
const modelsSection = (models) => (!models || !models.length ? '' : `
<section>
  <div class="panel">
    <h2>7 · Recognition models</h2>
    <p class="sub">Each table is a separate measurement: the model has its own threshold and its own clean images of this face. Do not compare a distance of one model with a distance of another one. A seed is the same pattern in each table, and the first one is the best for that model only. Click a pattern to find it in the other tables. A pose is <i>recognised</i> when the model finds the face and the distance to the nearest clean pose is at or below its threshold. The strip has one cell for each pose, from left to right by yaw: red, recognised; green, face found and not recognised; stripes, no face found.</p>
    <div class="models" id="models"></div>
  </div>
</section>
`);

function buildReportHtml(data) {
   return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Ghostyle Fuzzer report</title>
<style>
:root {
${tokenCss()}
  /* The marks of the charts. Paper has different values. */
  --mark: var(--gm-tool-text); --mark-2: var(--gm-tool-grey); --mark-3: var(--gm-bg); --limit: var(--gm-tool-yellow);
  color-scheme: dark;
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--gm-tool-ground); color: var(--gm-tool-text); font: 400 14px/1.45 var(--sans); }
.intro, section { padding: 16px 20px; }
.intro { padding-bottom: 4px; }
h2 { font: 700 19px/1.2 var(--serif); margin: 0 0 6px; }
.sub { color: var(--gm-tool-muted); margin: 0 0 12px; max-width: 900px; }
.facts { display: flex; flex-wrap: wrap; gap: 8px 22px; color: var(--gm-tool-muted); }
.facts b { color: var(--gm-tool-text); font-weight: 700; }
.chip { display: inline-block; width: 14px; height: 14px; border-radius: 3px; vertical-align: -2px; border: 1px solid var(--gm-tool-hairline); }
.grid2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; }
@media (max-width: 1000px) { .grid2 { grid-template-columns: 1fr; } }
.panel { background: var(--gm-tool-panel); border: 1px solid var(--gm-tool-line); border-radius: 8px; padding: 14px; min-width: 0; }
.controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 10px; color: var(--gm-tool-muted); }
select, button, input[type=number] { background: var(--gm-tool-ground); color: var(--gm-tool-text); border: 1px solid var(--gm-tool-line); border-radius: 6px; padding: 4px 8px; font: inherit; }
button { cursor: pointer; }
svg { display: block; max-width: 100%; height: auto; }
svg text { fill: var(--gm-tool-muted); font: 400 11px var(--mono); }
.tablewrap { max-height: 460px; overflow: auto; border: 1px solid var(--gm-tool-line); border-radius: 8px; }
table { border-collapse: collapse; width: max-content; min-width: 100%; font-variant-numeric: tabular-nums; }
th, td { padding: 5px 6px; border-bottom: 1px solid var(--gm-tool-line); text-align: right; white-space: nowrap; font-size: 13px; }
th { position: sticky; top: 0; background: var(--gm-tool-panel-raised); cursor: pointer; user-select: none; }
th.sorted::after { content: " ▼"; color: var(--gm-tool-text); }
td.l, th.l { text-align: left; }
tr.sel td { background: var(--gm-tool-panel-raised); }
tr:hover td { background: var(--gm-tool-hairline-soft); }
.badge { font-size: 11px; padding: 1px 6px; border-radius: 9px; background: var(--gm-tool-text); color: var(--gm-tool-ground); }
.muted { color: var(--gm-tool-muted); }
code, .mono { font-family: var(--mono); font-size: 12px; }
.detail { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 16px; }
@media (max-width: 800px) { .detail { grid-template-columns: 1fr; } }
.legend { display: flex; flex-wrap: wrap; gap: 6px 16px; color: var(--gm-tool-muted); font-size: 12px; margin-top: 6px; }
.legend span::before { content: ""; display: inline-block; width: 16px; height: 3px; margin-right: 5px; vertical-align: middle; background: var(--c); }
.legend .area::before { width: 12px; height: 12px; }
[hidden] { display: none !important; }
.models { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); gap: 20px; }
.models h3 { font: 700 15px/1.25 var(--sans); margin: 0 0 4px; }
.models p { margin: 0 0 8px; color: var(--gm-tool-muted); font-size: 13px; }
.models .strip { width: 96px; height: 12px; }
.models td:first-child { white-space: normal; overflow-wrap: anywhere; min-width: 96px; max-width: 150px; }
canvas { max-width: 100%; image-rendering: pixelated; }
.empty { color: var(--gm-tool-muted); padding: 20px 0; }
a { color: var(--gm-tool-text); }
.print-report { display: none; }
.print-recipe { break-before: page; }
.print-recipe:first-child { break-before: auto; }
.print-recipe__title { margin: 0; padding: 18px 20px 8px; font-size: 22px; }
.print-guide { margin-top: 12px; padding: 12px 14px; border-left: 4px solid var(--gm-tool-text); border-radius: 6px; background: var(--gm-tool-ground); color: var(--gm-tool-text); }
.print-guide h3 { margin: 0 0 5px; font-size: 13px; color: var(--gm-tool-text); }
.print-guide p { margin: 0; font-size: 12px; }
@media print {
  @page { margin: 12mm; }
  :root {
    --gm-tool-ground: white; --gm-tool-panel: white; --gm-tool-panel-raised: var(--gm-cream); --gm-tool-line: var(--gm-green-soft);
    --gm-tool-text: var(--gm-ink); --gm-tool-muted: color-mix(in srgb, var(--gm-ink) 72%, white); --gm-tool-faint: color-mix(in srgb, var(--gm-ink) 40%, white);
    --gm-tool-hairline: color-mix(in srgb, var(--gm-ink) 16%, white);
    --mark-2: color-mix(in srgb, var(--gm-ink) 45%, white); --mark-3: var(--gm-bg-deep); --limit: var(--gm-bg-deep);
    color-scheme: light;
  }
  body { font-size: 10pt; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .screen-report { display: none !important; }
  .print-report { display: block; }
  .print-recipe { break-before: page; }
  .print-recipe:first-child { break-before: auto; }
  .print-recipe section { padding: 8px 0; }
  .print-recipe .intro { padding: 0 0 8px; }
  .print-recipe .panel { break-inside: avoid; }
  .print-recipe .panel:has(.models) { break-inside: auto; }
  .print-recipe .models { display: block; }
  .print-recipe .models tr { break-inside: avoid; }
  .print-recipe .grid2 { grid-template-columns: 1fr; }
  .print-recipe .recipe-controls { display: none !important; }
  .print-recipe .tablewrap { max-height: none; overflow: visible; }
  .print-recipe th { position: static; }
  .print-recipe th:last-child, .print-recipe td:last-child { display: none; }
  .print-recipe .models td:last-child, .print-recipe .models th:last-child { display: table-cell; }
  .print-recipe svg { max-height: 185mm; }
  .print-recipe img.print-canvas { max-width: 100%; height: auto; image-rendering: pixelated; }
  .print-guide { break-inside: avoid; background: var(--gm-cream); border: 1px solid var(--gm-green-soft); border-left-width: 4px; }
}
${toolBarCss()}
.tool-bar__state > span::first-letter { text-transform: none; }
@media print { .tool-bar__home { display: none; } }
</style>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${noFace.noFaceSvgPattern('no-face', 4)}${noFace.noFaceSvgPattern('no-face-fine', 2)}</defs></svg>
<div class="screen-report" id="screenReport">
<header class="tool-bar">
  <a class="tool-bar__home" href="https://ghostmaxxing.vecna.eu/" aria-label="Ghostmaxxing website"><img src="data:image/svg+xml,${encodeURIComponent(read('images/logo/mark-small-ondark.svg'))}" width="22" height="22" alt=""></a>
  <h1 class="tool-bar__name">Ghostyle Fuzzer report</h1>
  <div class="tool-bar__state"><span id="reportState"></span></div>
</header>
<div class="intro">
  <p class="sub">Ghostyles measured on the poses of one video. In parts 1 to 6 every distance is face-api's, measured in this lab with its own models; "escaped" means escaped <i>this</i> detector on <i>this</i> face, not protection against other systems. <a href="https://ghostmaxxing.vecna.eu/docs/guides/localfuzzer-report.html">How to read this report</a>.</p>
  <div class="facts" id="facts"></div>
</div>

<section>
  <div class="controls recipe-controls">
    Recipe <select id="recipe"></select>
    <label><input type="checkbox" id="showPruned"> include pruned trials</label>
    <span id="counts"></span>
  </div>
  <p class="sub" id="noTrials" hidden>face-api did not measure this recipe, thus parts 1 to 6 are empty and are not on the page. Part 7 has the other models.</p>
  <div class="facts" id="summary" style="margin-bottom:12px"></div>
  <div class="grid2 trials-part">
    <div class="panel">
      <h2>1 · Two criteria</h2>
      <p class="sub">X: share of imprints that escape (face lost, or dAtlas &gt; threshold). Y: worst case, the smallest dAtlas over all imprints: one recognised frame is enough for a camera. Highlighted: the Pareto front, trials no other trial beats on both. Click a point.</p>
      <div id="scatter"></div>
    </div>
    <div class="panel">
      <h2>2 · Leaderboard</h2>
      <p class="sub">Click a column to sort, a row to open the trial, a box to compare. escape = lost + descr: <i>lost</i> is the share of imprints where the detector found no face, <i>descr</i> the share where a face was found but its descriptor is &gt; threshold from every clean imprint; <i>coverage</i> is the share of the face oval under the strokes.</p>
      <div class="tablewrap"><table id="board"></table></div>
    </div>
  </div>
</section>

<section class="trials-part">
  <div class="panel">
    <h2>3 · Trial <span id="trialTitle" class="mono"></span></h2>
    <div class="detail">
      <div>
        <div id="thumb"></div>
        <div id="palette" style="margin-top:8px"></div>
        <p class="mono muted" id="cli" style="white-space:normal;word-break:break-all"></p>
        <div id="files"></div>
      </div>
      <div>
        <h2 style="font-size:14px">Evasion profile</h2>
        <p class="sub">X: time in the video; a tick per imprint. Y: face-api distance. Strip under the axis: face presence (MediaPipe), striped where no face was found.</p>
        <div id="profile"></div>
        <div class="legend">
          <span style="--c:var(--mark)">dAtlas (nearest clean pose)</span>
          <span style="--c:var(--mark-2)">dPair (same frame, clean)</span>
          <span class="area" style="--c:var(--gm-tool-faint)">noise (clean drift between neighbouring poses)</span>
          <span style="--c:repeating-linear-gradient(90deg, var(--limit) 0 5px, transparent 5px 8px)">threshold</span>
          <span class="area" style="--c:var(--gm-no-face-fine)">no face found</span>
        </div>
        <h2 style="font-size:14px;margin-top:14px">Pose map</h2>
        <p class="sub">One cell per pose bin (yaw × pitch). Colour: dAtlas, red below the threshold, cream at the threshold (recognised), green above (escaped); yellow and black stripes: no face found; grey: pose seen but never recognised clean, so not measurable.</p>
        <div id="posemap"></div>
      </div>
    </div>
  </div>
</section>

<section class="trials-part">
  <div class="panel">
    <h2>4 · Fuzz matrix</h2>
    <p class="sub">Rows: trials (best first). Columns: imprints. Colour: dAtlas, same scale as the pose map. Green or striped rows are good trials; red columns are poses that defeat every trial. Click a row.</p>
    <div class="controls">
      Rows by <select id="matrixRows"><option value="escapeRate">escapeRate</option><option value="worstCase">worstCase</option></select>
      Columns by <select id="matrixCols"><option value="yaw">yaw</option><option value="t">time</option></select>
      <span id="matrixNote" class="muted"></span>
    </div>
    <div id="matrix"></div>
  </div>
</section>

<section class="trials-part">
  <div class="grid2">
    <div class="panel">
      <h2>5 · What matters</h2>
      <p class="sub">One property of the trial against one score. Pearson r says how much they move together across trials; it is a hint, not a cause.</p>
      <div class="controls">X <select id="featX"></select> Y <select id="featY"><option value="escapeRate">escapeRate</option><option value="lostRate">lostRate (detector lost the face)</option><option value="descriptorEscape">descriptorEscape (identity moved)</option><option value="worstCase">worstCase</option><option value="medianMargin">medianMargin</option></select> <span id="pearson" class="mono"></span></div>
      <div id="features"></div>
    </div>
    <div class="panel">
      <h2>6 · Compare</h2>
      <p class="sub">dAtlas over time for the trials ticked in the leaderboard (up to four).</p>
      <div id="compare"></div>
    </div>
  </div>
</section>
${modelsSection(data.models)}
</div>
<div class="print-report" id="printReport" aria-label="Printable report with every recipe"></div>

<script type="application/json" id="data">${escapeJson(data)}</script>
<script>
(() => {
${noFaceSource()}

const DATA = JSON.parse(document.getElementById('data').textContent);
const A = DATA.atlas;
const TH = DATA.threshold;
const NS = 'http://www.w3.org/2000/svg';
// Two colours, solid and dashed: red, yellow and green have a meaning.
const COMPARE_LINES = [
  { colour: 'var(--mark)', dash: 'none' }, { colour: 'var(--mark-3)', dash: 'none' },
  { colour: 'var(--mark)', dash: '6 4' }, { colour: 'var(--mark-3)', dash: '6 4' },
];
const lineSwatch = (line) => (line.dash === 'none' ? line.colour : 'repeating-linear-gradient(90deg, ' + line.colour + ' 0 5px, transparent 5px 8px)');
DATA.models ??= [];
const state = { recipe: null, showPruned: false, sort: 'escapeRate', selected: null, seed: null, compare: new Set() };

const PRINT_GUIDANCE = {
  scatter: ['1 · Two criteria', 'Each point is one trial. The two axes are the escape rate and the worst case. The escape rate is the part of the clean poses that escaped. The worst case is the smallest dAtlas of the trial. Higher and more to the right is stronger in this test. The line is the Pareto front: the trials that no other trial beats on the two numbers.'],
  board: ['2 · Leaderboard', 'Escape is lost + descr. Lost: the detector found no face. Descr: the detector found a face and its distance from all the clean poses was above the threshold. Worst is the smallest dAtlas. Margin is the median distance above or below the threshold. Coverage is the part of the face oval that has paint on it.'],
  thumb: ['3 · Trial', 'This is the selected trial. Its seed gives the same Ghostyle again with the same atlas and recipe. The image, the colours, the coverage and the command describe the input. The scores are for this face, video, model and threshold only.'],
  profile: ['Evasion profile', 'Each mark is one clean pose at its time in the video. dAtlas is the distance to the nearest clean pose. dPair is the distance to the same frame. A value above the threshold escapes. Yellow and black stripes mean that the detector found no face, thus there is no distance. The grey band is the normal change between clean poses.'],
  posemap: ['Pose map', 'Each cell is one head angle: left-right by up-down. Red is below the threshold, cream is at the threshold (a match), and green is above it. Yellow and black stripes mean that the detector found no face. Grey means that face-api did not recognise the clean pose, thus the fuzzer cannot score it.'],
  matrix: ['4 · Fuzz matrix', 'The rows are trials and the columns are clean imprints. The colours are those of the pose map. A green or striped row is a trial that works on many poses. A red column is a pose that defeats many Ghostyles. A grey or empty cell is not an escape.'],
  features: ['5 · What matters', 'Each point is one complete trial. The view compares one property of the Ghostyle with one result. Pearson r is between −1 and +1. It shows that two values change together in this recipe. It does not show a cause. With few trials, r is not stable.'],
  compare: ['6 · Compare', 'The lines show a maximum of four trials on the timeline of the video. Compare where each dAtlas line goes above the threshold and where the face is lost. This view compares Ghostyles in one atlas. Do not compare the escape rates of atlases that have different poses or a different number of imprints.'],
  models: ['7 · Recognition models', 'Each table is one model with its own threshold and its own clean images of the face. A seed is the same pattern in each table. Recognised is the number of poses where the model finds the face and the distance is at or below its threshold. The first pattern of a table is the best one for that model only. A smaller number is a stronger pattern for that model. Do not compare a distance of one model with a distance of another one.'],
};

const fmt = (v, d = 3) => (v === null || v === undefined || Number.isNaN(v) ? '—' : Number(v).toFixed(d));
const pct = (v) => (v === null || v === undefined ? '—' : (100 * v).toFixed(1) + '%');
const worstValue = (s) => (s.allLost ? Infinity : (s.worstCase === null ? -Infinity : s.worstCase));
const worstLabel = (s) => (s.allLost ? 'all lost' : fmt(s.worstCase));
const marginLabel = (s) => (s.medianMargin === null ? (s.lost * 2 > s.imprints ? 'lost' : '—') : fmt(s.medianMargin));
const el = (name, attrs = {}, parent) => {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
};
const svgText = (parent, x, y, text, anchor = 'start') => { const t = el('text', { x, y, 'text-anchor': anchor }, parent); t.textContent = text; return t; };
// The colours of the distance scale, from the tokens. A canvas needs numbers.
const rgbOf = (() => {
  const probe = document.createElement('i');
  document.body.appendChild(probe);
  const read = (name) => { probe.style.color = 'var(' + name + ')'; return getComputedStyle(probe).color.match(/[\\d.]+/g).slice(0, 3).map(Number); };
  const values = { below: read('--gm-tool-red'), at: read('--gm-cream'), above: read('--gm-tool-green'), none: read('--gm-green') };
  probe.remove();
  return values;
})();
const css = (rgb) => 'rgb(' + rgb.map(Math.round).join(',') + ')';
const isLost = (row) => !row || row.detection === 'lost';
/** Fill of a distance, or of a pose with no distance. The no-face stripes are for the caller. */
function distColour(row) {
  const d = row.dAtlas;
  if (d === null || d === undefined) return css(rgbOf.none);
  const k = Math.max(-1, Math.min(1, (d - TH) / 0.35));
  return css(rgbOf.at.map((v, i) => v + ((k < 0 ? rgbOf.below : rgbOf.above)[i] - v) * Math.abs(k)));
}

// ---- trials --------------------------------------------------------------
function visibleTrials() {
  return DATA.trials.filter((t) => t.recipeId === state.recipe && (state.showPruned || !t.pruned));
}
function pareto(items) {
  const front = new Set();
  for (const a of items) {
    const ae = a.scores.escapeRate, aw = worstValue(a.scores);
    if (!items.some((b) => b !== a && b.scores.escapeRate >= ae && worstValue(b.scores) >= aw && (b.scores.escapeRate > ae || worstValue(b.scores) > aw))) front.add(a);
  }
  return front;
}
const sorters = {
  escapeRate: (a, b) => (b.scores.escapeRate - a.scores.escapeRate) || (worstValue(b.scores) - worstValue(a.scores)),
  worstCase: (a, b) => (worstValue(b.scores) - worstValue(a.scores)) || (b.scores.escapeRate - a.scores.escapeRate),
  medianMargin: (a, b) => ((b.scores.medianMargin ?? -9) - (a.scores.medianMargin ?? -9)),
  lost: (a, b) => b.scores.lost - a.scores.lost,
  lostRate: (a, b) => b.scores.lostRate - a.scores.lostRate,
  descriptorEscape: (a, b) => (b.scores.descriptorEscape - a.scores.descriptorEscape) || (b.scores.escapeRate - a.scores.escapeRate),
  coverage: (a, b) => b.coverage - a.coverage,
  seed: (a, b) => a.seed - b.seed,
};
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sum = (a) => a.reduce((x, y) => x + y, 0);

// ---- per-recipe summary ------------------------------------------------------
function renderSummary() {
  const box = document.getElementById('summary');
  const all = visibleTrials();
  const complete = all.filter((t) => !t.pruned);
  const pool = complete.length ? complete : all;
  if (!pool.length) { box.innerHTML = ''; return; }
  const rows = pool.flatMap((t) => t.rows);
  const detected = rows.filter((r) => r.detection !== 'lost');
  const items = [
    ['recipe', state.recipe],
    ['complete sweeps', complete.length + ' of ' + all.length],
    ['escape (mean)', pct(avg(pool.map((t) => t.scores.escapeRate)))],
    ['= detector lost the face', pct(avg(pool.map((t) => t.scores.lostRate)))],
    ['+ identity moved > ' + TH, pct(avg(pool.map((t) => t.scores.descriptorEscape)))],
    ['identity moved, given a face was found', detected.length ? pct(detected.filter((r) => r.dAtlas > TH).length / detected.length) : '—'],
    ['face covered (mean)', pct(avg(pool.map((t) => t.coverage)))],
  ];
  box.innerHTML = items.map(([k, v]) => '<span>' + k + ': <b>' + v + '</b></span>').join('');
}

// ---- header --------------------------------------------------------------
function renderFacts() {
  document.getElementById('reportState').textContent = A.source.file + ' · ' + DATA.trials.length + ' trials' + DATA.models.map((m) => ', ' + m.patterns.length + ' with ' + m.engine).join('');
  const s = A.skinSwatch;
  const gaps = A.presence.gaps.length ? A.presence.gaps.map((g) => g.from.toFixed(1) + '–' + g.to.toFixed(1) + 's').join(', ') : 'none';
  const items = [
    ['video', A.source.file + ' · ' + A.source.width + '×' + A.source.height + ' · ' + A.source.fps.toFixed(2) + ' fps · ' + A.source.duration.toFixed(1) + ' s'],
    ['imprints', A.imprints.length + ' (bins ' + A.config.bin + '°, anchor #' + A.anchorId + ' at ' + A.imprints.find((i) => i.id === A.anchorId).t.toFixed(2) + ' s)'],
    ['poses seen, not recognised clean', String(A.unrecognisedBins.length)],
    ['presence gaps', gaps],
    ['skin swatch', '<span class="chip" style="background:' + s.hexForDisplay + '"></span> L* ' + s.lab[0] + ' a* ' + s.lab[1] + ' b* ' + s.lab[2] + ' (L* p10–p90 ' + s.lRange.join('–') + ')'],
    ['threshold', String(TH)],
    ['runs', String(DATA.runs.length)],
  ];
  document.getElementById('facts').innerHTML = items.map(([k, v]) => '<span>' + k + ': <b>' + v + '</b></span>').join('');
}

// ---- 1. scatter ------------------------------------------------------------
function renderScatter() {
  const box = document.getElementById('scatter');
  box.innerHTML = '';
  const trials = visibleTrials();
  if (!trials.length) { box.innerHTML = '<p class="empty">No trials for this recipe.</p>'; return; }
  const W = 560, H = 360, L = 48, R = 14, T = 14, B = 40;
  const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H }, box);
  const finite = trials.map((t) => t.scores.worstCase).filter((v) => v !== null);
  const yMax = Math.max(TH + 0.15, ...finite) + 0.05;
  const yTop = yMax + 0.08; // band for "all lost"
  const x = (v) => L + v * (W - L - R);
  const y = (s) => { const v = s.allLost ? yTop - 0.03 : (s.worstCase ?? 0); return T + (1 - v / yTop) * (H - T - B); };
  for (let i = 0; i <= 10; i += 2) { el('line', { x1: x(i / 10), x2: x(i / 10), y1: T, y2: H - B, stroke: 'var(--gm-tool-hairline)' }, svg); svgText(svg, x(i / 10), H - B + 16, (i * 10) + '%', 'middle'); }
  for (let v = 0; v <= yMax; v += 0.2) { const yy = T + (1 - v / yTop) * (H - T - B); el('line', { x1: L, x2: W - R, y1: yy, y2: yy, stroke: 'var(--gm-tool-hairline)' }, svg); svgText(svg, L - 6, yy + 4, v.toFixed(1), 'end'); }
  const thy = T + (1 - TH / yTop) * (H - T - B);
  el('line', { x1: L, x2: W - R, y1: thy, y2: thy, stroke: 'var(--limit)', 'stroke-dasharray': '5 4' }, svg);
  svgText(svg, W - R, thy - 4, 'threshold ' + TH, 'end');
  svgText(svg, L + 4, T + 10, 'all lost ↑');
  svgText(svg, (L + W) / 2, H - 6, 'escapeRate', 'middle');
  const yl = svgText(svg, 12, (T + H - B) / 2, 'worstCase (min dAtlas)', 'middle'); yl.setAttribute('transform', 'rotate(-90 12 ' + (T + H - B) / 2 + ')');
  const front = pareto(trials);
  const frontSorted = [...front].sort((a, b) => a.scores.escapeRate - b.scores.escapeRate);
  if (frontSorted.length > 1) el('polyline', { points: frontSorted.map((t) => x(t.scores.escapeRate) + ',' + y(t.scores)).join(' '), fill: 'none', stroke: 'var(--mark)', 'stroke-opacity': 0.5 }, svg);
  for (const t of trials) {
    const isFront = front.has(t);
    const c = el('circle', { cx: x(t.scores.escapeRate), cy: y(t.scores), r: isFront ? 5.5 : 3.2, fill: isFront ? 'var(--mark)' : (t.pruned ? 'var(--gm-tool-faint)' : 'var(--mark-2)'), 'fill-opacity': isFront ? 1 : 0.55, stroke: state.selected === t ? 'var(--mark-3)' : 'none', 'stroke-width': 2, style: 'cursor:pointer' }, svg);
    const title = el('title', {}, c); title.textContent = 'seed ' + t.seed + ' · escape ' + pct(t.scores.escapeRate) + ' · worst ' + worstLabel(t.scores);
    c.addEventListener('click', () => select(t));
  }
}

// ---- 2. leaderboard --------------------------------------------------------
function renderBoard() {
  const table = document.getElementById('board');
  const trials = visibleTrials().slice().sort(sorters[state.sort]);
  const front = pareto(trials);
  const cols = [
    ['#', null], ['seed', 'seed'], ['escape', 'escapeRate'], ['lost', 'lostRate'], ['descr', 'descriptorEscape'], ['worst', 'worstCase'], ['margin', 'medianMargin'], ['coverage', 'coverage'], ['palette', null], ['', null], ['cmp', null],
  ];
  table.innerHTML = '<thead><tr>' + cols.map(([label, key]) => '<th class="' + (key === state.sort ? 'sorted ' : '') + (label === 'palette' || label === '' || label === 'seed' ? 'l' : '') + '" data-key="' + (key || '') + '">' + label + '</th>').join('') + '</tr></thead>';
  const tbody = document.createElement('tbody');
  trials.slice(0, 300).forEach((t, i) => {
    const tr = document.createElement('tr');
    if (state.selected === t) tr.className = 'sel';
    tr.innerHTML = '<td>' + (i + 1) + '</td><td class="mono l">' + t.seed + '</td><td>' + pct(t.scores.escapeRate) + '</td><td title="' + t.scores.lost + ' of ' + t.scores.imprints + ' imprints: no face found">' + pct(t.scores.lostRate) + '</td><td title="face found, descriptor &gt; threshold from every clean imprint">' + pct(t.scores.descriptorEscape) + '</td><td>' + worstLabel(t.scores) + '</td><td>' + marginLabel(t.scores) + '</td><td>' + pct(t.coverage) + '</td><td class="l">' + t.palette.colours.map((c) => '<span class="chip" title="' + c.hex + (c.xterm === null ? ' forced' : ' xterm ' + c.xterm) + ' ΔL ' + c.deltaL + '" style="background:' + c.hex + '"></span>').join(' ') + '</td><td class="l">' + (front.has(t) ? '<span class="badge">Pareto</span> ' : '') + (t.pruned ? '<span class="muted">pruned</span> ' : '') + (t.files ? '<span class="muted">files</span>' : '') + '</td><td><input type="checkbox" ' + (state.compare.has(t) ? 'checked' : '') + '></td>';
    tr.addEventListener('click', (e) => { if (e.target.tagName !== 'INPUT') select(t); });
    tr.querySelector('input').addEventListener('change', (e) => {
      if (e.target.checked) { if (state.compare.size >= 4) { e.target.checked = false; return; } state.compare.add(t); } else state.compare.delete(t);
      renderCompare();
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  table.querySelectorAll('th[data-key]').forEach((th) => { if (th.dataset.key) th.addEventListener('click', () => { state.sort = th.dataset.key; renderBoard(); }); });
}

// ---- 3. detail --------------------------------------------------------------
function renderDetail() {
  const t = state.selected;
  const ids = ['thumb', 'palette', 'cli', 'files', 'profile', 'posemap'];
  if (!t) { ids.forEach((id) => { document.getElementById(id).innerHTML = ''; }); document.getElementById('trialTitle').textContent = '(click a trial)'; return; }
  document.getElementById('trialTitle').textContent = '#' + t.seed + ' · ' + t.recipeId + ' · escape ' + pct(t.scores.escapeRate) + ' (lost ' + pct(t.scores.lostRate) + ' + descriptor ' + pct(t.scores.descriptorEscape) + ') · worst ' + worstLabel(t.scores) + ' · face covered ' + pct(t.coverage) + (t.pruned ? ' · pruned' : '');
  const anchor = A.imprints.find((i) => i.id === A.anchorId);
  const thumb = document.getElementById('thumb');
  if (t.files) {
    thumb.innerHTML = '<img src="' + t.files.image + '" alt="anchor frame with the overlay" style="width:100%;border-radius:8px">';
  } else {
    thumb.innerHTML = '';
    const svg = el('svg', { viewBox: '0 0 ' + anchor.width + ' ' + anchor.height }, thumb);
    el('image', { href: DATA.anchorImage, x: 0, y: 0, width: anchor.width, height: anchor.height }, svg);
    const paint = el('g', {}, svg);
    const meshBased = t.geometryVersion >= 2;
    const points = (polygon) => polygon.map((p) => p.join(',')).join(' ');
    if (meshBased && DATA.anchorOpenings?.length) {
      const mask = el('mask', { id: 'anchor-openings', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: anchor.width, height: anchor.height }, svg);
      el('rect', { width: anchor.width, height: anchor.height, fill: 'white' }, mask);
      for (const opening of DATA.anchorOpenings) el('polygon', { points: points(opening), fill: 'black', 'fill-rule': 'evenodd' }, mask);
      paint.setAttribute('mask', 'url(#anchor-openings)');
    }
    for (const s of t.strokes) {
      const polygons = s.anchorPolygonsPx ?? [s.anchorPolygonPx];
      const d = polygons.filter((polygon) => polygon.length >= 3).map((polygon) => 'M ' + points(polygon) + ' Z').join(' ');
      if (d) el('path', { d, fill: s.colour, 'fill-opacity': t.recipe.opacity }, paint);
    }
    const note = document.createElement('p'); note.className = 'muted'; note.style.fontSize = '12px';
    note.textContent = meshBased ? 'Mesh-clipped strokes on the anchor frame.' : 'Strokes drawn flat on the anchor frame. Materialise the trial for the real render.';
    thumb.appendChild(note);
  }
  document.getElementById('palette').innerHTML = t.palette.colours.map((c) => '<div class="mono"><span class="chip" style="background:' + c.hex + '"></span> ' + c.hex + (c.xterm === null ? ' forced colour' : ' xterm ' + c.xterm) + ' · ΔL* ' + c.deltaL + ' · ΔE00 ' + c.deltaE + '</div>').join('') +
    '<div class="mono muted">coverage ' + pct(t.coverage) + ' · painted regions: ' + (['eyes', 'brows', 'lips', 'nose'].filter((r) => t.strokes.some((s) => s.regions[r] > 0)).join(', ') || '—') + '</div>';
  document.getElementById('cli').textContent = 'node scripts-dev/ghostyle-fuzz.cjs trial --atlas ' + DATA.atlasArg + ' --recipe <' + t.recipe.name + '.json> --seed ' + t.seed + ' --trials 1';
  document.getElementById('files').innerHTML = t.files ? '<a href="' + t.files.ghostyle + '">Ghostyle .json</a> · <a href="' + t.files.csv + '">evasion-profile.csv</a> · <a href="' + t.files.sheet + '">every pose with the overlay</a>' : '';
  renderProfile(document.getElementById('profile'), [{ trial: t }]);
  renderPoseMap(t);
}

function profileFrame(box, height = 300) {
  const W = 760, H = height, L = 44, R = 12, T = 18, B = 46;
  const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H }, box);
  const dur = A.source.duration;
  const x = (t) => L + (t / dur) * (W - L - R);
  return { svg, W, H, L, R, T, B, x };
}

function renderProfile(box, series) {
  box.innerHTML = '';
  const f = profileFrame(box);
  const { svg, W, H, L, R, T, B, x } = f;
  const all = series.flatMap((s) => s.trial.rows);
  const yMax = Math.max(1.0, ...all.map((r) => Math.max(r.dAtlas ?? 0, r.dPair ?? 0))) + 0.05;
  const plotBottom = H - B;
  const y = (v) => T + (1 - v / yMax) * (plotBottom - T);
  for (let v = 0; v <= yMax; v += 0.2) { el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'var(--gm-tool-hairline)' }, svg); svgText(svg, L - 6, y(v) + 4, v.toFixed(1), 'end'); }
  const step = A.source.duration > 60 ? 10 : 5;
  for (let s = 0; s <= A.source.duration; s += step) svgText(svg, x(s), plotBottom + 34, s + 's', 'middle');
  // presence strip
  const stripY = plotBottom + 6;
  el('rect', { x: L, y: stripY, width: W - L - R, height: 8, fill: 'var(--gm-green-soft)' }, svg);
  for (const g of A.presence.gaps) el('rect', { x: x(g.from), y: stripY, width: Math.max(2, x(g.to) - x(g.from)), height: 8, fill: 'url(#no-face-fine)' }, svg);
  // imprint ticks
  for (const imp of A.imprints) el('line', { x1: x(imp.t), x2: x(imp.t), y1: plotBottom, y2: plotBottom + 4, stroke: 'var(--gm-tool-muted)' }, svg);
  // threshold
  el('line', { x1: L, x2: W - R, y1: y(TH), y2: y(TH), stroke: 'var(--limit)', 'stroke-dasharray': '5 4' }, svg);
  svgText(svg, W - R, y(TH) - 4, 'threshold ' + TH, 'end');
  const byT = (rows) => rows.slice().sort((a, b) => a.t - b.t);
  if (series.length === 1) {
    // noise band
    const noise = byT(A.imprints).filter((i) => i.noise !== null);
    if (noise.length > 1) el('polygon', { points: [x(noise[0].t) + ',' + y(0)].concat(noise.map((i) => x(i.t) + ',' + y(i.noise)), [x(noise[noise.length - 1].t) + ',' + y(0)]).join(' '), fill: 'var(--gm-tool-faint)', 'fill-opacity': 0.45 }, svg);
  }
  series.forEach((s, si) => {
    const rows = byT(s.trial.rows);
    const { colour, dash } = s.line || COMPARE_LINES[0];
    const pts = (key) => rows.filter((r) => r[key] !== null).map((r) => x(r.t) + ',' + y(r[key])).join(' ');
    if (series.length === 1) el('polyline', { points: pts('dPair'), fill: 'none', stroke: 'var(--mark-2)', 'stroke-width': 1.2, 'stroke-opacity': 0.8 }, svg);
    el('polyline', { points: pts('dAtlas'), fill: 'none', stroke: colour, 'stroke-width': 1.8, 'stroke-dasharray': dash }, svg);
    for (const r of rows) {
      if (r.detection === 'lost') {
        const yy = T - 2;
        // One trial: the no-face stripes. More trials: a triangle in the colour of the trial.
        if (series.length === 1) el('rect', { x: x(r.t) - 4, y: yy - 6, width: 8, height: 14, fill: 'url(#no-face-fine)' }, svg);
        else el('path', { d: 'M' + (x(r.t) - 4) + ' ' + (yy + 7) + ' L' + x(r.t) + ' ' + (yy) + ' L' + (x(r.t) + 4) + ' ' + (yy + 7) + ' Z', fill: dash === 'none' ? colour : 'none', stroke: colour }, svg);
        continue;
      }
      const c = el('circle', { cx: x(r.t), cy: y(r.dAtlas), r: 2.6, fill: r.detection === 'weak' ? 'none' : colour, stroke: colour }, svg);
      const title = el('title', {}, c); title.textContent = 'imprint ' + r.id + ' · t ' + r.t.toFixed(2) + 's · yaw ' + r.yaw + '° pitch ' + r.pitch + '° · dAtlas ' + r.dAtlas + ' · dPair ' + r.dPair + ' · ' + r.detection;
    }
  });
}

function renderPoseMap(t) {
  const box = document.getElementById('posemap');
  box.innerHTML = '';
  const bin = A.config.bin;
  const cells = new Map();
  for (const r of t.rows) { const imp = A.imprints.find((i) => i.id === r.id); cells.set(imp.bin.join(','), { row: r, imp }); }
  const unrec = new Set(A.unrecognisedBins.map((b) => b.join(',')));
  const keys = [...cells.keys(), ...unrec].map((k) => k.split(',').map(Number));
  const xs = keys.map((k) => k[0]); const ys = keys.map((k) => k[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cs = 34, L = 52, T = 10, B = 34;
  const W = L + (x1 - x0 + 1) * cs + 10, H = T + (y1 - y0 + 1) * cs + B;
  const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, style: 'max-width:' + W * 1.4 + 'px' }, box);
  const cx = (bx) => L + (bx - x0) * cs;
  const cy = (by) => T + (y1 - by) * cs;
  // Labels are bin centres: bin [-10, 0) reads -5°.
  for (let bx = x0; bx <= x1; bx += 1) svgText(svg, cx(bx) + cs / 2, H - B + 14, ((bx + 0.5) * bin) + '°', 'middle');
  for (let by = y0; by <= y1; by += 1) svgText(svg, L - 6, cy(by) + cs / 2 + 4, ((by + 0.5) * bin) + '°', 'end');
  svgText(svg, (L + W) / 2, H - 4, 'yaw →', 'middle');
  const pl = svgText(svg, 10, T + (H - B - T) / 2, 'pitch ↑', 'middle'); pl.setAttribute('transform', 'rotate(-90 10 ' + (T + (H - B - T) / 2) + ')');
  for (const k of unrec) { const [bx, by] = k.split(',').map(Number); el('rect', { x: cx(bx) + 1, y: cy(by) + 1, width: cs - 2, height: cs - 2, fill: 'var(--gm-tool-faint)' }, svg); }
  for (const [k, { row, imp }] of cells) {
    const [bx, by] = k.split(',').map(Number);
    const r = el('rect', { x: cx(bx) + 1, y: cy(by) + 1, width: cs - 2, height: cs - 2, fill: isLost(row) ? 'url(#no-face)' : distColour(row), stroke: imp.id === A.anchorId ? 'var(--mark)' : 'none', 'stroke-width': 2 }, svg);
    const title = el('title', {}, r); title.textContent = 'imprint ' + imp.id + ' · yaw ' + imp.yaw + '° pitch ' + imp.pitch + '° · ' + (row.detection === 'lost' ? 'no face found' : 'dAtlas ' + row.dAtlas);
  }
  box.appendChild(scaleLegend());
}

/** Colour scale shared by the pose map and the fuzz matrix. */
function scaleLegend() {
  const W = 420, H = 46, L = 10, R = 10;
  const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, style: 'max-width:' + W + 'px;margin-top:6px' });
  const lo = TH - 0.35, hi = TH + 0.35, steps = 70;
  const x = (d) => L + ((d - lo) / (hi - lo)) * (W - L - R - 60);
  for (let i = 0; i < steps; i++) {
    const d = lo + (i / steps) * (hi - lo);
    el('rect', { x: x(d), y: 6, width: (W - L - R - 60) / steps + 0.5, height: 12, fill: distColour({ detection: 'ok', dAtlas: d }) }, svg);
  }
  el('rect', { x: W - R - 44, y: 6, width: 14, height: 12, fill: 'url(#no-face-fine)' }, svg);
  svgText(svg, W - R - 26, 16, 'lost');
  svgText(svg, x(lo), 34, lo.toFixed(2) + ' recognised');
  svgText(svg, x(TH), 34, String(TH), 'middle');
  svgText(svg, x(hi), 34, 'escaped ' + hi.toFixed(2), 'end');
  el('line', { x1: x(TH), x2: x(TH), y1: 3, y2: 21, stroke: 'var(--gm-ink)', 'stroke-width': 1.5 }, svg);
  return svg;
}

// ---- 4. matrix -------------------------------------------------------------
function renderMatrix() {
  const box = document.getElementById('matrix');
  box.innerHTML = '';
  const rowsBy = document.getElementById('matrixRows').value;
  const colsBy = document.getElementById('matrixCols').value;
  const trials = visibleTrials().slice().sort(sorters[rowsBy]);
  const shown = trials.length > 300 ? trials.slice(0, 200).concat(trials.slice(200).filter((_, i, arr) => i % Math.ceil(arr.length / 100) === 0)) : trials;
  document.getElementById('matrixNote').textContent = trials.length > 300 ? 'top 200 + every ' + Math.ceil((trials.length - 200) / 100) + 'th of the rest' : '';
  if (!shown.length) return;
  const cols = A.imprints.slice().sort((a, b) => (colsBy === 't' ? a.t - b.t : a.yaw - b.yaw));
  const cw = Math.max(4, Math.floor(900 / cols.length)), rh = shown.length > 120 ? 3 : 8;
  const canvas = document.createElement('canvas');
  canvas.width = cols.length * cw; canvas.height = shown.length * rh;
  canvas.style.width = Math.min(canvas.width * 1, 1100) + 'px';
  canvas.style.cursor = 'pointer';
  const ctx = canvas.getContext('2d');
  const stripes = noFacePattern(ctx, 2);
  shown.forEach((t, ri) => {
    const byId = new Map(t.rows.map((r) => [r.id, r]));
    cols.forEach((imp, ci) => { const row = byId.get(imp.id); ctx.fillStyle = !row ? css(rgbOf.none) : isLost(row) ? stripes : distColour(row); ctx.fillRect(ci * cw, ri * rh, cw - (cw > 5 ? 1 : 0), rh - (rh > 4 ? 1 : 0)); });
  });
  canvas.addEventListener('click', (e) => { const rect = canvas.getBoundingClientRect(); const ri = Math.floor(((e.clientY - rect.top) / rect.height) * shown.length); if (shown[ri]) select(shown[ri]); });
  box.appendChild(canvas);
  box.appendChild(scaleLegend());
  const axis = document.createElement('div'); axis.className = 'mono muted';
  axis.textContent = 'columns: ' + (colsBy === 't' ? 'time ' + cols[0].t.toFixed(1) + 's → ' + cols[cols.length - 1].t.toFixed(1) + 's' : 'yaw ' + cols[0].yaw + '° → ' + cols[cols.length - 1].yaw + '°') + ' · rows: ' + shown.length + ' trials by ' + rowsBy;
  box.appendChild(axis);
}

// ---- 5. features -----------------------------------------------------------
const FEATURES = {
  coverage: ['coverage of the face oval', (t) => t.coverage],
  meanDeltaL: ['palette mean ΔL*', (t) => avg(t.palette.colours.map((c) => c.deltaL))],
  usedDeltaL: ['strokes mean ΔL* (colours used)', (t) => avg(t.strokes.map((s) => t.palette.colours[s.colourIndex].deltaL))],
  meanDeltaE: ['palette mean ΔE00', (t) => avg(t.palette.colours.map((c) => c.deltaE))],
  eyes: ['stroke area on the eyes', (t) => sum(t.strokes.map((s) => s.regions.eyes))],
  brows: ['stroke area on the brows', (t) => sum(t.strokes.map((s) => s.regions.brows))],
  nose: ['stroke area on the nose', (t) => sum(t.strokes.map((s) => s.regions.nose))],
  lips: ['stroke area on the lips', (t) => sum(t.strokes.map((s) => s.regions.lips))],
  clipped: ['stroke share outside the face', (t) => avg(t.strokes.map((s) => s.clippedShare))],
};
function pearson(xs, ys) {
  const n = xs.length; if (n < 3) return null;
  const mx = avg(xs), my = avg(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
function renderFeatures() {
  const box = document.getElementById('features');
  box.innerHTML = '';
  const fx = document.getElementById('featX').value;
  const fy = document.getElementById('featY').value;
  const trials = visibleTrials().filter((t) => !t.pruned);
  const yOf = (t) => (fy === 'worstCase' ? (t.scores.allLost ? null : t.scores.worstCase) : t.scores[fy]);
  const pts = trials.map((t) => ({ t, x: FEATURES[fx][1](t), y: yOf(t) })).filter((p) => p.y !== null && Number.isFinite(p.x));
  const r = pearson(pts.map((p) => p.x), pts.map((p) => p.y));
  document.getElementById('pearson').textContent = 'r = ' + (r === null ? '—' : r.toFixed(2)) + ' · n = ' + pts.length;
  if (!pts.length) return;
  const W = 560, H = 320, L = 48, R = 14, T = 12, B = 40;
  const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H }, box);
  const xmin = Math.min(...pts.map((p) => p.x)), xmax = Math.max(...pts.map((p) => p.x));
  const ymin = Math.min(0, ...pts.map((p) => p.y)), ymax = Math.max(...pts.map((p) => p.y));
  const sx = (v) => L + ((v - xmin) / ((xmax - xmin) || 1)) * (W - L - R);
  const sy = (v) => T + (1 - (v - ymin) / ((ymax - ymin) || 1)) * (H - T - B);
  for (let i = 0; i <= 4; i++) { const v = ymin + (i / 4) * (ymax - ymin); el('line', { x1: L, x2: W - R, y1: sy(v), y2: sy(v), stroke: 'var(--gm-tool-hairline)' }, svg); svgText(svg, L - 6, sy(v) + 4, v.toFixed(2), 'end'); }
  for (let i = 0; i <= 4; i++) { const v = xmin + (i / 4) * (xmax - xmin); svgText(svg, sx(v), H - B + 16, v.toFixed(2), 'middle'); }
  svgText(svg, (L + W) / 2, H - 6, FEATURES[fx][0], 'middle');
  for (const p of pts) { const c = el('circle', { cx: sx(p.x), cy: sy(p.y), r: 3.2, fill: 'var(--mark)', 'fill-opacity': 0.6, style: 'cursor:pointer' }, svg); c.addEventListener('click', () => select(p.t)); }
}

// ---- 6. compare ------------------------------------------------------------
function renderCompare() {
  const box = document.getElementById('compare');
  const list = [...state.compare];
  if (!list.length) { box.innerHTML = '<p class="empty">Tick up to four trials in the leaderboard.</p>'; return; }
  renderProfile(box, list.map((t, i) => ({ trial: t, line: COMPARE_LINES[i] })));
  const legend = document.createElement('div'); legend.className = 'legend';
  legend.innerHTML = list.map((t, i) => '<span style="--c:' + lineSwatch(COMPARE_LINES[i]) + '">#' + t.seed + ' · ' + pct(t.scores.escapeRate) + ' · ' + worstLabel(t.scores) + '</span>').join('');
  box.appendChild(legend);
}

// ---- 7. models -------------------------------------------------------------
/** One cell for each pose, by yaw. The colours are only the result: the distances of two models have different scales. */
function poseStrip(rows, threshold) {
  const sorted = rows.slice().sort((a, b) => a.yaw - b.yaw);
  const svg = el('svg', { viewBox: '0 0 96 12', class: 'strip', preserveAspectRatio: 'none', role: 'img' });
  const w = 96 / Math.max(1, sorted.length);
  sorted.forEach((row, i) => {
    const lost = row.detection === 'lost';
    const cell = el('rect', { x: i * w, y: 0, width: Math.max(0.6, w - 0.4), height: 12, fill: lost ? 'url(#no-face-fine)' : row.dAtlas > threshold ? 'var(--gm-tool-green)' : 'var(--gm-tool-red)' }, svg);
    el('title', {}, cell).textContent = 'yaw ' + row.yaw + '° · ' + (lost ? 'no face found' : 'distance ' + row.dAtlas + (row.dAtlas > threshold ? ', not recognised' : ', recognised'));
  });
  return svg;
}
const MODEL_ROWS = 20;
function renderModels() {
  const box = document.getElementById('models');
  if (!box) return;
  box.innerHTML = '';
  const ofRecipe = (p) => p.ghostyle ? (!DATA.catalog || state.recipe === 'existing-ghostyles') : p.recipeId === state.recipe;
  const trials = new Map(visibleTrials().map((t) => [t.seed, t]));
  const others = DATA.models.filter((m) => m.engine !== 'face-api');
  const seeds = new Set(others.flatMap((m) => m.patterns.filter(ofRecipe).map((p) => p.seed)));
  // face-api has its trials in another list. When the other models have a part of its patterns, the table has the same part.
  const own = DATA.models.find((m) => m.engine === 'face-api');
  const faceApi = { engine: 'face-api', name: 'face-api', threshold: TH, thresholdFrom: 'the match threshold of the tools', clean: { imprints: A.imprints.length, found: A.imprints.length },
    ...(state.recipe === 'existing-ghostyles' && own),
    patterns: [...trials.values()].filter((t) => !seeds.size || seeds.has(t.seed)).concat(own ? own.patterns.filter((p) => p.ghostyle) : []) };
  const measured = (m) => m.patterns.some(ofRecipe);
  for (const model of [faceApi, ...others].sort((x, y) => measured(y) - measured(x))) {
    const patterns = model.patterns.filter(ofRecipe)
      .map((p) => ({ ...p, recognised: p.scores.imprints - Math.round(p.scores.escapeRate * p.scores.imprints), found: p.scores.imprints - p.scores.lost }))
      .sort((a, b) => (a.recognised / a.scores.imprints - b.recognised / b.scores.imprints) || (a.found - b.found) || sorters.worstCase(a, b));
    const isSelected = (p) => !p.ghostyle && p.seed === state.seed;
    if (state.recipe === 'existing-ghostyles' && !patterns.length) continue;
    const shown = patterns.filter((p, i) => p.ghostyle || i < MODEL_ROWS || isSelected(p));
    const drawn = patterns.filter((p) => !p.ghostyle);
    const part = document.createElement('div');
    part.dataset.engine = model.engine;
    const line = (text) => Object.assign(document.createElement('p'), { textContent: text });
    const title = document.createElement('h3'); title.textContent = model.name;
    part.append(title, line('Threshold ' + model.threshold + ': ' + model.thresholdFrom + '. Clean face found in ' + model.clean.found + ' of ' + model.clean.imprints + ' poses.'));
    if (!patterns.length) { part.append(line('This recipe was not measured with this model.')); box.appendChild(part); continue; }
    if (drawn.length) part.append(line(drawn.length + ' random patterns: on average, ' + pct(1 - avg(drawn.map((p) => p.scores.escapeRate))) + ' of the poses are recognised.' + (shown.length < patterns.length ? ' The table has the ' + MODEL_ROWS + ' best patterns.' : '')));
    const wrap = document.createElement('div'); wrap.className = 'tablewrap';
    const table = document.createElement('table');
    table.innerHTML = '<thead><tr><th class="l">pattern</th><th>face found</th><th>recognised</th><th class="l">poses</th><th class="l">files</th></tr></thead>';
    const tbody = document.createElement('tbody');
    for (const p of shown) {
      const tr = document.createElement('tr');
      if (isSelected(p)) tr.className = 'sel';
      const cell = (content, cls) => { const td = document.createElement('td'); td.append(content); if (cls) td.className = cls; tr.appendChild(td); };
      cell(p.ghostyle || 'seed ' + p.seed, 'mono l');
      cell(p.found + ' of ' + p.scores.imprints);
      cell(p.recognised + ' of ' + p.scores.imprints);
      cell(poseStrip(p.rows, model.threshold), 'l');
      const files = document.createElement('span');
      for (const [label, href] of p.files ? [['images', p.files.sheet], ['.json', p.files.ghostyle]].filter(([, href]) => href) : []) files.append(Object.assign(document.createElement('a'), { href, textContent: label }), ' ');
      cell(files, 'l');
      if (!p.ghostyle) tr.addEventListener('click', (event) => {
        if (event.target.tagName === 'A') return;
        if (trials.has(p.seed)) select(trials.get(p.seed)); else { state.seed = p.seed; renderModels(); }
      });
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    part.append(wrap);
    box.appendChild(part);
  }
}

// ---- print: every recipe, with the reading guide once ----------------------
function printGuide(title, copy) {
  const note = document.createElement('aside');
  note.className = 'print-guide';
  const heading = document.createElement('h3');
  heading.textContent = title;
  const body = document.createElement('p');
  body.textContent = copy;
  note.append(heading, body);
  return note;
}

function attachPrintGuidance(copy) {
  for (const [id, [title, body]] of Object.entries(PRINT_GUIDANCE)) {
    const visual = copy.querySelector('#' + id);
    if (!visual) continue;
    let after = visual;
    if (id === 'board') after = visual.closest('.tablewrap') || visual;
    if (id === 'thumb') after = copy.querySelector('#files') || visual;
    after.insertAdjacentElement('afterend', printGuide(title, body));
  }
}

function buildPrintReport() {
  const target = document.getElementById('printReport');
  const saved = {
    recipe: state.recipe,
    showPruned: state.showPruned,
    selected: state.selected,
    compare: new Set(state.compare),
  };
  target.innerHTML = '';

  recipes.forEach((recipe, index) => {
    state.recipe = recipe;
    state.showPruned = false;
    state.selected = null;
    state.compare = new Set(visibleTrials().slice().sort(sorters.escapeRate).slice(0, 4));
    recipeSel.value = recipe;
    renderAll();

    const source = document.getElementById('screenReport');
    const copy = source.cloneNode(true);
    copy.removeAttribute('id');
    copy.className = 'print-recipe';
    if (index > 0) copy.querySelectorAll('.tool-bar, .intro').forEach((node) => node.remove());

    const title = document.createElement('h1');
    title.className = 'print-recipe__title';
    title.textContent = 'Recipe ' + (index + 1) + ' of ' + recipes.length + ' · ' + recipe;
    const firstSection = copy.querySelector('section');
    copy.insertBefore(title, firstSection || copy.firstChild);

    const sourceCanvases = source.querySelectorAll('canvas');
    copy.querySelectorAll('canvas').forEach((canvas, canvasIndex) => {
      const image = document.createElement('img');
      image.className = 'print-canvas';
      image.alt = 'Fuzz matrix for ' + recipe;
      image.src = sourceCanvases[canvasIndex].toDataURL('image/png');
      canvas.replaceWith(image);
    });
    if (index === 0) attachPrintGuidance(copy);
    copy.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    target.appendChild(copy);
  });

  state.recipe = saved.recipe;
  state.showPruned = saved.showPruned;
  state.selected = saved.selected;
  state.compare = saved.compare;
  recipeSel.value = saved.recipe;
  renderAll();
}

// ---- wiring ----------------------------------------------------------------
function select(t) { state.selected = t; state.seed = t.seed; renderScatter(); renderBoard(); renderDetail(); renderModels(); }
function renderAll() {
  const trials = visibleTrials();
  const ofRecipe = DATA.trials.some((t) => t.recipeId === state.recipe);
  document.getElementById('noTrials').hidden = ofRecipe || state.recipe === 'existing-ghostyles';
  document.querySelectorAll('.screen-report .trials-part').forEach((part) => { part.hidden = !ofRecipe; });
  document.getElementById('counts').textContent = !ofRecipe ? '' : trials.length + ' trials shown · ' + DATA.trials.filter((t) => t.recipeId === state.recipe).length + ' for this recipe · ' + DATA.trials.length + ' in total';
  if (!state.selected || !trials.includes(state.selected)) state.selected = trials.slice().sort(sorters.escapeRate)[0] || null;
  state.seed = state.selected ? state.selected.seed : null;
  for (const t of [...state.compare]) if (!trials.includes(t)) state.compare.delete(t);
  renderSummary(); renderScatter(); renderBoard(); renderDetail(); renderMatrix(); renderFeatures(); renderCompare(); renderModels();
}
const recipes = [...new Set([...DATA.trials, ...DATA.models.flatMap((m) => m.patterns.filter((p) => p.recipeId))].map((t) => t.recipeId))];
if (DATA.models.some((m) => m.patterns.some((p) => p.ghostyle)) && (DATA.catalog || !recipes.length)) recipes.push('existing-ghostyles');
const recipeSel = document.getElementById('recipe');
recipeSel.innerHTML = recipes.map((r) => '<option>' + r + '</option>').join('');
state.recipe = recipes[0] || null;
recipeSel.addEventListener('change', () => { state.recipe = recipeSel.value; renderAll(); });
document.getElementById('showPruned').addEventListener('change', (e) => { state.showPruned = e.target.checked; renderAll(); });
document.getElementById('featX').innerHTML = Object.entries(FEATURES).map(([k, [label]]) => '<option value="' + k + '">' + label + '</option>').join('');
document.getElementById('featX').addEventListener('change', renderFeatures);
document.getElementById('featY').addEventListener('change', renderFeatures);
document.getElementById('matrixRows').addEventListener('change', renderMatrix);
document.getElementById('matrixCols').addEventListener('change', renderMatrix);
renderFacts();
renderAll();
window.addEventListener('beforeprint', buildPrintReport);
})();
</script>
</body>
</html>
`;
}

module.exports = { buildReportHtml };
