/**
 * @module ghostyle-fuzz/report
 * @description Build an offline report with local media and inline CSS and JavaScript.
 * Stored measurements supply every chart. The page never runs a model.
 */

const fs = require('node:fs');
const path = require('node:path');
const { version } = require('../../package.json');

const text = require('../extract-i18n-pot.cjs').englishMessages('fuzzer_report_');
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
    <p class="sub">Each table is a separate measurement: the model has its own threshold and its own clean images of this face. Do not compare a distance of one model with a distance of another one. Use the Ghostyle name or the recipe and seed to follow one pattern across tables. Click a pattern to find it in the other tables. A pose is <i>recognised</i> when the model finds the face and the distance to the nearest clean pose is at or below its threshold. The strip groups samples by head turn. Pink means a match. Green and yellow mean no match. Stripes mean no face found.</p>
    <div class="models" id="models"></div>
  </div>
</section>
`);

/**
 * The thresholds of each model at fixed false match rates, from the generated
 * faces of the research (tutorials/research-match-threshold.md). A model that is
 * not in this file keeps its own threshold.
 */
const thresholds = JSON.parse(read('scripts-dev/research/match-threshold/thresholds.json'));

/**
 * The choice of the threshold. The report has the text of this function after
 * report-view.js, in the same scope: it uses the names of that file. It changes
 * the threshold of each model and calculates the scores again from the saved
 * distances. The first choice gives back the saved scores.
 */
/* global models, active, $, fmt, isLost, renderAll, renderKeys:writable, renderProfile:writable, verdict:writable, keys:writable, THRESHOLDS */
function thresholdChoice() {
   const saved = models.map((model) => ({ model, threshold: model.threshold, from: model.thresholdFrom, scores: model.patterns.map((t) => t.scores) }));
   const select = $('threshold');
   const chosen = (engine) => (THRESHOLDS[engine] || []).find(({ rate }) => String(rate) === select.value);
   const percent = (rate) => `${Number((100 * rate).toFixed(4))}%`;
   const round = (value) => Math.round(value * 1e4) / 1e4;

   /** The same rules as scoreProfile in fuzz-core.mjs. The other scores do not depend on the threshold. */
   function scoresAt(rows, scores, threshold) {
      const lost = rows.filter(isLost).length;
      const unmatched = rows.filter((r) => !isLost(r) && Number.isFinite(r.dAtlas) && r.dAtlas > threshold).length;
      const margins = rows.map((r) => (isLost(r) ? Infinity : r.dAtlas - threshold)).sort((a, b) => a - b);
      const middle = Math.floor(margins.length / 2);
      const median = margins.length % 2 ? margins[middle] : (margins[middle - 1] + margins[middle]) / 2;
      return {
         ...scores,
         escapeRate: rows.length ? round((lost + unmatched) / rows.length) : 0,
         descriptorEscape: rows.length ? round(unmatched / rows.length) : 0,
         descriptorEscapeDetected: rows.length > lost ? round(unmatched / (rows.length - lost)) : null,
         medianMargin: Number.isFinite(median) ? round(median) : null,
      };
   }

   function apply() {
      for (const { model, threshold, from, scores } of saved) {
         const choice = chosen(model.engine);
         model.threshold = choice ? choice.threshold : threshold;
         model.thresholdFrom = choice ? `${percent(choice.rate)} of false matches between generated faces` : from;
         model.patterns.forEach((t, i) => { t.scores = choice ? scoresAt(t.rows, scores[i], choice.threshold) : scores[i]; });
      }
      renderAll();
   }

   function renderNote() {
      const choice = chosen(active.engine);
      const { threshold } = saved.find(({ model }) => model === active) || active;
      for (const option of select.options) {
         const at = (THRESHOLDS[active.engine] || []).find(({ rate }) => String(rate) === option.value);
         if (option.value !== 'saved') option.textContent = `${percent(Number(option.value))} of false matches, generated faces · ${at ? at.threshold : 'not calculated for this model'}`;
         else option.textContent = `Threshold of the measurement · ${active.engine === 'face-api' ? fmt(threshold, 2) : threshold}`;
      }
      $('thresholdNote').hidden = select.value === 'saved';
      $('thresholdValue').textContent = choice
         ? `At a distance of ${choice.threshold} this model accepts ${percent(choice.rate)} of the pairs of two different generated faces. The 95% interval of this threshold is ${choice.interval[0]} to ${choice.interval[1]}.`
         : `There is no calculated threshold for this model. The report uses ${threshold}.`;
   }

   // face-api has a yellow band from 0.60 to 0.65. The band has no meaning at a different threshold.
   const savedVerdict = verdict;
   verdict = (row, threshold = active.threshold, engine = active.engine) => {
      const result = savedVerdict(row, threshold, engine);
      return result === 'near' && chosen(engine) ? 'far' : result;
   };
   // The views write the threshold of face-api with two decimals. A calculated threshold has four.
   const exact = (node) => { node.textContent = node.textContent.replace(fmt(active.threshold, 2), String(active.threshold)); };
   const savedKeys = renderKeys;
   renderKeys = () => {
      savedKeys();
      renderNote();
      if (active.engine !== 'face-api' || !chosen('face-api')) return;
      exact($('counts'));
      const [match, near, far] = $('keys').children;
      exact(match.querySelector('small'));
      far.querySelector('small').textContent = `Above ${active.threshold}`;
      near.remove();
      keys = keys.filter((key) => key !== 'near');
      document.querySelectorAll('#screenReport .chips [data-status="near"]').forEach((dot) => dot.parentNode.remove());
   };
   const savedProfile = renderProfile;
   renderProfile = (box, series) => {
      savedProfile(box, series);
      if (active.engine === 'face-api' && chosen('face-api')) box.querySelectorAll('text').forEach((node) => { if (node.textContent.startsWith('Match line')) exact(node); });
   };

   const rates = new Set(models.flatMap((model) => (THRESHOLDS[model.engine] || []).map(({ rate }) => rate)));
   select.add(new Option('', 'saved'));
   for (const rate of [...rates].sort((a, b) => b - a)) select.add(new Option('', String(rate)));
   select.value = 'saved';
   select.onchange = apply;
   renderNote();
}

/** Keep the print notes identical to their paragraphs in localfuzzer-report.body.html. */
const printGuidance = {
   "board": [
      "2 · Leaderboard",
      "Each row is one pattern. The escape rate counts two outcomes together. The model found no face, or it found a face and did not match it to any original sample. The rate uses the samples this model tested."
   ],
   "thumb": [
      "3 · Selected pattern",
      "Read the number of matches first. Then look at the other outcomes. A model can lose the face in one position and match it in another. The result applies to this video and this model."
   ],
   "profile": [
      "Evasion profile",
      "Each mark is one tested sample at its time in the video. A higher point means a larger distance from the closest original sample. The dashed line is the match threshold. Stripes on the top track show gaps in the original scan. Stripes below that track mean the model found no face after the Fuzzer added the pattern."
   ],
   "posemap": [
      "Pose map",
      "Each picture shows your original pose. Pink means a match. Green means no match. Yellow marks a close non-match with face-api. Black and yellow stripes mean no face found. Grey means no measurement."
   ],
   "matrix": [
      "4 · Fuzz matrix",
      "Read across a row to see one pattern on different poses. Read down a column to compare patterns on the same sample. A column with many pink cells shows a pose that the model often recognised. A missing measurement does not count as an escape."
   ],
   "features": [
      "5 · Pattern properties and outcomes",
      "Each point is a complete test. The horizontal axis shows a property of the pattern. The vertical axis shows its result. Pearson’s r measures how closely the points follow a straight line. An association does not establish a cause."
   ],
   "compare": [
      "6 · Compare patterns",
      "Follow up to four patterns at the same time in the video. A triangle means the model found no face. A gap without a mark means the model did not test that sample."
   ],
   "models": [
      "7 · Recognition models",
      "Each model uses its own original samples and threshold. Compare the number of matches and the number of tested samples. Distances from different models use different scales."
   ],
   "scatter": [
      "Final comparison",
      "Each point represents one pattern. Further right means a higher escape rate. Higher means a larger distance even for the closest match. The top strip contains patterns for which the model never found a face. The highlighted patterns form the Pareto front. No other pattern improves one score without reducing the other."
   ]
};

function buildReportHtml(data) {
   return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="ghostyle-fuzz-version" content="${version}">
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
${read('styles/face-check.css')}
${read('scripts-dev/ghostyle-fuzz/report.css')}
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
  <div class="kicker">01 &nbsp; / &nbsp; ${text.video}</div>
  <h2>${text.motion}</h2>
  <p class="lead"><strong>${text.legend}</strong> ${text.scan}</p>
  <div class="split">
    <div><video id="film" playsinline muted controls preload="metadata"></video><img id="still" alt="Selected sample" hidden><div class="caption" id="clock"></div></div>
    <div>
      <div class="between"><b id="videoStats"></b><button id="restart">${text.replay}</button></div>
      <div id="motion"></div>
      <div class="between"><button id="prev" aria-label="${text.previous}">← ${text.previous}</button><b id="chosen"></b><button id="next">${text.next} →</button></div>
      <p class="sub" id="poseText"></p>
      <p class="sub">Select a mark to pause at a sample. Stripes on the top track show when the scanner could not find a face in the original video.</p>
    </div>
  </div>
  <p id="mediaNote" class="sub" hidden>Video unavailable. Use the sample controls to review the saved measurements.</p>
  <details id="photos"><summary id="showPhotos"></summary><p id="research"></p><div id="gallery"></div></details>
  <details><summary>${text.details}</summary><div class="facts" id="facts"></div></details>
  <div class="panel primer">
    <h3>${text.results}</h3>
    <p>The Fuzzer added a pattern to each sample. <span id="modelName"></span> tried to find a face. When it found one, it compared it with all the original samples it could use. <span id="checks">The squares show the first attempt and the more sensitive second attempt. The circle shows the closest result.</span></p>
    <div id="keys"></div>
    <p>A smaller <button class="term" data-def="distance">distance</button> means a closer match. No face and no match count towards the <button class="term" data-def="escape">escape rate</button>. The rate describes these samples and this model. <a href="https://ghostmaxxing.vecna.eu/docs/understand/#limits">Read the limits</a> · <a href="https://ghostmaxxing.vecna.eu/docs/guides/localfuzzer-report.html">Report guide</a></p>
  </div>
</div>
<section>
  <div id="boardHeader"><div class="kicker">02 &nbsp; / &nbsp; Leaderboard</div><h2>${text.board}</h2><p id="catalogIntro">The Fuzzer applied each existing Ghostyle to your samples. Select a row to inspect one Ghostyle or tick up to four to compare them.</p><p id="recipeIntro">A <button class="term" data-def="recipe">recipe</button> sets the rules for the makeup. Each row shows one pattern made with those rules. Choose a row to see it below, or tick up to four to compare them. Select a heading to sort.</p></div><div class="controls recipe-controls">
    <label>${text.patterns} <select id="recipe"></select></label>
    <label>${text.model} <select id="engine"></select></label>
    <label>Match threshold <select id="threshold"></select></label>
    <label><input type="checkbox" id="showPruned"> ${text.stopped}</label>
    <span id="counts"></span>
  </div>
  <p class="callout" id="thresholdNote" hidden><span id="thresholdValue"></span> Generated faces are more alike than real faces: with real persons the same distance can accept far fewer different persons, thus the threshold can be stricter than its name. It is not valid for a real system. The rate is for one comparison. This report compares each picture with all the original samples, thus a false match is more frequent here. If the Fuzzer stopped a pattern early, it used the threshold of the measurement. <a href="https://ghostmaxxing.vecna.eu/docs/guides/localfuzzer-report.html#threshold">Read about the choice of the threshold</a></p>
  <p class="sub" id="noTrials" hidden>This model has no measurements for these patterns. Choose another model or see the tables below. <span id="otherModel"></span></p>
  <div class="facts" id="summary" style="margin-bottom:12px"></div>
  <div class="trials-part"><div class="panel"><div class="tablewrap"><table id="board"></table></div>
    </div>
  </div>
</section>

<section class="trials-part">
  <div class="panel">
    <div class="kicker">03 &nbsp; / &nbsp; ${text.selected}</div><h2>${text.when} <span id="trialTitle" class="mono"></span></h2>
    <div class="detail">
      <div>
        <div id="pattern"><div id="thumb"></div><div><div id="tally"></div><p id="previewNote" class="sub">The preview shows the pattern on the frontal sample. The video shows the original recording.</p><details><summary>Colours and repeat instructions</summary>
        <div id="palette" style="margin-top:8px"></div>
        <p class="mono muted" id="cli" style="white-space:normal;word-break:break-all"></p>
        </details><div id="files"></div></div></div>
      </div>
      <div>
        <h3>Evasion profile</h3><p>Follow the samples in video order. The higher the point, the less the painted face resembles its closest original sample. Only the marked moments were tested. The striped marks above the plot show when the selected model lost the painted face.</p>
 <div class="split"><div><video id="replay" controls muted playsinline preload="metadata"></video><div class="caption">${text.original}</div></div><div><div id="profile"></div><div class="chips"></div><p class="sub">The top track repeats gaps in the original scan. The marks below it show the result with makeup. Pause the video or select a point to inspect a sample.</p></div></div><div id="profileRead"></div>
 <div class="between interactive"><button id="backSample">← ${text.previous}</button><button id="play">${text.replay_samples}</button><button id="forwardSample">${text.next} →</button></div>
 <h3>${text.posemap}</h3>
 <p>These are your original pictures. Each column groups similar head turns (<button class="term" data-def="yaw">yaw</button>). Each row groups similar chin positions (<button class="term" data-def="pitch">pitch</button>). The labels give the middle of each group. Choose a picture to see its actual angles and the result above.</p><div id="mapWrap"><div id="posemap"></div></div>
      </div>
    </div>
  </div>
</section>

<section class="trials-part">
  <div class="panel">
    <div class="kicker">04 &nbsp; / &nbsp; Fuzz matrix</div><h2>${text.matrix}</h2><p>Read across a row to follow one pattern through your samples. Read down a column to compare patterns on the same picture. A pink column means the model often recognised you in that position. Choose a cell for the picture and the pattern together.</p><div class="chips"></div><div id="matrixNote2" class="callout"></div><div class="controls">
      Rows by <select id="matrixRows"><option value="escapeRate">escapeRate</option><option value="worstCase">worstCase</option></select>
      Columns by <select id="matrixCols"><option value="t">${text.time}</option><option value="yaw">${text.yaw}</option></select>
      <span id="matrixNote" class="muted"></span>
    </div>
    <div id="matrix"></div>
  </div>
</section>

<section class="trials-part">
  <div><div id="catalogInfo" class="panel">
       <div class="kicker">05 &nbsp; / &nbsp; Outcomes</div>
       <h2>${text.outcomes}</h2>
       <p>Each bar shows all the samples tested with one pattern. Compare the striped part with the no-match part. Both count towards the escape rate. Only a face the model found has a distance.</p>
       <div class="chips"></div><div id="outcomes"></div>
     </div>
     <div id="properties" class="panel"><div class="kicker">05 &nbsp; / &nbsp; Pattern properties</div><h2>${text.properties}</h2><p id="featureHelp">Each dot represents one complete test. Start with the area covered by makeup. Dots further right have more paint. Dots higher up escaped on more samples. Change either menu to explore a different question. Choose a dot to inspect the pattern.</p><div class="controls">X <select id="featX"></select> Y <select id="featY"><option value="escapeRate">escapeRate</option><option value="lostRate">lostRate (detector lost the face)</option><option value="descriptorEscape">descriptorEscape (identity moved)</option><option value="worstCase">worstCase</option><option value="medianMargin">medianMargin</option></select> <span id="pearson" class="mono"></span></div>
      <div id="features"></div><p id="interpret" class="callout"></p>
    </div>
    <div class="panel">
      <h2>6 · ${text.compare}</h2>
      <p class="sub">Choose up to four patterns in the leaderboard. Follow each line at the same time in the video. A triangle means the model found no face.</p>
      <div id="compare"></div>
    </div>
  </div>
</section>

${modelsSection(data.models)}

<section class="trials-part"><div class="panel"><div class="kicker">Final comparison</div><h2>${text.final}</h2><p>Each dot is one test. Further right means more samples escaped. Higher means even the closest match had a larger distance. Patterns at the very top lost the face in every tested picture. The highlighted dots form the <button class="term" data-def="pareto">Pareto front</button>. Select a dot to see the pattern and its weakest pose.</p><div id="scatter"></div></div></section></div>
<div class="print-report" id="printReport" aria-label="Printable report with every recipe"></div>

<script type="application/json" id="data">${escapeJson(data)}</script>
<script>
(() => {
${noFaceSource()}
const messages = ${escapeJson(text)};
const PRINT_GUIDANCE = ${escapeJson(printGuidance)};
const THRESHOLDS = ${escapeJson(thresholds)};
${read('scripts-dev/ghostyle-fuzz/report-view.js')}
(${thresholdChoice.toString()})();
})();
</script>
</body>
</html>
`;
}

module.exports = { buildReportHtml };
