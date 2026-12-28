/* Ghostmaxxing local fuzzer: the page. Plain DOM, no framework, no network beyond this server. */
(() => {
'use strict';

const $ = (id) => document.getElementById(id);
const state = {
   info: null, upload: null, fromJob: null, preset: 'quick', plan: null,
   timing: null, // the seconds of each square of the table, from /api/preview
   squares: [], totals: [], openRow: null, modelsTimer: null,
   jobs: [], selected: new Set(), detailId: null, logFrom: 0, previewTimer: null, previewSeq: 0,
   shareOptions: { aggregates: false, ghostyles: false, consent: false }, feedbackBusy: false, receipts: [],
   face: null, // the face-set panel of the open job: { jobId, data, consent, consentError, picked, agree, link, busy, message }
};

try {
   const saved = JSON.parse(localStorage.getItem('gstmxx-research-receipts') || '[]');
   if (Array.isArray(saved)) state.receipts = saved.filter((item) => {
      try {
         return ['http:', 'https:'].includes(new URL(item.endpoint).protocol)
            && ['http:', 'https:'].includes(new URL(item.publicUrl).protocol);
      } catch { return false; }
   });
} catch { /* an unavailable store leaves the current page session usable */ }

// ---- helpers -------------------------------------------------------------

/** Build an element: h('div', {class: 'x', onclick: f}, 'text', child, ...). Text is always text, never HTML. */
function h(tag, attrs = {}, ...children) {
   const node = document.createElement(tag);
   for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else if (k === 'class') node.className = v;
      else if (k === 'style') node.setAttribute('style', v);
      else if (v === true) node.setAttribute(k, '');
      else node.setAttribute(k, String(v));
   }
   for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
   return node;
}
const pct = (v, d = 0) => (v === null || v === undefined || Number.isNaN(v) ? '—' : `${(100 * v).toFixed(d)}%`);
function duration(s) {
   if (s === null || s === undefined || !Number.isFinite(s)) return '—';
   s = Math.max(0, Math.round(s));
   if (s < 60) return `${s} s`;
   const m = Math.round(s / 60);
   return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}
const when = (iso) => (iso ? new Date(iso).toLocaleString() : '—');
const bytes = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} kB`);

async function api(method, url, body) {
   const opts = { method, headers: { 'X-Localfuzzer': '1' } };
   if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
   const res = await fetch(url, opts);
   const data = await res.json().catch(() => ({}));
   if (!res.ok) { const e = new Error(data.error || `HTTP ${res.status}`); e.data = data; throw e; }
   return data;
}
const fileUrl = (job, rel, download = false) => `/jobs/${encodeURIComponent(job.id)}/files/${rel.split('/').map(encodeURIComponent).join('/')}${download ? '?download=1' : ''}`;

// ---- header ----------------------------------------------------------------

function renderInfo() {
   const i = state.info;
   $('facts').textContent = `${i.tool} · ${i.cpus} CPU · ${i.arch} · ${i.memoryGb} GB RAM · data in ${i.dataDir}`;
   $('warnings').replaceChildren(...i.warnings.map((w) => h('div', { class: 'warning' }, w)));
}

/** The state of the service, in the bar. */
function renderState() {
   const running = state.jobs.find((j) => j.status === 'running');
   const waiting = state.jobs.filter((j) => j.status === 'queued').length;
   const text = running ? `Job ${running.label}: ${Math.round(running.percent || 0)} %${waiting ? `, ${waiting} in the queue` : ''}` : waiting ? `${waiting} in the queue` : 'No job runs now';
   $('stateDot').classList.toggle('running', Boolean(running));
   $('stateDot').classList.remove('error');
   if ($('stateText').textContent !== text) $('stateText').textContent = text;
}

// ---- 1. upload -------------------------------------------------------------

function setupUpload() {
   const drop = $('drop'); const input = $('file');
   const pick = () => { if (!state.upload || state.upload.error) input.click(); };
   drop.addEventListener('click', (e) => { if (e.target.tagName !== 'BUTTON') pick(); });
   drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
   drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
   drop.addEventListener('dragleave', () => drop.classList.remove('over'));
   drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]); });
   input.addEventListener('change', () => { if (input.files[0]) upload(input.files[0]); input.value = ''; });
}

function showDrop(mode) {
   $('dropIdle').hidden = mode !== 'idle'; $('dropBusy').hidden = mode !== 'busy'; $('dropDone').hidden = mode !== 'done';
   $('drop').classList.toggle('done', mode === 'done');
}

function upload(file) {
   state.fromJob = null; $('fromJobNote').hidden = true;
   state.upload = { name: file.name, busy: true };
   showDrop('busy');
   $('uploadText').textContent = `uploading ${file.name} (${bytes(file.size)})…`;
   const xhr = new XMLHttpRequest();
   xhr.open('PUT', `/api/upload?name=${encodeURIComponent(file.name)}`);
   xhr.setRequestHeader('X-Localfuzzer', '1');
   xhr.setRequestHeader('Content-Type', 'application/octet-stream');
   xhr.upload.onprogress = (e) => { if (e.lengthComputable) $('uploadBar').style.width = `${(100 * e.loaded / e.total).toFixed(1)}%`; };
   xhr.onload = () => {
      let data = {}; try { data = JSON.parse(xhr.responseText); } catch { /* keep {} */ }
      if (xhr.status !== 200) { state.upload = { error: data.error || `HTTP ${xhr.status}` }; renderUploaded(); return; }
      state.upload = data;
      if (!$('label').value) $('label').value = file.name.replace(/\.[^.]+$/, '');
      renderUploaded();
      schedulePreview();
   };
   xhr.onerror = () => { state.upload = { error: 'the upload failed (connection lost?)' }; renderUploaded(); };
   xhr.send(file);
}

function renderUploaded() {
   const u = state.upload;
   const box = $('dropDone');
   if (!u) { showDrop('idle'); updateStart(); return; }
   if (u.error) {
      box.replaceChildren(h('b', {}, 'Upload refused: '), u.error, ' ', h('button', { type: 'button', onclick: (e) => { e.stopPropagation(); state.upload = null; renderUploaded(); } }, 'Choose another file'));
   } else {
      const p = u.probe || {};
      box.replaceChildren(...[
         h('b', {}, u.name), ' · ', bytes(u.size), ' · ', `${p.width}×${p.height}`, ' · ', p.fps ? `${p.fps} fps` : '', ' · ', p.duration ? `${p.duration.toFixed(1)} s` : '', ' ',
         h('button', { type: 'button', class: 'ghost', onclick: (e) => { e.stopPropagation(); state.upload = null; renderUploaded(); } }, 'Change'),
         p.duration > 120 ? h('div', { class: 'warning' }, 'Long video: the atlas scans every frame at the sample rate; 15-60 s of head turning is enough. It will work, just slower.') : null,
      ].filter((x) => x !== null));
   }
   showDrop('done');
   updateStart();
}

// ---- presets and settings ---------------------------------------------------

const ATLAS_FIELDS = [
   ['sampleFps', 'sample fps', '--sample-fps', 'Frames per second scanned with MediaPipe (default 15).', { step: 'any', min: 0.1 }],
   ['bin', 'pose bin (°)', '--bin', 'Size of a yaw × pitch cell; one imprint per cell. Larger = fewer imprints = faster trials, coarser pose coverage (default 10).', { step: 'any', min: 1 }],
   ['maxImprints', 'max imprints', '--max-imprints', 'Cap on imprints; the bins farthest from frontal go first (default 60).', { step: 1, min: 2 }],
   ['candidates', 'candidates per bin', '--candidates', 'Frames tried per bin with face-api, sharpest first (default 3). More = sharper imprints, slower atlas.', { step: 1, min: 1 }],
   ['anchorWindow', 'anchor window (s)', '--anchor-window', 'Seconds where the frontal anchor frame is searched, e.g. 0-2 if the video starts frontal (default: whole video).', { text: true, placeholder: 'whole video' }],
   ['maxGap', 'max gap (s)', '--max-gap', 'Gaps in face presence longer than this are warned about in the log (default 0.5).', { step: 'any', min: 0 }],
];

function presetChoices() {
   const out = Object.entries(state.info.presets).map(([key, p]) => ({ key, label: p.label, description: p.description, plan: p.plan }));
   if (state.info.settings && state.info.settings.plan) out.push({ key: 'mine', label: 'My default', description: `Saved ${when(state.info.settings.savedAt)}.`, plan: state.info.settings.plan });
   out.push({ key: 'custom', label: 'Custom', description: 'What the table and the settings below say.', plan: null });
   return out;
}

const copy = (value) => JSON.parse(JSON.stringify(value));
const models = () => state.info.models || [];
const isReady = (id) => models().some((m) => m.id === id && m.state === 'ready');

/**
 * The plan of a preset for the table. A preset selects the recipes, and it
 * keeps the models that the table has now: at the start, each model whose
 * files are on this computer. "My default" and an earlier job have their own models.
 */
function planFor(plan, chosen) {
   const out = copy(plan);
   for (const c of out.cells) c.models = (c.models || ['face-api']).length ? (chosen || c.models || ['face-api']).filter(isReady) : [];
   return out;
}
const chosenModels = () => {
   const used = models().map((m) => m.id).filter((id) => isReady(id) && state.plan && state.plan.cells.some((c) => c.models.includes(id)));
   return used.length ? used : models().map((m) => m.id).filter(isReady);
};

function renderPresets() {
   const box = $('presets');
   box.replaceChildren(...presetChoices().map((p) => h('label', { class: `preset${state.preset === p.key ? ' on' : ''}` },
      h('input', { type: 'radio', name: 'preset', value: p.key, checked: state.preset === p.key, onchange: () => choosePreset(p.key) }),
      h('b', {}, p.label), h('div', { class: 'muted small' }, p.description), h('span', { class: 'eta', id: `eta-${p.key}` }))));
   for (const p of presetChoices()) if (p.plan) estimateFor(p.key, planFor(p.plan, p.key === 'mine' ? null : chosenModels()));
}

const previewOf = (plan) => api('POST', '/api/preview', { plan, duration: videoSeconds() });
const videoSeconds = () => { const video = state.upload || (state.fromJob && state.fromJob.video); return (video && video.probe && video.probe.duration) || null; };

async function estimateFor(key, plan) {
   try {
      const e = await previewOf(plan);
      const el = $(`eta-${key}`);
      if (el) el.textContent = `${duration(e.estimate.low)}–${duration(e.estimate.high)}`;
   } catch { /* shown when selected */ }
}

function choosePreset(key) {
   const p = presetChoices().find((x) => x.key === key);
   if (p && p.plan) state.plan = planFor(p.plan, key === 'mine' ? null : chosenModels());
   state.preset = key;
   state.openRow = null;
   renderPresets(); renderPlan(); schedulePreview();
}

function markCustom() {
   if (state.preset !== 'custom') {
      state.preset = 'custom'; state.plan.preset = 'custom';
      for (const input of document.querySelectorAll('#presets input')) { input.checked = input.value === 'custom'; input.closest('.preset').classList.toggle('on', input.checked); }
   }
   schedulePreview();
}

function renderPlan() {
   const plan = state.plan;
   $('atlasFields').replaceChildren(...ATLAS_FIELDS.map(([key, label, flag, help, o]) => h('label', {},
      h('span', {}, label, ' ', h('code', {}, flag)),
      h('input', {
         type: o.text ? 'text' : 'number', step: o.step, min: o.min, placeholder: o.placeholder,
         value: plan.atlas[key] === null || plan.atlas[key] === undefined ? '' : plan.atlas[key],
         oninput: (e) => { plan.atlas[key] = o.text ? (e.target.value.trim() || null) : (e.target.value === '' ? null : Number(e.target.value)); markCustom(); },
      }),
      h('span', { class: 'help' }, help))));
   $('gpu').checked = Boolean(plan.gpu);
   renderMatrix();
}

// ---- the table: recipes × models ---------------------------------------------

/** The recipe of a row: a bundled one, a former one of an old job, or the JSON of the person. */
const recipeOf = (c) => (typeof c.recipe === 'object' ? c.recipe : state.info.recipes[c.recipe] || state.info.formerRecipes[c.recipe]) || null;

/** The options of a row that replace a value of its recipe. */
const RECIPE_OPTIONS = ['count', 'lengthCm', 'opacity', 'palette'];

/** The recipe of a row with these options. The name does not change: the fuzzer makes the new one. */
function recipeWithOptions(c) {
   const r = copy(recipeOf(c));
   for (const key of RECIPE_OPTIONS) if (c[key] !== null && c[key] !== undefined) r[key] = key === 'palette' ? { ...r.palette, ...state.info.paletteRules[c.palette] } : c[key];
   return r;
}

/** What a recipe paints, in a few words: the recipe file with the options of the row. */
function recipeText(c) {
   if (c.recipe === 'existing-ghostyles') return 'Ghostyles from ghostmaxxing.vecna.eu';
   if (!recipeOf(c)) return '';
   const r = recipeWithOptions(c);
   if (r.shape === 'makeup') {
      const search = { greedy: 'each step chosen with face-api', heatmap: 'where the gradient of face-api is strongest', random: 'any order, the control' }[r.search];
      return `usual makeup in everyday colours, at most ${r.steps} steps, ${search}`;
   }
   const palette = r.palette || {};
   const colour = c.color || r.color;
   const zones = c.zones || r.zones;
   return [
      r.shape === 'circles' ? `${r.count ? `${r.count} circles` : 'circles'} of ${r.minDiameterCm}–${r.maxDiameterCm} cm` : `${r.count} ${r.count === 1 ? 'line' : 'lines'} of ${r.lengthCm}×${r.widthCm} cm`,
      colour ? `only ${colour}` : palette.quantile === 0 ? 'any colour' : palette.contrast === 'perceptual' ? 'colours by perceived difference' : null,
      r.opacity === 1 ? 'opaque' : r.opacity ? `opacity ${r.opacity}` : null,
      zones ? `on ${zones.join(', ')}` : null,
      c.noOverlap || r.overlap === false ? 'no overlap' : null,
   ].filter(Boolean).join(', ');
}

function setSquare(i, id, on) {
   const c = state.plan.cells[i];
   c.models = models().map((m) => m.id).filter((x) => (x === id ? on : c.models.includes(x)));
}

function toggleSquare(i, id) {
   setSquare(i, id, !state.plan.cells[i].models.includes(id));
   paintMatrix(); markCustom();
}

/** The name of a model selects each recipe for it. When all of them are selected, it removes them. */
function toggleModel(id) {
   const all = state.plan.cells.every((c) => c.models.includes(id));
   state.plan.cells.forEach((c, i) => setSquare(i, id, !all));
   paintMatrix(); markCustom();
}

function removeRecipe(index) {
   const [removed] = state.plan.cells.splice(index, 1);
   if (state.info.tableCells.includes(removed.name)) {
      (state.plan.removedRows ??= []).push(removed.name);
   }
   if (state.openRow === index) state.openRow = null;
   else if (state.openRow > index) state.openRow--;
   state.timing = null;
   renderMatrix();
   markCustom();
   const buttons = $('matrix').querySelectorAll('button.danger');
   (buttons[index] || buttons[index - 1] || $('addCell')).focus({ preventScroll: true });
}

function renderMatrix() {
   const plan = state.plan;
   const list = models();
   state.squares = [];
   const rows = plan.cells.flatMap((c, i) => {
      const squares = list.map((m) => h('button', { type: 'button', class: 'square', 'data-model': m.id, 'aria-label': `${c.name} with ${m.label}`, disabled: m.state !== 'ready', onclick: () => toggleSquare(i, m.id) }));
      const open = state.openRow === i;
      const catalog = c.recipe === 'existing-ghostyles';
      const text = h('span', { class: 'muted small' }, recipeText(c));
      const row = h('tr', { 'data-recipe': c.name },
         h('th', { scope: 'row' }, h('div', { class: 'recipe' },
            h('div', { class: 'what' }, h('b', {}, c.name), text),
            h('input', { type: 'number', min: 1, step: 1, value: c.trials, 'aria-label': catalog ? 'Maximum Ghostyles' : `Random patterns of ${c.name}`, title: catalog ? 'Maximum Ghostyles to measure with each selected model' : 'How many random patterns of this recipe each selected model measures (--trials)', oninput: (e) => { c.trials = e.target.value === '' ? null : Number(e.target.value); markCustom(); } }),
            catalog ? null : h('button', { type: 'button', class: 'ghost', 'aria-expanded': String(open), 'aria-label': `Options of ${c.name}`, title: 'Options', onclick: () => { state.openRow = open ? null : i; renderMatrix(); } }, open ? '▾' : '▸'),
            h('button', { type: 'button', class: 'ghost danger', 'aria-label': `Remove recipe ${c.name}`, title: 'Remove recipe from this plan', onclick: () => removeRecipe(i) }, '🗑︎'))),
         ...squares.map((square) => h('td', {}, square)));
      state.squares.push({ row, squares, text });
      return open ? [row, h('tr', { class: 'options' }, h('td', { colspan: list.length + 1 }, renderOptions(c)))] : [row];
   });
   state.totals = list.map(() => h('td', { class: 'mono' }));
   $('matrix').replaceChildren(
      h('thead', {}, h('tr', {},
         h('th', { scope: 'col' }, h('div', { class: 'recipe' }, h('span', { class: 'what' }, 'Recipe'), h('span', { class: 'muted small' }, 'patterns / maximum'))),
         ...list.map((m) => h('th', { scope: 'col', 'data-model': m.id }, ...renderModelHead(m))))),
      h('tbody', {}, ...rows),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'Time of the selected squares'), ...state.totals)));
   paintMatrix();
}

function renderModelHead(m) {
   const name = h('button', { type: 'button', class: 'model', disabled: m.state !== 'ready', title: `${m.name}. Threshold ${m.threshold}: ${m.thresholdFrom}. Click: select all the recipes, or remove them.`, onclick: () => toggleModel(m.id) }, m.label);
   const mb = (n) => `${(n / 1e6).toFixed(0)} MB`;
   const licence = m.licences.length ? `Licence: ${m.licences.join('; ').replace(/^InsightFace: /, '')}.` : '';
   const get = (label) => h('button', { type: 'button', class: 'download', onclick: () => installModel(m.id) }, label);
   const below = m.state === 'ready' ? [h('span', { class: 'muted small' }, m.detail)]
      : m.state === 'downloading' ? [h('div', { class: 'bar' }, h('i', { style: `width:${100 * m.received / m.expected}%` })), h('span', { class: 'muted small', 'aria-live': 'polite' }, `downloading, ${mb(m.received)} of ${mb(m.expected)}`)]
      : [h('span', { class: 'muted small' }, m.detail), m.bytes || m.state === 'failed' ? get(m.state === 'failed' ? 'Try again' : `Download, ${mb(m.bytes)}`) : null,
         h('span', { class: 'muted small' }, `${licence} If you download the files, you accept it. They come from ${m.hosts.join(' or ')}.`), m.error ? h('span', { class: 'small error' }, m.error) : null];
   return [name, ...below];
}

/** The selection, the times and the totals, without a new table: a square keeps the focus of the keyboard. */
function paintMatrix() {
   const plan = state.plan;
   const list = models();
   const timing = state.timing && state.timing.typical.cells.length === plan.cells.length ? state.timing : null;
   plan.cells.forEach((c, i) => {
      const { row, squares, text } = state.squares[i];
      text.textContent = recipeText(c);
      row.classList.toggle('off', !c.models.length);
      squares.forEach((square, k) => {
         const id = list[k].id;
         const on = c.models.includes(id);
         square.setAttribute('aria-pressed', String(on));
         square.textContent = square.disabled ? '—' : timing ? duration(timing.typical.cells[i][id]) : '…';
      });
   });
   list.forEach((m, k) => {
      const on = plan.cells.filter((c) => c.models.includes(m.id)).length;
      const button = $('matrix').querySelector(`thead [data-model="${m.id}"] .model`);
      if (button) button.setAttribute('aria-pressed', on && on === plan.cells.length ? 'true' : on ? 'mixed' : 'false');
      state.totals[k].textContent = !on ? '—' : timing ? duration(sumOf(timing.typical, m.id)) : '…';
   });
   paintEstimate(timing);
   updateStart();
}

/** Seconds of the selected squares: of one model, or of all of them. */
const sumOf = (times, id = null) => state.plan.cells.reduce((sum, c, i) => sum + c.models.filter((x) => !id || x === id).reduce((s, x) => s + times.cells[i][x], 0), 0);

function paintEstimate(timing) {
   const experiments = state.plan.cells.reduce((n, c) => n + c.models.length, 0);
   const patterns = state.plan.cells.reduce((n, c) => n + c.models.length * (c.trials || 0), 0);
   if (!experiments || !timing) { $('estimate').textContent = experiments ? '' : 'Select at least one square of the table.'; return; }
   const total = (key) => duration(timing[key].fixed + sumOf(timing[key]));
   $('estimate').replaceChildren(h('b', { id: 'total' }, `About ${total('typical')}`), ` for ${experiments} experiment${experiments === 1 ? '' : 's'} (${patterns} patterns to measure) and the atlas. From ${total('low')} to ${total('high')}: it depends on the number of head poses in the video.`);
}

async function installModel(id) {
   try { setModels((await api('POST', `/api/models/${id}/install`)).models); } catch (e) { showErrors([e.message]); }
}

/** New states of the models. While a download runs, ask again after a second. */
function setModels(list) {
   state.info.models = list;
   renderMatrix();
   clearTimeout(state.modelsTimer);
   if (list.some((m) => m.state === 'downloading')) {
      state.modelsTimer = setTimeout(async () => {
         try { setModels((await api('GET', '/api/models')).models); } catch { state.modelsTimer = setTimeout(() => setModels(list), 3000); }
      }, 1000);
   }
}

/** The other options of a row, under it. */
function renderOptions(c) {
   const isCustom = typeof c.recipe === 'object' && c.recipe !== null;
   const added = !(state.info.tableCells || []).includes(c.name);
   const again = () => { renderMatrix(); markCustom(); };
   const num = (key, label, flag, attrs = {}) => h('label', { title: flag }, label, h('input', { type: 'number', ...attrs, value: c[key], oninput: (e) => { c[key] = e.target.value === '' ? null : Number(e.target.value); markCustom(); } }));
   const recipeSelect = h('select', {
      'aria-label': 'recipe',
      onchange: (e) => {
         // The JSON of a custom recipe has the options in it. A different recipe starts from its own values.
         c.recipe = e.target.value === '__custom__' ? recipeWithOptions(c) : e.target.value;
         for (const key of RECIPE_OPTIONS) c[key] = null;
         again();
      },
   }, ...Object.keys({ ...state.info.recipes, ...(state.info.formerRecipes[c.recipe] && { [c.recipe]: 1 }) }).map((r) => h('option', { value: r, selected: !isCustom && c.recipe === r }, r.replace(/\.json$/, ''))), h('option', { value: '__custom__', selected: isCustom }, 'custom recipe (JSON)…'));
   const zoneBoxes = state.info.zones.map((z) => h('label', {}, h('input', {
      type: 'checkbox', checked: !c.zones || c.zones.includes(z),
      onchange: (e) => {
         const set = new Set(c.zones || state.info.zones);
         if (e.target.checked) set.add(z); else set.delete(z);
         c.zones = set.size === state.info.zones.length ? null : state.info.zones.filter((x) => set.has(x));
         markCustom();
      },
   }), z));
   // --color and --paired exclude each other: setting one clears the other, on screen too.
   const pairedBox = h('input', { type: 'checkbox', checked: c.paired, onchange: (e) => { c.paired = e.target.checked; if (c.paired) { c.color = null; colourInput.value = ''; } markCustom(); } });
   const colourInput = h('input', { type: 'text', value: c.color || '', placeholder: 'palette', oninput: (e) => { c.color = e.target.value.trim() || null; if (c.color) { c.paired = false; pairedBox.checked = false; c.palette = null; paletteSelect.value = ''; } markCustom(); } });
   const recipe = recipeOf(c);
   // A makeup recipe has its own colours and places.
   const makeup = recipe?.shape === 'makeup';
   const circles = recipe?.shape === 'circles';
   const paletteSelect = h('select', { onchange: (e) => { c.palette = e.target.value || null; if (c.palette) { c.color = null; colourInput.value = ''; } markCustom(); } },
      ...[['', 'as in the recipe'], ['lightness', 'most contrast in lightness'], ['perceptual', 'most perceived contrast'], ['any-colour', 'any colour']].map(([value, label]) => h('option', { value, selected: (c.palette || '') === value }, label)));
   // An empty field uses the value of the recipe, which the field shows.
   const value = (key, label, flag, attrs) => h('label', { title: flag }, label, h('input', { type: 'number', ...attrs, placeholder: recipe?.[key] ?? 'mixed', value: c[key] ?? '', oninput: (e) => { c[key] = e.target.value === '' ? null : Number(e.target.value); markCustom(); } }));
   return h('div', { class: 'cell' },
      h('div', { class: 'head' },
         added ? h('input', { type: 'text', value: c.name, 'aria-label': 'name of the row', onchange: (e) => { c.name = e.target.value; again(); } }) : null,
         recipeSelect),
      isCustom ? h('textarea', {
         spellcheck: 'false', 'aria-label': 'custom recipe JSON',
         oninput: (e) => { try { c.recipe = JSON.parse(e.target.value); e.target.style.borderColor = ''; markCustom(); } catch { e.target.style.borderColor = 'var(--gm-tool-red)'; } },
      }, JSON.stringify(c.recipe, null, 2)) : null,
      h('div', { class: 'opts' },
         num('seed', 'seed', '--seed: pattern k uses seed + k, and a seed is the same pattern for each model. Keep the same seed across jobs to compare the same designs on several videos.', { min: 0, step: 1 }),
         num('top', 'top', '--top: the best patterns that each model writes as Ghostyles at the end (Pareto front first); for face-api, also the bar that pruning compares against', { min: 0, step: 1 }),
         h('label', { title: 'face-api only. Uncheck = --no-prune: sweep every imprint of every trial. The other models are fast and always sweep every imprint.' }, h('input', { type: 'checkbox', checked: c.prune, onchange: (e) => { c.prune = e.target.checked; again(); } }), 'prune (face-api)'),
         c.prune ? num('pruneSubset', 'subset', '--prune-subset: imprints swept before a trial may be abandoned', { min: 2, step: 1 }) : null,
         c.prune ? num('pruneMargin', 'margin', '--prune-margin: escapeRate slack before abandoning', { min: 0, step: 0.01 }) : null,
         makeup ? null : value('count', circles ? 'circles' : 'shapes', '--count: how many shapes each pattern has', circles ? { min: 2, max: 4, step: 1 } : { min: 1, max: 50, step: 1 }),
         makeup || circles ? null : value('lengthCm', 'length, cm', '--length: the length of each shape', { min: 0.5, max: 30, step: 0.5 }),
         makeup ? null : value('opacity', 'opacity', '--opacity: 1 hides the skin, 0.8 lets some of it through', { min: 0.05, max: 1, step: 0.05 }),
         makeup ? null : h('label', { title: '--palette: how the colours contrast with the skin; excludes colour' }, 'colours', paletteSelect),
         makeup ? null : h('label', { title: '--paired: palette from its own random stream, so a seed gives the same strokes on every video' }, pairedBox, 'paired'),
         makeup ? null : h('label', { title: '--color: one colour on every stroke instead of the skin-contrast palette (CSS name, #rgb, #rrggbb, rgb(r,g,b)); excludes paired and colours' }, 'one colour', colourInput),
         makeup ? null : h('label', { title: '--no-overlap: strokes must not overlap one another' }, h('input', { type: 'checkbox', checked: c.noOverlap, onchange: (e) => { c.noOverlap = e.target.checked; markCustom(); } }), 'no overlap'),
         makeup ? null : h('span', { class: 'zones', title: '--zones: where stroke centres may fall' }, 'zones:', ...zoneBoxes)));
}

function setupSettings() {
   $('addCell').addEventListener('click', () => {
      const [first] = state.plan.cells;
      const chosen = chosenModels();
      let number = state.plan.cells.length + 1;
      while (state.plan.cells.some((row) => row.name === `my-recipe-${number}`)) number++;
      state.plan.cells.push({ ...copy(state.info.newCell), name: `my-recipe-${number}`, models: chosen, ...(first && { seed: first.seed, trials: first.trials, prune: first.prune }) });
      state.openRow = state.plan.cells.length - 1;
      renderMatrix(); markCustom();
   });
   $('gpu').addEventListener('change', (e) => { state.plan.gpu = e.target.checked; markCustom(); });
   $('saveDefault').addEventListener('click', async () => {
      try { await api('PUT', '/api/settings', { plan: state.plan }); state.info = await api('GET', '/api/info'); state.preset = 'mine'; renderPresets(); $('settingsNote').textContent = 'Saved: "My default" is now a preset.'; } catch (e) { showErrors(e.data && e.data.errors ? e.data.errors : [e.message]); }
   });
   $('clearDefault').addEventListener('click', async () => {
      await api('PUT', '/api/settings', { plan: null }); state.info = await api('GET', '/api/info');
      if (state.preset === 'mine') state.preset = 'custom';
      renderPresets(); $('settingsNote').textContent = 'Forgotten.';
   });
}

// ---- preview: validation, commands, times --------------------------------------

function showErrors(errors) {
   const box = $('planErrors');
   box.hidden = !errors.length;
   box.replaceChildren(h('b', {}, 'Fix before starting:'), h('ul', {}, ...errors.map((e) => h('li', {}, e))));
}

function schedulePreview() {
   clearTimeout(state.previewTimer);
   state.previewTimer = setTimeout(preview, 250);
}

async function preview() {
   const seq = ++state.previewSeq;
   try {
      const p = await previewOf(state.plan);
      if (seq !== state.previewSeq) return;
      state.planValid = true; showErrors([]);
      $('commands').textContent = p.commands.join('\n');
      state.timing = p.table;
   } catch (err) {
      if (seq !== state.previewSeq) return;
      state.planValid = false;
      // An empty table is not an error: the line of the estimate says what to do.
      showErrors(state.plan.cells.some((c) => c.models.length) ? (err.data && err.data.errors ? err.data.errors : [err.message]) : []);
   }
   paintMatrix();
}

function updateStart() {
   const hasVideo = (state.upload && state.upload.uploadId) || state.fromJob;
   const hasExperiment = state.plan.cells.some((c) => c.models.length);
   $('start').disabled = !hasVideo || !hasExperiment || !state.planValid;
   $('start').title = !hasVideo ? 'Upload a video first' : !hasExperiment ? 'Select at least one square of the table' : !state.planValid ? 'Fix the settings first' : '';
}

async function start() {
   $('start').disabled = true;
   try {
      const body = { plan: state.plan, label: $('label').value.trim() };
      if (state.fromJob) body.fromJob = state.fromJob.id; else body.uploadId = state.upload.uploadId;
      const job = await api('POST', '/api/jobs', body);
      state.upload = null; state.fromJob = null; $('label').value = ''; $('fromJobNote').hidden = true;
      renderUploaded();
      await refreshJobs();
      openDetail(job.id);
   } catch (e) {
      showErrors(e.data && e.data.errors ? e.data.errors : [e.message]);
      updateStart();
   }
}

// ---- 2. jobs ------------------------------------------------------------------

function statusLine(j) {
   if (j.status === 'queued') return j.queuePosition ? `queued #${j.queuePosition}, starts in ~${duration(j.startsInSeconds)}${j.interrupted ? ' (will resume where it stopped)' : ''}` : 'queued';
   if (j.status === 'running') {
      const step = j.steps[j.stepIndex];
      const cur = j.current;
      const phase = !cur ? '' : cur.phase === 'trial' ? ` · trial ${cur.done}/${cur.total}` : cur.phase === 'scan' ? ` · scanning frames ${cur.done}/${cur.total}` : cur.phase === 'candidates' ? ` · face-api on candidates ${cur.done}/${cur.total}` : cur.phase === 'materialise' ? ' · writing the Ghostyles' : '';
      return `step ${j.stepIndex + 1}/${j.steps.length}: ${step ? step.title : ''}${phase} · ~${duration(j.etaSeconds)} left`;
   }
   if (j.status === 'done') return `finished ${when(j.finishedAt)}`;
   if (j.status === 'failed') return 'failed: see the log';
   return j.status;
}

/** Only the trials of face-api can be compared or shared: a job can have none. */
const hasFaceApi = (job) => (job.models || ['face-api']).includes('face-api');
const modelLabel = (id) => (models().find((m) => m.id === id) || { label: id }).label;

function renderJobs() {
   renderState();
   const box = $('jobs');
   if (!state.jobs.length) { box.replaceChildren(h('p', { class: 'muted' }, 'No job yet.')); return; }
   box.replaceChildren(...state.jobs.map((j) => {
      const hl = j.headline;
      return h('div', { class: `job${state.detailId === j.id ? ' selected' : ''}` },
         h('input', { type: 'checkbox', title: 'select for compare', disabled: !j.imprints || !hasFaceApi(j), checked: state.selected.has(j.id), onchange: (e) => { if (e.target.checked) state.selected.add(j.id); else state.selected.delete(j.id); $('compareBtn').disabled = state.selected.size < 2; } }),
         h('div', {},
            h('div', { class: 'name' }, j.label, h('span', { class: `pill ${j.status}` }, j.status)),
            h('div', { class: 'meta' }, `${j.video.original} · ${j.preset} · ${j.imprints ? `${j.imprints} imprints · ` : ''}created ${when(j.createdAt)}`),
            h('div', { class: 'meta' }, statusLine(j)),
            hl ? h('div', { class: 'meta' }, `best so far: seed ${hl.seed} (${hl.recipeId}) escapes ${pct(hl.scores.escapeRate)} = ${pct(hl.scores.lostRate)} lost + ${pct(hl.scores.descriptorEscape)} identity moved, face covered ${pct(hl.coverage)}`) : null,
            ...(j.headlines || []).map((best) => h('div', { class: 'meta' }, `best against ${modelLabel(best.engine)}: seed ${best.seed} (${best.recipeId}) escapes ${pct(best.scores.escapeRate)}, face covered ${pct(best.coverage)}`))),
         h('div', { class: 'actions' },
            h('button', { type: 'button', onclick: () => openDetail(j.id) }, j.status === 'done' ? 'View results' : 'View progress'),
            ['queued', 'running'].includes(j.status) ? h('button', { type: 'button', class: 'danger', onclick: () => act(j, 'cancel', `Cancel "${j.label}"? A running job stops after its current trial; results so far are kept.`) }, 'Cancel') : null,
            ['cancelled', 'failed'].includes(j.status) ? h('button', { type: 'button', onclick: () => act(j, 'resume') }, 'Resume') : null,
            j.status !== 'running' ? h('button', { type: 'button', class: 'danger', onclick: () => removeJob(j) }, 'Delete') : null),
         ['running', 'queued'].includes(j.status) ? h('div', { class: 'progress' }, h('div', { class: 'bar' }, h('i', { style: `width:${j.percent}%` }))) : null);
   }));
}

async function act(job, action, confirmText) {
   if (confirmText && !confirm(confirmText)) return;
   try { await api('POST', `/api/jobs/${job.id}/${action}`); } catch (e) { alert(e.message); }
   refreshJobs();
}

async function removeJob(job) {
   if (!confirm(`Delete "${job.label}" for good? This removes the video, the atlas, the logs and the Ghostyles of this job from the data folder.`)) return;
   try { await api('DELETE', `/api/jobs/${job.id}`); } catch (e) {
      if (!(e.data && e.data.faceSet)) { alert(e.message); return; }
      // The job folder has the receipt of the face pictures that are on the research server.
      if (!confirm('You sent pictures of your face from this job. The receipt in this job is the only way to delete them from the research server. Delete them there first, or save the receipt.\n\nDelete the job and its receipt now?')) return;
      try { await api('DELETE', `/api/jobs/${job.id}?force=1`); } catch (e2) { alert(e2.message); return; }
   }
   state.selected.delete(job.id);
   if (state.detailId === job.id) closeDetail();
   refreshJobs();
}

async function refreshJobs() {
   try {
      const data = await api('GET', '/api/jobs');
      state.jobs = data.jobs;
      for (const id of [...state.selected]) if (!state.jobs.some((j) => j.id === id)) state.selected.delete(id);
      $('compareBtn').disabled = state.selected.size < 2;
      renderJobs();
   } catch {
      // The server restarts: try again at the next tick.
      $('stateText').textContent = 'The service does not answer';
      $('stateDot').classList.add('error');
   }
}

async function compare() {
   const out = $('compareOut');
   out.hidden = false;
   $('compareText').textContent = 'comparing…';
   try {
      const r = await api('POST', '/api/compare', { jobIds: [...state.selected] });
      $('compareText').textContent = r.text;
   } catch (e) { $('compareText').textContent = `compare failed: ${e.message}`; }
}

// ---- 3. detail ---------------------------------------------------------------

function openDetail(id) {
   if (state.detailId !== id) state.shareOptions = { aggregates: false, ghostyles: false, consent: false };
   state.detailId = id; state.logFrom = 0;
   state.detailSig = null;
   $('detailTitle').replaceChildren();
   $('detailBody').replaceChildren();
   $('log').textContent = '';
   $('detail').hidden = false;
   renderJobs();
   refreshDetail(true);
   $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function closeDetail() { state.detailId = null; $('detail').hidden = true; renderJobs(); }

function splitBar(s) {
   return h('span', { class: 'split', title: `${pct(s.lostRate, 1)} lost + ${pct(s.descriptorEscape, 1)} identity moved` },
      h('i', { class: 'l', style: `width:${100 * (s.lostRate || 0)}%` }), h('i', { class: 'd', style: `width:${100 * (s.descriptorEscape || 0)}%` }));
}

function saveJson(name, value) {
   const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: 'application/json' });
   const url = URL.createObjectURL(blob);
   const link = h('a', { href: url, download: name });
   document.body.append(link); link.click(); link.remove();
   setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function shareBody(consent = false) {
   return {
      includeGhostyles: Boolean($('feedbackGhostyles')?.checked),
      includeAggregates: Boolean($('feedbackAggregates')?.checked),
      consent,
      consentVersion: state.info.feedback.consentVersion,
   };
}

async function downloadFeedback(job) {
   const status = $('feedbackStatus');
   if (!$('feedbackAggregates').checked) { status.textContent = 'Select trial counts and aggregate scores first.'; return; }
   status.textContent = 'preparing the anonymous package…';
   try {
      const payload = await api('POST', `/api/jobs/${job.id}/feedback-package`, shareBody(false));
      saveJson(`ghostmaxxing-fuzzer-feedback-${new Date().toISOString().slice(0, 10)}.json`, payload);
      status.textContent = `Downloaded: ${payload.attempts.total} attempts, ${payload.recipes.length} recipe definition(s), ${payload.selectedGhostyles.length} selected trial result(s).`;
   } catch (error) { status.textContent = `Could not build the package: ${error.message}`; }
}

async function sendFeedback(job) {
   const status = $('feedbackStatus');
   if (!$('feedbackAggregates').checked) { status.textContent = 'Select trial counts and aggregate scores first.'; return; }
   if (!$('feedbackConsent').checked) { status.textContent = 'Tick the consent box before sending.'; return; }
   state.feedbackBusy = true; updateFeedbackButton(); status.textContent = 'sending the anonymous package…';
   try {
      const receipt = await api('POST', `/api/jobs/${job.id}/feedback`, shareBody(true));
      const endpoint = new URL(state.info.feedback.endpoint);
      const publicUrl = new URL('/research-submission.html', endpoint);
      publicUrl.searchParams.set('id', receipt.submissionId);
      const savedReceipt = { submissionId: receipt.submissionId, endpoint: endpoint.href, publicUrl: publicUrl.href };
      state.receipts.unshift({ jobId: job.id, ...savedReceipt });
      try { localStorage.setItem('gstmxx-research-receipts', JSON.stringify(state.receipts)); } catch { /* the current page still has the receipt */ }
      try { saveJson(`ghostmaxxing-research-${receipt.submissionId}.json`, savedReceipt); } catch { /* the public link also carries the ID */ }
      status.textContent = `Published as ${receipt.submissionId}.`;
      if (state.detailId === job.id) $('feedbackReceipts').replaceChildren(...receiptRows(job.id));
   } catch (error) { status.textContent = `Submission failed: ${error.message}`; }
   finally { state.feedbackBusy = false; updateFeedbackButton(); }
}

function receiptRows(jobId) {
   return state.receipts.filter((item) => item.jobId === jobId).map((item) => {
      const status = h('span', { class: 'muted', 'aria-live': 'polite' });
      const check = h('button', { type: 'button', onclick: async () => {
         check.disabled = true;
         status.textContent = 'Checking…';
         try {
            const endpoint = new URL(item.endpoint);
            endpoint.pathname = `${endpoint.pathname.replace(/\/$/, '')}/${encodeURIComponent(item.submissionId)}`;
            const response = await fetch(endpoint, { cache: 'no-store', referrerPolicy: 'no-referrer' });
            if (!response.ok) throw new Error();
            const { annotations } = await response.json();
            const studies = annotations.filter((entry) => entry.research);
            status.textContent = studies.length
               ? `Linked research: ${studies.map((entry) => entry.research.title).join('; ')}.`
               : 'No research use has been recorded yet.';
            if (annotations.some((entry) => entry.note)) status.textContent += ' Maintainer notes are available on the submission page.';
         } catch { status.textContent = 'Could not check this submission right now.'; }
         finally { check.disabled = false; }
      } }, 'Check research use');
      return h('div', { class: 'research-receipt' },
         h('a', { href: item.publicUrl, target: '_blank', rel: 'noopener' }, `View submission ${item.submissionId}`),
         h('div', { class: 'row' }, check, status));
   });
}

function updateFeedbackButton() {
   const button = $('feedbackSend');
   if (button) button.disabled = state.feedbackBusy || !state.shareOptions.consent || !state.shareOptions.aggregates;
}

function feedbackPanel(job) {
   const researchUrl = new URL('/research.html', state.info.feedback.endpoint);
   return h('section', { class: 'feedback-box' },
      h('h3', {}, 'Share results with Public Research'),
      h('p', { class: 'small' }, 'Choose what to include. Trial counts and aggregate scores are required and include runtime details and recipe parameters. The package has the results of face-api only.'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'feedbackAggregates', checked: state.shareOptions.aggregates, onchange: (e) => { state.shareOptions.aggregates = e.target.checked; updateFeedbackButton(); } }), ' Trial counts and aggregate scores (required)'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'feedbackGhostyles', checked: state.shareOptions.ghostyles, onchange: (e) => { state.shareOptions.ghostyles = e.target.checked; updateFeedbackButton(); } }), ' Scores, seeds and colours for up to five top Ghostyles with escape above 80%'),
      h('p', { class: 'small' }, h('b', {}, 'These data do not include:'), ' videos, face images or biometric descriptors. They stay on your device. Ghostyle files and custom labels are not included.'),
      h('label', { class: 'check consent' }, h('input', { type: 'checkbox', id: 'feedbackConsent', checked: state.shareOptions.consent, onchange: (e) => { state.shareOptions.consent = e.target.checked; updateFeedbackButton(); } }), ' I agree to publish this package in the Public Research beta. Will be visible by its public ID.'),
      h('div', { class: 'row' },
         h('button', { type: 'button', onclick: () => downloadFeedback(job) }, 'Download package to inspect'),
         h('button', { type: 'button', class: 'primary', id: 'feedbackSend', disabled: state.feedbackBusy || !state.shareOptions.consent || !state.shareOptions.aggregates, onclick: () => sendFeedback(job) }, 'Publish results'),
         h('a', { href: researchUrl.href, target: '_blank', rel: 'noopener' }, 'Browse Public Research')),
      h('p', { class: 'muted small feedback-status', id: 'feedbackStatus', 'aria-live': 'polite' }),
      h('div', { id: 'feedbackReceipts' }, ...receiptRows(job.id)));
}

// ---- face set for the research on false positives (the second invitation) ----

const FACE_STATES = {
   pending: 'The pictures wait for a review.',
   approved: 'The research accepted the pictures.',
   rejected: 'The research did not accept the pictures. The server deleted them.',
   expired: 'Nobody reviewed the pictures in time. The server deleted them.',
   deleted: 'The pictures are deleted from the server.',
};
const DROP_REASONS = { 'no-face': 'no face found', 'more-than-one-face': 'more than one face found', unreadable: 'the picture could not be read' };

/** The public result of this job that goes to the same server, if the participant published one. */
function linkableResult(jobId) {
   const item = state.receipts.find((entry) => entry.jobId === jobId);
   try { return item && new URL(item.endpoint).origin === new URL(state.info.faceSets.endpoint).origin ? item.submissionId : null; } catch { return null; }
}

async function faceCall(job, method, step, body, busyText) {
   const face = state.face;
   if (!face || face.jobId !== job.id || face.busy) return;
   face.busy = true; face.message = busyText; renderFacePanel(job);
   try {
      const data = await api(method, `/api/jobs/${job.id}/face-set${step ? `/${step}` : ''}`, body);
      if (state.face !== face) return;
      // The pictures stay on the page only after "show me the pictures".
      if (step !== 'prepare') data.frames = null;
      face.data = data; face.message = '';
      return data;
   } catch (error) {
      if (state.face === face) face.message = `Not done: ${error.message}.`;
   } finally {
      if (state.face === face) { face.busy = false; renderFacePanel(job); }
   }
}

async function showFacePictures(job) {
   const face = state.face;
   const data = await faceCall(job, 'POST', 'prepare', {}, 'Cutting the pictures from your video…');
   if (!data || !data.frames || state.face !== face) return;
   face.picked = new Set(data.frames.map((frame) => frame.file));
   face.agree = false;
   try { face.consent = await api('GET', `/api/jobs/${job.id}/face-set/consent`); face.consentError = ''; }
   catch (error) { face.consent = null; face.consentError = error.message; }
   if (state.face === face) renderFacePanel(job);
}

async function sendFacePictures(job) {
   const face = state.face;
   if (!face.agree) { face.message = 'Tick the consent box before sending.'; renderFacePanel(job); return; }
   const data = await faceCall(job, 'POST', 'send', {
      consent: true, consentVersion: face.consent.consentVersion, files: [...face.picked],
      fuzzerResultId: face.link ? linkableResult(job.id) : null,
   }, 'Sending the pictures…');
   if (data && data.receipt && state.face === face) { face.agree = false; face.message = 'Sent. Save the receipt: it is the only way to delete the pictures from the server.'; renderFacePanel(job); }
}

async function saveFaceReceipt(job) {
   try {
      const receipt = await api('POST', `/api/jobs/${job.id}/face-set/receipt`, {});
      saveJson(`ghostmaxxing-face-set-${receipt.faceSetId}.json`, receipt);
   } catch (error) { state.face.message = `Could not save the receipt: ${error.message}.`; renderFacePanel(job); }
}

function faceReceiptView(job, receipt) {
   const live = receipt.canDelete && !['deleted', 'rejected', 'expired'].includes(receipt.status);
   const dropped = receipt.dropped && receipt.dropped.length
      ? ` It did not save ${receipt.dropped.length}: ${receipt.dropped.map((item) => DROP_REASONS[item.reason] || item.reason).join('; ')}.` : '';
   return [
      h('p', { class: 'small' }, `Sent on ${when(receipt.sentAt)}: ${receipt.sent} picture(s). The server saved ${receipt.accepted}.${dropped}`),
      h('p', { class: 'small' }, h('b', {}, FACE_STATES[receipt.status] || receipt.status), receipt.status === 'pending' && receipt.pendingDays ? ` If nobody accepts them in ${receipt.pendingDays} days, the server deletes them.` : '', receipt.checkedAt ? ` Checked on ${when(receipt.checkedAt)}.` : ''),
      receipt.linkedResultId ? h('p', { class: 'muted small' }, `Connected with your public result ${receipt.linkedResultId}.`) : null,
      live ? h('div', { class: 'row' },
         h('button', { type: 'button', disabled: state.face.busy, onclick: () => faceCall(job, 'POST', 'check', {}, 'Asking the research server…') }, 'Check the state'),
         h('button', { type: 'button', onclick: () => saveFaceReceipt(job) }, 'Save the receipt'),
         h('button', { type: 'button', class: 'danger', disabled: state.face.busy, onclick: () => { if (confirm('Delete your pictures from the research server?')) faceCall(job, 'DELETE', '', undefined, 'Deleting the pictures from the research server…'); } }, 'Delete my pictures from the server')) : null,
      live ? h('p', { class: 'muted small' }, 'The receipt is in the folder of this job on this device. Without it nobody can delete the pictures before the research ends. Save a copy before you delete this job.') : null,
   ];
}

function renderFacePanel(job) {
   const box = $('facePanel');
   const face = state.face;
   if (!box || !face || face.jobId !== job.id) return;
   const out = [
      h('h3', {}, h('a', { href: new URL('/research-false-positives.html', state.info.feedback.endpoint).href, target: '_blank', rel: 'noopener' }, 'Give pictures of your face to the research on false positives ↗')),
      h('p', { class: 'small' }, 'This is a different choice from the results above. It sends pictures of your face, not numbers. The research measures how near the faces of different persons are for a face-recognition model, and what a Ghostyle changes. For this it needs the faces of real persons. The server keeps the pictures private and does not publish them.'),
   ];
   const data = face.data;
   const receipt = data && data.receipt;
   const live = receipt && receipt.canDelete && !['deleted', 'rejected', 'expired'].includes(receipt.status);
   if (!data) out.push(h('p', { class: 'muted small' }, face.message || 'Loading…'));
   else if (!data.available) out.push(h('p', { class: 'muted small' }, `Not possible for this job: ${data.reason || 'it has no pose atlas'}.`));
   else {
      if (receipt) out.push(...faceReceiptView(job, receipt));
      if (!live && !data.frames) {
         out.push(h('div', { class: 'row' },
            h('button', { type: 'button', disabled: face.busy, onclick: () => showFacePictures(job) }, receipt ? 'Show me the pictures again' : 'Show me the pictures first'),
            h('span', { class: 'muted small' }, `Up to ${data.maxFrames} pictures are cut from your video on this device. Nothing is sent now.`)));
      }
      if (!live && data.frames) {
         const count = face.picked.size;
         const linkId = linkableResult(job.id);
         out.push(h('p', { class: 'small' }, `These ${data.frames.length} picture(s) are cut from your video: the face and a border. Remove the tick from a picture to keep it on this device. The frontal picture is necessary.`),
            h('div', { class: 'face-grid' }, ...data.frames.map((frame) => h('label', { class: `face-pick${face.picked.has(frame.file) ? '' : ' off'}` },
               h('img', { src: frame.url, alt: `${frame.anchor ? 'Frontal picture' : 'Picture'} of the face in your video, head turned ${frame.yaw}° to the side and ${frame.pitch}° up or down`, width: frame.side, height: frame.side, loading: 'lazy' }),
               h('span', {}, h('input', { type: 'checkbox', checked: face.picked.has(frame.file), disabled: frame.anchor || face.busy, onchange: (event) => {
                  if (event.target.checked) face.picked.add(frame.file); else face.picked.delete(frame.file);
                  renderFacePanel(job);
               } }), frame.anchor ? ' frontal' : ` yaw ${Math.round(frame.yaw)}°, pitch ${Math.round(frame.pitch)}°`)))));
         if (face.consent && face.consent.supported) {
            out.push(h('p', { class: 'small' }, h('b', {}, 'What you agree to:'), ' ', h('a', { href: face.consent.researchUrl, target: '_blank', rel: 'noopener' }, 'read about the research')),
               h('ul', { class: 'small face-consent' }, ...face.consent.text.map((line) => h('li', {}, line))),
               linkId ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: face.link, disabled: face.busy, onchange: (event) => { face.link = event.target.checked; } }), ` Also connect the pictures with the results that I published (${linkId}). The connection is private, but for the research those results are then not anonymous.`) : null,
               h('label', { class: 'check consent' }, h('input', { type: 'checkbox', checked: face.agree, disabled: face.busy, onchange: (event) => { face.agree = event.target.checked; if (face.message) { face.message = ''; renderFacePanel(job); } } }), ' I agree. This is my face, and I am 18 or older.'),
               h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', disabled: face.busy || !count, onclick: () => sendFacePictures(job) }, `Send ${count} picture${count === 1 ? '' : 's'}`)));
         } else if (face.consent) {
            out.push(h('p', { class: 'small' }, 'The consent text of the research server is newer than this Ghostyle Fuzzer. Update the Ghostyle Fuzzer to send pictures.'));
         } else {
            out.push(h('p', { class: 'small' }, `The research server did not give the consent text${face.consentError ? ` (${face.consentError})` : ''}. Nothing can be sent now.`),
               h('div', { class: 'row' }, h('button', { type: 'button', disabled: face.busy, onclick: () => showFacePictures(job) }, 'Try again')));
         }
      }
      out.push(h('p', { class: 'muted small feedback-status', 'aria-live': 'polite' }, face.message || ''));
   }
   box.replaceChildren(...out);
}

/** Start the face-set panel of a job, or keep its state when the detail is drawn again. */
function mountFacePanel(job) {
   if (!state.info.faceSets) return;
   if (state.face && state.face.jobId === job.id) { renderFacePanel(job); return; }
   const face = { jobId: job.id, data: null, consent: null, consentError: '', picked: new Set(), agree: false, link: false, busy: false, message: '' };
   state.face = face;
   renderFacePanel(job);
   api('GET', `/api/jobs/${job.id}/face-set`).then((data) => {
      if (state.face !== face) return;
      face.data = data;
      // Pictures that were cut in an earlier visit are shown only after a new request.
      if (data.frames) data.frames = null;
      renderFacePanel(job);
   }).catch((error) => { if (state.face === face) { face.message = `Could not load: ${error.message}.`; renderFacePanel(job); } });
}

/** The same table as at the start, with the results: a recipe against a model. */
function resultMatrix(s) {
   const columns = [{ label: 'face-api', recipes: s.recipes }, ...(s.models || []).map((m) => ({ label: modelLabel(m.engine), recipes: m.recipes }))].filter((column) => column.recipes.length);
   if (!columns.length) return [];
   const ids = [...new Set(columns.flatMap((column) => column.recipes.map((r) => r.recipeId)))];
   return [
      h('h3', {}, 'Results'),
      h('p', { class: 'muted small' }, 'Escape: the poses where the model finds no face, or does not recognise it. First the mean of all the patterns, then the best pattern. Each column is a separate measurement, with the threshold of that model.'),
      h('div', { class: 'tablewrap' }, h('table', { class: 'results' },
         h('thead', {}, h('tr', {}, h('th', {}, 'recipe'), ...columns.map((column) => h('th', {}, column.label)))),
         h('tbody', {}, ...ids.map((id) => h('tr', {}, h('td', {}, id), ...columns.map((column) => {
            const r = column.recipes.find((x) => x.recipeId === id);
            return h('td', {}, r ? `${pct(r.escape)}, best ${r.best ? pct(r.best.scores.escapeRate) : '—'}` : '—');
         })))))),
   ];
}

function ghostyleCard(job, m) {
   const url = (file, download) => fileUrl(job, `${job.atlasDirName}/${file}`, download);
   return h('div', { class: 'card' },
      h('a', { href: url(m.files.sheet), target: '_blank', rel: 'noopener', title: 'every pose with this overlay' }, h('img', { src: url(m.files.image), alt: `anchor frame with Ghostyle seed ${m.seed}`, loading: 'lazy' })),
      h('div', { class: 'body' },
         h('b', {}, `escape ${pct(m.scores.escapeRate)}`), h('span', {}, splitBar(m.scores), `${pct(m.scores.lostRate)} lost + ${pct(m.scores.descriptorEscape)} identity`),
         h('span', { class: 'muted' }, `${m.recipeId} · seed ${m.seed}`), h('span', { class: 'muted' }, `face covered ${pct(m.coverage)} · worst ${m.scores.allLost ? 'all lost' : m.scores.worstCase}`),
         h('div', { class: 'links' },
            h('a', { href: url(m.files.ghostyle, true) }, 'Ghostyle .json'),
            h('a', { href: url(m.files.sheet), target: '_blank', rel: 'noopener' }, 'all poses'),
            h('a', { href: url(m.files.csv, true) }, 'CSV'))));
}

/** Refresh the HTML from the completed job without resuming the queue or changing the summary. */
function reportControls(job) {
   if (!job.hasReport) return null;
   const text = state.info.reportActions;
   const label = text?.open || 'Open the full report';
   const link = h('a', { class: 'button', href: fileUrl(job, `${job.atlasDirName}/report.html`), target: '_blank', rel: 'noopener' },
      label, job.reportVersion ? ` (v${job.reportVersion})` : '');
   const note = h('span', { id: 'reportResult', role: 'status', class: 'muted small' });
   if (!text || job.status !== 'done' || !job.reportUpdateVersion) return [link, note];
   const button = h('button', { type: 'button', id: 'rebuildReport', title: text.help, onclick: async () => {
      button.disabled = true;
      note.className = 'muted small';
      note.textContent = text.pending;
      try {
         await api('POST', `/api/jobs/${encodeURIComponent(job.id)}/report`);
         if (state.detailId !== job.id) return;
         await refreshDetail(true);
         if (state.detailId === job.id && $('reportResult')) $('reportResult').textContent = text.ready;
      } catch (error) {
         note.className = 'error';
         note.textContent = text.failed + ' ' + error.message;
      } finally {
         button.disabled = false;
      }
   } }, `${text.rebuild} (v${job.reportUpdateVersion})`);
   return [link, button, note];
}

function renderDetail(job) {
   $('detailTitle').replaceChildren(h('code', {}, job.label), document.createTextNode(` · ${job.status}`));
   const s = job.summary;
   const body = [];
   body.push(h('p', { class: 'muted small' }, `${job.video.original} (${job.video.probe ? `${job.video.probe.width}×${job.video.probe.height}, ${job.video.probe.duration ? job.video.probe.duration.toFixed(1) : '?'} s` : ''}) · preset ${job.preset} · created ${when(job.createdAt)}${job.startedAt ? ` · started ${when(job.startedAt)}` : ''}${job.finishedAt ? ` · ended ${when(job.finishedAt)}` : ''}${job.secondsPerEval ? ` · ${job.secondsPerEval} s per imprint evaluation` : ''}`));
   if (job.status === 'running' || job.status === 'queued') body.push(h('p', {}, statusLine(job)));
   if (job.error) body.push(h('div', { class: 'errors' }, h('pre', {}, job.error)));
   body.push(h('div', { class: 'row' },
      reportControls(job),
      h('select', { 'aria-label': 'Download results', onchange: (event) => {
         const what = event.target.value;
         event.target.value = '';
         if (what) { const link = h('a', { href: `/api/jobs/${encodeURIComponent(job.id)}/download?what=${what}` }); document.body.append(link); link.click(); link.remove(); }
      } },
         h('option', { value: '', selected: true }, '⬇ Download'),
         job.hasReport ? h('option', { value: 'ghostyles' }, s?.recipes.length || s?.models?.some((m) => m.recipes.length) ? 'Report and top 10 generated Ghostyles per model' : 'Report and results') : null,
         h('option', { value: 'logs' }, 'Logs')),
      h('button', { type: 'button', onclick: () => rerun(job) }, 'Run again on this video…')));
   body.push(h('h3', {}, 'Steps'), h('ul', { class: 'steps' }, ...job.steps.map((st) => h('li', { class: st.status }, st.title, st.note ? h('span', { class: 'muted' }, ` (${st.note})`) : null))));
   if (s) {
      const a = s.atlas;
      body.push(h('h3', {}, 'The video, as face-api sees it'), h('p', { class: 'small' },
         `${a.imprints} imprints (clean poses), yaw ${a.yaw.map((v) => v.toFixed(0)).join('..')}°, pitch ${a.pitch.map((v) => v.toFixed(0)).join('..')}°; face scale ${a.pxPerCm.toFixed(1)} px/cm; sharpness ${Math.round(a.sharpnessMedian)}; clean detection score ${a.cleanScoreMean.toFixed(2)}; noise between neighbouring poses ${a.noiseFloor.median} (p90 ${a.noiseFloor.p90}, the identity threshold is ${s.threshold}); ${a.unrecognisedBins} pose(s) seen but never recognised clean.`),
         h('p', { class: 'muted small' }, 'Sharper, larger faces let the overlays move the identity; blurry or small faces mostly make the detector lose the face. Escape rates of videos with different numbers of imprints are not on the same scale: compare videos with "Compare selected".'));
      body.push(...resultMatrix(s));
      const measured = (s.models || []).filter((model) => model.ghostyles?.length);
      if (measured.length) {
         const rows = new Map();
         for (const model of measured) {
            for (const item of model.ghostyles) {
               if (!rows.has(item.id)) rows.set(item.id, new Map());
               rows.get(item.id).set(model.engine, pct(item.scores.escapeRate));
            }
         }
         body.push(h('h3', {}, `Existing Ghostyles (${rows.size})`),
            h('div', { class: 'tablewrap' }, h('table', {},
               h('thead', {}, h('tr', {}, h('th', {}, 'Ghostyle'), ...measured.map((model) => h('th', {}, modelLabel(model.engine) + ' escape')))),
               h('tbody', {}, ...Array.from(rows, ([id, scores]) => h('tr', {}, h('td', {}, id),
                  ...measured.map((model) => h('td', {}, scores.get(model.engine) ?? '–'))))))));
      }
      if (s.recipes.length) body.push(h('h3', {}, 'face-api: face lost and identity moved'), h('div', { class: 'legend' }, h('span', { style: '--c:var(--gm-no-face-fine)' }, 'no face found'), h('span', { style: '--c:var(--gm-tool-green)' }, 'face found, identity moved > 0.60')),
         h('div', { class: 'tablewrap' }, h('table', {},
            h('thead', {}, h('tr', {}, ...['recipe', 'trials', 'escape (mean)', '', '= lost', '+ identity', 'identity | detected', 'face covered', 'best'].map((t) => h('th', {}, t)))),
            h('tbody', {}, ...s.recipes.map((r) => h('tr', {},
               h('td', {}, r.recipeId), h('td', {}, `${r.complete}/${r.trials}`), h('td', {}, pct(r.escape, 1)), h('td', {}, splitBar({ lostRate: r.lostRate, descriptorEscape: r.descriptorEscape })),
               h('td', {}, pct(r.lostRate, 1)), h('td', {}, pct(r.descriptorEscape, 1)), h('td', {}, pct(r.descriptorEscapeDetected, 1)), h('td', {}, pct(r.coverage, 1)),
               h('td', {}, r.best ? `seed ${r.best.seed}: ${pct(r.best.scores.escapeRate)}` : '—')))))));
      for (const { title, list } of [{ title: 'Ghostyles against face-api', list: s.materialised }, ...(s.models || []).map((m) => ({ title: `Ghostyles against ${modelLabel(m.engine)}`, list: m.materialised }))]) {
         if (list.length) body.push(h('h3', {}, `${title} (${list.length}, best first)`), h('div', { class: 'cards' }, ...list.slice(0, 24).map((m) => ghostyleCard(job, m))));
      }
      if (job.status === 'done') body.push(s.recipes.length ? feedbackPanel(job) : h('p', { class: 'muted small' }, 'Public Research takes random trial results of face-api only. This job has none.'));
      if (state.info.faceSets) body.push(h('section', { class: 'feedback-box face-box', id: 'facePanel' }));
   }
   body.push(h('details', { class: 'commands' }, h('summary', {}, 'Commands run by this job'), h('pre', {}, job.commands.join('\n'))));
   $('detailBody').replaceChildren(...body);
   if (s) mountFacePanel(job);
}

async function refreshDetail(force) {
   const id = state.detailId;
   if (!id) return;
   try {
      const job = await api('GET', `/api/jobs/${id}`);
      if (state.detailId !== id) return;
      const sig = JSON.stringify([job.status, job.stepIndex, job.current, job.summary && job.summary.generatedAt,
         job.hasReport, job.reportVersion, job.reportUpdateVersion, job.etaSeconds > 0 ? Math.round(job.etaSeconds / 30) : 0]);
      if (force || sig !== state.detailSig) { state.detailSig = sig; renderDetail(job); }
      const lg = await api('GET', `/api/jobs/${id}/log?${state.logFrom ? `from=${state.logFrom}` : 'tail=60000'}`);
      if (state.detailId !== id) return;
      if (lg.text) {
         const pre = $('log');
         if (!state.logFrom && lg.from > 0) pre.textContent = '… (start of the log cut; the full log is in the logs download)\n';
         pre.append(lg.text);
         if ($('follow').checked) pre.scrollTop = pre.scrollHeight;
      }
      state.logFrom = lg.to;
   } catch (e) {
      if (e.message === 'no such job') closeDetail();
   }
}

function rerun(job) {
   state.fromJob = job; state.upload = null;
   state.plan = planFor(job.table || job.plan, null);
   state.openRow = null;
   state.preset = Object.keys(state.info.presets).includes(job.plan.preset) ? job.plan.preset : 'custom';
   $('label').value = `${job.label} (again)`;
   const p = job.video.probe || {};
   $('dropDone').replaceChildren(h('b', {}, job.video.original), ' from job ', job.label, ` · ${p.width}×${p.height}`, p.duration ? ` · ${p.duration.toFixed(1)} s` : '',
      ' ', h('button', { type: 'button', class: 'ghost', onclick: (e) => { e.stopPropagation(); state.fromJob = null; $('fromJobNote').hidden = true; renderUploaded(); } }, 'Use another video'));
   showDrop('done');
   $('fromJobNote').hidden = false;
   $('fromJobNote').textContent = 'Same video as that job. If the atlas settings stay the same, its atlas is reused (no rebuild), so the results of both jobs are measured against the same clean poses.';
   renderPresets(); renderPlan(); schedulePreview();
   $('new').scrollIntoView({ behavior: 'smooth' });
}

// ---- boot ----------------------------------------------------------------------

async function boot() {
   state.info = await api('GET', '/api/info');
   renderInfo();
   state.preset = state.info.settings && state.info.settings.plan ? 'mine' : 'quick';
   state.plan = state.preset === 'mine' ? planFor(state.info.settings.plan, null) : planFor(state.info.presets.quick.plan, chosenModels());
   setupUpload(); setupSettings();
   renderPresets(); renderPlan(); preview();
   if (models().some((m) => m.state === 'downloading')) setModels(models());
   $('start').addEventListener('click', start);
   $('compareBtn').addEventListener('click', compare);
   $('compareClose').addEventListener('click', () => { $('compareOut').hidden = true; });
   $('detailClose').addEventListener('click', closeDetail);
   await refreshJobs();
   const running = state.jobs.find((j) => j.status === 'running');
   if (running) openDetail(running.id);
   setInterval(refreshJobs, 3000);
   setInterval(() => refreshDetail(false), 3000);
   setInterval(async () => { try { state.info.warnings = (await api('GET', '/api/info')).warnings; renderInfo(); } catch { /* ignore */ } }, 60000);
}

boot().catch((e) => { document.body.prepend(h('div', { class: 'errors wrap' }, `The page could not reach the service: ${e.message}`)); });
})();
