/**
 * @file Pure helpers of the local fuzzer web service (scripts-dev/localfuzzer).
 * @description
 * No I/O here: presets, plan validation, the command lines a plan runs, the
 * parsing of the fuzzer's progress lines and the time estimate. server.cjs
 * does the files, the queue and the child processes; the unit tests
 * (tests/unit/localfuzzer-core.test.js) cover this file.
 *
 * A **plan** is everything a job will run, as plain JSON:
 *
 *   { preset, gpu,
 *     atlas: { sampleFps, bin, maxImprints, candidates, anchorWindow, maxGap },
 *     cells: [{ name, recipe, models, trials, seed, top, prune, pruneSubset,
 *               pruneMargin, count, lengthCm, opacity, palette, color,
 *               noOverlap, zones, paired }] }
 *
 * A cell of the plan is a row of the table on the page: a recipe with its
 * options. `models` has the models of that row. A recipe with one model is an
 * **experiment**: one run of `trial`. A row without a model does not run. A
 * plan from before the table has no `models`: its rows are of face-api.
 *
 * Each other field maps one-to-one onto an option of
 * scripts-dev/ghostyle-fuzz.cjs (atlas, trial); report runs after every
 * experiment and at the end. `recipe` is the file name of a bundled recipe
 * (scripts-dev/ghostyle-fuzz/recipes/), or of a former one, or a recipe object,
 * which the server writes into the job folder. `count`, `lengthCm`, `opacity`
 * and `palette` are null when the row uses the values of the recipe.
 */

/** The models of the table, in the order of its columns: the ids of recognition-models/engines.mjs. */
const MODEL_IDS = ['face-api', 'yunet-sface', 'scrfd-arcface'];
/** The model of the atlas, of trials.ndjson and of the shared results. */
const SEARCH_MODEL = 'face-api';
const CATALOG_RECIPE = 'existing-ghostyles';

const ZONES = ['forehead', 'eyes', 'nose-cheeks', 'mouth-chin'];

/** Same defaults as the CLI (ghostyle-fuzz.cjs parseArgs). */
const ATLAS_DEFAULTS = { sampleFps: 15, bin: 10, maxImprints: 60, candidates: 3, anchorWindow: null, maxGap: 0.5 };
const CELL_DEFAULTS = {
   name: 'cell', recipe: 'three-bands.json', trials: 25, seed: 1, top: 10,
   prune: true, pruneSubset: 12, pruneMargin: 0.15,
   count: null, lengthCm: null, opacity: null, palette: null, color: null, noOverlap: false, zones: null, paired: true, models: [SEARCH_MODEL],
};

/** Seconds per imprint evaluation on swiftshader, measured on the October 2026 runs; replaced by the job's own measure once trials run. */
const DEFAULT_SECONDS_PER_EVAL = 1.25;
/** Seconds that the other models need for one pose, measured in December 2026 on two processor cores (videos of 480×864). They run on the processor, without the browser's graphics. */
const DEFAULT_SECONDS_PER_POSE = { 'yunet-sface': 0.15, 'scrfd-arcface': 0.2 };
/** Seconds of the search of one makeup, measured in December 2026 on two processor cores. The first model of a row does it, the others use the saved makeup. */
const DEFAULT_SECONDS_PER_MAKEUP = { greedy: 30, heatmap: 13, random: 5 };
const MAKEUP_RECIPES = { 'natural-makeup.json': 'greedy', 'natural-makeup-heatmap.json': 'heatmap', 'natural-makeup-random.json': 'random' };
/** Imprints assumed before the atlas exists (the October atlases had 14, 27 and 40). */
const DEFAULT_IMPRINTS = 25;
/** Share of the full sweep a pruned run costs on average (October runs: 0.67-0.97); used only before the job has measured its own. */
const DEFAULT_PRUNE_FACTOR = 0.8;

const cell = (name, recipe, extra = {}) => ({ ...CELL_DEFAULTS, name, recipe, ...extra });

/**
 * The comparison cells used by the documented report method and run-samples.sh.
 * They all have the same opacity, thus only the shapes, the overlap and the
 * zones are different. Every cell starts at seed 1 and uses paired seeds, so
 * seed N is the same strokes for each colour of a recipe, on every video, in
 * every job: `compare` can line jobs up design by design. Before, the first
 * seed was 1000: to compare with an old job, set the seed to 1000.
 */
const STANDARD_CELLS = [
   cell('bands', 'three-bands.json', { opacity: 1 }),
   cell('bands-eyes', 'three-bands.json', { opacity: 1, noOverlap: true, zones: ['eyes'] }),
   cell('bands-nose', 'three-bands.json', { opacity: 1, noOverlap: true, zones: ['nose-cheeks'] }),
   cell('lines', 'lines.json', { opacity: 1 }),
   cell('circles', 'circles.json', { count: 4 }),
];

/**
 * The rows of the table: the recipes of the presets, then the others. A
 * variant of a recipe is not a row: it is a row with other options, or a row
 * that the person adds.
 */
const CATALOG_CELL = cell(CATALOG_RECIPE, CATALOG_RECIPE, { trials: 100, prune: false, paired: false });
const TABLE_CELLS = [
   ...STANDARD_CELLS,
   // The bands and the lines with less paint: scripts-dev/research/minified-recipes/.
   cell('bands-minified', 'three-bands-minified.json'),
   cell('lines-minified', 'lines-minified.json'),
   CATALOG_CELL,
   // Usual makeup, chosen step by step with face-api. The last one is the control: the same makeup, any order.
   cell('natural-makeup', 'natural-makeup.json', { paired: false }),
   cell('natural-makeup-heatmap', 'natural-makeup-heatmap.json', { paired: false }),
   cell('natural-makeup-random', 'natural-makeup-random.json', { paired: false }),
];

/** The rows that the table had until version 1.5.3. An old plan keeps those that it runs. */
const FORMER_ROWS = [
   'bands-palette', 'bands-white', 'bands-black', 'bands-opaque', 'bands-any-colour', 'bands-perceptual', 'bands-no-overlap', 'bands-no-eyes',
   'one-long-band', 'two-patches', 'four-lines', 'six-thin-lines', 'ten-hairlines', 'forehead-cheeks-lines',
   'circles-two', 'circles-three', 'circles-four', 'circles-mixed',
];

const PRESETS = {
   quick: {
      label: 'Quick',
      description: 'A first look: three recipes with 30 patterns each, on fewer poses (bins of 15°).',
      plan: {
         preset: 'quick', gpu: false, atlas: { ...ATLAS_DEFAULTS, bin: 15 },
         cells: STANDARD_CELLS.filter((c) => ['bands', 'bands-nose', 'lines'].includes(c.name)).map((c) => ({ ...c, trials: 30 })),
      },
   },
   standard: {
      label: 'Standard',
      description: 'The comparison: five recipes (bands, bands on the eyes, bands on the nose and cheeks, lines, circles) with 25 patterns each.',
      plan: { preset: 'standard', gpu: false, atlas: { ...ATLAS_DEFAULTS }, cells: STANDARD_CELLS.map((c) => ({ ...c })) },
   },
   deep: {
      label: 'Deep',
      description: 'The recipes of Standard with 100 patterns each, on every pose.',
      plan: { preset: 'deep', gpu: false, atlas: { ...ATLAS_DEFAULTS }, cells: STANDARD_CELLS.map((c) => ({ ...c, trials: 100, prune: false })) },
   },
};

function clone(value) { return JSON.parse(JSON.stringify(value)); }

/** A fresh copy of a preset's plan. */
function presetPlan(name) {
   if (!PRESETS[name]) throw new Error(`unknown preset ${name}`);
   return clone(PRESETS[name].plan);
}

/** The models of a row. A plan from before the table is of face-api. */
const modelsOf = (c) => (Array.isArray(c.models) ? c.models : [SEARCH_MODEL]);

/** The experiments of a plan, in the order in which they run: row by row, and in a row model by model. */
function experimentsOf(plan) {
   return plan.cells.flatMap((c, i) => MODEL_IDS.filter((id) => modelsOf(c).includes(id)).map((model) => ({ cell: i, model })));
}

/** The plan without the rows that have no model: what a job keeps. */
function runnablePlan(plan) {
   return { ...plan, cells: plan.cells.filter((c) => modelsOf(c).length) };
}

/**
 * The plan with each row of the table. The rows that the plan does not have
 * are added without a model, with the trials and the pruning of its first row.
 * A former row stays when it has a model.
 */
function tablePlan(plan) {
   const rows = clone(plan.cells).map((c) => ({ ...c, models: modelsOf(c) }));
   const { trials, prune } = { ...CELL_DEFAULTS, ...rows[0] };
   const known = TABLE_CELLS.filter((c) => !plan.removedRows?.includes(c.name))
      .map((c) => rows.find((row) => row.name === c.name) ?? { ...clone(c), ...(c.recipe === CATALOG_RECIPE ? {} : { trials, prune }), models: [] });
   return { ...clone(plan), cells: [...known, ...rows.filter((row) => !known.includes(row) && (row.models.length || !FORMER_ROWS.includes(row.name)))] };
}

/**
 * Validate and complete a plan.
 *
 * @param {object} raw The plan from the page.
 * @param {{recipes: Object<string, object>, parseColour: function(string): number[], normaliseRecipe: function(object): object, recipeWithOptions: function(object, object): object}} ctx
 *   recipes: bundled and former recipe JSON by file name; the functions are from fuzz-core.mjs (they throw on bad input).
 * @returns {{plan: ?object, errors: string[]}}
 */
function normalisePlan(raw, ctx) {
   const errors = [];
   if (!raw || typeof raw !== 'object') return { plan: null, errors: ['the plan is not an object'] };
   const num = (where, value, { min = -Infinity, max = Infinity, integer = false, fallback }) => {
      const v = value === undefined || value === null || value === '' ? fallback : Number(value);
      if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max || (integer && !Number.isInteger(v))) {
         errors.push(`${where} must be ${integer ? 'an integer' : 'a number'} between ${min} and ${max === Infinity ? '∞' : max}`);
         return fallback;
      }
      return v;
   };
   const a = { ...ATLAS_DEFAULTS, ...(raw.atlas || {}) };
   let anchorWindow = a.anchorWindow === undefined || a.anchorWindow === null ? '' : String(a.anchorWindow).trim();
   if (anchorWindow) {
      const m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(anchorWindow);
      if (!m || Number(m[2]) <= Number(m[1])) errors.push('atlas anchor window must look like 0-2 (seconds, start < end)');
   } else anchorWindow = null;
   const atlas = {
      sampleFps: num('atlas sample fps', a.sampleFps, { min: 0.1, max: 120, fallback: ATLAS_DEFAULTS.sampleFps }),
      bin: num('atlas pose bin', a.bin, { min: 1, max: 90, fallback: ATLAS_DEFAULTS.bin }),
      maxImprints: num('atlas max imprints', a.maxImprints, { min: 2, max: 500, integer: true, fallback: ATLAS_DEFAULTS.maxImprints }),
      candidates: num('atlas candidates', a.candidates, { min: 1, max: 20, integer: true, fallback: ATLAS_DEFAULTS.candidates }),
      anchorWindow,
      maxGap: num('atlas max gap', a.maxGap, { min: 0, max: 3600, fallback: ATLAS_DEFAULTS.maxGap }),
   };
   const cellsIn = Array.isArray(raw.cells) ? raw.cells : [];
   if (!cellsIn.some((c) => modelsOf(c || {}).length)) errors.push('select at least one recipe with one model');
   if (cellsIn.length > 50) errors.push('at most 50 recipes per job');
   const names = new Set();
   const cells = cellsIn.slice(0, 50).map((c, i) => {
      const where = `cell ${i + 1}${c && c.name ? ` (${c.name})` : ''}`;
      const x = c?.recipe === CATALOG_RECIPE
         ? { ...CATALOG_CELL, name: c.name ?? CATALOG_RECIPE, models: c.models, trials: c.trials ?? CATALOG_CELL.trials }
         : { ...CELL_DEFAULTS, ...(c || {}) };
      let name = String(x.name || `cell-${i + 1}`).trim().replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 40) || `cell-${i + 1}`;
      while (names.has(name)) name = `${name}-${i + 1}`;
      names.add(name);
      // Recipe: a bundled file name, or a recipe object.
      let recipe = x.recipe;
      let recipeJson = null;
      if (typeof recipe === 'string') {
         if (recipe === CATALOG_RECIPE && name !== CATALOG_RECIPE) errors.push(`${where}: the existing Ghostyles row cannot be renamed`);
         else if (recipe !== CATALOG_RECIPE && !ctx.recipes[recipe]) errors.push(`${where}: no bundled recipe ${recipe}`);
         else recipeJson = ctx.recipes[recipe];
      } else if (recipe && typeof recipe === 'object') {
         try { ctx.normaliseRecipe(recipe); recipeJson = recipe; } catch (error) { errors.push(`${where}: custom recipe: ${error.message}`); }
         recipe = clone(recipe);
      } else errors.push(`${where}: recipe missing`);
      const own = Object.fromEntries(['count', 'lengthCm', 'opacity', 'palette'].map((key) => [key, x[key] === undefined || x[key] === '' ? null : x[key]]));
      if (recipeJson) { try { recipeJson = ctx.recipeWithOptions(recipeJson, own); } catch (error) { errors.push(`${where}: ${error.message}`); } }
      let color = x.color === undefined || x.color === null || String(x.color).trim() === '' ? null : String(x.color).trim();
      if (color) { try { ctx.parseColour(color); } catch (error) { errors.push(`${where}: ${error.message}`); color = null; } }
      let zones = null;
      if (Array.isArray(x.zones) && x.zones.length) {
         zones = [...new Set(x.zones.map((z) => String(z).trim().toLowerCase()))];
         const bad = zones.filter((z) => !ZONES.includes(z));
         if (bad.length) errors.push(`${where}: unknown zone(s) ${bad.join(', ')}`);
         if (zones.length === ZONES.length) zones = null; // every zone = no constraint
      }
      const makeup = recipeJson?.shape === 'makeup';
      const paired = Boolean(x.paired) && !makeup; // On by default, and a makeup recipe has no palette to pair.
      const noOverlap = Boolean(x.noOverlap);
      if (makeup && (color || noOverlap || zones)) errors.push(`${where}: a makeup recipe has its own colours and places; remove the colour, the zones and no overlap`);
      // The CLI's own incompatibilities, caught before the job is queued.
      if (color && own.palette) errors.push(`${where}: a forced colour and a palette rule exclude each other; remove one`);
      if (color && paired) errors.push(`${where}: a forced colour and paired seeds exclude each other (no palette to pair); untick one`);
      if (recipeJson) {
         const clash = (key, mine, same) => { if (recipeJson[key] !== undefined && recipeJson[key] !== null && mine !== null && !same) errors.push(`${where}: the recipe sets ${key} = ${JSON.stringify(recipeJson[key])}, the cell asks for ${JSON.stringify(mine)}`); };
         if (color) { let same = false; try { same = JSON.stringify(ctx.parseColour(recipeJson.color)) === JSON.stringify(ctx.parseColour(color)); } catch { same = false; } clash('color', color, same); }
         if (recipeJson.color && paired) errors.push(`${where}: the recipe forces a colour, so paired seeds cannot be used; untick paired`);
         if (noOverlap) clash('overlap', false, recipeJson.overlap === false);
         if (zones) clash('zones', zones, JSON.stringify([...(recipeJson.zones || [])].sort()) === JSON.stringify([...zones].sort()));
         if (paired) clash('pairedSeeds', true, recipeJson.pairedSeeds === true);
      }
      const prune = x.prune !== false;
      const asked = Array.isArray(x.models) ? x.models : [SEARCH_MODEL];
      const unknown = asked.filter((id) => !MODEL_IDS.includes(id));
      if (unknown.length) errors.push(`${where}: unknown model(s) ${unknown.join(', ')}`);
      return {
         name, recipe, models: MODEL_IDS.filter((id) => asked.includes(id)),
         trials: num(`${where} trials`, x.trials, { min: 1, max: 100000, integer: true, fallback: CELL_DEFAULTS.trials }),
         seed: num(`${where} seed`, x.seed, { min: 0, max: 0xFFFFFFFF, integer: true, fallback: CELL_DEFAULTS.seed }),
         top: num(`${where} top`, x.top, { min: 0, max: 1000, integer: true, fallback: CELL_DEFAULTS.top }),
         prune,
         pruneSubset: num(`${where} prune subset`, x.pruneSubset, { min: 2, max: 500, integer: true, fallback: CELL_DEFAULTS.pruneSubset }),
         pruneMargin: num(`${where} prune margin`, x.pruneMargin, { min: 0, max: 1, fallback: CELL_DEFAULTS.pruneMargin }),
         ...own, color, noOverlap, zones, paired,
      };
   });
   const plan = { preset: PRESETS[raw.preset] ? raw.preset : 'custom', gpu: Boolean(raw.gpu), atlas, cells };
   if (Array.isArray(raw.removedRows)) {
      plan.removedRows = TABLE_CELLS.map((row) => row.name).filter((name) => raw.removedRows.includes(name) && !names.has(name));
   }
   return { plan: errors.length ? null : plan, errors };
}

/**
 * The fuzzer invocations of a job, in order: the atlas, one `trial` for each
 * experiment, the report. Paths come from the server.
 *
 * @param {object} plan A normalised plan.
 * @param {{video: string, atlasDir: string, recipePath: function(object, number): string, summaryJson: string}} paths
 * @returns {{id: string, kind: 'atlas'|'trial'|'report', title: string, args: string[], cell?: number, model?: string}[]}
 */
function buildSteps(plan, paths) {
   const atlasJson = `${paths.atlasDir}/pose-atlas.json`;
   const gpu = plan.gpu ? ['--gpu'] : [];
   const a = plan.atlas;
   const steps = [{
      id: 'atlas', kind: 'atlas', title: 'Pose atlas',
      args: ['atlas', '--video', paths.video, '--output', paths.atlasDir, '--sample-fps', String(a.sampleFps), '--bin', String(a.bin),
         '--max-imprints', String(a.maxImprints), '--candidates', String(a.candidates), ...(a.anchorWindow ? ['--anchor-window', a.anchorWindow] : []),
         '--max-gap', String(a.maxGap), ...gpu],
   }];
   for (const { cell: i, model } of experimentsOf(plan)) {
      const c = plan.cells[i];
      const search = model === SEARCH_MODEL;
      if (c.recipe === CATALOG_RECIPE) {
         steps.push({
            id: `catalog-${i}-${model}`, kind: 'catalog', cell: i, model, title: `${c.name} with ${model}: at most ${c.trials} Ghostyles`,
            args: ['models', '--atlas', atlasJson, '--engine', model, '--top', '0', '--catalog', `${paths.atlasDir}/catalog`, '--catalog-limit', String(c.trials), ...gpu],
         });
         continue;
      }
      const pruning = c.prune ? ['--prune-subset', String(c.pruneSubset), '--prune-margin', String(c.pruneMargin)] : ['--no-prune'];
      steps.push({
         id: search ? `trial-${i}` : `trial-${i}-${model}`, kind: 'trial', cell: i, model, title: `${c.name} with ${model}: ${c.trials} trial(s)`,
         args: ['trial', ...(search ? [] : ['--engine', model]), '--atlas', atlasJson, '--recipe', paths.recipePath(c, i), '--trials', String(c.trials), '--seed', String(c.seed), '--top', String(c.top),
            ...(search ? pruning : []),
            ...(c.count ? ['--count', String(c.count)] : []), ...(c.lengthCm ? ['--length', String(c.lengthCm)] : []),
            ...(c.opacity ? ['--opacity', String(c.opacity)] : []), ...(c.palette ? ['--palette', c.palette] : []),
            ...(c.color ? ['--color', c.color] : []), ...(c.noOverlap ? ['--no-overlap'] : []), ...(c.zones ? ['--zones', c.zones.join(',')] : []),
            ...(c.paired ? ['--paired'] : []), ...gpu],
      });
   }
   steps.push({ id: 'report', kind: 'report', title: 'Report', args: reportArgs(atlasJson, paths.summaryJson) });
   return steps;
}

function reportArgs(atlasJson, summaryJson) {
   return ['report', '--atlas', atlasJson, '--summary-json', summaryJson];
}

/** Shell-quoted command line, for display and for the job log. */
function commandLine(args) {
   return ['node scripts-dev/ghostyle-fuzz.cjs', ...args.map((a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`))].join(' ');
}

/**
 * Read one line of fuzzer output (stdout or stderr) into a progress event, or null.
 * The formats are those of ghostyle-fuzz.cjs 1.1.0.
 */
function parseLogLine(line) {
   let m;
   if ((m = /scanned (\d+)\/(\d+) frames/.exec(line))) return { type: 'scan', done: +m[1], total: +m[2] };
   if ((m = /face-api on candidates (\d+)\/(\d+)/.exec(line))) return { type: 'candidates', done: +m[1], total: +m[2] };
   if ((m = /^imprints\s*:\s*(\d+)/.exec(line))) return { type: 'imprints', imprints: +m[1] };
   if ((m = /atlas loaded: (\d+) imprints/.exec(line))) return { type: 'imprints', imprints: +m[1] };
   if ((m = /trial (\d+)\/(\d+) seed (\d+): pruned after (\d+) imprints\s+\(([\d.]+) s\)/.exec(line))) {
      return { type: 'trial', done: +m[1], total: +m[2], seed: +m[3], pruned: true, evaluated: +m[4], seconds: +m[5] };
   }
   if ((m = /trial (\d+)\/(\d+) seed (\d+): escape ([\d.]+)%.*?\(([\d.]+) s\)\s*$/.exec(line))) {
      return { type: 'trial', done: +m[1], total: +m[2], seed: +m[3], pruned: false, escape: +m[4] / 100, seconds: +m[5] };
   }
   if ((m = /\] (\S+) trial (\d+)\/(\d+) seed (\d+): face found in \d+ of (\d+) poses.*?\(([\d.]+) s\)\s*$/.exec(line))) {
      return { type: 'trial', model: m[1], done: +m[2], total: +m[3], seed: +m[4], evaluated: +m[5], seconds: +m[6] };
   }
   if ((m = /\] (\S+) catalog (\d+)\/(\d+): face found in \d+ of (\d+) poses.*?\(([\d.]+) s\)\s*$/.exec(line))) {
      return { type: 'trial', model: m[1], done: +m[2], total: +m[3], evaluated: +m[4], seconds: +m[5] };
   }
   if ((m = /materialising (\d+) trial/.exec(line))) return { type: 'materialise', count: +m[1] };
   return null;
}

/**
 * Fold a progress event into a job's progress state (mutates and returns it).
 * state: { imprints, evals, seconds, prunedShare: {pruned, trials}, current: {done, total, phase},
 *          models: {<id>: {evals, seconds}} }
 * evals and seconds of the state itself are of face-api.
 */
function applyProgress(state, event) {
   if (!event) return state;
   if (event.type === 'imprints') state.imprints = event.imprints;
   if (event.type === 'scan' || event.type === 'candidates') state.current = { phase: event.type, done: event.done, total: event.total };
   if (event.type === 'materialise') state.current = { ...(state.current || {}), phase: 'materialise' };
   if (event.type === 'trial') {
      state.current = { phase: 'trial', done: event.done, total: event.total };
      if (event.model && event.model !== SEARCH_MODEL) {
         const own = (state.models ??= {})[event.model] ??= { evals: 0, seconds: 0 };
         own.evals += event.evaluated;
         own.seconds += event.seconds;
         return state;
      }
      const evaluated = event.pruned ? event.evaluated : (state.imprints || null);
      if (evaluated) { state.evals = (state.evals || 0) + evaluated; state.seconds = (state.seconds || 0) + event.seconds; }
      if (event.model === SEARCH_MODEL) return state;
      state.trialsSeen = (state.trialsSeen || 0) + 1;
      state.prunedTrials = (state.prunedTrials || 0) + (event.pruned ? 1 : 0);
      state.costShare = (state.costShare || 0) + (event.pruned && state.imprints ? event.evaluated / state.imprints : 1);
   }
   return state;
}

/**
 * Imprints to expect before the atlas exists: about 25 at 10° bins (the
 * October atlases had 14-40), scaling with the number of yaw × pitch cells,
 * within the --max-imprints cap.
 */
function expectedImprints(plan, factor = 1) {
   const n = DEFAULT_IMPRINTS * factor * (10 / plan.atlas.bin) ** 2;
   return Math.max(4, Math.min(plan.atlas.maxImprints, Math.round(n)));
}

/**
 * Seconds that a model needs for one pose: measured by this job once 30 poses
 * ran, else measured by an earlier job on this computer (`known`), else the default.
 */
function secondsPerEval(state, model = SEARCH_MODEL, known = {}) {
   const own = model === SEARCH_MODEL ? state : state && state.models && state.models[model];
   if (own && own.evals >= 30) return own.seconds / own.evals;
   return known[model] ?? DEFAULT_SECONDS_PER_POSE[model] ?? DEFAULT_SECONDS_PER_EVAL;
}

/** The speed of each model that a job measured, for the estimate of the next jobs. */
function measuredSpeeds(progress) {
   const speeds = {};
   for (const id of MODEL_IDS) {
      const own = id === SEARCH_MODEL ? progress : progress.models && progress.models[id];
      if (own && own.evals >= 30) speeds[id] = own.seconds / own.evals;
   }
   return speeds;
}

/**
 * Estimated seconds of one experiment.
 *
 * @param {object} c A row of the plan.
 * @param {string} model
 * @param {{imprints: number, progress?: object, speeds?: Object<string, number>, done?: number}} at  done: trials that already ran.
 */
function experimentSeconds(c, model, { imprints, progress = {}, speeds = {}, done = 0 }) {
   const pose = secondsPerEval(progress, model, speeds);
   const makeup = model === MODEL_IDS.find((id) => modelsOf(c).includes(id)) || !modelsOf(c).length ? DEFAULT_SECONDS_PER_MAKEUP[typeof c.recipe === 'string' ? MAKEUP_RECIPES[c.recipe] : c.recipe?.search] ?? 0 : 0;
   const search = (c.trials - done) * makeup;
   if (c.recipe === CATALOG_RECIPE) return (c.trials - done) * imprints * pose + (done ? 0 : 30);
   const kept = Math.min(c.top, c.trials);
   if (model !== SEARCH_MODEL) {
      // Chromium and the model start (~5 s), the model describes the clean poses, intermediate report.
      return search + (c.trials - done) * imprints * pose + kept * imprints * 0.05 + (done ? 0 : 6 + imprints * pose);
   }
   const measuredShare = progress.trialsSeen >= 10 ? progress.costShare / progress.trialsSeen : null;
   const share = c.prune ? (measuredShare ?? DEFAULT_PRUNE_FACTOR) : 1;
   // Chromium and the models start (~25 s), the control step re-describes every clean imprint (~1 s each), intermediate report.
   return search + (c.trials - done) * imprints * pose * share + kept * imprints * 0.15 + (done ? 0 : 30 + imprints);
}

/**
 * Estimated seconds of the atlas: MediaPipe on every sampled frame, then
 * face-api on some candidates for each pose. About a third of the poses that
 * face-api tries do not become imprints. `speeds.atlas` is the real time of
 * the last atlas of this computer, divided by the time from this formula.
 */
function atlasSeconds(plan, videoSeconds, { imprints = expectedImprints(plan), speeds = {} } = {}) {
   const scan = videoSeconds * plan.atlas.sampleFps * 0.06;
   const candidates = imprints * 1.3 * plan.atlas.candidates * DEFAULT_SECONDS_PER_EVAL;
   return (scan + candidates + 10) * (speeds.atlas ?? 1);
}
const REPORT_SECONDS = 10;

/**
 * The time of each square of the table, selected or not, thus the page can add
 * them when a square changes.
 *
 * @returns {{fixed: number, cells: Object<string, number>[]}} Seconds: the atlas and the last report, then one
 *   object for each row with one number for each model.
 */
function tableSeconds(plan, { imprints, videoSeconds = 30, speeds = {} }) {
   return {
      fixed: Math.round(atlasSeconds(plan, videoSeconds, { imprints, speeds }) + REPORT_SECONDS),
      cells: plan.cells.map((c) => Object.fromEntries(MODEL_IDS.map((model) => [model, Math.round(experimentSeconds(c, model, { imprints, speeds }))]))),
   };
}

/**
 * Estimated seconds left for a job.
 *
 * @param {object} plan
 * @param {{stepIndex: number, progress: object}} at  Index of the step running now (or next), and the progress state.
 * @param {number} [videoSeconds] Duration of the video, for the atlas estimate.
 * @param {Object<string, number>} [speeds] What earlier jobs measured on this computer.
 */
function estimateRemaining(plan, at, videoSeconds = 30, speeds = {}) {
   const progress = at.progress || {};
   const imprints = progress.imprints || expectedImprints(plan);
   let total = 0;
   // Step 0 is the atlas.
   if (at.stepIndex <= 0) {
      const cur = progress.current;
      const share = !cur ? 0 : cur.phase === 'scan' ? 0.4 * cur.done / cur.total : cur.phase === 'candidates' ? 0.4 + 0.6 * cur.done / cur.total : 0;
      total += atlasSeconds(plan, videoSeconds, { imprints, speeds }) * (1 - share);
   }
   experimentsOf(plan).forEach(({ cell: i, model }, k) => {
      const stepIndex = k + 1;
      if (stepIndex < at.stepIndex) return;
      const done = stepIndex === at.stepIndex && progress.current && progress.current.phase === 'trial' ? progress.current.done : 0;
      const cell = plan.cells[i];
      const currentCatalog = cell.recipe === CATALOG_RECIPE && stepIndex === at.stepIndex && progress.current?.phase === 'trial';
      total += experimentSeconds(currentCatalog ? { ...cell, trials: progress.current.total } : cell, model, { imprints, progress, speeds, done });
   });
   return Math.round(total + REPORT_SECONDS);
}

/** "2 h 05 min", "12 min", "40 s". */
function formatDuration(seconds) {
   if (!Number.isFinite(seconds)) return '—';
   const s = Math.max(0, Math.round(seconds));
   if (s < 60) return `${s} s`;
   const m = Math.round(s / 60);
   if (m < 60) return `${m} min`;
   return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

/** Read the HTML generator version. Older reports put it only in the embedded data. */
function reportVersions(head, installed) {
   const saved = /<meta name="ghostyle-fuzz-version" content="([^"]+)"/.exec(head)?.[1]
      ?? /id="data">\s*\{(?:"catalog":(?:true|false),)?"tool":"ghostyle-fuzz ([^"]+)"/.exec(head)?.[1];
   const release = /^\d+\.\d+\.\d+$/;
   const reportVersion = release.test(saved) ? saved : null;
   const newer = reportVersion && release.test(installed) && installed.localeCompare(reportVersion, 'en', { numeric: true }) > 0;
   return { reportVersion, reportUpdateVersion: newer ? installed : null };
}

module.exports = {
   reportVersions,
   ZONES, MODEL_IDS, SEARCH_MODEL, CATALOG_RECIPE, ATLAS_DEFAULTS, CELL_DEFAULTS, PRESETS, STANDARD_CELLS, TABLE_CELLS, DEFAULT_SECONDS_PER_EVAL, DEFAULT_IMPRINTS,
   presetPlan, tablePlan, runnablePlan, experimentsOf, normalisePlan, expectedImprints, buildSteps, reportArgs, commandLine, parseLogLine, applyProgress,
   secondsPerEval, measuredSpeeds, atlasSeconds, tableSeconds, estimateRemaining, formatDuration,
};
