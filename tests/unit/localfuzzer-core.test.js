import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import lf from '../../scripts-dev/localfuzzer/jobs-core.cjs';
import former from '../../scripts-dev/ghostyle-fuzz/former-recipes.cjs';
import { normaliseRecipe, parseCssColour, recipeWithOptions } from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';
import { ENGINE_IDS } from '../../scripts-dev/recognition-models/engines.mjs';

const recipesDir = resolve(process.cwd(), 'scripts-dev/ghostyle-fuzz/recipes');
const recipes = Object.fromEntries(readdirSync(recipesDir).filter((f) => f.endsWith('.json')).map((f) => [f, JSON.parse(readFileSync(resolve(recipesDir, f), 'utf8'))]));
const ctx = { recipes: { ...former.formerRecipes(), ...recipes }, parseColour: parseCssColour, normaliseRecipe, recipeWithOptions };

describe('localfuzzer core: report versions', () => {
   it('reads legacy reports with and without a catalog and compares release numbers numerically', () => {
      for (const prefix of ['', '"catalog":true,', '"catalog":false,']) {
         const head = `<script type="application/json" id="data">{${prefix}"tool":"ghostyle-fuzz 1.9.9",`;
         expect(lf.reportVersions(head, '1.10.0')).toEqual({ reportVersion: '1.9.9', reportUpdateVersion: '1.10.0' });
      }
   });

   it('offers an update only for a known older report', () => {
      const head = '<meta name="ghostyle-fuzz-version" content="1.5.2">';
      expect(lf.reportVersions(head, '1.5.3').reportUpdateVersion).toBe('1.5.3');
      for (const installed of ['1.5.2', '1.5.1', 'unknown']) {
         expect(lf.reportVersions(head, installed)).toEqual({ reportVersion: '1.5.2', reportUpdateVersion: null });
      }
      expect(lf.reportVersions('', '1.5.3')).toEqual({ reportVersion: null, reportUpdateVersion: null });
   });
});

describe('localfuzzer core: presets and plans', () => {
   it('every preset is a valid plan whose recipes are bundled', () => {
      for (const name of Object.keys(lf.PRESETS)) {
         const { plan, errors } = lf.normalisePlan(lf.presetPlan(name), ctx);
         expect(errors).toEqual([]);
         expect(plan.preset).toBe(name);
         for (const c of plan.cells) expect(recipes[c.recipe]).toBeDefined();
      }
   });

   it('measures the same recipes in Standard and in Deep, with more patterns in Deep', () => {
      const [standard, deep] = ['standard', 'deep'].map((preset) => lf.presetPlan(preset).cells);
      expect(deep.map((c) => c.name)).toEqual(standard.map((c) => c.name));
      for (const [i, c] of deep.entries()) expect(c.trials).toBeGreaterThan(standard[i].trials);
   });

   it('compares rows that paint with the same opacity', () => {
      for (const c of lf.presetPlan('standard').cells) expect(normaliseRecipe(recipeWithOptions(recipes[c.recipe], c)).opacity, c.name).toBe(1);
   });

   it('keeps the CLI defaults for omitted fields', () => {
      const { plan } = lf.normalisePlan({ cells: [{ recipe: 'three-bands.json' }] }, ctx);
      expect(plan.atlas).toEqual(lf.ATLAS_DEFAULTS);
      expect(plan.cells[0]).toMatchObject({ trials: 25, seed: 1, prune: true, pruneSubset: 12, pruneMargin: 0.15, paired: true });
      expect(plan.preset).toBe('custom');
   });

   it('rejects what the fuzzer would reject, before queueing', () => {
      const bad = (cell, atlas = {}) => lf.normalisePlan({ atlas, cells: [{ recipe: 'three-bands.json', ...cell }] }, ctx).errors;
      expect(bad({ color: 'white', paired: true })).toEqual([expect.stringMatching(/exclude each other/)]);
      expect(bad({ color: 'blurple', paired: false })[0]).toMatch(/not a CSS/);
      expect(bad({ zones: ['chin'] })[0]).toMatch(/unknown zone/);
      expect(bad({ trials: 0 })[0]).toMatch(/trials/);
      expect(bad({ recipe: 'nope.json' })[0]).toMatch(/no bundled recipe/);
      expect(bad({}, { anchorWindow: '3-1' })[0]).toMatch(/anchor window/);
      expect(bad({}, { maxImprints: 1 })[0]).toMatch(/max imprints/);
      // a recipe that forces black cannot be asked for white, nor paired
      expect(bad({ recipe: 'three-bands-black.json', color: 'white', paired: false })[0]).toMatch(/recipe sets color/);
      expect(bad({ recipe: 'three-bands-black.json', paired: true })[0]).toMatch(/forces a colour/);
      expect(bad({ recipe: 'three-bands-black.json', color: '#000', paired: false })).toEqual([]);
      // the values that replace those of the recipe
      expect(bad({ opacity: 80 })[0]).toMatch(/opacity/);
      expect(bad({ palette: 'nice' })[0]).toMatch(/palette/);
      expect(bad({ palette: 'perceptual', color: 'red', paired: false })[0]).toMatch(/exclude each other/);
      expect(bad({ recipe: 'circles.json', count: 5 })[0]).toMatch(/circle count/);
      expect(bad({ recipe: 'circles.json', count: '', lengthCm: null })).toEqual([]);
      expect(bad({ recipe: 'natural-makeup.json', opacity: 0.5 })[0]).toMatch(/makeup/);
      // a makeup recipe has its own colours and places
      expect(bad({ recipe: 'natural-makeup.json', color: 'white', paired: false })[0]).toMatch(/makeup/);
      expect(bad({ recipe: 'natural-makeup.json', paired: true })).toEqual([]);
      expect(bad({ recipe: { name: 'x', widht: 2 } })[0]).toMatch(/custom recipe: recipe: unknown key/);
      expect(lf.normalisePlan({ cells: [] }, ctx).errors[0]).toMatch(/at least one/);
   });

   it('drops a zone list that names every zone, and de-duplicates cell names', () => {
      const { plan } = lf.normalisePlan({ cells: [{ name: 'a', zones: lf.ZONES }, { name: 'a' }] }, ctx);
      expect(plan.cells[0].zones).toBeNull();
      expect(plan.cells.map((c) => c.name)).toEqual(['a', 'a-2']);
   });
});

describe('localfuzzer core: the table of recipes and models', () => {
   const cells = [{ name: 'a', models: ['scrfd-arcface', 'face-api'] }, { name: 'b', models: [] }, { name: 'c' }];

   it('has the models that the measurement code has', () => {
      expect(lf.MODEL_IDS).toEqual(ENGINE_IDS);
   });

   it('runs row by row and model by model, and not the rows without a model', () => {
      const { plan, errors } = lf.normalisePlan({ cells }, ctx);
      expect(errors).toEqual([]);
      expect(lf.experimentsOf(plan)).toEqual([{ cell: 0, model: 'face-api' }, { cell: 0, model: 'scrfd-arcface' }, { cell: 2, model: 'face-api' }]);
      expect(lf.runnablePlan(plan).cells.map((c) => c.name)).toEqual(['a', 'c']);
   });

   it('refuses a plan with no experiment, and a model that it does not know', () => {
      expect(lf.normalisePlan({ cells: [cells[1]] }, ctx).errors).toHaveLength(1);
      expect(lf.normalisePlan({ cells: [{ name: 'a', models: ['pico'] }] }, ctx).errors[0]).toMatch(/pico/);
   });

   it('offers each bundled recipe, and keeps the rows of the plan', () => {
      const plan = lf.normalisePlan({ cells: [{ name: 'bands', trials: 7, paired: false, color: 'red' }, { name: 'mine', models: ['yunet-sface'] }] }, ctx).plan;
      const table = lf.tablePlan(plan);
      expect(table.cells).toHaveLength(lf.TABLE_CELLS.length + 1);
      expect(table.cells.filter((c) => c.models.length)).toEqual(plan.cells);
      expect(lf.normalisePlan(table, ctx).errors).toEqual([]);
      expect(lf.tablePlan(table)).toEqual(table);
      const offered = new Set(lf.TABLE_CELLS.map((c) => c.recipe));
      for (const recipe of Object.keys(recipes)) expect(offered.has(recipe), recipe).toBe(true);
   });

   it('keeps a former row of an old plan only when the plan runs it', () => {
      const { plan, errors } = lf.normalisePlan({ cells: [
         { name: 'circles-three', recipe: 'circles-three.json', models: ['yunet-sface'] },
         { name: 'six-thin-lines', recipe: 'six-thin-lines.json', models: [] },
         { name: 'bands-eyes', recipe: 'three-bands.json', noOverlap: true, zones: ['eyes'], models: ['face-api'] },
      ] }, ctx);
      expect(errors).toEqual([]);
      const table = lf.tablePlan(plan);
      expect(table.cells.map((c) => c.name)).toEqual([...lf.TABLE_CELLS.map((c) => c.name), 'circles-three']);
      expect(table.cells.filter((c) => c.models.length)).toEqual([plan.cells[2], plan.cells[0]]);
      // The old job painted with the opacity of the recipe: the row does not get the new value.
      expect(table.cells.find((c) => c.name === 'bands-eyes').opacity).toBeNull();
   });

   it('offers the existing Ghostyles with its own limit and runs each selected model on the same snapshot', () => {
      const row = lf.tablePlan(lf.presetPlan('quick')).cells.find((c) => c.recipe === lf.CATALOG_RECIPE);
      expect(row).toMatchObject({ trials: 100, models: [] });
      row.models = ['face-api', 'yunet-sface'];
      const minimal = lf.normalisePlan({ cells: [{ recipe: lf.CATALOG_RECIPE }] }, ctx);
      expect(minimal.errors).toEqual([]);
      expect(minimal.plan.cells[0].trials).toBe(100);
      row.trials = 12;
      const { plan, errors } = lf.normalisePlan({ cells: [row] }, ctx);
      expect(errors).toEqual([]);
      const paths = { video: '/v', atlasDir: '/a', summaryJson: '/s', recipePath: () => '/r' };
      const steps = lf.buildSteps(plan, paths).filter((s) => s.kind === 'catalog');
      expect(steps.map((s) => s.args)).toEqual([
         ['models', '--atlas', '/a/pose-atlas.json', '--engine', 'face-api', '--top', '0', '--catalog', '/a/catalog', '--catalog-limit', '12'],
         ['models', '--atlas', '/a/pose-atlas.json', '--engine', 'yunet-sface', '--top', '0', '--catalog', '/a/catalog', '--catalog-limit', '12'],
      ]);
      expect(lf.parseLogLine('[   2.0s] face-api catalog 2/9: face found in 8 of 9 poses, recognised in 7  (1.2 s)'))
         .toMatchObject({ type: 'trial', model: 'face-api', done: 2, total: 9, evaluated: 9 });
   });

   it('gives the time of each square, and the sum of the selected ones is the estimate of the job', () => {
      const plan = lf.tablePlan(lf.normalisePlan({ cells }, ctx).plan);
      const times = lf.tableSeconds(plan, { imprints: 25 });
      const selected = lf.experimentsOf(plan).reduce((sum, e) => sum + times.cells[e.cell][e.model], times.fixed);
      expect(Math.abs(selected - lf.estimateRemaining(plan, { stepIndex: 0, progress: { imprints: 25 } }))).toBeLessThanOrEqual(3);
      const [first] = times.cells;
      expect(first['face-api']).toBeGreaterThan(first['scrfd-arcface']);
      expect(first['scrfd-arcface']).toBeGreaterThan(first['yunet-sface']);
      // More patterns, more time. A measured speed replaces the default one.
      plan.cells[0].trials *= 2;
      expect(lf.tableSeconds(plan, { imprints: 25 }).cells[0]['yunet-sface']).toBeGreaterThan(first['yunet-sface'] * 1.5);
      expect(lf.tableSeconds(plan, { imprints: 25, speeds: { 'yunet-sface': 3 } }).cells[0]['yunet-sface']).toBeGreaterThan(first['face-api']);
   });
});

describe('localfuzzer core: command lines', () => {
   const paths = { video: '/data/jobs/j/video.mp4', atlasDir: '/data/jobs/j/atlas', summaryJson: '/data/jobs/j/summary.json', recipePath: (c) => `/r/${typeof c.recipe === 'string' ? c.recipe : 'custom.json'}` };

   it('maps every plan field to its fuzzer option', () => {
      const { plan } = lf.normalisePlan({
         gpu: true,
         atlas: { sampleFps: 10, bin: 15, maxImprints: 30, candidates: 4, anchorWindow: '0-2', maxGap: 1 },
         cells: [{ name: 'x', recipe: 'three-bands.json', trials: 7, seed: 5, top: 3, prune: false, count: 4, lengthCm: 6, opacity: 0.9, color: 'red', paired: false, noOverlap: true, zones: ['eyes', 'nose-cheeks'] }],
      }, ctx);
      const steps = lf.buildSteps(plan, paths);
      expect(steps.map((s) => s.kind)).toEqual(['atlas', 'trial', 'report']);
      expect(steps[0].args).toEqual(['atlas', '--video', paths.video, '--output', paths.atlasDir, '--sample-fps', '10', '--bin', '15', '--max-imprints', '30', '--candidates', '4', '--anchor-window', '0-2', '--max-gap', '1', '--gpu']);
      expect(steps[1].args).toEqual(['trial', '--atlas', '/data/jobs/j/atlas/pose-atlas.json', '--recipe', '/r/three-bands.json', '--trials', '7', '--seed', '5', '--top', '3', '--no-prune', '--count', '4', '--length', '6', '--opacity', '0.9', '--color', 'red', '--no-overlap', '--zones', 'eyes,nose-cheeks', '--gpu']);
      expect(steps[2].args).toEqual(['report', '--atlas', '/data/jobs/j/atlas/pose-atlas.json', '--summary-json', paths.summaryJson]);
   });

   it('gives one run to each model of a recipe, with the same patterns', () => {
      const { plan } = lf.normalisePlan({ cells: [{ name: 'x', trials: 7, seed: 5, top: 3, models: ['face-api', 'yunet-sface'] }] }, ctx);
      const [, first, second] = lf.buildSteps(plan, paths);
      expect([first, second].map((s) => [s.kind, s.cell, s.model])).toEqual([['trial', 0, 'face-api'], ['trial', 0, 'yunet-sface']]);
      expect(first.args).not.toContain('--engine');
      expect(second.args).toEqual(['trial', '--engine', 'yunet-sface', '--atlas', '/data/jobs/j/atlas/pose-atlas.json', '--recipe', '/r/three-bands.json', '--trials', '7', '--seed', '5', '--top', '3', '--paired']);
   });

   it('passes the prune options and --paired when set', () => {
      const { plan } = lf.normalisePlan({ cells: [{ recipe: 'three-bands.json', pruneSubset: 16, pruneMargin: 0.1, palette: 'any-colour' }] }, ctx);
      const args = lf.buildSteps(plan, paths)[1].args;
      expect(args).toEqual(expect.arrayContaining(['--prune-subset', '16', '--prune-margin', '0.1', '--palette', 'any-colour', '--paired']));
      expect(args).not.toContain('--no-prune');
      expect(lf.commandLine(['trial', '--color', 'rgb(1, 2, 3)'])).toBe("node scripts-dev/ghostyle-fuzz.cjs trial --color 'rgb(1, 2, 3)'");
   });
});

describe('localfuzzer core: progress and time', () => {
   it('reads the fuzzer progress lines', () => {
      expect(lf.parseLogLine('[   41.5s] scanned 350/477 frames, face in 350')).toEqual({ type: 'scan', done: 350, total: 477 });
      expect(lf.parseLogLine('[  99.4s] face-api on candidates 20/49')).toEqual({ type: 'candidates', done: 20, total: 49 });
      expect(lf.parseLogLine('imprints : 15  yaw -20..17°')).toEqual({ type: 'imprints', imprints: 15 });
      expect(lf.parseLogLine('[    3.0s] atlas loaded: 27 imprints')).toEqual({ type: 'imprints', imprints: 27 });
      expect(lf.parseLogLine('[   71.0s] trial 1/2 seed 7: escape 40.0% (lost 13.3% + descriptor 26.7%)  worst 0.2172  coverage 10.6%  (33.5 s)'))
         .toEqual({ type: 'trial', done: 1, total: 2, seed: 7, pruned: false, escape: 0.4, seconds: 33.5 });
      expect(lf.parseLogLine('[  171.0s] trial 30/400 seed 30: pruned after 12 imprints  (14.2 s)'))
         .toEqual({ type: 'trial', done: 30, total: 400, seed: 30, pruned: true, evaluated: 12, seconds: 14.2 });
      expect(lf.parseLogLine('[    5.2s] scrfd-arcface trial 1/6 seed 1: face found in 8 of 9 poses, recognised in 7  coverage 14.1%  (1.2 s)'))
         .toEqual({ type: 'trial', model: 'scrfd-arcface', done: 1, total: 6, seed: 1, evaluated: 9, seconds: 1.2 });
      expect(lf.parseLogLine('[   75.3s] materialising 5 trial(s)')).toEqual({ type: 'materialise', count: 5 });
      expect(lf.parseLogLine('anything else')).toBeNull();
   });

   it('measures seconds per evaluation and the cost of pruned trials', () => {
      const st = {};
      lf.applyProgress(st, { type: 'imprints', imprints: 20 });
      for (let i = 0; i < 4; i += 1) lf.applyProgress(st, { type: 'trial', done: i + 1, total: 10, pruned: false, seconds: 40 });
      lf.applyProgress(st, { type: 'trial', done: 5, total: 10, pruned: true, evaluated: 10, seconds: 20 });
      expect(st.evals).toBe(90);
      expect(lf.secondsPerEval(st)).toBeCloseTo(180 / 90);
      expect(st.costShare).toBeCloseTo(4.5);
      expect(lf.secondsPerEval({})).toBe(lf.DEFAULT_SECONDS_PER_EVAL);
   });

   it('keeps the speed of each model apart', () => {
      const st = {};
      for (let i = 0; i < 4; i += 1) lf.applyProgress(st, { type: 'trial', model: 'yunet-sface', done: i + 1, total: 4, evaluated: 10, seconds: 1 });
      expect(lf.secondsPerEval(st, 'yunet-sface')).toBeCloseTo(0.1);
      expect(lf.secondsPerEval(st)).toBe(lf.DEFAULT_SECONDS_PER_EVAL);
      expect(lf.secondsPerEval({}, 'yunet-sface', lf.measuredSpeeds(st))).toBeCloseTo(0.1);
      expect(st.current).toEqual({ phase: 'trial', done: 4, total: 4 });
   });

   it('adds the time of the search to a makeup row', () => {
      const seconds = (recipe) => lf.tableSeconds({ atlas: lf.ATLAS_DEFAULTS, cells: [{ ...lf.CELL_DEFAULTS, recipe, trials: 10 }] }, { imprints: 10 }).cells[0]['face-api'];
      const paint = seconds('three-bands.json');
      expect(seconds('natural-makeup.json')).toBe(paint + 300);
      expect(seconds(recipes['natural-makeup.json'])).toBe(paint + 300);
      expect(seconds('natural-makeup-random.json')).toBe(paint + 50);
   });

   it('estimates less time as the job advances, and nothing for finished cells', () => {
      const plan = lf.presetPlan('quick');
      const imprints = lf.expectedImprints(plan);
      const before = lf.estimateRemaining(plan, { stepIndex: 0, progress: {} }, 30);
      const afterAtlas = lf.estimateRemaining(plan, { stepIndex: 1, progress: { imprints } }, 30);
      const midway = lf.estimateRemaining(plan, { stepIndex: 2, progress: { imprints, current: { phase: 'trial', done: 15, total: 30 } } }, 30);
      expect(before).toBeGreaterThan(afterAtlas);
      expect(afterAtlas).toBeGreaterThan(midway);
      // Deep is the longest preset, Quick the shortest
      const at = { stepIndex: 1, progress: { imprints: 25 } };
      expect(lf.estimateRemaining(lf.presetPlan('deep'), at)).toBeGreaterThan(lf.estimateRemaining(lf.presetPlan('standard'), at));
      expect(lf.estimateRemaining(lf.presetPlan('standard'), at)).toBeGreaterThan(lf.estimateRemaining(lf.presetPlan('quick'), at));
      expect(lf.formatDuration(7500)).toBe('2 h 05 min');
      // expected imprints follow the bin size and the cap
      expect(lf.expectedImprints(lf.presetPlan('standard'))).toBe(25);
      expect(lf.expectedImprints(lf.presetPlan('quick'))).toBe(11);
      expect(lf.expectedImprints({ atlas: { bin: 5, maxImprints: 60 } })).toBe(60);
      expect(lf.formatDuration(40)).toBe('40 s');
   });
});
