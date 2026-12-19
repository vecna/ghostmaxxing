#!/usr/bin/env node
/**
 * False-positive analysis: how near are different persons under face-api, and
 * what does a Ghostyle change in a search through many faces?
 *
 * The input is a face set: some identities, each with one frontal image and
 * eight head poses. `measure` gives each image to the lab's own face-api
 * build, clean and with each Ghostyle painted on it. `analyse` compares all
 * the descriptors and writes the statistics. `page` writes the public page
 * with the figures.
 *
 * Everything runs in a headless Chromium on a harness page
 * (scripts-dev/false-positives/harness.html) with the vendored face-api and
 * MediaPipe builds. No image and no descriptor leaves the computer.
 *
 * Usage:
 *   node scripts-dev/false-positives.cjs measure
 *   node scripts-dev/false-positives.cjs analyse
 *   node scripts-dev/false-positives.cjs page
 *
 * The face sets are not in this repository. The default face set is the
 * synthetic one in the backend checkout beside this folder:
 * ../gstmxx-backend/storage/research/false-positives/v0.1. The backend serves
 * its pictures to the method page at /api/research/false-positives/v0.1/.
 *   node scripts-dev/false-positives.cjs probe   --dir <folder of images> --output <file.json> [--age]
 *
 * Documentation: /docs/maintain/ (section scripts) and the method page
 * /research-false-positives.html. The results describe face-api in this lab
 * and the face set that is measured. They do not describe other systems.
 *
 * History:
 *   0.1.0  2026-12-19  First version: probe, measure, analyse, page. The face
 *                      set of version 0.1 is synthetic.
 */

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('@playwright/test');

const VERSION = '0.1.0';
const TOOL = `false-positives ${VERSION}`;
const ROOT = path.resolve(__dirname, '..');
const HARNESS_PATH = '/scripts-dev/false-positives/harness.html';
const DEFAULT_DATASET = path.resolve(ROOT, '..', 'gstmxx-backend', 'storage', 'research', 'false-positives', 'v0.1');
const DEFAULT_PAGE = path.join(ROOT, 'research-false-positives.html');
const DEFAULT_GHOSTYLES = ['seed-1044-d', 'seed-1068-h', 'seed-1058-l'];
const COMMANDS = ['probe', 'measure', 'analyse', 'page'];

const T0 = Date.now();
function progress(message) {
   const seconds = ((Date.now() - T0) / 1000).toFixed(1).padStart(7);
   process.stderr.write(`[${seconds}s] ${message}\n`);
}
function out(line = '') { process.stdout.write(`${line}\n`); }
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
  node scripts-dev/false-positives.cjs measure [--dataset <folder>] [--ghostyles <id,id>] [--composites <n>]
  node scripts-dev/false-positives.cjs analyse [--dataset <folder>]
  node scripts-dev/false-positives.cjs page    [--dataset <folder>] [--output <file.html>] [--images-url <url>]
  node scripts-dev/false-positives.cjs probe   --dir <folder> --output <file.json> [--age]

Options:
  --dataset <folder>    Face set with dataset.json. Default: ${displayPath(DEFAULT_DATASET)}
  --ghostyles <id,id>   Ghostyle ids from ghostyles.json. Each must export paintUV.
                        "none" measures the clean images only.
                        Default: ${DEFAULT_GHOSTYLES.join(',')}
  --composites <n>      measure: also save the painted images of the first n identities. Default: 6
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
   const options = { command: argv[0], composites: 6, age: false };
   for (let i = 1; i < argv.length; i += 1) {
      const arg = argv[i];
      const value = () => {
         i += 1;
         if (i >= argv.length) throw new Error(`${arg} needs a value`);
         return argv[i];
      };
      if (arg === '--dataset') options.dataset = path.resolve(value());
      else if (arg === '--ghostyles') options.ghostyles = value().split(',').map((s) => s.trim()).filter(Boolean);
      else if (arg === '--composites') options.composites = Number(value());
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
         throw new Error(`${error.message.split('\n')[0]}\n  browser log: ${logs.slice(-4).join(' | ') || 'empty'}`);
      }
   };
   const info = await call('init', init);
   progress(`harness ready: face-api backend ${info.backend}`);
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

/** Read dataset.json and check that each image file is there. */
function loadDataset(folder) {
   const file = path.join(folder, 'dataset.json');
   if (!fs.existsSync(file)) throw new Error(`${displayPath(file)} not found. A face set is a folder with dataset.json; see tutorials/face-sets.md in gstmxx-backend`);
   const dataset = readJson(file);
   for (const identity of dataset.identities) {
      for (const pose of dataset.poses) {
         const image = identity.images[pose.key];
         if (!image || !fs.existsSync(path.join(folder, image))) throw new Error(`identity ${identity.id}: no image for pose ${pose.key}`);
      }
   }
   return dataset;
}

function resolveGhostyles(ids) {
   const list = readJson(path.join(ROOT, 'ghostyles.json'));
   return ids.map((id) => {
      const entry = list.find((g) => g.id === id);
      if (!entry) throw new Error(`Ghostyle ${id} is not in ghostyles.json`);
      return { id, name: entry.name, file: entry.url, url: `/${entry.url}` };
   });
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

async function measure(options) {
   const folder = options.dataset || DEFAULT_DATASET;
   const dataset = loadDataset(folder);
   const wanted = options.ghostyles || DEFAULT_GHOSTYLES;
   const ghostyles = resolveGhostyles(wanted.length === 1 && wanted[0] === 'none' ? [] : wanted);
   const server = await startServer({ '/__faces/': folder });
   const harness = await openHarness(server.baseUrl, { ghostyles, age: false });
   const images = [];
   const compositeDir = path.join(folder, 'composites');
   const total = dataset.identities.length * dataset.poses.length;
   try {
      for (let n = 0; n < dataset.identities.length; n += 1) {
         const identity = dataset.identities[n];
         const keep = n < options.composites;
         for (const pose of dataset.poses) {
            const file = identity.images[pose.key];
            const row = await harness.call('measure', { url: `/__faces/${file}`, composites: keep });
            for (const ghostyle of ghostyles) {
               const g = row.ghostyles[ghostyle.id];
               if (g.jpeg) {
                  const target = path.join(compositeDir, ghostyle.id, identity.id, `${pose.key}.jpg`);
                  fs.mkdirSync(path.dirname(target), { recursive: true });
                  fs.writeFileSync(target, Buffer.from(g.jpeg.split(',')[1], 'base64'));
                  delete g.jpeg;
               }
            }
            const { pose: headPose, ...rest } = row;
            images.push({ identity: identity.id, pose: pose.key, file, headPose, ...rest });
         }
         if ((n + 1) % 10 === 0) progress(`${images.length} / ${total} images`);
      }
   } finally {
      await harness.close();
      await server.close();
   }
   const result = {
      tool: TOOL,
      date: new Date().toISOString().slice(0, 10),
      dataset: { version: dataset.version, synthetic: dataset.synthetic },
      environment: harness.info,
      ghostyles: ghostyles.map(({ id, name, file }) => ({ id, name, file })),
      compositesFor: dataset.identities.slice(0, options.composites).map((identity) => identity.id),
      images,
   };
   const target = path.join(folder, 'measurements.json');
   writeJson(target, result, false);
   const lost = images.filter((image) => image.clean.detection === 'lost').length;
   out(`measure: ${images.length} images, ${ghostyles.length} Ghostyles, ${lost} clean images with no face -> ${displayPath(target)}`);
}

// ---------------------------------------------------------------------------
// analyse, page
// ---------------------------------------------------------------------------

async function analyse(options) {
   const folder = options.dataset || DEFAULT_DATASET;
   const dataset = loadDataset(folder);
   const measurements = readJson(path.join(folder, 'measurements.json'));
   const stats = await import(pathToFileURL(path.join(__dirname, 'false-positives', 'stats.mjs')).href);
   const results = stats.analyse(dataset, measurements, { tool: TOOL });
   const target = path.join(folder, 'results.json');
   writeJson(target, results);
   out(`analyse: ${results.counts.identities} identities, ${results.counts.images} images -> ${displayPath(target)}`);
   for (const line of stats.summaryLines(results)) out(`  ${line}`);
}

async function page(options) {
   const folder = options.dataset || DEFAULT_DATASET;
   const dataset = loadDataset(folder);
   const results = readJson(path.join(folder, 'results.json'));
   const { buildPage } = require('./false-positives/page.cjs');
   const figures = await import(pathToFileURL(path.join(__dirname, 'false-positives', 'figures.mjs')).href);
   const target = options.output || DEFAULT_PAGE;
   const html = buildPage({ dataset, results, figures, datasetUrl: options.imagesUrl || imagesUrlFor(folder), datasetPath: displayPath(folder) });
   fs.writeFileSync(target, html);
   out(`page: ${displayPath(target)} (${Math.round(html.length / 1024)} KB)`);
}

async function main() {
   const argv = process.argv.slice(2);
   if (!argv.length || argv[0] === '--help' || argv[0] === '-h') { out(usage()); return; }
   if (!COMMANDS.includes(argv[0])) throw new Error(`unknown command ${argv[0]}. Commands: ${COMMANDS.join(', ')}`);
   const options = parseArgs(argv);
   if (options.help) { out(usage()); return; }
   if (options.command === 'probe') await probe(options);
   if (options.command === 'measure') await measure(options);
   if (options.command === 'analyse') await analyse(options);
   if (options.command === 'page') await page(options);
}

main().catch((error) => {
   process.stderr.write(`false-positives: ${error.message}\n`);
   process.exit(1);
});
