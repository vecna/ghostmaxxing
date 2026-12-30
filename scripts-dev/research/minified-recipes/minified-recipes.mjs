#!/usr/bin/env node
/**
 * Can a recipe of the Ghostyle Fuzzer have the same effect with less paint?
 *
 *   node scripts-dev/research/minified-recipes/minified-recipes.mjs select  --engine <id>
 *   node scripts-dev/research/minified-recipes/minified-recipes.mjs choose
 *   node scripts-dev/research/minified-recipes/minified-recipes.mjs confirm --engine <id>
 *   node scripts-dev/research/minified-recipes/minified-recipes.mjs analyse
 *
 * `select` measures the original recipes and the candidates of `design.json`.
 * `choose` applies the rule and writes `results/choice.json`. `confirm`
 * measures the original and the chosen recipes on other faces. `analyse` writes
 * `results/results.json`. Each measurement is on the disk at once: the same
 * command continues a run that stopped. `--dataset <folder>` is the face set,
 * `--faces <n>` a smaller run, `--output <folder>` another folder.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { ENGINE_IDS, getEngine } from '../../recognition-models/engines.mjs';
import { ASSETS, checkModels } from '../../recognition-models/models.mjs';
import { choose, compare, confirmed, describeRecipe, selectFaces, variant } from './core.mjs';

const { startStaticServer } = createRequire(import.meta.url)('../../static-server.cjs');
const FOLDER = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(FOLDER, '..', '..', '..');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const design = readJson(path.join(FOLDER, 'design.json'));
const original = (name) => readJson(path.join(ROOT, 'scripts-dev/ghostyle-fuzz/recipes', `${name}.json`));
const log = (text) => process.stderr.write(`${new Date().toISOString().slice(11, 19)} ${text}\n`);
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

function parseArgs([command, ...rest]) {
   const options = { command, output: path.join(FOLDER, 'results'), dataset: path.resolve(ROOT, '..', design.faceSet.path) };
   for (let i = 0; i < rest.length; i += 2) {
      const [name, value] = [rest[i], rest[i + 1]];
      if (value === undefined) throw new Error(`${name} needs a value`);
      if (name === '--engine') options.engine = getEngine(value).id;
      else if (name === '--faces') options.faces = Number(value);
      else if (name === '--dataset' || name === '--output') options[name.slice(2)] = path.resolve(value);
      else throw new Error(`unknown option ${name}`);
   }
   return options;
}

async function openPage(dataset, engine) {
   const server = await startStaticServer();
   const executablePath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((file) => file && fs.existsSync(file));
   const browser = await chromium.launch({ headless: true, executablePath, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader'] });
   const page = await browser.newPage();
   await page.route('**/__faces/**', (route) => {
      const match = /\/__faces\/([\w-]+)\/([\w-]+)\.jpg$/.exec(new URL(route.request().url()).pathname);
      return match ? route.fulfill({ path: path.join(dataset, 'faces', match[1], `${match[2]}.jpg`) }) : route.abort();
   });
   await page.goto(`${server.baseUrl}/scripts-dev/research/minified-recipes/harness.html`);
   await page.waitForFunction(() => window.mrReady, null, { timeout: 60000 });
   const call = (name, arg) => page.evaluate(([fn, value]) => window.mr[fn](value), [name, arg]);
   await call('init', { engine });
   return { call, version: browser.version(), close: async () => { await browser.close(); await server.close(); } };
}

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

/** The rows of a file. A part of a line at the end (a run that stopped) goes away. */
function readRows(file) {
   const text = fs.readFileSync(file, 'utf8');
   const [head, ...rows] = text.slice(0, text.lastIndexOf('\n') + 1).split('\n').filter(Boolean).map((line) => JSON.parse(line));
   return { head, rows };
}

/** Measure `recipes` (id: normalised recipe) on the faces of one group. */
async function measureGroup(options, group, recipes) {
   if (!options.engine) throw new Error(`${options.command} needs --engine: ${ENGINE_IDS.join(', ')}`);
   const engine = getEngine(options.engine);
   const file = path.join(options.output, `${group}.${engine.id}.ndjson`);
   const head = { group, engine: engine.id, threshold: engine.matchThreshold, plan: hash([design.faceSet, design.poses, design.patternsForEachFace, design.firstSeed, recipes]), models: checkModels(engine.id, { folders: [ASSETS] }) };
   const page = await openPage(options.dataset, engine.id);
   const done = new Set();
   if (fs.existsSync(file)) {
      const saved = readRows(file);
      for (const key of ['plan', 'threshold']) if (saved.head[key] !== head[key]) throw new Error(`${file} has another ${key}. Move it to start again`);
      fs.writeFileSync(file, `${[saved.head, ...saved.rows].map((row) => JSON.stringify(row)).join('\n')}\n`);
      for (const row of saved.rows) done.add(`${row.face}|${row.recipe}|${row.seed}`);
   } else {
      fs.mkdirSync(options.output, { recursive: true });
      fs.writeFileSync(file, `${JSON.stringify({ ...head, browser: page.version, date: new Date().toISOString().slice(0, 10) })}\n`);
   }
   const faces = selectFaces(readJson(path.join(options.dataset, 'dataset.json')).identities.map(({ id }) => id), design.faceSet)[group];
   const started = Date.now();
   let added = 0;
   try {
      for (const [f, face] of faces.slice(0, options.faces).entries()) {
         const jobs = [{ recipe: 'clean', seed: 0 }];
         for (let k = 0; k < design.patternsForEachFace; k += 1) for (const recipe of Object.keys(recipes)) jobs.push({ recipe, seed: design.firstSeed[group] + f * 100 + k });
         const missing = jobs.filter((job) => !done.has(`${face}|${job.recipe}|${job.seed}`));
         if (!missing.length) continue;
         await page.call('loadFace', { poses: Object.fromEntries(design.poses.map((pose) => [pose, `/__faces/${face}/${pose}.jpg`])) });
         for (const { recipe, seed } of missing) {
            const row = await page.call('measure', recipe === 'clean' ? {} : { recipe: recipes[recipe], seed });
            fs.appendFileSync(file, `${JSON.stringify({ face, recipe, seed, ...row })}\n`);
            added += 1;
         }
         log(`${group} ${engine.id} ${f + 1}/${faces.length}: ${added} patterns, ${((Date.now() - started) / 60000).toFixed(1)} min`);
      }
   } finally { await page.close(); }
}

/** The recipes of the selection: `<name>#0` is the original, `<name>#<n>` the candidate n of the design. */
export function selectionRecipes() {
   return Object.fromEntries(Object.entries(design.recipes).flatMap(([name, changes]) => [{}, ...changes].map((change, i) => [`${name}#${i}`, variant(original(name), change)])));
}

/** For each model, the comparison of a recipe with its original. */
function comparisonsOf(runs, id, base) {
   return Object.fromEntries(Object.entries(runs).map(([engine, { head, rows }]) => [engine, compare(rows.filter((row) => row.recipe === id), rows.filter((row) => row.recipe === base), head.threshold, design.bootstrap)]));
}

const readRuns = (folder, group) => Object.fromEntries(ENGINE_IDS.map((engine) => [engine, readRows(path.join(folder, `${group}.${engine}.ndjson`))]));
const describeAll = (runs, id) => Object.fromEntries(Object.entries(runs).map(([engine, { head, rows }]) => [engine, describeRecipe(rows.filter((row) => row.recipe === id), head.threshold)]));

/** The choice of each recipe, from the measurements of the selection. */
export function chooseAll(folder) {
   const runs = readRuns(folder, 'select');
   const coverageOf = (id) => mean(Object.values(runs)[0].rows.filter((row) => row.recipe === id).map((row) => row.coverage));
   return Object.fromEntries(Object.entries(design.recipes).map(([name, changes]) => {
      const base = `${name}#0`;
      const items = changes.map((change, i) => ({ change, coverage: coverageOf(`${name}#${i + 1}`), comparisons: comparisonsOf(runs, `${name}#${i + 1}`, base), models: describeAll(runs, `${name}#${i + 1}`) }));
      const chosen = { light: choose(items, coverageOf(base), design.selection.tolerance)?.change ?? null, careful: choose(items, coverageOf(base))?.change ?? null };
      return [name, { originalCoverage: coverageOf(base), original: describeAll(runs, base), chosen, candidates: items }];
   }));
}

async function main() {
   const options = parseArgs(process.argv.slice(2));
   const choiceFile = path.join(options.output, 'choice.json');
   if (options.command === 'select') return measureGroup(options, 'select', selectionRecipes());
   if (options.command === 'choose') {
      const choice = chooseAll(options.output);
      fs.writeFileSync(choiceFile, `${JSON.stringify(Object.fromEntries(Object.entries(choice).map(([name, { chosen }]) => [name, chosen])), null, 3)}\n`);
      for (const [name, { originalCoverage, chosen, candidates }] of Object.entries(choice)) {
         process.stdout.write(`\n${name}: original paints ${(originalCoverage * 100).toFixed(1)}%\n`);
         for (const { change, coverage, comparisons } of candidates) process.stdout.write(`${change === chosen.light ? 'light  ' : change === chosen.careful ? 'careful' : '       '} ${(coverage * 100).toFixed(1)}% ${Object.entries(comparisons).map(([engine, c]) => `${engine} ${c.difference >= 0 ? '+' : ''}${c.difference.toFixed(3)} (se ${c.standardError.toFixed(3)})`).join('  ')}  ${JSON.stringify(change)}\n`);
      }
      return undefined;
   }
   const choice = fs.existsSync(choiceFile) ? readJson(choiceFile) : null;
   if (!choice) throw new Error('commands: select, choose, confirm, analyse. Run select and choose first');
   if (options.command === 'confirm') {
      const recipes = Object.fromEntries(Object.entries(choice).flatMap(([name, versions]) => [[name, variant(original(name))], ...Object.entries(versions).filter(([, change]) => change).map(([version, change]) => [`${name}/${version}`, variant(original(name), change)])]));
      return measureGroup(options, 'confirm', recipes);
   }
   if (options.command !== 'analyse') throw new Error('commands: select, choose, confirm, analyse');
   const runs = readRuns(options.output, 'confirm');
   const results = { design: { ...design, recipes: undefined }, selection: chooseAll(options.output), confirmation: {} };
   for (const [name, versions] of Object.entries(choice)) {
      const tested = Object.fromEntries(Object.entries(versions).filter(([, change]) => change).map(([version, change]) => {
         const comparisons = comparisonsOf(runs, `${name}/${version}`, name);
         return [version, { change, confirmed: confirmed(comparisons, design.confirmation.margin), models: describeAll(runs, `${name}/${version}`), comparisons }];
      }));
      results.confirmation[name] = { minified: ['light', 'careful'].find((version) => tested[version]?.confirmed) ?? null, original: describeAll(runs, name), tested };
   }
   results.clean = Object.fromEntries(Object.entries(runs).map(([engine, { head, rows }]) => [engine, describeRecipe(rows.filter((row) => row.recipe === 'clean'), head.threshold)]));
   fs.writeFileSync(path.join(options.output, 'results.json'), `${JSON.stringify(results, null, 1)}\n`);
   for (const [name, r] of Object.entries(results.confirmation)) for (const [version, t] of Object.entries(r.tested)) {
      process.stdout.write(`\n${name} ${version} ${JSON.stringify(t.change)}: ${t.confirmed ? 'confirmed' : 'NOT confirmed'}${r.minified === version ? ', this is the minified recipe' : ''}\n`);
      for (const engine of ENGINE_IDS) {
         const [a, b, c] = [r.original[engine], t.models[engine], t.comparisons[engine]];
         process.stdout.write(`  ${engine}: area ${(a.coverage.mean * 100).toFixed(1)}% > ${(b.coverage.mean * 100).toFixed(1)}%, effect ${a.effect} > ${b.effect}, difference ${c.difference} [${c.interval}], not recognised ${a.notRecognised} > ${b.notRecognised} of ${a.images}, each pose ${a.worksInEachPose} > ${b.worksInEachPose} of ${a.patterns}\n`);
      }
   }
   return undefined;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
   main().catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
}
