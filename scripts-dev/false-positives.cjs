#!/usr/bin/env node
/**
 * False-positive analysis: how near are different persons under face-api, and
 * what does a Ghostyle change in a search through many faces?
 *
 * The input is a face set: some identities, each with one frontal image and
 * up to eight other head poses. `measure` gives each image to the lab's own
 * face-api build, clean and with each Ghostyle painted on it. `analyse`
 * compares all the descriptors and writes the statistics. `page` writes the
 * public page with the figures. For real persons, `measure` does the two
 * steps: the descriptors stay in memory.
 *
 * Everything runs in a headless Chromium on a harness page
 * (scripts-dev/false-positives/harness.html) with the vendored face-api and
 * MediaPipe builds. No image and no descriptor leaves the computer.
 *
 * `--engine` measures with another recognition model: YuNet with SFace, or SCRFD
 * with ArcFace (scripts-dev/recognition-models). It tells if a Ghostyle has an
 * effect on more than one model. Each engine has its own files, and the files of
 * face-api keep their names.
 *
 * Usage:
 *   node scripts-dev/false-positives.cjs measure [--dataset <folder>] [--engine <id>]
 *   node scripts-dev/false-positives.cjs analyse [--dataset <folder>] [--engine <id>]
 *   node scripts-dev/false-positives.cjs page    [--dataset <folder>]
 *   node scripts-dev/false-positives.cjs probe   --dir <folder of images> --output <file.json> [--age]
 *
 * The face sets are not in this repository. There are two kinds:
 *
 *   Synthetic (format 1). The default face set is the one in the backend
 *   checkout beside this folder:
 *   ../gstmxx-backend/storage/research/false-positives/v0.1. The backend
 *   serves its pictures to the method page at
 *   /api/research/false-positives/v0.1/.
 *
 *   Real persons (format 2). An export of the backend
 *   (`npm run export:face-sets`): each identity has its own pictures with
 *   measured head angles. The folder is private. A descriptor is biometric
 *   data: `measure` keeps the descriptors in memory, calculates the statistics
 *   and writes results.public.json only (sums, rates and histograms). It saves
 *   no measurement, no row for one person and no painted picture. Below 10
 *   persons it writes no file and shows the numbers in the terminal.
 *   `page --real <results.public.json>` puts these numbers on the method page.
 *   The page never shows a real face.
 *
 * Documentation: /docs/maintain/ (section scripts) and the method page
 * /research-false-positives.html. The results describe the engine and the face
 * set that are measured. They do not describe other systems.
 *
 * History:
 *   0.1.0  2026-12-19  First version: probe, measure, analyse, page. The face
 *                      set of version 0.1 is synthetic.
 *
 * From 1.5.0 this script has the version of the package: read CHANGELOG.md.
 */

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('@playwright/test');
const { resolveGhostyles } = require('./ghostyle-list.cjs');

const { version: VERSION } = require('../package.json');
const TOOL = `false-positives ${VERSION}`;
const ROOT = path.resolve(__dirname, '..');
const HARNESS_PATH = '/scripts-dev/false-positives/harness.html';
const DEFAULT_DATASET = path.resolve(ROOT, '..', 'gstmxx-backend', 'storage', 'research', 'false-positives', 'v0.1');
const DEFAULT_PAGE = path.join(ROOT, 'research-false-positives.html');
const DEFAULT_GHOSTYLES = ['fuzz-three-bands-opaque-1044', 'fuzz-six-thin-lines-1068', 'fuzz-six-thin-lines-1058'];
const COMMANDS = ['probe', 'measure', 'analyse', 'page'];
const PUBLIC_RESULTS = 'results.public.json';
const DEFAULT_ENGINE = 'face-api';
/** The public numbers of the real persons, when they are in the repository. `page` uses this file if it is there. */
const DEFAULT_REAL = path.join(ROOT, 'data', 'false-positives', PUBLIC_RESULTS);

const T0 = Date.now();
function progress(message) {
   const seconds = ((Date.now() - T0) / 1000).toFixed(1).padStart(7);
   process.stderr.write(`[${seconds}s] ${message}\n`);
}
function out(line = '') { process.stdout.write(`${line}\n`); }
/** An error text with no decimal number: the text of a browser can have a part of a descriptor in it. */
function withoutDecimals(text) { return String(text).replace(/-?\d*\.\d{3,}(?:e[-+]?\d+)?/gi, '#'); }
function displayPath(file) {
   const relative = path.relative(ROOT, file).split(path.sep).join('/');
   // A folder of the backend checkout beside this repository keeps a short relative name.
   return relative.startsWith('../../') || path.isAbsolute(relative) ? file : relative;
}

/**
 * The URL that the method page uses for the pictures of a face set.
 * A set in the research storage of the backend is served by the backend.
 * A set in this repository is served as a plain file of the site.
 */
function imagesUrlFor(folder) {
   const parts = path.resolve(folder).split(path.sep);
   const at = parts.lastIndexOf('research');
   if (at > 0 && parts[at - 1] === 'storage' && parts.length === at + 3) return `/api/research/${parts[at + 1]}/${parts[at + 2]}`;
   const relative = path.relative(ROOT, folder).split(path.sep).join('/');
   if (relative && !relative.startsWith('..')) return `/${relative}`;
   throw new Error('the face set is not in the repository and not in storage/research of the backend. Give the URL of its pictures with --images-url');
}

function usage() {
   return `
${TOOL}

Measure how near different faces are under face-api, clean and with a Ghostyle.

Usage:
  node scripts-dev/false-positives.cjs measure [--dataset <folder>] [--engine <id>] [--ghostyles <id,id>] [--composites <n>] [--public-map]
  node scripts-dev/false-positives.cjs analyse [--dataset <folder>] [--engine <id>]
  node scripts-dev/false-positives.cjs page    [--dataset <folder>] [--real <results.public.json>|none] [--output <file.html>] [--images-url <url>]
  node scripts-dev/false-positives.cjs probe   --dir <folder> --output <file.json> [--age]

A face set of real persons needs measure only. It keeps the descriptors in memory, calculates the
statistics and writes ${PUBLIC_RESULTS}. analyse is for synthetic face sets.

Options:
  --dataset <folder>    Face set with dataset.json. Default: ${displayPath(DEFAULT_DATASET)}
  --engine <id>         measure, analyse: the recognition model. face-api (default), yunet-sface or
                        scrfd-arcface. The last two need their model files, one time:
                        node scripts-dev/recognition-models/setup.mjs <id>
                        They write measurements.<id>.json and results.<id>.json. For real persons,
                        measure writes results.<id>.public.json only.
  --ghostyles <id,id>   Ghostyle ids from ghostyles.json, or "all" for each of them. "controls" adds
                        the patterns that check the measurement: a large opaque patch, and random
                        patterns with the painted area of the Ghostyle Fuzzer.
                        "none" measures the clean images only.
                        Default: ${DEFAULT_GHOSTYLES.join(',')}
  --composites <n>      measure: also save the painted images of the first n identities. Default: 6
                        Synthetic face sets only: for real persons no painted picture is saved.
                        face-api only: the painted images are the same for each engine.
  --public-map          measure, real persons: also put the points of the descriptor map in the
                        public file (two numbers for each picture, identities in a random order).
  --real <file>         page: the public numbers of the real persons (${PUBLIC_RESULTS} from measure).
                        The page shows them beside the generated faces. "none": no real persons.
                        Default: ${displayPath(DEFAULT_REAL)}, if this file is there.
  --images-url <url>    page: the URL of the face set folder for the pictures of the page.
                        Default for the default face set: /api/research/false-positives/v0.1
  --output <file>       page: the HTML file. Default: ${displayPath(DEFAULT_PAGE)}
                        probe: the JSON file with pose, detection score and age
  --dir <folder>        probe: folder with .jpg or .png images
  --age                 probe: also estimate the age with the face-api age model
  --help                Show this text
`.trim();
}

function parseArgs(argv) {
   const options = { command: argv[0], composites: 6, age: false, engine: DEFAULT_ENGINE };
   for (let i = 1; i < argv.length; i += 1) {
      const arg = argv[i];
      const value = () => {
         i += 1;
         if (i >= argv.length) throw new Error(`${arg} needs a value`);
         return argv[i];
      };
      if (arg === '--dataset') options.dataset = path.resolve(value());
      else if (arg === '--engine') options.engine = value();
      else if (arg === '--ghostyles') options.ghostyles = value().split(',').map((s) => s.trim()).filter(Boolean);
      else if (arg === '--composites') { options.composites = Number(value()); options.compositesGiven = true; }
      else if (arg === '--public-map') options.publicMap = true;
      else if (arg === '--real') options.real = value();
      else if (arg === '--output') options.output = path.resolve(value());
      else if (arg === '--images-url') options.imagesUrl = value().replace(/\/+$/, '');
      else if (arg === '--dir') options.dir = path.resolve(value());
      else if (arg === '--age') options.age = true;
      else if (arg === '--help' || arg === '-h') options.help = true;
      else throw new Error(`unknown option ${arg}`);
   }
   return options;
}

// ---------------------------------------------------------------------------
// Static server and browser
// ---------------------------------------------------------------------------

const MIME = {
   '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
   '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
   '.wasm': 'application/wasm', '.task': 'application/octet-stream', '.tflite': 'application/octet-stream', '.map': 'application/json',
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
   return { baseUrl: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((resolve) => server.close(resolve)) };
}

function findSystemChrome() {
   if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
   if (process.platform !== 'linux') return undefined;
   return ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']
      .find((candidate) => fs.existsSync(candidate));
}

async function openHarness(baseUrl, init) {
   const args = ['--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader'];
   let browser;
   try {
      browser = await chromium.launch({ headless: true, executablePath: findSystemChrome(), args });
   } catch (error) {
      throw new Error(`Chromium could not be started. Install Playwright's browser once with:\n  npm run prepare:e2e\n\n${String(error.message).split('\n')[0]}`);
   }
   const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
   const logs = [];
   page.on('console', (message) => logs.push(`[${message.type()}] ${message.text()}`.slice(0, 300)));
   page.on('pageerror', (error) => logs.push(`[pageerror] ${error.message}`.slice(0, 300)));
   await page.goto(`${baseUrl}${HARNESS_PATH}`, { waitUntil: 'load' });
   const deadline = Date.now() + 30000;
   while (!(await page.evaluate(() => Boolean(window.fpReady)).catch(() => false))) {
      if (Date.now() > deadline) throw new Error(`the harness did not load.\n  ${logs.slice(-5).join('\n  ')}`);
      await page.waitForTimeout(250);
   }
   const call = async (fn, arg) => {
      try {
         return await page.evaluate(([name, value]) => window.fp[name](value), [fn, arg]);
      } catch (error) {
         throw new Error(withoutDecimals(`${error.message.split('\n')[0]}\n  browser log: ${logs.slice(-4).join(' | ') || 'empty'}`));
      }
   };
   const info = await call('init', init);
   progress(`harness ready: ${init.engine || DEFAULT_ENGINE}, backend ${info.backend}`);
   return { call, info, close: () => browser.close() };
}

// ---------------------------------------------------------------------------
// Face set
// ---------------------------------------------------------------------------

function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function writeJson(file, value, pretty = true) {
   fs.mkdirSync(path.dirname(file), { recursive: true });
   fs.writeFileSync(file, `${pretty ? JSON.stringify(value, null, 1) : JSON.stringify(value)}\n`);
}

const loadEngines = () => import(pathToFileURL(path.join(__dirname, 'recognition-models', 'engines.mjs')).href);
const loadModels = () => import(pathToFileURL(path.join(__dirname, 'recognition-models', 'models.mjs')).href);
const loadStats = () => import(pathToFileURL(path.join(__dirname, 'false-positives', 'stats.mjs')).href);

/**
 * Read dataset.json (format 1 or 2) and check that each image file is there.
 * @returns {Promise<{dataset: object, data: object}>} `dataset` is the file, `data` is its normalised shape (stats.mjs).
 */
async function loadDataset(folder) {
   const file = path.join(folder, 'dataset.json');
   if (!fs.existsSync(file)) throw new Error(`${displayPath(file)} not found. A face set is a folder with dataset.json; see tutorials/face-sets.md in gstmxx-backend`);
   const dataset = readJson(file);
   const { normaliseDataset } = await loadStats();
   const data = normaliseDataset(dataset);
   for (const identity of data.identities) {
      for (const image of identity.images) {
         if (!fs.existsSync(path.join(folder, image.file))) throw new Error(`identity ${identity.id}: the file of image ${image.key} is not in the face set`);
      }
   }
   return { dataset, data };
}

// ---------------------------------------------------------------------------
// probe
// ---------------------------------------------------------------------------

async function probe(options) {
   if (!options.dir || !options.output) throw new Error('probe needs --dir and --output');
   const files = fs.readdirSync(options.dir).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
   const server = await startServer({ '/__faces/': options.dir });
   const harness = await openHarness(server.baseUrl, { ghostyles: [], age: options.age });
   const rows = {};
   try {
      for (let i = 0; i < files.length; i += 1) {
         rows[files[i]] = await harness.call('probe', { url: `/__faces/${encodeURIComponent(files[i])}` });
         if ((i + 1) % 100 === 0) progress(`${i + 1} / ${files.length}`);
      }
   } finally {
      await harness.close();
      await server.close();
   }
   writeJson(options.output, rows, false);
   out(`probe: ${files.length} images -> ${displayPath(options.output)}`);
}

// ---------------------------------------------------------------------------
// measure
// ---------------------------------------------------------------------------

/**
 * Measure a face set. A synthetic set gets measurements.json, for `analyse`.
 * For real persons this is the whole analysis: read `reportRealPersons`.
 *
 * @param {object} options from `parseArgs`
 * @param {{open?: typeof openHarness, checkModels?: Function}} [deps] The unit tests give a harness with no browser.
 */
async function measure(options, { open = openHarness, checkModels } = {}) {
   const folder = options.dataset || DEFAULT_DATASET;
   const { data } = await loadDataset(folder);
   const real = !data.synthetic;
   const { engineFiles, getEngine } = await loadEngines();
   const engine = getEngine(options.engine);
   const faceApi = engine.id === DEFAULT_ENGINE;
   if (!faceApi && options.compositesGiven && options.composites > 0) throw new Error('--composites is for face-api only: the painted images are the same for each engine');
   if (!faceApi) options.composites = 0;
   const { ASSETS, ...modelFiles } = await loadModels();
   // The harness of this script reads the model files from assets/ only.
   const models = faceApi ? [] : (checkModels || modelFiles.checkModels)(engine.id, { folders: [ASSETS] });
   // A painted picture of a real person is a new picture of that person: it is not saved.
   if (real && options.compositesGiven && options.composites > 0) throw new Error('--composites is for synthetic face sets only: no painted picture of a real person is saved');
   if (real) {
      options.composites = 0;
      await checkBeforeRealPersons(folder, data);
   }
   const wanted = options.ghostyles || DEFAULT_GHOSTYLES;
   const ghostyles = resolveGhostyles(wanted.length === 1 && wanted[0] === 'none' ? [] : wanted);
   const server = await startServer({ '/__faces/': folder });
   const images = [];
   const compositeDir = path.join(folder, 'composites');
   const total = data.identities.reduce((sum, identity) => sum + identity.images.length, 0);
   let harness;
   try {
      harness = await open(server.baseUrl, { ghostyles, age: false, engine: engine.id });
      for (let n = 0; n < data.identities.length; n += 1) {
         const identity = data.identities[n];
         const keep = n < options.composites;
         for (const image of identity.images) {
            const file = image.file;
            // The backend removes the pictures of a person who deletes a face set, also during a measurement.
            if (real && !fs.existsSync(path.join(folder, file))) continue;
            const row = await harness.call('measure', { url: `/__faces/${file}`, composites: keep });
            for (const ghostyle of ghostyles) {
               const g = row.ghostyles[ghostyle.id];
               if (g.jpeg) {
                  const target = path.join(compositeDir, ghostyle.id, identity.id, `${image.key}.jpg`);
                  fs.mkdirSync(path.dirname(target), { recursive: true });
                  fs.writeFileSync(target, Buffer.from(g.jpeg.split(',')[1], 'base64'));
                  delete g.jpeg;
               }
            }
            const { pose: headPose, ...rest } = row;
            // `pose` is the key of the image in its identity: the pose key (format 1) or the picture name (format 2).
            images.push({ identity: identity.id, pose: image.key, file, headPose, ...rest });
         }
         if ((n + 1) % 10 === 0) progress(`${images.length} / ${total} images`);
      }
   } finally {
      if (harness) await harness.close();
      await server.close();
   }
   const result = {
      tool: TOOL,
      date: new Date().toISOString().slice(0, 10),
      dataset: { version: data.version, synthetic: data.synthetic, format: data.format, exportedAt: data.exportedAt, identities: data.identities.length },
      // The file of face-api has no engine: it is the format that the tools and the page know.
      ...(faceApi ? {} : { engine: { id: engine.id, models } }),
      environment: harness.info,
      ghostyles: ghostyles.map(({ id, name, file }) => ({ id, name, file })),
      compositesFor: data.identities.slice(0, options.composites).map((identity) => identity.id),
      images,
   };
   const lost = images.filter((image) => image.clean.detection === 'lost').length;
   const counted = `measure: ${images.length} images, ${ghostyles.length} Ghostyles, ${lost} clean images with no face`;
   if (real) {
      out(counted);
      await reportRealPersons(folder, result, path.join(folder, engineFiles(engine.id).publicResults), options);
      return;
   }
   const target = path.join(folder, engineFiles(engine.id).measurements);
   writeJson(target, result, false);
   out(`${counted} -> ${displayPath(target)}`);
}

/** The measurement takes hours and only its last step writes a file: find first what can stop that step. */
async function checkBeforeRealPersons(folder, data) {
   // With these values of DEBUG, Playwright writes each answer of the browser, and its descriptors, in a log.
   if (/(^|[\s,])(\*|pw)/.test(process.env.DEBUG || '')) throw new Error('DEBUG is on for Playwright: its log has the face descriptors. Remove DEBUG from the environment before you measure real persons');
   const { MIN_PUBLIC_IDENTITIES } = await loadStats();
   if (data.identities.length < MIN_PUBLIC_IDENTITIES) {
      progress(`${data.identities.length} persons, fewer than ${MIN_PUBLIC_IDENTITIES}: the numbers will be in the terminal only`);
      return;
   }
   try { fs.accessSync(folder, fs.constants.W_OK); } catch { throw new Error(`no permission to write in ${displayPath(folder)}`); }
}

/**
 * The statistics of real persons, from descriptors that are in memory only.
 * It writes the public file and nothing else: no measurement and no row for
 * one person.
 *
 * @param {string} folder
 * @param {object} measurements What a synthetic set has in measurements.json.
 * @param {string} publicTarget
 * @param {{publicMap?: boolean}} options
 */
async function reportRealPersons(folder, measurements, publicTarget, options) {
   // Read the face set again: a person who deleted it during the measurement is not in the results.
   const { dataset } = await loadDataset(folder);
   const stats = await loadStats();
   const results = stats.analyse(dataset, measurements, { tool: TOOL });
   out(`analyse: ${results.counts.identities} identities, ${results.counts.images} images`);
   for (const line of stats.summaryLines(results)) out(`  ${line}`);
   let numbers = null;
   try {
      numbers = stats.publicResults(results, { map: options.publicMap });
   } catch (error) {
      fs.rmSync(publicTarget, { force: true });
      out(`  public: no file. ${error.message}.`);
   }
   if (numbers) {
      fs.writeFileSync(publicTarget, `${JSON.stringify(numbers, null, 1)}\n`);
      out(`  public: ${displayPath(publicTarget)} has sums, rates and histograms only${options.publicMap ? ', and the points of the map' : ''}.`);
   }
   out('  The face descriptors were in memory only. They are not on the disk.');
   const old = fs.readdirSync(folder).filter((name) => name === 'composites' || (/^(measurements|results).*\.json$/i.test(name) && !/^results.*\.public\.json$/i.test(name)));
   if (old.length) out(`  This folder has private files of an earlier version of this script: ${old.join(', ')}. Delete them.`);
}

// ---------------------------------------------------------------------------
// analyse, page
// ---------------------------------------------------------------------------

async function analyse(options) {
   const folder = options.dataset || DEFAULT_DATASET;
   const { dataset, data } = await loadDataset(folder);
   if (!data.synthetic) throw new Error('analyse is for synthetic face sets. For real persons, measure also calculates the statistics, because it does not save the descriptors');
   const { engineFiles } = await loadEngines();
   const files = engineFiles(options.engine);
   const measurementsFile = path.join(folder, files.measurements);
   if (!fs.existsSync(measurementsFile)) throw new Error(`${displayPath(measurementsFile)} not found. Run measure first`);
   const measurements = readJson(measurementsFile);
   const measuredEngine = measurements.engine ? measurements.engine.id : DEFAULT_ENGINE;
   if (measuredEngine !== options.engine) throw new Error(`${displayPath(measurementsFile)} is from the engine ${measuredEngine}, not ${options.engine}`);
   const stats = await loadStats();
   const results = stats.analyse(dataset, measurements, { tool: TOOL });
   const target = path.join(folder, files.results);
   writeJson(target, results);
   out(`analyse: ${results.counts.identities} identities, ${results.counts.images} images -> ${displayPath(target)}`);
   for (const line of stats.summaryLines(results)) out(`  ${line}`);
}

async function page(options) {
   const folder = options.dataset || DEFAULT_DATASET;
   const { dataset, data } = await loadDataset(folder);
   // The page shows the pictures of the face set in --dataset: only generated faces can be there.
   // The real persons come in with --real, as a file of public numbers and nothing else.
   if (!data.synthetic) throw new Error(`--dataset is for the synthetic face set, because the page shows its pictures. Give the numbers of the real persons with --real <${PUBLIC_RESULTS}>`);
   const results = readJson(path.join(folder, 'results.json'));
   const stats = await loadStats();
   let real = null;
   const realFile = options.real === 'none' ? null : options.real ? path.resolve(options.real) : fs.existsSync(DEFAULT_REAL) ? DEFAULT_REAL : null;
   if (realFile) {
      const relative = path.relative(path.join(ROOT, 'data'), realFile).split(path.sep).join('/');
      // The site publishes the data folder: a file in it has a public address.
      const publicFile = stats.assertPublicResults(readJson(realFile));
      if (publicFile.engine && publicFile.engine.id !== DEFAULT_ENGINE) throw new Error(`${displayPath(realFile)} is from the engine ${publicFile.engine.id}: the method page describes face-api only`);
      real = { results: publicFile, url: relative.startsWith('..') ? null : `/data/${relative}` };
   }
   const rules = { minIdentities: stats.MIN_PUBLIC_IDENTITIES, minCell: stats.MIN_PUBLIC_CELL, deadZone: stats.POSE_DEAD_ZONE, turnBins: stats.TURN_BINS };
   const { buildPage } = require('./false-positives/page.cjs');
   const figures = await import(pathToFileURL(path.join(__dirname, 'false-positives', 'figures.mjs')).href);
   const target = options.output || DEFAULT_PAGE;
   const html = buildPage({ dataset, results, figures, datasetUrl: options.imagesUrl || imagesUrlFor(folder), datasetPath: displayPath(folder), real, rules });
   fs.writeFileSync(target, html);
   out(`page: ${displayPath(target)} (${Math.round(html.length / 1024)} KB), ${real ? `with ${real.results.counts.identities} real persons from ${displayPath(realFile)}` : 'no results with real persons'}`);
}

async function main(argv, deps) {
   if (!argv.length || argv[0] === '--help' || argv[0] === '-h') { out(usage()); return; }
   if (!COMMANDS.includes(argv[0])) throw new Error(`unknown command ${argv[0]}. Commands: ${COMMANDS.join(', ')}`);
   const options = parseArgs(argv);
   if (options.help) { out(usage()); return; }
   if (options.engine !== DEFAULT_ENGINE && !['measure', 'analyse'].includes(options.command)) throw new Error(`--engine is for measure and analyse. ${options.command} works with face-api only`);
   if (options.command === 'probe') await probe(options);
   if (options.command === 'measure') await measure(options, deps);
   if (options.command === 'analyse') await analyse(options);
   if (options.command === 'page') await page(options);
}

/** Run one command. `deps` is for the unit tests: read `measure`. */
function run(argv, deps) {
   return main(argv, deps).catch((error) => {
      process.stderr.write(`false-positives: ${withoutDecimals(error.message)}\n`);
      process.exit(1);
   });
}

if (require.main === module) run(process.argv.slice(2));

module.exports = { run };
