/**
 * @module ghostyle-fuzz/report-view
 * @description Browser views embedded by report.cjs. All charts use the saved rows of one model.
 */
const DATA = JSON.parse(document.getElementById('data').textContent);
const A = DATA.atlas;
const $ = id => document.getElementById(id);
const samples = A.imprints;
const sampleById = new Map(samples.map(i => [i.id, i]));
const byId = id => sampleById.get(id);
const keyOf = t => JSON.stringify(t.ghostyle ? [t.ghostyle] : [t.recipeId, t.seed]);
const catalogue = 'existing-ghostyles';
const group = t => t.ghostyle ? catalogue : t.recipeId;
const matchesGroup = (t, recipe) => recipe === '*' ? !t.ghostyle : group(t) === recipe;
const escaped = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
let TH = DATA.threshold;
let printMode = false;
const NS = 'http://www.w3.org/2000/svg';
// Two colours, solid and dashed: red, yellow and green have a meaning.
const COMPARE_LINES = [
    { colour: 'var(--mark)', dash: 'none' }, { colour: 'var(--mark-3)', dash: 'none' },
    { colour: 'var(--mark)', dash: '6 4' }, { colour: 'var(--mark-3)', dash: '6 4' },
];
const lineSwatch = (line) => (line.dash === 'none' ? line.colour : 'repeating-linear-gradient(90deg, ' + line.colour + ' 0 5px, transparent 5px 8px)');
DATA.models ??= [];
const state = { recipe: null, showPruned: false, sort: 'escapeRate', selected: null, selectedKey: null, compare: new Set() };
const fmt = (v, d = 3) => (v === null || v === undefined || Number.isNaN(v) ? '—' : Number(v).toFixed(d));
const pct = (v) => (v === null || v === undefined ? '—' : (100 * v).toFixed(1) + '%');
const worstValue = (s) => (s.allLost ? Infinity : (s.worstCase === null ? -Infinity : s.worstCase));
const worstLabel = (s) => (s.allLost ? 'all lost' : fmt(s.worstCase));
const marginLabel = (s) => (s.medianMargin === null ? (s.lost * 2 > s.imprints ? 'lost' : '—') : fmt(s.medianMargin));
const el = (name, attrs = {}, parent) => {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs))
        node.setAttribute(k, v);
    if (parent)
        parent.appendChild(node);
    return node;
};
const svgText = (parent, x, y, text, anchor = 'start') => { const t = el('text', { x, y, 'text-anchor': anchor }, parent); t.textContent = text; return t; };

/** Join the two logs by recipe and seed, or by catalogue id. Never mix model distances. */
const models = DATA.models.map(model => ({ ...model, patterns: [...model.patterns] }));
let primary = models.find(m => m.engine === 'face-api');
if (DATA.trials.length) {
    if (!primary) {
        primary = { engine: 'face-api', name: 'face-api', threshold: DATA.threshold, thresholdFrom: 'the match line of the tools', clean: { imprints: samples.length, found: samples.length }, patterns: [] };
        models.unshift(primary);
    }
    const trials = new Map([...primary.patterns, ...DATA.trials].map(t => [keyOf(t), t]));
    primary.patterns = [...trials.values()];
}
for (const model of models) {
    for (const t of model.patterns) {
        for (const r of t.rows) {
            const sample = byId(r.id);
            if (sample) {
                r.t = sample.t;
                r.yaw = sample.yaw;
                r.pitch = sample.pitch;
            }
        }
    }
}
const measuredModels = models.filter(m => m.patterns.length);
let active = measuredModels.find(m => m.engine === 'face-api') || measuredModels[0] || { engine: 'face-api', name: 'face-api', threshold: TH, patterns: [] };
const isLost = row => row.detection === 'lost';

function visibleTrials() {
    return active.patterns.filter(t => matchesGroup(t, state.recipe) && (state.showPruned || !t.pruned));
}

function pareto(items) {
    const front = new Set();
    const ordered = items.slice().sort(sorters.escapeRate);
    let best = -Infinity, previousRate = null;
    for (const item of ordered) {
        const worst = worstValue(item.scores);
        const rate = item.scores.escapeRate;
        if (worst > best || (worst === best && rate === previousRate)) {
            front.add(item);
            best = worst;
            previousRate = rate;
        }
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

/** Details common to the video. The model-specific results appear below. */
function renderFacts() {
    $('reportState').textContent = A.source.file.split('/').pop() + ' · ' + samples.length + ' samples';
    const s = A.source;
    const info = [s.width + '×' + s.height, fmt(s.fps, 2) + ' fps', A.config.bin + '° groups', 'Frontal sample ' + num(byId(A.anchorId)), A.unrecognisedBins.length + ' groups without a reference picture'];
    $('facts').textContent = info.join(' · ');
}

// ---- Final comparison ------------------------------------------------------------

function renderScatter() {
    const box = document.getElementById('scatter');
    box.innerHTML = '';
    const trials = visibleTrials();
    if (!trials.length) {
        box.innerHTML = '<p class="empty">No trials for this recipe.</p>';
        return;
    }
    const W = 560, H = 360, L = 48, R = 14, T = 14, B = 40;
    const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H }, box);
    const finite = trials.map((t) => t.scores.worstCase).filter((v) => v !== null);
    const yMax = Math.max(TH + 0.15, ...finite) + 0.05;
    const yTop = yMax + 0.08; // band for "all lost"
    const x = (v) => L + v * (W - L - R);
    const y = (s) => { const v = s.allLost ? yTop - 0.03 : (s.worstCase ?? 0); return T + (1 - v / yTop) * (H - T - B); };
    for (let i = 0; i <= 10; i += 2) {
        el('line', { x1: x(i / 10), x2: x(i / 10), y1: T, y2: H - B, stroke: 'var(--gm-tool-hairline)' }, svg);
        svgText(svg, x(i / 10), H - B + 16, (i * 10) + '%', 'middle');
    }
    for (let v = 0; v <= yMax; v += 0.2) {
        const yy = T + (1 - v / yTop) * (H - T - B);
        el('line', { x1: L, x2: W - R, y1: yy, y2: yy, stroke: 'var(--gm-tool-hairline)' }, svg);
        svgText(svg, L - 6, yy + 4, v.toFixed(1), 'end');
    }
    const thy = T + (1 - TH / yTop) * (H - T - B);
    el('line', { x1: L, x2: W - R, y1: thy, y2: thy, stroke: 'var(--limit)', 'stroke-dasharray': '5 4' }, svg);
    svgText(svg, W - R, thy - 4, 'threshold ' + TH, 'end');
    svgText(svg, L + 4, T + 10, 'all lost ↑');
    svgText(svg, (L + W) / 2, H - 6, 'Share of samples that escaped', 'middle');
    const yl = svgText(svg, 12, (T + H - B) / 2, 'Smallest distance', 'middle');
    yl.setAttribute('transform', 'rotate(-90 12 ' + (T + H - B) / 2 + ')');
    const front = pareto(trials);
    const frontSorted = [...front].sort((a, b) => a.scores.escapeRate - b.scores.escapeRate);
    if (frontSorted.length > 1)
        el('polyline', { points: frontSorted.map((t) => x(t.scores.escapeRate) + ',' + y(t.scores)).join(' '), fill: 'none', stroke: 'var(--mark)', 'stroke-opacity': 0.5 }, svg);
    for (const t of trials) {
        const isFront = front.has(t);
        const c = el('circle', { cx: x(t.scores.escapeRate), cy: y(t.scores), r: isFront ? 5.5 : 3.2, fill: isFront ? 'var(--mark)' : (t.pruned ? 'var(--gm-tool-faint)' : 'var(--mark-2)'), 'fill-opacity': isFront ? 1 : 0.55, stroke: state.selected === t ? 'var(--mark-3)' : 'none', 'stroke-width': 2, style: 'cursor:pointer' }, svg);
        const title = el('title', {}, c);
        title.textContent = patternName(t) + ' · escape ' + pct(t.scores.escapeRate) + ' · worst ' + worstLabel(t.scores);
        c.addEventListener('click', () => { const closest = t.rows.filter(r => Number.isFinite(r.dAtlas)).sort((a, b) => a.dAtlas - b.dAtlas)[0]; if (closest)
            pick(A.imprints.find(i => i.id === closest.id)); select(t); });
    }
}

// ---- 2. leaderboard --------------------------------------------------------

function renderBoard() {
    const table = document.getElementById('board');
    const trials = visibleTrials().sort(sorters[state.sort]);
    const front = pareto(trials);
    const generated = state.recipe !== catalogue;
    const cols = [
        ['#', null], [generated ? 'recipe' : 'Ghostyle', null],
        ...(generated ? [['seed', 'seed']] : []),
        ['escape rate', 'escapeRate'], ['no face', 'lostRate'], ['no match', 'descriptorEscape'],
        ['worst', 'worstCase'], ['margin', 'medianMargin'],
        ...(generated ? [['coverage', 'coverage'], ['palette', null]] : []),
        ['', null], ['compare', null],
    ];
    table.replaceChildren();
    const head = table.createTHead().insertRow();
    for (const [label, key] of cols) {
        const th = document.createElement('th');
        th.textContent = label;
        if (key) {
            th.dataset.key = key;
            th.classList.toggle('sorted', key === state.sort);
            th.tabIndex = 0;
            th.onclick = () => { state.sort = key; renderBoard(); };
            th.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                th.click();
            } };
        }
        head.append(th);
    }
    annotate();
    const tbody = table.createTBody();
    trials.slice(0, 300).forEach((t, i) => {
        const tr = tbody.insertRow();
        const cell = (value, cls = '') => {
            const td = tr.insertCell();
            td.textContent = value;
            td.className = cls;
            return td;
        };
        if (state.selected === t)
            tr.className = 'sel';
        cell(i + 1);
        cell(nameOf(t), 'l').title = t.ghostyle || t.recipeId;
        if (generated)
            cell(t.seed, 'mono l');
        cell(pct(t.scores.escapeRate));
        cell(pct(t.scores.lostRate)).title = t.scores.lost + ' / ' + t.scores.imprints;
        cell(pct(t.scores.descriptorEscape));
        cell(worstLabel(t.scores));
        cell(marginLabel(t.scores));
        if (generated) {
            cell(pct(t.coverage));
            const palette = cell('', 'l');
            for (const colour of t.palette?.colours || []) {
                const chip = document.createElement('span');
                chip.className = 'chip';
                chip.title = colour.hex;
                chip.style.backgroundColor = colour.hex;
                palette.append(chip, ' ');
            }
        }
        const flags = cell('', 'l');
        if (front.has(t))
            flags.append(Object.assign(document.createElement('span'), { className: 'badge', textContent: 'Pareto' }));
        if (t.pruned)
            flags.append(' · stopped early');
        if (t.files)
            flags.append(' · files');
        const compare = document.createElement('input');
        compare.type = 'checkbox';
        compare.checked = state.compare.has(t);
        compare.setAttribute('aria-label', 'Compare ' + patternName(t));
        cell('').append(compare);
        tr.addEventListener('click', (e) => { if (e.target.tagName !== 'INPUT')
            select(t); });
        compare.addEventListener('change', (e) => {
            if (e.target.checked) {
                if (state.compare.size >= 4) {
                    e.target.checked = false;
                    return;
                }
                state.compare.add(t);
            }
            else
                state.compare.delete(t);
            renderCompare();
        });
    });
}

// ---- 3. detail --------------------------------------------------------------

function renderDetail() {
    const t = state.selected;
    const ids = ['thumb', 'palette', 'cli', 'files', 'profile', 'posemap'];
    if (!t) {
        ids.forEach((id) => { document.getElementById(id).innerHTML = ''; });
        document.getElementById('trialTitle').textContent = '(click a trial)';
        return;
    }
    const anchor = A.imprints.find((i) => i.id === A.anchorId);
    const thumb = document.getElementById('thumb');
    thumb.replaceChildren();
    // A makeup pattern has no strokes: only the saved ones have a picture.
    const preview = t.files?.image || t.strokes?.length;
    $('pattern').classList.toggle('no-preview', !preview);
    $('previewNote').hidden = !preview;
    $('pattern').querySelector('details').hidden = !t.recipe;
    if (t.files?.image) {
        thumb.append(Object.assign(document.createElement('img'), { src: t.files.image, alt: 'Frontal sample with the pattern' }));
    }
    else if (t.strokes?.length && t.recipe && DATA.anchorImage) {
        const svg = el('svg', { viewBox: '0 0 ' + anchor.width + ' ' + anchor.height }, thumb);
        el('image', { href: DATA.anchorImage, x: 0, y: 0, width: anchor.width, height: anchor.height }, svg);
        const paint = el('g', {}, svg);
        const meshBased = t.geometryVersion >= 2;
        const points = (polygon) => polygon.map((p) => p.join(',')).join(' ');
        if (meshBased && DATA.anchorOpenings?.length) {
            const mask = el('mask', { id: 'anchor-openings', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: anchor.width, height: anchor.height }, svg);
            el('rect', { width: anchor.width, height: anchor.height, fill: 'white' }, mask);
            for (const opening of DATA.anchorOpenings)
                el('polygon', { points: points(opening), fill: 'black', 'fill-rule': 'evenodd' }, mask);
            paint.setAttribute('mask', 'url(#anchor-openings)');
        }
        for (const s of t.strokes) {
            const polygons = s.anchorPolygonsPx ?? [s.anchorPolygonPx];
            const d = polygons.filter((polygon) => polygon.length >= 3).map((polygon) => 'M ' + points(polygon) + ' Z').join(' ');
            if (d)
                el('path', { d, fill: s.colour, 'fill-opacity': t.recipe.opacity }, paint);
        }
        const note = document.createElement('p');
        note.className = 'muted';
        note.style.fontSize = '12px';
        note.textContent = meshBased ? 'Mesh-clipped strokes on the anchor frame.' : 'Strokes drawn flat on the anchor frame. Materialise the trial for the real render.';
        thumb.appendChild(note);
    }
    $('palette').textContent = (t.palette?.colours || []).map(c => c.hex + ' · ΔL* ' + fmt(c.deltaL, 1) + ' · ΔE00 ' + fmt(c.deltaE, 1)).join(' / ');
    $('cli').textContent = t.recipe ? 'node scripts-dev/ghostyle-fuzz.cjs trial --atlas ' + DATA.atlasArg + ' --recipe <' + t.recipe.name + '.json> --seed ' + t.seed + ' --trials 1' : '';
    $('files').replaceChildren();
    for (const [key, label] of [['ghostyle', 'Ghostyle .json'], ['csv', 'evasion-profile.csv'], ['sheet', 'Every pose with the overlay']]) {
        if (t.files?.[key])
            $('files').append(Object.assign(document.createElement('a'), { href: t.files[key], textContent: label }), ' ');
    }
    renderProfile(document.getElementById('profile'), [{ trial: t }]);
    renderPoseMap(t);
}

function renderMatrix() {
    const box = document.getElementById('matrix');
    box.innerHTML = '';
    const rowsBy = document.getElementById('matrixRows').value;
    const colsBy = document.getElementById('matrixCols').value;
    const trials = visibleTrials().slice().sort(sorters[rowsBy]);
    const shown = trials.length > 300 ? trials.slice(0, 200).concat(trials.slice(200).filter((_, i, arr) => i % Math.ceil(arr.length / 100) === 0)) : trials;
    document.getElementById('matrixNote').textContent = trials.length > 300 ? 'top 200 + every ' + Math.ceil((trials.length - 200) / 100) + 'th of the rest' : '';
    if (!shown.length)
        return;
    const cols = A.imprints.slice().sort((a, b) => (colsBy === 't' ? a.t - b.t : a.yaw - b.yaw));
    const cw = Math.max(4, Math.floor(900 / cols.length)), rh = shown.length > 120 ? 3 : 8;
    const canvas = document.createElement('canvas');
    canvas.width = cols.length * cw;
    canvas.height = shown.length * rh;
    canvas.style.width = Math.min(canvas.width * 1, 1100) + 'px';
    canvas.style.cursor = 'pointer';
    const ctx = canvas.getContext('2d');
    const stripes = noFacePattern(ctx, 2);
    shown.forEach((t, ri) => {
        const byId = new Map(t.rows.map((r) => [r.id, r]));
        cols.forEach((imp, ci) => { const row = byId.get(imp.id); ctx.fillStyle = !row ? colours.missing : isLost(row) ? stripes : distColour(row); ctx.fillRect(ci * cw, ri * rh, cw - (cw > 5 ? 1 : 0), rh - (rh > 4 ? 1 : 0)); });
    });
    canvas.addEventListener('click', (e) => { const rect = canvas.getBoundingClientRect(); const ri = Math.floor(((e.clientY - rect.top) / rect.height) * shown.length); if (shown[ri]) {
        pick(cols[Math.min(cols.length - 1, Math.floor((e.clientX - rect.left) / rect.width * cols.length))]);
        select(shown[ri]);
    } });
    matrixSummary(box, cols, trials);
    box.appendChild(canvas);
    const axis = document.createElement('div');
    axis.className = 'mono muted';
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
    const n = xs.length;
    if (n < 3)
        return null;
    const mx = avg(xs), my = avg(ys);
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) {
        sxy += (xs[i] - mx) * (ys[i] - my);
        sxx += (xs[i] - mx) ** 2;
        syy += (ys[i] - my) ** 2;
    }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

/** Give patterns without saved paint geometry a breakdown of their measured outcomes. */
function renderOutcomes() {
    const box = $('outcomes');
    box.replaceChildren();
    for (const pattern of visibleTrials().sort(sorters.escapeRate)) {
        const button = document.createElement('button');
        button.textContent = patternName(pattern);
        button.onclick = () => select(pattern);
        const bar = document.createElement('span');
        for (const k of keys) {
            const count = pattern.rows.filter(r => verdict(r) === k).length;
            if (!count)
                continue;
            const segment = document.createElement('span');
            segment.style.flex = count;
            segment.style.background = k === 'absent' ? 'var(--gm-no-face-fine)' : paint(k);
            segment.title = labels[k] + ' · ' + count + ' / ' + pattern.rows.length;
            segment.setAttribute('aria-label', segment.title);
            bar.append(segment);
        }
        button.append(bar);
        box.append(button);
    }
}

function renderFeatures() {
    const box = document.getElementById('features');
    box.innerHTML = '';
    const usable = visibleTrials().filter(t => !t.pruned && Number.isFinite(t.coverage));
    $('properties').hidden = !usable.length;
    $('catalogInfo').hidden = !!usable.length;
    if (!usable.length) {
        renderOutcomes();
        return;
    }
    const full = usable.every(t => t.strokes?.length && t.palette);
    for (const opt of $('featX').options)
        opt.disabled = !full && opt.value !== 'coverage';
    if (!full)
        $('featX').value = 'coverage';
    const fx = document.getElementById('featX').value;
    const fy = document.getElementById('featY').value;
    const trials = usable;
    const yOf = (t) => (fy === 'worstCase' ? (t.scores.allLost ? null : t.scores.worstCase) : t.scores[fy]);
    const pts = trials.map((t) => ({ t, x: FEATURES[fx][1](t), y: yOf(t) })).filter((p) => Number.isFinite(p.y) && Number.isFinite(p.x));
    const r = pearson(pts.map((p) => p.x), pts.map((p) => p.y));
    document.getElementById('pearson').textContent = 'r = ' + (r === null ? '—' : r.toFixed(2)) + ' · n = ' + pts.length;
    explain(pts, r, fx, fy);
    if (!pts.length)
        return;
    const W = 560, H = 320, L = 48, R = 14, T = 12, B = 40;
    const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H }, box);
    const xmin = Math.min(...pts.map((p) => p.x)), xmax = Math.max(...pts.map((p) => p.x));
    const ymin = Math.min(0, ...pts.map((p) => p.y)), ymax = Math.max(...pts.map((p) => p.y));
    const sx = (v) => L + ((v - xmin) / ((xmax - xmin) || 1)) * (W - L - R);
    const sy = (v) => T + (1 - (v - ymin) / ((ymax - ymin) || 1)) * (H - T - B);
    for (let i = 0; i <= 4; i++) {
        const v = ymin + (i / 4) * (ymax - ymin);
        el('line', { x1: L, x2: W - R, y1: sy(v), y2: sy(v), stroke: 'var(--gm-tool-hairline)' }, svg);
        svgText(svg, L - 6, sy(v) + 4, v.toFixed(2), 'end');
    }
    for (let i = 0; i <= 4; i++) {
        const v = xmin + (i / 4) * (xmax - xmin);
        svgText(svg, sx(v), H - B + 16, v.toFixed(2), 'middle');
    }
    svgText(svg, (L + W) / 2, H - 6, FEATURES[fx][0], 'middle');
    for (const p of pts) {
        const c = el('circle', { cx: sx(p.x), cy: sy(p.y), r: 3.2, fill: 'var(--mark)', 'fill-opacity': 0.6, style: 'cursor:pointer' }, svg);
        c.addEventListener('click', () => select(p.t));
    }
}

// ---- 6. compare ------------------------------------------------------------

function renderCompare() {
    const box = document.getElementById('compare');
    const list = [...state.compare];
    if (!list.length) {
        box.innerHTML = '<p class="empty">Tick up to four trials in the leaderboard.</p>';
        return;
    }
    renderProfile(box, list.map((t, i) => ({ trial: t, line: COMPARE_LINES[i] })));
    const legend = document.createElement('div');
    legend.className = 'legend';
    legend.innerHTML = list.map((t, i) => '<span style="--c:' + lineSwatch(COMPARE_LINES[i]) + '">' + escaped(patternName(t)) + ' · ' + pct(t.scores.escapeRate) + ' · ' + worstLabel(t.scores) + '</span>').join('');
    box.appendChild(legend);
}

// ---- 7. models -------------------------------------------------------------

/** One cell for each pose, by yaw. The colours are only the result: the distances of two models have different scales. */
function poseStrip(rows, threshold, engine) {
    const sorted = rows.slice().sort((a, b) => a.yaw - b.yaw);
    const svg = el('svg', { viewBox: '0 0 96 12', class: 'strip', preserveAspectRatio: 'none', role: 'img' });
    const w = 96 / Math.max(1, sorted.length);
    sorted.forEach((row, i) => {
        const lost = row.detection === 'lost';
        const cell = el('rect', { x: i * w, y: 0, width: Math.max(0.6, w - 0.4), height: 12, fill: lost ? 'url(#no-face-fine)' : paint(verdict(row, threshold, engine)) }, svg);
        el('title', {}, cell).textContent = 'yaw ' + row.yaw + '° · ' + (lost ? 'no face found' : 'distance ' + row.dAtlas + (row.dAtlas > threshold ? ', not recognised' : ', recognised'));
    });
    return svg;
}
const MODEL_ROWS = 20;

function renderModels() {
    const box = document.getElementById('models');
    if (!box)
        return;
    box.innerHTML = '';
    const ofRecipe = p => matchesGroup(p, state.recipe) || (p.ghostyle && !DATA.catalog && !printMode);
    const others = models.filter(m => m.engine !== 'face-api');
    const seeds = new Set(others.flatMap(m => m.patterns.filter(ofRecipe).filter(t => !t.ghostyle).map(keyOf)));
    const measured = m => m.patterns.some(ofRecipe);
    for (const model of [...models].sort((a, b) => measured(b) - measured(a))) {
        const patterns = model.patterns.filter(ofRecipe)
            .filter(p => !p.pruned || state.showPruned)
            .filter(p => model.engine !== 'face-api' || p.ghostyle || !seeds.size || seeds.has(keyOf(p)))
            .map((p) => ({ ...p, recognised: p.scores.imprints - Math.round(p.scores.escapeRate * p.scores.imprints), found: p.scores.imprints - p.scores.lost }))
            .sort((a, b) => (a.recognised / a.scores.imprints - b.recognised / b.scores.imprints) || (a.found - b.found) || sorters.worstCase(a, b));
        const isSelected = (p) => keyOf(p) === state.selectedKey;
        if (state.recipe === 'existing-ghostyles' && !patterns.length)
            continue;
        const shown = patterns.filter((p, i) => p.ghostyle || i < MODEL_ROWS || isSelected(p));
        const drawn = patterns.filter((p) => !p.ghostyle);
        const part = document.createElement('div');
        part.dataset.engine = model.engine;
        const line = (text) => Object.assign(document.createElement('p'), { textContent: text });
        const title = document.createElement('h3');
        title.textContent = model.name;
        part.append(title, line('Threshold ' + model.threshold + ': ' + model.thresholdFrom + '. Clean face found in ' + model.clean.found + ' of ' + model.clean.imprints + ' poses.'));
        if (!patterns.length) {
            part.append(line('This recipe was not measured with this model.'));
            box.appendChild(part);
            continue;
        }
        if (drawn.length)
            part.append(line(drawn.length + ' random patterns: on average, ' + pct(1 - avg(drawn.map((p) => p.scores.escapeRate))) + ' of the poses are recognised.' + (shown.length < patterns.length ? ' The table has the ' + MODEL_ROWS + ' best patterns.' : '')));
        const wrap = document.createElement('div');
        wrap.className = 'tablewrap';
        const table = document.createElement('table');
        table.innerHTML = '<thead><tr><th class="l">pattern</th><th>face found</th><th>recognised</th><th class="l">poses</th><th class="l">files</th></tr></thead>';
        const tbody = document.createElement('tbody');
        for (const p of shown) {
            const tr = document.createElement('tr');
            if (isSelected(p))
                tr.className = 'sel';
            const cell = (content, cls) => {
                const td = tr.insertCell();
                td.append(content);
                if (cls) td.className = cls;
            };
            cell(p.ghostyle || 'seed ' + p.seed, 'mono l');
            if (!p.ghostyle && state.recipe === '*') {
                tr.cells[0].dataset.recipe = 'R' + (ids.indexOf(p.recipeId) + 1);
                tr.cells[0].title = p.recipeId;
            }
            cell(p.found + ' of ' + p.scores.imprints);
            cell(p.recognised + ' of ' + p.scores.imprints);
            cell(poseStrip(p.rows, model.threshold, model.engine), 'l');
            const files = document.createElement('span');
            for (const [label, href] of p.files ? [['images', p.files.sheet], ['.json', p.files.ghostyle]].filter(([, href]) => href) : [])
                files.append(Object.assign(document.createElement('a'), { href, textContent: label }), ' ');
            cell(files, 'l');
            tr.addEventListener('click', (event) => {
                if (event.target.tagName === 'A')
                    return;
                active = model;
                if (p.ghostyle) {
                    state.recipe = catalogue;
                    recipeSel.value = catalogue;
                }
                state.selected = model.patterns.find(item => keyOf(item) === keyOf(p));
                renderAll();
                $('trialTitle').scrollIntoView({ block: 'start' });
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
        if (!visual)
            continue;
        let after = visual;
        if (id === 'board')
            after = visual.closest('.tablewrap') || visual;
        if (id === 'thumb')
            after = copy.querySelector('#files') || visual;
        after.insertAdjacentElement('afterend', printGuide(title, body));
    }
}

/** Print all recipes and the catalogue once, then restore the interactive selection. */
function buildPrintReport() {
    printMode = true;
    const target = document.getElementById('printReport');
    const saved = {
        model: active, recipe: state.recipe,
        showPruned: state.showPruned,
        selected: state.selected,
        compare: new Set(state.compare),
    };
    target.innerHTML = '';
    try {
        recipes.forEach((recipe, index) => {
            state.recipe = recipe;
            active = saved.model;
            if (!active.patterns.some(p => group(p) === recipe))
                active = measuredModels.find(m => m.patterns.some(p => group(p) === recipe));
            state.showPruned = false;
            state.selected = null;
            state.compare = new Set(visibleTrials().slice().sort(sorters.escapeRate).slice(0, 4));
            recipeSel.value = recipe;
            renderAll();
            const source = document.getElementById('screenReport');
            const copy = source.cloneNode(true);
            copy.removeAttribute('id');
            if (recipe === catalogue) {
                copy.querySelector('#board').closest('.tablewrap').remove();
                copy.querySelector('#boardHeader').remove();
            }
            copy.querySelectorAll('video,#gallery,#matrixPhotos,#profileRead,.interactive,#summary,#matrixNote2').forEach(n => n.remove());
            copy.querySelectorAll('[id]').forEach(n => n.classList.add('printed-' + n.id));
            copy.className = 'print-recipe';
            if (index > 0)
                copy.querySelectorAll('.tool-bar, .intro').forEach((node) => node.remove());
            const title = document.createElement('h1');
            title.className = 'print-recipe__title';
            title.textContent = (index + 1) + ' / ' + recipes.length + ' · ' + recipe + ' · ' + active.name + ' · ' + active.threshold;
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
            if (index === 0)
                attachPrintGuidance(copy);
            copy.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
            target.appendChild(copy);
        });
    }
    finally {
        active = saved.model;
        state.recipe = saved.recipe;
        state.showPruned = saved.showPruned;
        state.selected = saved.selected;
        state.compare = saved.compare;
        recipeSel.value = saved.recipe;
        printMode = false;
        renderAll();
    }
}

// ---- wiring ----------------------------------------------------------------

function select(t) {
    state.selected = t;
    state.selectedKey = keyOf(t);
    renderScatter();
    renderBoard();
    renderDetail();
    renderModels();
    updateSample();
    $('trialTitle').scrollIntoView({ block: 'start' });
}

function renderAll() {
    const trials = visibleTrials();
    TH = active.threshold;
    $('engine').value = active.engine;
    const pool = active.patterns.filter(t => matchesGroup(t, state.recipe));
    $('noTrials').hidden = !!pool.length;
    $('otherModel').replaceChildren();
    if (!pool.length) {
        for (const model of measuredModels.filter(m => m.patterns.some(t => matchesGroup(t, state.recipe)))) {
            const button = document.createElement('button');
            button.textContent = model.name;
            button.onclick = () => { active = model; renderAll(); };
            $('otherModel').append(button);
        }
    }
    $('showPruned').parentNode.hidden = !pool.some(t => t.pruned);
    $('recipeIntro').hidden = state.recipe === catalogue;
    $('catalogIntro').hidden = state.recipe !== catalogue;
    document.querySelectorAll('#screenReport .trials-part').forEach(part => part.hidden = !trials.length);
    $('counts').textContent = Math.min(trials.length, 300) + ' / ' + pool.length + ' · ' + active.name + ' · Match line ' + (active.engine === 'face-api' ? fmt(TH, 2) : String(TH));
    renderKeys();
    if (!state.selected || !trials.includes(state.selected))
        state.selected = trials.slice().sort(sorters.escapeRate)[0] || null;
    state.selectedKey = state.selected ? keyOf(state.selected) : null;
    for (const t of [...state.compare])
        if (!trials.includes(t))
            state.compare.delete(t);
    $('summary').replaceChildren();
    summaryByRecipe();
    renderScatter();
    renderBoard();
    renderDetail();
    renderMatrix();
    renderFeatures();
    renderCompare();
    renderModels();
    updateSample();
}
const ids = [...new Set(models.flatMap(m => m.patterns.filter(t => !t.ghostyle).map(t => t.recipeId)))];
const recipes = [...ids];
if (models.some(m => m.patterns.some(p => p.ghostyle)))
    recipes.push(catalogue);
const nameOf = t => t.ghostyle || 'R' + (ids.indexOf(t.recipeId) + 1) + ' · ' + (t.recipe?.name || t.recipeId);
const patternName = t => nameOf(t) + (t.ghostyle ? '' : ' · seed #' + t.seed);
const recipeSel = $('recipe');
if (ids.length)
    recipeSel.add(new Option(messages.all.replace('{n}', ids.length), '*'));
ids.forEach((id, j) => recipeSel.add(new Option('R' + (j + 1) + ' · ' + id, id)));
if (recipes.includes(catalogue))
    recipeSel.add(new Option(messages.existing, catalogue));
state.recipe = active.patterns.some(t => !t.ghostyle) ? '*' : catalogue;
recipeSel.value = state.recipe;
for (const model of measuredModels)
    $('engine').add(new Option(model.name, model.engine));
$('engine').onchange = () => {
    const id = state.selectedKey;
    active = measuredModels.find(m => m.engine === $('engine').value);
    state.selected = active.patterns.find(p => keyOf(p) === id);
    renderAll();
};
const replay = $('replay'), film = $('film'), scan = A.presence.samples?.length ? A.presence.samples : samples.map(i => ({ ...i, present: true }));
const num = i => '#' + (samples.indexOf(i) + 1), time = t => t.toFixed(2) + ' s';
const poses = i => 'Head turn ' + fmt(i.yaw, 1) + '° · Chin ' + fmt(i.pitch, 1) + '° · Tilt ' + fmt(i.roll, 1) + '°';

function verdict(r, threshold = TH, engine = active.engine) {
    if (!r)
        return 'missing';
    if (isLost(r))
        return 'absent';
    if (!Number.isFinite(r.dAtlas))
        return 'missing';
    if (r.dAtlas <= threshold)
        return 'matched';
    return engine === 'face-api' && r.dAtlas <= 0.65 ? 'near' : 'far';
}
const labels = { matched: messages.match, near: messages.near, far: messages.far, absent: messages.absent, missing: messages.missing };
const fills = { matched: '--gm-tool-red', near: '--gm-tool-yellow', far: '--gm-tool-green', missing: '--gm-tool-faint' };
const paint = k => 'var(' + fills[k] + ')';
const colours = Object.fromEntries(Object.keys(fills).map(k => [k, getComputedStyle(document.documentElement).getPropertyValue(fills[k]).trim()]));

function distColour(r) { return colours[verdict(r)]; }
const dot = k => '<span class="gm-result" data-status="' + k + '"></span>';
const check = (k, mode) => '<span class="gm-check" aria-hidden="true" data-detection="' + mode + '" data-status="' + k + '"><span class="gm-check__pass"></span><span class="gm-check__pass"></span><span class="gm-check__link"></span><span class="gm-check__result"></span></span>';
let keys;

function renderKeys() {
    const standard = active.engine === 'face-api';
    keys = standard ? ['matched', 'near', 'far', 'absent'] : ['matched', 'far', 'absent'];
    const limit = standard ? fmt(TH, 2) : String(TH);
    $('checks').hidden = !standard;
    $('modelName').textContent = active.name;
    $('keys').innerHTML = keys.map(k => {
        const detail = { matched: limit + ' or less', near: 'Above ' + limit + ' to 0.65', far: 'Above ' + (standard ? '0.65' : limit), absent: 'No distance' }[k];
        return '<div class="key">' + (standard ? check(k, k === 'absent' ? 'none' : 'standard') : dot(k)) + '<div>' + labels[k] + '<small>' + detail + '</small></div></div>';
    }).join('');
    document.querySelectorAll('#screenReport .chips').forEach(n => n.innerHTML = [...keys, 'missing'].map(k => '<span>' + dot(k) + labels[k] + '</span>').join(''));
}
const def = { yaw: messages.yaw_help, pitch: messages.pitch_help, roll: messages.roll_help, distance: 'The model assigns a number to the difference between two faces. A smaller number means they look more alike to this model. It is not a probability.', escape: 'The share of tested pictures where the model found no face or found a face and did not match it to any original sample.', recipe: 'Rules for drawing a pattern, such as the number of shapes, their sizes and how to choose colours. The seed picks one version within the rules.', pareto: 'No other pattern in this view does better on one of the two scores while doing at least as well on the other.', atlas: 'The smallest distance from this painted face to any of your original samples. This is the distance used for the result.', pair: 'The distance to the original picture taken at exactly the same moment. Another picture may be a closer match.', r: 'Pearson’s r measures a straight-line relationship. It ranges from −1 to +1. A value near zero can still hide a curved relationship.' };
const hint = document.createElement('div');
hint.id = 'hint';
hint.hidden = true;
hint.role = 'tooltip';
document.body.appendChild(hint);

function tip(target) { if (!target?.dataset.def)
    return; const rect = target.getBoundingClientRect(); hint.hidden = false; hint.textContent = def[target.dataset.def]; hint.style.left = Math.max(8, Math.min(innerWidth - hint.offsetWidth - 10, rect.left)) + 'px'; hint.style.top = (rect.bottom + hint.offsetHeight + 12 > innerHeight ? rect.top - hint.offsetHeight - 8 : rect.bottom + 6) + 'px'; }
for (const ev of ['focusin', 'pointerover', 'click'])
    document.addEventListener(ev, e => { if (e.target.dataset.def)
        tip(e.target);
    else if (ev === 'click')
        hint.hidden = true; });
for (const ev of ['focusout', 'pointerout'])
    document.addEventListener(ev, e => { if (e.target.dataset.def && e.pointerType !== 'touch')
        hint.hidden = true; });
window.addEventListener('keydown', e => { if (e.key === 'Escape')
    hint.hidden = true; });
window.addEventListener('scroll', () => hint.hidden = true);
let current = samples[0], timer;
document.addEventListener('error', event => {
    if (event.target instanceof HTMLImageElement)
        event.target.hidden = true;
}, true);
const imageOf = i => i.photo || (i.id === A.anchorId ? DATA.anchorImage : null);
const photo = i => imageOf(i) ? '<img alt="Sample ' + num(i) + '" src="' + escaped(imageOf(i)) + '">' : '';

function plainControls() {
    const labels = { escapeRate: 'Share that escaped', lostRate: 'Share with no face found', descriptorEscape: 'Share found but unmatched', worstCase: 'Smallest distance', medianMargin: 'Median margin', coverage: 'Area of the face covered', meanDeltaL: 'Average lightness difference from skin', usedDeltaL: 'Lightness difference of colours used', meanDeltaE: 'Average colour difference from skin' };
    for (const id of ['featX', 'featY', 'matrixRows'])
        for (const opt of $(id).options)
            if (labels[opt.value])
                opt.textContent = labels[opt.value];
}
const glossary = { seed: 'The number that picks the pattern within this recipe.', worst: 'The smallest distance in this trial. Larger values mean even the closest match was further away.', margin: 'The median distance relative to the match line. Positive values are above it.', coverage: 'The share of the face oval covered by paint.' };
Object.assign(def, glossary);

function annotate() {
    for (const th of document.querySelectorAll('#board th')) {
        const k = th.textContent.trim();
        if (glossary[k]) {
            th.classList.add('term');
            th.dataset.def = k;
            th.tabIndex = 0;
        }
    }
}
const D = A.source.duration || samples.at(-1)?.t || 1, x = t => 44 + 704 * t / D;
const nearest = t => samples.reduce((a, b) => Math.abs(a.t - t) <= Math.abs(b.t - t) ? a : b);

/** Keep time, the presence track and the playhead aligned on every chart. */
function track(svg, h) {
    el('rect', { x: 44, y: 6, width: 704, height: 9, fill: 'var(--gm-green-soft)' }, svg);
    for (const gap of A.presence.gaps)
        el('rect', { x: x(gap.from), y: 6, width: x(gap.to) - x(gap.from), height: 9, fill: 'url(#no-face-fine)' }, svg);
    for (let j = 0; j <= 5; j++) {
        const v = D * j / 5;
        el('line', { x1: x(v), x2: x(v), y1: 18, y2: h - 26, stroke: 'var(--gm-tool-hairline)' }, svg);
        svgText(svg, x(v), h - 6, fmt(v, 1) + 's', j === 5 ? 'end' : 'middle');
    }
    for (const i of samples)
        el('line', { x1: x(i.t), x2: x(i.t), y1: 20, y2: h - 24, stroke: 'var(--gm-tool-hairline)', 'stroke-dasharray': '2 4' }, svg);
    el('line', { class: 'cursor', x1: x(current.t), x2: x(current.t), y1: 0, y2: h - 25, stroke: 'var(--gm-bg)', 'stroke-width': 1.8, 'pointer-events': 'none' }, svg);
    svg.onclick = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); pick(nearest((p.x - 44) * D / 704)); };
}

function cursor(t) { document.querySelectorAll('#screenReport .cursor').forEach(n => { n.setAttribute('x1', x(t)); n.setAttribute('x2', x(t)); }); $('clock').textContent = time(t) + ' / ' + time(D); }

function sampleLabels(svg, h) {
    const stride = Math.max(1, Math.ceil(samples.length / 31));
    const step = Math.min(22, 700 / samples.length);
    let prev = 44 - step;
    const pos = samples.map((i, n) => { const a = Math.max(prev + step, Math.min(x(i.t), 746 - (samples.length - 1 - n) * step)); prev = a; return a; });
    for (let j = 0; j < samples.length; j++) {
        let end = j;
        while (end + 1 < samples.length && pos[end + 1] - pos[end] <= step + .01)
            end++;
        const shift = Math.min((pos[end] - x(samples[end].t)) / 2, pos[j] - (j === 0 ? 44 : pos[j - 1] + step));
        for (let q = j; q <= end; q++)
            pos[q] -= Math.max(0, shift);
        j = end;
    }
    samples.forEach((i, j) => {
        if (j % stride !== 0)
            return;
        const xx = pos[j], yy = h - 36;
        el('path', { d: 'M' + x(i.t) + ' ' + (yy - 25) + 'L' + xx + ' ' + (yy - 10), stroke: 'var(--gm-tool-faint)', fill: 'none' }, svg);
        const label = svgText(svg, xx, yy + 2, num(i), 'middle');
        label.dataset.sample = i.id;
        label.style.cssText = 'fill:var(--gm-cream);font-size:10px';
        label.onclick = e => { e.stopPropagation(); pick(i); };
    });
}

/** Draw the initial scan without connecting time spans where the face is missing. */
function motion() {
    const svg = el('svg', { viewBox: '0 0 760 310' }, $('motion'));
    track(svg, 310);
    sampleLabels(svg, 310);
    const bands = [['yaw', messages.yaw], ['pitch', messages.pitch], ['roll', messages.roll]];
    bands.forEach(([key, title], j) => {
        const base = 66 + j * 74, valid = scan.filter(v => v.present && Number.isFinite(v[key])), values = valid.map(v => v[key]);
        if (!values.length)
            return;
        const low = Math.min(...values), high = Math.max(...values), peak = Math.max(1, -low, high), y = v => base - v / peak * 21;
        const txt = svgText(svg, 44, base - 25, title + '  ·  ' + key + '  ' + fmt(low, 1) + '° to ' + fmt(high, 1) + '°   ?');
        txt.dataset.def = key;
        txt.style.cssText = 'font-size:13px;fill:var(--gm-cream);cursor:help';
        txt.setAttribute('tabindex', '0');
        txt.onclick = e => { e.stopPropagation(); tip(txt); };
        el('line', { x1: 44, x2: 748, y1: base, y2: base, stroke: 'var(--gm-tool-hairline)' }, svg);
        svgText(svg, 36, base + 4, '0°', 'end');
        let d = '', pen = 'M';
        for (const v of scan) {
            if (!v.present || !Number.isFinite(v[key])) {
                pen = 'M';
                continue;
            }
            d += pen + x(v.t) + ' ' + y(v[key]);
            pen = 'L';
        }
        el('path', { d, fill: 'none', stroke: 'var(--gm-tool-muted)', 'stroke-width': 1.4 }, svg);
        for (const i of samples) {
            const c = el('circle', { cx: x(i.t), cy: y(scan.reduce((a, b) => Math.abs(a.t - i.t) <= Math.abs(b.t - i.t) ? a : b)[key] ?? i[key]), r: 3.6, fill: 'var(--gm-cream)', stroke: 'var(--gm-green-night)' }, svg);
            el('title', {}, c).textContent = num(i) + ' · ' + time(i.t) + ' · ' + poses(i);
        }
    });
}
$('videoStats').textContent = fmt(D, 1) + ' seconds · ' + scan.length + (A.presence.samples ? ' frames scanned' : ' frames available') + ' · ' + samples.length + ' samples';
$('showPhotos').textContent = messages.show.replace('{n}', samples.length);
$('photos').ontoggle = () => { $('showPhotos').textContent = $('photos').open ? messages.hide : messages.show.replace('{n}', samples.length); };
$('research').textContent = DATA.candidates ? 'The optional research step can prepare crops from ' + DATA.candidates.length + ' of these pictures. They are marked below. Review the actual crops in the Fuzzer before deciding. This report sends nothing.' : 'These are the original samples used for testing.';
for (const i of samples) {
    const btn = document.createElement('button');
    btn.innerHTML = photo(i) + num(i) + ' · ' + time(i.t) + '<small>' + (i.id === A.anchorId ? 'Frontal · ' : '') + (DATA.candidates?.includes(i.id) ? messages.candidates : '') + '</small>';
    btn.onclick = () => { pick(i); $('motion').scrollIntoView({ block: 'center' }); };
    $('gallery').append(btn);
}

function stop() { clearInterval(timer); timer = null; $('play').textContent = messages.replay_samples; }

function pick(i, auto = false) {
    if (!auto) stop();
    film.pause();
    replay.pause();
    current = i;
    if (DATA.video && !film.error) {
        film.currentTime = i.t;
        replay.currentTime = i.t;
    }
    updateSample();
}

function step(dir) {
    pick(samples[(samples.indexOf(current) + dir + samples.length) % samples.length]);
}
$('prev').onclick = $('backSample').onclick = () => step(-1);
$('next').onclick = $('forwardSample').onclick = () => step(1);
$('play').onclick = () => {
    if (timer) return stop();
    pick(samples[0]);
    $('play').textContent = messages.pause;
    timer = setInterval(() => {
        const n = samples.indexOf(current) + 1;
        if (n === samples.length) stop();
        else pick(samples[n], true);
    }, 1300);
};

function fallback() {
    replay.parentNode.hidden = true;
    film.hidden = true;
    $('restart').hidden = true;
    $('still').hidden = !imageOf(current);
    if (imageOf(current))
        $('still').src = imageOf(current);
    $('mediaNote').hidden = false;
}
if (DATA.video) {
    film.onerror = replay.onerror = fallback;
    film.src = DATA.video;
    film.onloadedmetadata = () => film.currentTime = current.t;
    replay.src = DATA.video;
    replay.onloadedmetadata = () => replay.currentTime = current.t;
    for (const v of [film, replay]) {
        const other = v === film ? replay : film;
        v.onplay = () => { stop(); other.pause(); };
        v.ontimeupdate = () => {
            if (v.paused) return;
            follow(v.currentTime);
            cursor(v.currentTime);
        };
        v.onpause = v.onseeked = () => {
            if (!v.paused || !other.paused || v.seeking) return;
            const t = v.currentTime;
            if (Math.abs(other.currentTime - t) > .03) other.currentTime = t;
            follow(t);
            cursor(t);
        };
    }
    $('restart').onclick = () => { film.currentTime = 0; film.play().catch(fallback); };
}
else
    fallback();
motion();

function follow(t) {
    const i = nearest(t);
    if (i !== current) {
        current = i;
        updateSample();
    }
    const exact = Math.abs(i.t - t) < .04;
    $('chosen').textContent = (exact ? messages.sample : messages.nearest) + ' ' + num(i) + ' · ' + time(i.t);
    $('profileRead').classList.toggle('betweenFrames', !exact);
}

function updateSample() {
    $('profileRead').classList.remove('betweenFrames');
    const i = current;
    $('chosen').textContent = messages.sample + ' ' + num(i) + ' · ' + time(i.t);
    $('poseText').textContent = poses(i) + ' · Measured again on this picture. The chart shows the initial scan.';
    if (!DATA.video || film.hidden) {
        $('still').hidden = !imageOf(i);
        if (imageOf(i))
            $('still').src = imageOf(i);
    }
    Array.from($('gallery').children).forEach((btn, j) => btn.setAttribute('aria-pressed', String(samples[j] === i)));
    cursor(i.t);
    const t = state.selected;
    if (!t)
        return;
    const r = t.rows.find(row => row.id === i.id), k = verdict(r);
    $('trialTitle').textContent = patternName(t) + (t.pruned ? ' · stopped early' : '');
    const counts = keys.map(k => t.rows.filter(v => verdict(v) === k).length);
    $('tally').innerHTML = '<h3>' + counts[0] + ' matches in ' + t.rows.length + ' samples</h3><div class="chips">' + keys.map((key, j) => '<span>' + dot(key) + counts[j] + ' ' + labels[key] + '</span>').join('') + '</div><p>Escape rate ' + pct(t.scores.escapeRate) + (Number.isFinite(t.coverage) ? ' · Face covered ' + pct(t.coverage) : '') + '</p>';
    $('profileRead').innerHTML = photo(i) + '<div><b>' + num(i) + ' · ' + time(i.t) + '</b>' + poses(i) + '<p>' + dot(k) + labels[k] + (k === 'absent' ? '. The detector could not compare this sample.' : k === 'missing' ? '' : '. ' + (r.detection === 'weak' ? 'Only the second attempt found the face. ' : '') + 'Closest original ' + (byId(r.nearestId) ? num(byId(r.nearestId)) : '') + ' · <button class="term" data-def="atlas">dAtlas</button> ' + fmt(r.dAtlas) + (Number.isFinite(r.dPair) ? ' · Same frame <button class="term" data-def="pair">dPair</button> ' + fmt(r.dPair) : '')) + '</p></div>';
    document.querySelectorAll('#screenReport #posemap button').forEach(n => n.style.outline = n.dataset.id == i.id ? '2px solid var(--gm-cream)' : '');
}

function renderProfile(box, series) {
    box.replaceChildren();
    const svg = el('svg', { viewBox: '0 0 760 310' }, box);
    track(svg, 310);
    sampleLabels(svg, 310);
    const max = Math.max(TH + .1, 1, ...series.flatMap(s => s.trial.rows.map(r => r.dAtlas || 0))) + .05, y = v => 246 - 188 * v / max;
    for (let j = 0; j <= max; j += .2) {
        el('line', { x1: 44, x2: 748, y1: y(j), y2: y(j), stroke: 'var(--gm-tool-hairline)' }, svg);
        svgText(svg, 38, y(j) + 4, fmt(j, 1), 'end');
    }
    el('line', { x1: 44, x2: 748, y1: y(TH), y2: y(TH), stroke: 'var(--gm-cream)', 'stroke-dasharray': '5 5' }, svg);
    svgText(svg, 48, y(TH) - 6, 'Match line ' + (active.engine === 'face-api' ? fmt(TH, 2) : String(TH)));
    svgText(svg, 48, 36, 'No face');
    series.forEach(s => {
        let d = '', pen = 'M';
        const line = s.line || COMPARE_LINES[0];
        for (const i of samples) {
            const r = s.trial.rows.find(v => v.id === i.id);
            if (!r || !Number.isFinite(r.dAtlas) || r.detection === 'lost') {
                pen = 'M';
                continue;
            }
            d += pen + x(i.t) + ' ' + y(r.dAtlas);
            pen = 'L';
        }
        el('path', { d, stroke: line.colour, 'stroke-dasharray': line.dash, 'stroke-width': 1.6, fill: 'none' }, svg);
        for (const r of s.trial.rows) {
            const k = verdict(r), xx = x(r.t);
            if (k === 'missing') continue;
            const mark = k === 'absent' ? (s.line ? el('path', { d: 'M' + xx + ' 24l-5 10h10z', fill: line.colour }, svg) : el('rect', { x: xx - 4, y: 23, width: 8, height: 14, fill: 'url(#no-face-fine)' }, svg)) : el('circle', { cx: xx, cy: y(r.dAtlas), r: 4.7, fill: s.line ? line.colour : paint(k), stroke: 'var(--gm-green-night)' }, svg);
            el('title', {}, mark).textContent = num(byId(r.id)) + ' · ' + time(r.t) + ' · ' + labels[k] + ' ' + fmt(r.dAtlas);
        }
    });
}

/** A bin label is the centre of the group. Each button opens the original measured sample. */
function renderPoseMap(t) {
    const box = $('posemap');
    box.replaceChildren();
    const tab = document.createElement('table');
    const seq = k => [...new Set([...samples.map(i => i.bin[k]), ...A.unrecognisedBins.map(b => b[k])])].sort((a, b) => a - b);
    const center = v => (v + .5) * A.config.bin + '°', xs = seq(0), ys = seq(1).reverse();
    const top = tab.insertRow();
    top.insertCell().textContent = 'Chin / Turn';
    xs.forEach(v => top.insertCell().textContent = center(v));
    for (const yy of ys) {
        const tr = tab.insertRow();
        tr.insertCell().textContent = center(yy);
        for (const xx of xs) {
            const td = tr.insertCell(), i = samples.find(i => i.bin[0] === xx && i.bin[1] === yy);
            if (!i) {
                if (A.unrecognisedBins.some(b => b[0] === xx && b[1] === yy))
                    td.textContent = 'No reference';
                continue;
            }
            const b = document.createElement('button'), k = verdict(t.rows.find(r => r.id === i.id));
            b.dataset.id = i.id;
            b.title = poses(i) + ' · ' + labels[k];
            b.innerHTML = photo(i) + dot(k) + ' ' + num(i);
            b.onclick = () => { pick(i); $('profileRead').scrollIntoView({ block: 'center' }); };
            td.append(b);
        }
    }
    box.append(tab);
}

function matrixSummary(box, cols, trials) {
    if (printMode)
        return;
    const strip = document.createElement('div');
    strip.id = 'matrixPhotos';
    box.append(strip);
    for (const i of cols) {
        const b = document.createElement('button');
        b.innerHTML = photo(i) + num(i);
        b.onclick = () => { pick(i); $('profileRead').scrollIntoView({ block: 'center' }); };
        strip.append(b);
    }
    const complete = trials.filter(t => !t.pruned);
    const result = cols.map(i => {
        const outcomes = complete.map(t => verdict(t.rows.find(r => r.id === i.id))).filter(k => k !== 'missing');
        return { i, n: outcomes.filter(k => k === 'matched').length, total: outcomes.length };
    }).filter(o => o.total > 0).sort((a, b) => b.n / b.total - a.n / a.total);
    $('matrixNote2').textContent = result.length ? 'The highest match rate was on sample ' + num(result[0].i) + ' (' + result[0].n + ' of ' + result[0].total + '). The lowest was on ' + num(result.at(-1).i) + ' (' + result.at(-1).n + ' of ' + result.at(-1).total + '). Only complete tests count.' : 'No complete tests in this view.';
}

function explain(pts, r, fx, fy) {
    const more = { escapeRate: 'a larger share of samples escaping', lostRate: 'more samples with no face found', descriptorEscape: 'more samples with a face but no match', worstCase: 'a larger minimum distance', medianMargin: 'a larger median margin' };
    $('featureHelp').textContent = 'Each dot represents one complete test. Further right means a higher value for ' + FEATURES[fx][0] + '. Higher up means ' + more[fy] + '. Select a dot to open that pattern.';
    $('interpret').innerHTML = '<button class="term" data-def="r">Pearson’s r</button> · ' + (r == null ? 'The comparison needs at least three tests and variation on both axes.' : 'Across ' + pts.length + ' tests, ' + (Math.abs(r) < .1 ? 'there is little linear association.' : r > 0 ? 'the two values tend to rise together.' : 'as one value increases, the other tends to decrease.') + ' This does not establish a cause.' + (state.recipe === '*' ? ' Recipes can differ in several ways. Filter to one recipe to look within it.' : ''));
}

function summaryByRecipe() {
    if (state.recipe === catalogue)
        return;
    const box = $('summary');
    box.innerHTML = '';
    const all = visibleTrials().filter(t => !t.pruned);
    const list = document.createElement('details');
    list.innerHTML = '<summary>' + messages.average + '</summary><p>Only complete tests count. The last column excludes samples where the detector lost the face.</p>';
    const table = document.createElement('table');
    table.innerHTML = '<thead><tr><th>Recipe</th><th>Tests</th><th>Escape rate</th><th>No face</th><th>No match among faces found</th></tr></thead>';
    for (const id of state.recipe === '*' ? ['*', ...ids] : [state.recipe]) {
        const pool = all.filter(t => id === '*' || t.recipeId === id);
        if (!pool.length)
            continue;
        const found = pool.flatMap(t => t.rows).filter(r => r.detection !== 'lost');
        const row = table.insertRow();
        for (const val of [id === '*' ? 'All' : nameOf(pool[0]), pool.length, pct(avg(pool.map(t => t.scores.escapeRate))), pct(avg(pool.map(t => t.scores.lostRate))), found.length ? pct(found.filter(r => r.dAtlas > TH).length / found.length) : '—'])
            row.insertCell().textContent = val;
    }
    list.append(table);
    list.style.maxWidth = '100%';
    list.style.overflow = 'auto';
    box.append(list);
}
recipeSel.addEventListener('change', () => {
    state.recipe = recipeSel.value;
    const available = model => model.patterns.some(p => matchesGroup(p, state.recipe));
    if (!available(active) && (state.recipe === catalogue || active.engine !== 'face-api')) {
        active = measuredModels.find(available) || active;
    }
    renderAll();
});
document.getElementById('showPruned').addEventListener('change', (e) => { state.showPruned = e.target.checked; renderAll(); });
document.getElementById('featX').innerHTML = Object.entries(FEATURES).map(([k, [label]]) => '<option value="' + k + '">' + label + '</option>').join('');
plainControls();
document.getElementById('featX').addEventListener('change', renderFeatures);
document.getElementById('featY').addEventListener('change', renderFeatures);
document.getElementById('matrixRows').addEventListener('change', renderMatrix);
document.getElementById('matrixCols').addEventListener('change', renderMatrix);
renderFacts();
renderAll();
window.addEventListener('beforeprint', buildPrintReport);
