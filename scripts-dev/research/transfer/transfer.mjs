#!/usr/bin/env node
/**
 * Research on the transfer of a pattern from one recognition model to another
 * one: how much paint is necessary, and where, for an effect on models that
 * are not face-api?
 *
 * The face set is the synthetic one of the research on false positives
 * (`../gstmxx-backend/storage/research/false-positives/v0.1`, 98 generated
 * faces). `protocol.json` has two fixed groups of identities. The search
 * reads the search group only. The numbers of the report come from the test
 * group only.
 *
 * Each command saves each measurement at once, in
 * `scratch/research-transfer/measures.<engine>.ndjson`. A command that stops
 * can start again: it does not measure a pattern two times. Two commands with
 * different areas can run at the same time for one engine.
 *
 * Usage, in this order:
 *   node scripts-dev/research/transfer/transfer.mjs split
 *   node scripts-dev/research/transfer/transfer.mjs area
 *   node scripts-dev/research/transfer/transfer.mjs passes
 *   node scripts-dev/research/transfer/transfer.mjs search --engine <id> [--areas 60,90]
 *   node scripts-dev/research/transfer/transfer.mjs rerank --engine <id>
 *   node scripts-dev/research/transfer/transfer.mjs cross --engine <id>
 *   node scripts-dev/research/transfer/transfer.mjs thresholds --engine <id> [--models-dir <folder>]
 *   node scripts-dev/research/transfer/transfer.mjs candidates
 *   node scripts-dev/research/transfer/transfer.mjs test --engine <id> [--stage 1|2] [--searched-by <id,id>] [--models-dir <folder>]
 *   node scripts-dev/research/transfer/transfer.mjs painted
 *   node scripts-dev/research/transfer/transfer.mjs analyse
 *   node scripts-dev/research/transfer/transfer.mjs figure
 *
 * The engines of the search are face-api, yunet-sface and scrfd-arcface
 * (`scripts-dev/recognition-models`). The engine `buffalo-l` is for
 * `thresholds` and `test` only. Its files are not in the repository:
 * `--models-dir` is a folder with `det_10g.onnx` and `w600k_r50.onnx` of the
 * release v0.7 of InsightFace. The licence permits non-commercial research
 * only. Do not copy the files to the repository.
 *
 * Everything runs in a headless Chromium on `harness.html`. No image and no
 * template leaves the computer. The report is `tutorials/research-transfer.md`.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { stringifyGhostyle } from '../../../lab-js/ghostyle-format.mjs';
import { LANDMARK_SETS } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { ENGINES } from '../../recognition-models/engines.mjs';
import { ASSETS, checkModels } from '../../recognition-models/models.mjs';
import * as core from './transfer-core.mjs';

const FOLDER = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(FOLDER, '..', '..', '..');
const HARNESS_PATH = '/scripts-dev/research/transfer/harness.html';
const DEFAULT_DATASET = path.resolve(ROOT, '..', 'gstmxx-backend', 'storage', 'research', 'false-positives', 'v0.1');
const DEFAULT_OUT = path.join(ROOT, 'scratch', 'research-transfer');
const FILES = {
   protocol: path.join(FOLDER, 'protocol.json'),
   areaMap: path.join(FOLDER, 'area-map.json'),
   calibration: path.join(FOLDER, 'calibration.json'),
   recipes: path.join(FOLDER, 'recipes'),
   candidates: path.join(FOLDER, 'candidates'),
   summary: path.join(FOLDER, 'results', 'summary.json'),
};
const COMMANDS = ['split', 'area', 'passes', 'search', 'rerank', 'cross', 'thresholds', 'candidates', 'test', 'painted', 'analyse', 'figure'];
/** The short name of each search engine in the id of a pattern. */
const SHORT = { 'face-api': 'faceapi', 'yunet-sface': 'sface', 'scrfd-arcface': 'arcface' };
const FRONT = 'front';

const T0 = Date.now();
function progress(message) {
   process.stderr.write(`[${((Date.now() - T0) / 1000).toFixed(1).padStart(7)}s] ${message}\n`);
}
function out(line = '') { process.stdout.write(`${line}\n`); }
// A reader that closes the output early, such as `head`, is not an error.
process.stdout.on('error', (error) => { if (error.code !== 'EPIPE') throw error; });
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
function writeJson(file, value) {
   fs.mkdirSync(path.dirname(file), { recursive: true });
   fs.writeFileSync(file, `${JSON.stringify(value, null, 1)}\n`);
}
const display = (file) => path.relative(ROOT, file).split(path.sep).join('/');

function usage() {
   return `
research-transfer

How much paint is necessary, and where, for an effect on models that are not face-api?

Usage:
  node scripts-dev/research/transfer/transfer.mjs <command> [options]

Commands, in the order of the research:
  split        Write the two groups of identities to protocol.json. It refuses to change them.
  area         Measure the area of each mesh triangle on the search group, in cm²: area-map.json.
  passes       face-api: check that one run of the detector gives the result of the two passes of the tools.
  search       Measure the random patterns and run the guided search, with one engine.
  rerank       Measure the three best patterns of each search on the validation images.
  cross        Measure the selected pattern of each search with one more engine, on the validation images.
  thresholds   Measure the clean images of the search group: the false match rate, and the threshold of buffalo-l.
  candidates   Select one pattern for each area and write its Ghostyle to candidates/.
  test         Measure the test group. Stage 1: clean images, candidates and reference Ghostyles.
               Stage 2: the selected pattern of each search.
  painted      Measure the painted area of the candidates and of the reference Ghostyles, in cm².
  analyse      Calculate the tables: results/summary.json.
  figure       Draw the candidates on the map of the face: results/candidates.svg. It also writes painted
               images of one generated face to the output folder, which are not for the repository.

Options:
  --engine <id>         face-api, yunet-sface, scrfd-arcface, or buffalo-l (thresholds and test only)
  --areas <a,b>         search: the painted areas of this run, in cm². Default: all the areas of the recipes
  --stage <1|2>         test: the stage. Default: 1
  --searched-by <a,b>   test, stage 2: only the patterns of the searches with these engines, before the
                        searches of the other engines end. Default: all the search engines
  --models-dir <folder> The folder with the two files of buffalo-l
  --dataset <folder>    The face set. Default: ${display(DEFAULT_DATASET)}
  --out <folder>        The folder of the measurements. Default: ${display(DEFAULT_OUT)}
  --evaluations <n>     search: fewer patterns for each search, for a short trial. Use another --out with it.
  --help                Show this text
`.trim();
}

function parseArgs(argv) {
   const options = { command: argv[0], dataset: DEFAULT_DATASET, out: DEFAULT_OUT, stage: 1 };
   for (let i = 1; i < argv.length; i += 1) {
      const arg = argv[i];
      const value = () => {
         i += 1;
         if (i >= argv.length) throw new Error(`${arg} needs a value`);
         return argv[i];
      };
      if (arg === '--engine') options.engine = value();
      else if (arg === '--areas') options.areas = value().split(',').map(Number);
      else if (arg === '--stage') options.stage = Number(value());
      else if (arg === '--searched-by') options.searchedBy = value().split(',');
      else if (arg === '--models-dir') options.modelsDir = path.resolve(value());
      else if (arg === '--dataset') options.dataset = path.resolve(value());
      else if (arg === '--out') options.out = path.resolve(value());
      else if (arg === '--evaluations') options.evaluations = Number(value());
      else if (arg === '--help' || arg === '-h') options.help = true;
      else throw new Error(`unknown option ${arg}`);
   }
   return options;
}

// ---------------------------------------------------------------------------
// Protocol, recipes and patterns
// ---------------------------------------------------------------------------

/** All that a command needs to know before it opens a browser. */
function loadContext(options, { needs = [] } = {}) {
   const protocol = readJson(FILES.protocol);
   const dataset = readJson(path.join(options.dataset, 'dataset.json'));
   if (dataset.version !== protocol.faceSet || !dataset.synthetic) throw new Error(`the face set must be the synthetic set ${protocol.faceSet}`);
   const uv = readJson(path.join(ROOT, 'data', 'face_canonical_uv.json'));
   const ctx = { options, protocol, dataset, uv, poses: dataset.poses.map((pose) => pose.key).filter((key) => key !== FRONT) };
   if (needs.includes('split') && !protocol.split) throw new Error('protocol.json has no groups. Run: transfer.mjs split');
   if (needs.includes('lattice')) {
      if (!fs.existsSync(FILES.areaMap)) throw new Error('area-map.json is not there. Run: transfer.mjs area');
      const { triangleCm2 } = readJson(FILES.areaMap);
      const size = protocol.grid.columns * protocol.grid.pixelsPerCell;
      ctx.lattice = core.buildLattice(core.areaRaster(uv.uv, uv.triangles, triangleCm2, size), size, protocol.grid);
      ctx.recipes = fs.readdirSync(FILES.recipes).filter((file) => file.endsWith('.json')).sort()
         .map((file) => ({ ...readJson(path.join(FILES.recipes, file)), file }));
      for (const recipe of ctx.recipes) {
         if (options.evaluations) Object.assign(recipe, { evaluations: options.evaluations, first: Math.max(2, Math.round(options.evaluations / 3)), children: Math.max(1, Math.round(options.evaluations / 6)) });
      }
   }
   return ctx;
}

const pairKeys = ([identity, pose]) => [`${identity}/${pose}`, `${identity}/${FRONT}`];
const imageUrl = (key) => `/__faces/faces/${key}.jpg`;
const pad = (n) => String(n).padStart(3, '0');

/** The pairs of one set of images: `[probe key, reference key]`. */
function pairsOf(ctx, set) {
   const pairs = ctx.protocol.split[set];
   if (!pairs) throw new Error(`protocol.json has no set ${set}`);
   return pairs.map(pairKeys);
}

/** The cells that a recipe can paint. Null: all the cells. */
function allowedCells(ctx, recipe) {
   if (recipe.mode !== 'centre') return null;
   return new Set(core.centreCells(ctx.lattice, { ...core.centreOfFace(ctx.uv.uv), cm2: recipe.areaCm2 * recipe.centreFactor }));
}

const recipeOf = (ctx, mode, areaCm2) => {
   const recipe = ctx.recipes.find((item) => item.mode === mode && item.areaCm2 === areaCm2);
   if (!recipe) throw new Error(`no recipe for ${mode} with ${areaCm2} cm²`);
   return recipe;
};

/** The random pattern `n` of a recipe. A guided search starts with the random patterns of the same area. */
function randomPatternOf(ctx, recipe, n) {
   const source = recipe.mode === 'guided' ? recipeOf(ctx, 'random', recipe.areaCm2) : recipe;
   const seed = core.seedOf(`${source.areaCm2}|${source.mode}|${n}`, ctx.protocol.seed);
   const states = core.randomPattern(seed, ctx.lattice, { areaCm2: source.areaCm2, allowed: allowedCells(ctx, source), patches: source.patches });
   return { id: `rt-${source.areaCm2}-${source.mode}-${pad(n)}`, states, method: source.mode === 'centre' ? 'random-centre' : 'random' };
}

const ghostyleText = (ctx, pattern) => JSON.stringify(core.patternGhostyle({ ...pattern, lattice: ctx.lattice, uv: ctx.uv.uv, colours: ctx.protocol.colours }));

function thresholdOf(engineId) {
   if (ENGINES[engineId]) return ENGINES[engineId].matchThreshold;
   const calibration = fs.existsSync(FILES.calibration) ? readJson(FILES.calibration) : null;
   const entry = calibration && calibration.engines[engineId];
   if (!entry || !entry.threshold) throw new Error(`no threshold for ${engineId}. Run: transfer.mjs thresholds --engine scrfd-arcface, then --engine ${engineId}`);
   return entry.threshold;
}

// ---------------------------------------------------------------------------
// Measurements on the disk
// ---------------------------------------------------------------------------

/** The measurements of one engine: one line for each pattern and each set of images. */
function openLog(options, engineId) {
   const file = path.join(options.out, `measures.${engineId}.ndjson`);
   const rows = new Map();
   if (fs.existsSync(file)) {
      for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
         if (!line.trim()) continue;
         let entry;
         try { entry = JSON.parse(line); } catch { continue; } // a line that a stop cut
         rows.set(`${entry.p}|${entry.s}`, entry.rows);
      }
   }
   return {
      file,
      get: (pattern, set) => rows.get(`${pattern}|${set}`) ?? null,
      add(pattern, set, measured, ms) {
         fs.mkdirSync(path.dirname(file), { recursive: true });
         fs.appendFileSync(file, `${JSON.stringify({ p: pattern, s: set, rows: measured, ms, at: new Date().toISOString() })}\n`);
         rows.set(`${pattern}|${set}`, measured);
      },
      /** Read again what another command wrote in the meantime. */
      size: () => rows.size,
   };
}

/** The patterns of a search, to read them again without the search: one line for each pattern. */
function notePattern(options, entry) {
   const file = path.join(options.out, 'patterns.ndjson');
   fs.mkdirSync(path.dirname(file), { recursive: true });
   fs.appendFileSync(file, `${JSON.stringify(entry)}\n`);
}

// ---------------------------------------------------------------------------
// Browser
// ---------------------------------------------------------------------------

const MIME = {
   '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
   '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png',
   '.wasm': 'application/wasm', '.task': 'application/octet-stream', '.onnx': 'application/octet-stream',
};

/** Serve the repository, and each mount (`/__faces/` → a folder) on a free local port. */
async function startServer(mounts) {
   const server = http.createServer((req, res) => {
      try {
         let pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
         let base = ROOT;
         for (const [prefix, dir] of Object.entries(mounts)) {
            if (pathname.startsWith(prefix)) { base = dir; pathname = pathname.slice(prefix.length - 1); break; }
         }
         const target = path.resolve(base, `.${pathname}`);
         if (!target.startsWith(base)) { res.writeHead(403).end(); return; }
         fs.stat(target, (err, stat) => {
            if (err || !stat.isFile()) { res.writeHead(404).end(); return; }
            res.writeHead(200, { 'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': 'no-store' });
            fs.createReadStream(target).pipe(res);
         });
      } catch (error) {
         res.writeHead(500).end(String(error.message));
      }
   });
   await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
   return { baseUrl: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }) };
}

function findSystemChrome() {
   if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
   if (process.platform !== 'linux') return undefined;
   return ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']
      .find((candidate) => fs.existsSync(candidate));
}

/** The engine with this id, with its files checked. */
function resolveEngine(options) {
   const id = options.engine;
   if (!id) throw new Error('this command needs --engine');
   if (id === core.LARGE_ENGINE.id) {
      if (!options.modelsDir) throw new Error(`${id} needs --models-dir, the folder with ${core.LARGE_ENGINE.models.join(' and ')}`);
      const models = core.LARGE_ENGINE.models.map((file) => {
         const target = path.join(options.modelsDir, file);
         if (!fs.existsSync(target)) throw new Error(`${file} is not in ${options.modelsDir}`);
         const sha256 = createHash('sha256').update(fs.readFileSync(target)).digest('hex');
         if (sha256 !== core.LARGE_ENGINE.sha256[file]) throw new Error(`${file} is not the file of the release v0.7 of InsightFace`);
         return { file, sha256 };
      });
      return { engine: core.LARGE_ENGINE, assetsUrl: '/__models/', mounts: { '/__models/': options.modelsDir }, models };
   }
   if (!Object.hasOwn(ENGINES, id)) throw new Error(`unknown engine ${id}`);
   const models = ENGINES[id].models.length ? checkModels(id, { folders: [ASSETS] }) : [];
   return { engine: ENGINES[id], assetsUrl: '/scripts-dev/recognition-models/assets/', mounts: {}, models };
}

/** Open the harness with one engine. `load` gives the clean images to the page, one time each. */
async function openSession(options) {
   const { engine, assetsUrl, mounts, models } = resolveEngine(options);
   const server = await startServer({ '/__faces/': options.dataset, ...mounts });
   const args = ['--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader',
      // The page needs this computer only: no request of the browser goes to another host.
      '--disable-background-networking', '--disable-component-update', '--no-first-run', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'];
   let browser;
   try {
      browser = await chromium.launch({ headless: true, executablePath: findSystemChrome(), args });
   } catch (error) {
      await server.close();
      throw new Error(`Chromium could not be started. Install Playwright's browser once with:\n  npm run prepare:e2e\n\n${String(error.message).split('\n')[0]}`);
   }
   const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
   const logs = [];
   page.on('console', (message) => { if (message.type() === 'error') logs.push(message.text().slice(0, 300)); });
   page.on('pageerror', (error) => logs.push(`[pageerror] ${error.message}`.slice(0, 300)));
   await page.goto(`${server.baseUrl}${HARNESS_PATH}`, { waitUntil: 'load' });
   await page.waitForFunction(() => Boolean(window.rtReady), null, { timeout: 60000 });
   const call = async (fn, arg) => {
      try {
         return await page.evaluate(([name, value]) => window.rt[name](value), [fn, arg]);
      } catch (error) {
         throw new Error(`${error.message.split('\n')[0]}\n  browser log: ${logs.slice(-4).join(' | ') || 'empty'}`);
      }
   };
   const info = await call('init', { engine, assetsUrl });
   progress(`harness ready: ${engine.id}, backend ${info.backend}`);
   const loaded = new Map();
   return {
      engine,
      models,
      info,
      call,
      loaded,
      async load(keys) {
         const missing = [...new Set(keys)].filter((key) => !loaded.has(key));
         for (let i = 0; i < missing.length; i += 1) {
            loaded.set(missing[i], await call('addImage', { key: missing[i], url: imageUrl(missing[i]) }));
            if ((i + 1) % 100 === 0) progress(`clean images: ${i + 1} / ${missing.length}`);
         }
      },
      close: async () => { await browser.close(); await server.close(); },
   };
}

/**
 * The rows of one pattern on one set of images: from the disk, or measured
 * and saved. `text` null is the clean image.
 */
async function measured(ctx, session, log, { id, text }, set) {
   const known = log.get(id, set);
   if (known) return known;
   const pairs = pairsOf(ctx, set);
   await session.load(pairs.flat());
   const { rows, ms } = await session.call('measure', { ghostyle: text, pairs });
   log.add(id, set, rows, ms);
   return rows;
}

// ---------------------------------------------------------------------------
// split, area
// ---------------------------------------------------------------------------

function split(options) {
   const ctx = loadContext(options);
   const { protocol, dataset, poses } = ctx;
   const made = core.splitIdentities(dataset.identities.map((identity) => identity.id), poses, { seed: protocol.seed, ...protocol.groups });
   const next = { search: made.search, test: made.test, fit: made.fit, validation: made.validation, testA: made.testA, testB: made.testB };
   if (protocol.split) {
      if (JSON.stringify(protocol.split) !== JSON.stringify(next)) throw new Error('protocol.json has other groups. The groups are fixed: do not change the seed or the face set after the first measurement');
      out('split: protocol.json has these groups already');
      return;
   }
   writeJson(FILES.protocol, { ...protocol, split: next });
   out(`split: ${next.search.length} identities for the search (${next.fit.length} images for one evaluation, ${next.validation.length} for the validation), ${next.test.length} for the test (${next.testA.length} + ${next.testB.length} images) -> ${display(FILES.protocol)}`);
}

async function area(options) {
   const ctx = loadContext(options, { needs: ['split'] });
   const session = await openSession({ ...options, engine: options.engine || 'yunet-sface' });
   try {
      const keys = ctx.protocol.split.search.map((identity) => `${identity}/${FRONT}`);
      await session.load(keys);
      const lists = [];
      for (const key of keys) {
         const list = await session.call('triangleAreas', { key });
         if (list) lists.push(list);
      }
      const scales = keys.map((key) => session.loaded.get(key).pxPerCm).filter(Boolean).sort((a, b) => a - b);
      writeJson(FILES.areaMap, {
         note: 'The area of each triangle of data/face_canonical_uv.json on a frontal face, in cm²: the mean of the frontal images of the search group. The scale is the diameter of the iris, 1.17 cm, as in the Ghostyle Fuzzer.',
         faces: lists.length,
         pixelsPerCm: { lowest: scales[0], median: scales[Math.floor(scales.length / 2)], highest: scales.at(-1) },
         triangleCm2: core.meanLists(lists).map((value) => Math.round(value * 1e4) / 1e4),
      });
      out(`area: ${lists.length} frontal images -> ${display(FILES.areaMap)}`);
   } finally {
      await session.close();
   }
}

/**
 * face-api: check that the one run of the harness gives the same result as the
 * two runs of the tools, on the first random patterns of each area.
 */
async function passes(options) {
   const ctx = loadContext(options, { needs: ['split', 'lattice'] });
   const session = await openSession({ ...options, engine: 'face-api' });
   const total = { images: 0, sameDetection: 0, largestDifference: 0, oneRunMs: 0, twoRunsMs: 0 };
   try {
      const keys = ctx.protocol.split.fit.map(([identity, pose]) => `${identity}/${pose}`);
      await session.load(keys);
      for (const recipe of ctx.recipes.filter((item) => item.mode === 'random')) {
         for (let n = 0; n < 2; n += 1) {
            const result = await session.call('checkPasses', { ghostyle: ghostyleText(ctx, randomPatternOf(ctx, recipe, n)), keys });
            for (const key of ['images', 'sameDetection', 'oneRunMs', 'twoRunsMs']) total[key] += result[key];
            total.largestDifference = Math.max(total.largestDifference, result.largestDifference);
         }
      }
   } finally {
      await session.close();
   }
   writeJson(path.join(options.out, 'passes.json'), total);
   out(`passes: ${total.images} painted images, the same detection in ${total.sameDetection}, largest difference between the two templates ${total.largestDifference}. One run: ${total.oneRunMs} ms, two runs: ${total.twoRunsMs} ms`);
}

// ---------------------------------------------------------------------------
// search
// ---------------------------------------------------------------------------

/**
 * The patterns of one search with their scores, in the order of the search.
 * Without `measure`, it stops at the first pattern that has no measurement.
 *
 * @returns {Promise<{complete: boolean, patterns: {id: string, n: number, states: Uint8Array, method: string, score: number}[]}>}
 */
async function runSearch(ctx, recipe, engineId, log, measure = null) {
   const threshold = thresholdOf(engineId);
   const patterns = [];
   const scoreOf = async (pattern) => {
      const rows = log.get(pattern.id, 'fit') ?? (measure ? await measure(pattern) : null);
      return rows ? core.searchScore(rows, threshold) : null;
   };
   if (recipe.mode !== 'guided') {
      for (let n = 0; n < recipe.evaluations; n += 1) {
         const pattern = randomPatternOf(ctx, recipe, n);
         const score = await scoreOf(pattern);
         if (score === null) return { complete: false, patterns };
         patterns.push({ ...pattern, n, score });
      }
      return { complete: true, patterns };
   }
   const search = core.guidedSearch({
      seed: core.seedOf(`${recipe.areaCm2}|guided|${engineId}`, ctx.protocol.seed),
      lattice: ctx.lattice,
      areaCm2: recipe.areaCm2,
      evaluations: recipe.evaluations,
      first: recipe.first,
      children: recipe.children,
      parents: recipe.parents,
      randomSeed: (n) => core.seedOf(`${recipe.areaCm2}|random|${n}`, ctx.protocol.seed),
   });
   let step = search.next();
   while (!step.done) {
      const { n, generation, states, from } = step.value;
      const pattern = generation === 0
         ? randomPatternOf(ctx, recipe, n)
         : { id: `rt-${recipe.areaCm2}-guided-${SHORT[engineId]}-${pad(n)}`, states, method: 'guided' };
      const fresh = !log.get(pattern.id, 'fit');
      const score = await scoreOf(pattern);
      if (score === null) return { complete: false, patterns };
      if (fresh && generation > 0) notePattern(ctx.options, { id: pattern.id, area: recipe.areaCm2, engine: engineId, n, generation, from, cells: core.patternText(states), cm2: Math.round(core.patternCm2(states, ctx.lattice) * 10) / 10 });
      patterns.push({ ...pattern, n, generation, score });
      step = search.next(score);
   }
   return { complete: true, patterns };
}

async function search(options) {
   const ctx = loadContext(options, { needs: ['split', 'lattice'] });
   if (!Object.hasOwn(SHORT, options.engine)) throw new Error(`search works with ${Object.keys(SHORT).join(', ')}. ${core.LARGE_ENGINE.id} is for the test only`);
   const log = openLog(options, options.engine);
   const session = await openSession(options);
   try {
      await measured(ctx, session, log, { id: 'clean', text: null }, 'fit');
      const recipes = ctx.recipes.filter((recipe) => !options.areas || options.areas.includes(recipe.areaCm2))
         .sort((a, b) => a.areaCm2 - b.areaCm2 || (a.mode === 'guided') - (b.mode === 'guided') || a.mode.localeCompare(b.mode));
      for (const recipe of recipes) {
         let count = 0;
         const started = Date.now();
         const { patterns } = await runSearch(ctx, recipe, options.engine, log, async (pattern) => {
            count += 1;
            return measured(ctx, session, log, { id: pattern.id, text: ghostyleText(ctx, pattern) }, 'fit');
         });
         const best = [...patterns].sort((a, b) => b.score - a.score || a.n - b.n)[0];
         progress(`${recipe.file} with ${options.engine}: ${patterns.length} patterns, ${count} measured now in ${Math.round((Date.now() - started) / 1000)} s, best score ${best.score.toFixed(3)} (${best.id})`);
      }
   } finally {
      await session.close();
   }
   out(`search: ${options.engine} -> ${display(log.file)}`);
}

// ---------------------------------------------------------------------------
// rerank, cross, candidates
// ---------------------------------------------------------------------------

/** The searches of one engine: one for each recipe. */
const searchesOf = (ctx, engineId) => ctx.recipes.map((recipe) => ({ recipe, engineId, name: `${recipe.mode}-${recipe.areaCm2}-${SHORT[engineId]}` }));

/** The best patterns of a search by the score of the search. Equal scores: the first pattern. */
const bestOf = (patterns, count) => [...patterns].sort((a, b) => b.score - a.score || a.n - b.n).slice(0, count);

/**
 * The selected pattern of one search: of the `rerank` best patterns, the one
 * with the highest score on the validation images, with the same engine.
 */
async function finalistOf(ctx, { recipe, engineId }, log, measure = null) {
   const { complete, patterns } = await runSearch(ctx, recipe, engineId, log);
   if (!complete) throw new Error(`the search ${recipe.file} with ${engineId} is not complete: ${patterns.length} of ${recipe.evaluations} patterns. Run: transfer.mjs search --engine ${engineId}`);
   const threshold = thresholdOf(engineId);
   const top = [];
   for (const pattern of bestOf(patterns, ctx.protocol.rerank)) {
      const rows = log.get(pattern.id, 'validation') ?? (measure ? await measure(pattern) : null);
      if (!rows) throw new Error(`${pattern.id} has no validation measurement with ${engineId}. Run: transfer.mjs rerank --engine ${engineId}`);
      top.push({ ...pattern, validation: core.searchScore(rows, threshold) });
   }
   top.sort((a, b) => b.validation - a.validation || b.score - a.score || a.n - b.n);
   return { ...top[0], top: top.map(({ id, score, validation }) => ({ id, fit: score, validation })) };
}

async function rerank(options) {
   const ctx = loadContext(options, { needs: ['split', 'lattice'] });
   const log = openLog(options, options.engine);
   const session = await openSession(options);
   try {
      await measured(ctx, session, log, { id: 'clean', text: null }, 'validation');
      for (const item of searchesOf(ctx, options.engine)) {
         const finalist = await finalistOf(ctx, item, log, (pattern) => measured(ctx, session, log, { id: pattern.id, text: ghostyleText(ctx, pattern) }, 'validation'));
         progress(`${item.name}: ${finalist.id}, validation score ${finalist.validation.toFixed(3)}`);
      }
   } finally {
      await session.close();
   }
   out(`rerank: ${options.engine} -> ${display(log.file)}`);
}

/** The selected patterns of all the searches of all the search engines. One pattern can come from two searches. */
async function allFinalists(ctx, engines = ctx.protocol.searchEngines) {
   const list = [];
   for (const engineId of engines) {
      const log = openLog(ctx.options, engineId);
      for (const item of searchesOf(ctx, engineId)) list.push({ ...item, finalist: await finalistOf(ctx, item, log) });
   }
   return list;
}

/** One entry for each different pattern of a list of searches. */
function distinctPatterns(finalists) {
   const byId = new Map();
   for (const { finalist, name } of finalists) {
      if (!byId.has(finalist.id)) byId.set(finalist.id, { ...finalist, searches: [] });
      byId.get(finalist.id).searches.push(name);
   }
   return [...byId.values()];
}

async function cross(options) {
   const ctx = loadContext(options, { needs: ['split', 'lattice'] });
   const patterns = distinctPatterns(await allFinalists(ctx));
   const log = openLog(options, options.engine);
   const session = await openSession(options);
   try {
      for (const pattern of patterns) await measured(ctx, session, log, { id: pattern.id, text: ghostyleText(ctx, pattern) }, 'validation');
   } finally {
      await session.close();
   }
   out(`cross: ${patterns.length} patterns with ${options.engine} -> ${display(log.file)}`);
}

/**
 * The candidate of each area: the selected pattern with the lowest share of
 * recognised validation images for the engine that recognises the most. Then
 * the second engine, then the third one, then the id.
 */
async function selectCandidates(ctx) {
   const finalists = await allFinalists(ctx);
   const logs = Object.fromEntries(ctx.protocol.searchEngines.map((id) => [id, openLog(ctx.options, id)]));
   const areas = [...new Set(ctx.recipes.map((recipe) => recipe.areaCm2))].sort((a, b) => a - b);
   return areas.map((areaCm2) => {
      const patterns = distinctPatterns(finalists.filter(({ recipe }) => recipe.areaCm2 === areaCm2)).map((pattern) => {
         const shares = {};
         for (const engineId of ctx.protocol.searchEngines) {
            const rows = logs[engineId].get(pattern.id, 'validation');
            if (!rows) throw new Error(`${pattern.id} has no validation measurement with ${engineId}. Run: transfer.mjs cross --engine ${engineId}`);
            shares[engineId] = rows.filter((row) => core.isRecognised(row, thresholdOf(engineId))).length / rows.length;
         }
         return { ...pattern, shares, order: Object.values(shares).sort((a, b) => b - a) };
      });
      patterns.sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2] - b.order[2] || a.id.localeCompare(b.id));
      return { areaCm2, candidate: patterns[0], patterns };
   });
}

const candidateId = (areaCm2) => `transfer-candidate-${areaCm2}`;

async function candidates(options) {
   const ctx = loadContext(options, { needs: ['split', 'lattice'] });
   const selected = await selectCandidates(ctx);
   fs.mkdirSync(FILES.candidates, { recursive: true });
   for (const { areaCm2, candidate, patterns } of selected) {
      const ghostyle = core.patternGhostyle({ id: candidateId(areaCm2), states: candidate.states, lattice: ctx.lattice, uv: ctx.uv.uv, colours: ctx.protocol.colours, method: candidate.method, created: ctx.protocol.date });
      fs.writeFileSync(path.join(FILES.candidates, `${ghostyle.id}.json`), stringifyGhostyle(ghostyle));
      out(`candidates: ${areaCm2} cm² -> ${ghostyle.id} is ${candidate.id} (${candidate.searches.join(', ')}), one of ${patterns.length} patterns. Validation images recognised: ${Object.entries(candidate.shares).map(([id, share]) => `${id} ${(share * 100).toFixed(0)}%`).join(', ')}`);
   }
}

// ---------------------------------------------------------------------------
// thresholds
// ---------------------------------------------------------------------------

async function thresholds(options) {
   const ctx = loadContext(options, { needs: ['split'] });
   const distancesFile = (id) => path.join(options.out, `clean-distances.${id}.json`);
   if (options.engine && !fs.existsSync(distancesFile(options.engine))) {
      const session = await openSession(options);
      try {
         const { search: identities } = ctx.protocol.split;
         const references = identities.map((identity) => `${identity}/${FRONT}`);
         const probes = identities.flatMap((identity) => [FRONT, ...ctx.poses].map((pose) => `${identity}/${pose}`));
         await session.load(probes);
         const matrix = await session.call('cleanDistances', { references, probes });
         const [same, other] = [[], []];
         matrix.forEach((row, r) => row.forEach((distance, p) => {
            if (distance === null || references[r] === probes[p]) return;
            (probes[p].split('/')[0] === identities[r] ? same : other).push(distance);
         }));
         writeJson(distancesFile(options.engine), { engine: options.engine, models: session.models, same, other });
      } finally {
         await session.close();
      }
   }
   const known = fs.existsSync(FILES.calibration) ? readJson(FILES.calibration) : { engines: {} };
   const engines = {};
   const ids = [...ctx.protocol.searchEngines, core.LARGE_ENGINE.id].filter((id) => fs.existsSync(distancesFile(id)));
   const read = Object.fromEntries(ids.map((id) => [id, readJson(distancesFile(id))]));
   for (const id of ids) {
      const { same, other, models } = read[id];
      let threshold = ENGINES[id] ? ENGINES[id].matchThreshold : null;
      let from = ENGINES[id] ? ENGINES[id].matchThresholdFrom : null;
      if (!threshold && read[ctx.protocol.thresholdLike]) {
         const rate = core.rateAt(read[ctx.protocol.thresholdLike].other, ENGINES[ctx.protocol.thresholdLike].matchThreshold);
         threshold = core.thresholdForRate(other, rate);
         from = `calculated: the largest threshold with a false match rate that is not above the one of ${ctx.protocol.thresholdLike} at ${ENGINES[ctx.protocol.thresholdLike].matchThreshold}, on the clean images of the search group`;
      }
      if (!threshold) { out(`thresholds: ${id} waits for the distances of ${ctx.protocol.thresholdLike}`); continue; }
      engines[id] = {
         threshold,
         from,
         ...(models.length && { models }),
         differentPersons: { pairs: other.length, accepted: other.filter((d) => d <= threshold).length, rate: Math.round(core.rateAt(other, threshold) * 1e5) / 1e5 },
         samePerson: { pairs: same.length, accepted: same.filter((d) => d <= threshold).length },
      };
      out(`thresholds: ${id} at ${threshold}: ${(engines[id].differentPersons.rate * 100).toFixed(2)}% of ${other.length} pairs of different persons, ${engines[id].samePerson.accepted} of ${same.length} pairs of the same person`);
   }
   writeJson(FILES.calibration, {
      note: 'Clean images of the search group: the frontal image of each identity, compared with all the images of the search group. No image of the test group.',
      ...known,
      engines: { ...known.engines, ...engines },
   });
}

// ---------------------------------------------------------------------------
// test, painted
// ---------------------------------------------------------------------------

/** The Ghostyles of the test: the candidates, and the reference Ghostyles of the gallery. */
function testGhostyles(ctx, { allowNoCandidates = false } = {}) {
   const read = (file) => fs.readFileSync(file, 'utf8');
   const list = [];
   for (const file of fs.existsSync(FILES.candidates) ? fs.readdirSync(FILES.candidates).filter((name) => name.endsWith('.json')).sort() : []) {
      list.push({ id: file.replace(/\.json$/, ''), text: read(path.join(FILES.candidates, file)), kind: 'candidate' });
   }
   if (!list.length && !allowNoCandidates) throw new Error('candidates/ is empty. Run: transfer.mjs candidates');
   for (const id of ctx.protocol.references) list.push({ id, text: read(path.join(ROOT, 'ghostyles', `${id}.json`)), kind: 'reference' });
   return list;
}

async function test(options) {
   const ctx = loadContext(options, { needs: ['split', 'lattice'] });
   // Before the candidates are there, stage 1 measures the clean images and the reference Ghostyles. Run it again after `candidates`.
   const ghostyles = options.stage === 1 ? testGhostyles(ctx, { allowNoCandidates: true }) : [];
   const finalists = options.stage === 2 ? distinctPatterns(await allFinalists(ctx, options.searchedBy)) : [];
   thresholdOf(options.engine);
   const log = openLog(options, options.engine);
   const session = await openSession(options);
   try {
      const started = Date.now();
      for (const set of ['testA', 'testB']) await measured(ctx, session, log, { id: 'clean', text: null }, set);
      if (options.stage === 1) {
         for (const ghostyle of ghostyles) {
            for (const set of ['testA', 'testB']) await measured(ctx, session, log, ghostyle, set);
            progress(`${ghostyle.id} with ${options.engine}: ${Math.round((Date.now() - started) / 1000)} s from the start`);
         }
      } else {
         for (let i = 0; i < finalists.length; i += 1) {
            await measured(ctx, session, log, { id: finalists[i].id, text: ghostyleText(ctx, finalists[i]) }, 'testA');
            if ((i + 1) % 4 === 0) progress(`${i + 1} / ${finalists.length} patterns with ${options.engine}: ${Math.round((Date.now() - started) / 1000)} s from the start`);
         }
      }
   } finally {
      await session.close();
   }
   out(`test: stage ${options.stage} with ${options.engine} -> ${display(log.file)}`);
}

async function painted(options) {
   const ctx = loadContext(options, { needs: ['split', 'lattice'] });
   const all = { id: 'all-cells', states: new Uint8Array(ctx.lattice.cells.length).fill(core.DARK), method: 'random' };
   const ghostyles = [{ id: all.id, text: ghostyleText(ctx, all), kind: 'all the cells' }, ...testGhostyles(ctx)];
   const session = await openSession({ ...options, engine: options.engine || 'yunet-sface' });
   const result = {};
   try {
      const keys = ctx.protocol.split.test.map((identity) => `${identity}/${FRONT}`);
      await session.load(keys);
      for (const ghostyle of ghostyles) {
         const values = (await session.call('paintedArea', { ghostyle: ghostyle.text, keys })).map((item) => item.cm2).filter((value) => value !== null).sort((a, b) => a - b);
         result[ghostyle.id] = { kind: ghostyle.kind, faces: values.length, mean: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 10) / 10, lowest: values[0], highest: values.at(-1) };
         out(`painted: ${ghostyle.id}: ${result[ghostyle.id].mean} cm² (${values[0]} to ${values.at(-1)}) on ${values.length} frontal images of the test group`);
      }
   } finally {
      await session.close();
   }
   writeJson(path.join(options.out, 'painted.json'), result);
}

// ---------------------------------------------------------------------------
// analyse
// ---------------------------------------------------------------------------

const percent = (share) => Math.round(share * 1000) / 10;
const roundArea = (area) => (area ? { ...area, lowest: Math.round(area.lowest * 10) / 10, highest: Math.round(area.highest * 10) / 10 } : null);

/** The images recognised and the images with a face, for one pattern, one engine and some sets. Null without all the measurements. */
function resultOf(ctx, log, engineId, patternId, sets) {
   const rows = [];
   const groups = [];
   for (const set of sets) {
      const part = log.get(patternId, set);
      if (!part) return null;
      rows.push(...part);
      groups.push(...ctx.protocol.split[set].map(([identity]) => identity));
   }
   const threshold = thresholdOf(engineId);
   const recognised = core.shareWithInterval(rows.map((row) => core.isRecognised(row, threshold)), groups, { seed: ctx.protocol.seed });
   const found = rows.filter(core.isFound).length / rows.length;
   return {
      images: recognised.n,
      identities: recognised.groups,
      recognised: percent(recognised.share),
      low: percent(recognised.low),
      high: percent(recognised.high),
      found: percent(found),
      effect: core.hasEffect(recognised, ctx.protocol.effectLimit),
   };
}

/** Where a candidate comes from and where its paint is. */
function candidateFacts(ctx, candidate) {
   return {
      source: candidate.id,
      searches: candidate.searches,
      validationRecognised: Object.fromEntries(Object.entries(candidate.shares).map(([id, share]) => [id, percent(share)])),
      cells: core.patternText(candidate.states),
      nominalCm2: Math.round(core.patternCm2(candidate.states, ctx.lattice) * 10) / 10,
      paint: core.paintByZone(candidate.states, ctx.lattice, core.zonesOfCells(ctx.lattice, ctx.uv.uv)),
   };
}

async function analyse(options) {
   const ctx = loadContext(options, { needs: ['split', 'lattice'] });
   const { protocol } = ctx;
   const testEngines = [...protocol.searchEngines, core.LARGE_ENGINE.id];
   const logs = Object.fromEntries(testEngines.map((id) => [id, openLog(options, id)]));
   const finalists = await allFinalists(ctx);
   const selected = await selectCandidates(ctx);
   const paintedFile = path.join(options.out, 'painted.json');
   const paintedAreas = fs.existsSync(paintedFile) ? readJson(paintedFile) : {};
   const missing = [];
   const cell = (engineId, patternId, sets) => {
      const value = resultOf(ctx, logs[engineId], engineId, patternId, sets);
      if (!value) missing.push(`${patternId} with ${engineId} on ${sets.join(' and ')}`);
      return value;
   };

   // 1. Candidates and reference Ghostyles, on all the test images.
   const full = ['testA', 'testB'];
   const main = [{ id: 'clean', kind: 'no paint' }, ...testGhostyles(ctx)].map(({ id, kind }) => ({
      id,
      kind,
      paintedCm2: roundArea(paintedAreas[id]),
      ...(kind === 'candidate' && candidateFacts(ctx, selected.find(({ areaCm2 }) => candidateId(areaCm2) === id).candidate)),
      engines: Object.fromEntries(testEngines.map((engineId) => [engineId, cell(engineId, id, full)])),
   }));

   // 2. The model of the search and the model of the measurement, on the test images of set A.
   const matrix = finalists.map(({ recipe, engineId, name, finalist }) => ({
      search: name,
      mode: recipe.mode,
      areaCm2: recipe.areaCm2,
      searchEngine: engineId,
      pattern: finalist.id,
      cells: core.patternText(finalist.states),
      top: finalist.top.map(({ id, fit, validation }) => ({ id, fit: Math.round(fit * 1000) / 1000, validation: Math.round(validation * 1000) / 1000 })),
      engines: Object.fromEntries(testEngines.map((id) => [id, cell(id, finalist.id, ['testA'])])),
   }));

   // 2b. The guided search and the search in the centre against the random search: the selected patterns on set A,
   // measured with the model of the search and with the model that no search used.
   const comparisons = [];
   const recognisedOn = (engineId, patternId) => {
      const rows = logs[engineId].get(patternId, 'testA');
      return rows ? rows.map((row) => core.isRecognised(row, thresholdOf(engineId))) : null;
   };
   const groupsA = protocol.split.testA.map(([identity]) => identity);
   for (const row of matrix.filter((item) => item.mode !== 'random')) {
      const random = matrix.find((item) => item.mode === 'random' && item.areaCm2 === row.areaCm2 && item.searchEngine === row.searchEngine);
      for (const measuredWith of [row.searchEngine, core.LARGE_ENGINE.id]) {
         const [a, b] = [recognisedOn(measuredWith, row.pattern), recognisedOn(measuredWith, random.pattern)];
         if (!a || !b) continue;
         const d = core.differenceWithInterval(a, b, groupsA, { seed: protocol.seed });
         comparisons.push({ search: row.search, against: random.search, measuredWith, difference: percent(d.difference), low: percent(d.low), high: percent(d.high), images: d.n, identities: d.groups });
      }
   }

   // 2c. Each candidate against each reference Ghostyle, on all the test images, for each model.
   const againstReferences = [];
   const recognisedOnAll = (engineId, patternId) => {
      const rows = full.map((set) => logs[engineId].get(patternId, set));
      return rows.every(Boolean) ? rows.flat().map((row) => core.isRecognised(row, thresholdOf(engineId))) : null;
   };
   const groupsAll = full.flatMap((set) => protocol.split[set].map(([identity]) => identity));
   for (const candidate of main.filter((row) => row.kind === 'candidate')) {
      for (const reference of main.filter((row) => row.kind === 'reference')) {
         for (const engineId of testEngines) {
            const [a, b] = [recognisedOnAll(engineId, candidate.id), recognisedOnAll(engineId, reference.id)];
            if (!a || !b) continue;
            const d = core.differenceWithInterval(a, b, groupsAll, { seed: protocol.seed });
            againstReferences.push({ candidate: candidate.id, reference: reference.id, measuredWith: engineId, difference: percent(d.difference), low: percent(d.low), high: percent(d.high), images: d.n, identities: d.groups });
         }
      }
   }

   // 3. The smallest area with an effect on each model.
   const withEffect = main.filter((row) => row.kind === 'candidate' && testEngines.every((id) => row.engines[id] && row.engines[id].effect)).map((row) => row.id);
   const smallest = selected.map(({ areaCm2 }) => areaCm2).find((areaCm2) => withEffect.includes(candidateId(areaCm2))) ?? null;

   // 4. Search group only: do two models give the same order to the random patterns?
   const zones = core.zonesOfCells(ctx.lattice, ctx.uv.uv);
   const pools = [];
   for (const recipe of ctx.recipes.filter((item) => item.mode !== 'guided')) {
      const scores = {};
      for (const engineId of protocol.searchEngines) {
         const { complete, patterns } = await runSearch(ctx, recipe, engineId, logs[engineId]);
         if (complete) scores[engineId] = patterns.map((pattern) => pattern.score);
      }
      const ids = Object.keys(scores);
      const pairs = [];
      for (let a = 0; a < ids.length; a += 1) for (let b = a + 1; b < ids.length; b += 1) pairs.push({ engines: [ids[a], ids[b]], spearman: Math.round(core.spearman(scores[ids[a]], scores[ids[b]]) * 100) / 100 });
      const summary = Object.fromEntries(ids.map((id) => {
         const sorted = [...scores[id]].sort((x, y) => x - y);
         const fitRows = Array.from({ length: recipe.evaluations }, (_, n) => logs[id].get(randomPatternOf(ctx, recipe, n).id, 'fit'));
         const recognisedShares = fitRows.map((rows) => rows.filter((row) => core.isRecognised(row, thresholdOf(id))).length / rows.length).sort((x, y) => x - y);
         return [id, {
            patterns: sorted.length,
            scoreMedian: Math.round(sorted[Math.floor(sorted.length / 2)] * 1000) / 1000,
            scoreBest: Math.round(sorted.at(-1) * 1000) / 1000,
            recognisedMedian: percent(recognisedShares[Math.floor(recognisedShares.length / 2)]),
            recognisedLowest: percent(recognisedShares[0]),
            patternsBelowHalf: recognisedShares.filter((share) => share < 0.5).length,
         }];
      }));
      // Where the paint is and the score: the rank correlation between the score of a pattern and its painted area in each zone.
      const paint = Array.from({ length: recipe.evaluations }, (_, n) => core.paintByZone(randomPatternOf(ctx, recipe, n).states, ctx.lattice, zones));
      const where = Object.fromEntries(ids.map((id) => [id, {
         ...Object.fromEntries(Object.keys(paint[0].zones).map((zone) => [zone, Math.round(core.spearman(scores[id], paint.map((item) => item.zones[zone])) * 100) / 100])),
         dark: Math.round(core.spearman(scores[id], paint.map((item) => item.dark)) * 100) / 100,
      }]));
      pools.push({ recipe: recipe.name, mode: recipe.mode, areaCm2: recipe.areaCm2, images: protocol.split.fit.length, engines: summary, rankCorrelation: pairs, scoreAndPaint: where });
   }

   const summary = {
      note: 'The numbers of `main`, `matrix`, `comparisons`, `againstReferences` and `smallestAreaCm2` are from the test group. The numbers of `pools` are from the search group: they describe the search and they are not results.',
      tool: 'scripts-dev/research/transfer/transfer.mjs',
      date: protocol.date,
      faceSet: protocol.faceSet,
      thresholds: Object.fromEntries(testEngines.map((id) => [id, thresholdOf(id)])),
      effectLimit: protocol.effectLimit,
      allCellsPaintedCm2: roundArea(paintedAreas['all-cells']),
      lattice: { cells: ctx.lattice.cells.length, totalCm2: ctx.lattice.totalCm2, zones: core.paintByZone(new Uint8Array(ctx.lattice.cells.length).fill(core.DARK), ctx.lattice, zones).zones },
      missing,
      main,
      matrix,
      comparisons,
      againstReferences,
      smallestAreaCm2: missing.length ? 'not known: measurements are missing' : smallest,
      pools,
   };
   writeJson(FILES.summary, summary);
   out(`analyse: ${main.length} rows and ${matrix.length} searches -> ${display(FILES.summary)}${missing.length ? `. ${missing.length} measurements are missing` : ''}`);
   printTables(summary, testEngines);
}

function printTables(summary, engines) {
   const show = (value) => (value ? `${value.recognised} (${value.low} to ${value.high})` : 'not measured');
   out('');
   out(`| Pattern | Painted cm² | ${engines.join(' | ')} |`);
   out(`|---|---|${engines.map(() => '---').join('|')}|`);
   for (const row of summary.main) out(`| ${row.id} | ${row.paintedCm2 ? row.paintedCm2.mean : ''} | ${engines.map((id) => show(row.engines[id])).join(' | ')} |`);
   out('');
   out(`| Search | Pattern | ${engines.join(' | ')} |`);
   out(`|---|---|${engines.map(() => '---').join('|')}|`);
   for (const row of summary.matrix) out(`| ${row.search} | ${row.pattern} | ${engines.map((id) => show(row.engines[id])).join(' | ')} |`);
   out('');
   out(`Smallest area with an effect on each model: ${summary.smallestAreaCm2 ?? 'not found'}`);
}

// ---------------------------------------------------------------------------
// figure
// ---------------------------------------------------------------------------

/** The mesh points of the lines that show where a cell is on the face. */
const GUIDE_LINES = { 'face oval': LANDMARK_SETS.faceOval, 'left eye': LANDMARK_SETS.leftEye, 'right eye': LANDMARK_SETS.rightEye, lips: LANDMARK_SETS.lips, 'left brow': LANDMARK_SETS.leftBrow, 'right brow': LANDMARK_SETS.rightBrow };

/**
 * The candidates as a drawing of the UV map: one panel for each candidate,
 * with its dark and light cells, and the lines of the face oval, the eyes, the
 * brows and the lips. The drawing has no face.
 */
function candidateMap(ctx, list) {
   const side = 300;
   const gap = 20;
   const { columns, cells } = ctx.lattice;
   const cell = side / columns;
   const y = (v) => (1 - v) * side;
   const panels = list.map(({ id, states, cm2 }, n) => {
      const x0 = gap + n * (side + gap);
      const rects = cells.map(({ column, row }, i) => {
         const fill = states[i] === core.DARK ? ctx.protocol.colours.dark : states[i] === core.LIGHT ? ctx.protocol.colours.light : '#c9a98f';
         return `<rect x="${(x0 + column * cell).toFixed(1)}" y="${(gap + y((row + 1) / columns)).toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}" fill="${fill}" stroke="#8a6f5c" stroke-width="0.4"/>`;
      });
      const lines = Object.values(GUIDE_LINES).map((indices) => {
         const points = indices.map((i) => `${(x0 + ctx.uv.uv[i][0] * side).toFixed(1)},${(gap + y(ctx.uv.uv[i][1])).toFixed(1)}`);
         return `<polygon points="${points.join(' ')}" fill="none" stroke="#e4572e" stroke-width="1.4"/>`;
      });
      return `<g>${rects.join('')}${lines.join('')}<text x="${x0}" y="${gap + side + 18}" font-family="sans-serif" font-size="13" fill="#1a1a20">${id}: ${cm2} cm²</text></g>`;
   });
   const width = gap + list.length * (side + gap);
   const title = 'The candidates on the map of the face: dark cells, light cells and cells with no paint. The lines are the face oval, the eyes, the brows and the lips.';
   return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${side + 2 * gap + 10}" role="img" aria-label="${title}"><title>${title}</title><rect width="100%" height="100%" fill="#fffaf0"/>${panels.join('')}</svg>\n`;
}

async function figure(options) {
   const ctx = loadContext(options, { needs: ['split', 'lattice'] });
   const selected = await selectCandidates(ctx);
   const map = path.join(path.dirname(FILES.summary), 'candidates.svg');
   fs.mkdirSync(path.dirname(map), { recursive: true });
   fs.writeFileSync(map, candidateMap(ctx, selected.map(({ areaCm2, candidate }) => ({ id: candidateId(areaCm2), states: candidate.states, cm2: Math.round(core.patternCm2(candidate.states, ctx.lattice)) }))));
   out(`figure: ${display(map)}`);
   const ghostyles = testGhostyles(ctx);
   const session = await openSession({ ...options, engine: options.engine || 'yunet-sface' });
   const folder = path.join(options.out, 'figure');
   fs.mkdirSync(folder, { recursive: true });
   try {
      const identity = ctx.protocol.split.test[0];
      for (const pose of [FRONT, 'left']) {
         const key = `${identity}/${pose}`;
         await session.load([key]);
         for (const ghostyle of [{ id: 'clean', text: null }, ...ghostyles]) {
            const url = await session.call('composite', { ghostyle: ghostyle.text, key });
            fs.writeFileSync(path.join(folder, `${ghostyle.id}-${pose}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
         }
      }
   } finally {
      await session.close();
   }
   out(`figure: painted images of one generated face in ${display(folder)}. They are not for the repository.`);
}

async function main() {
   const argv = process.argv.slice(2);
   if (!argv.length || argv[0] === '--help' || argv[0] === '-h') { out(usage()); return; }
   if (!COMMANDS.includes(argv[0])) throw new Error(`unknown command ${argv[0]}. Commands: ${COMMANDS.join(', ')}`);
   const options = parseArgs(argv);
   if (options.help) { out(usage()); return; }
   const run = { split, area, passes, search, rerank, cross, thresholds, candidates, test, painted, analyse, figure }[options.command];
   await run(options);
}

main().catch((error) => {
   process.stderr.write(`research-transfer: ${error.message}\n`);
   process.exit(1);
});
