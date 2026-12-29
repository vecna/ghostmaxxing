#!/usr/bin/env node
/**
 * Measurement for tutorials/research-approximate-detection.md: which faces does
 * the approximate detection find, with which score, and where?
 *
 * Usage, from the root of the repository:
 *   node scripts-dev/research/approximate-detection/measure.cjs photos            download the photos of photos.json
 *   node scripts-dev/research/approximate-detection/measure.cjs faces  [--limit <identities>]
 *   node scripts-dev/research/approximate-detection/measure.cjs empty
 *   node scripts-dev/research/approximate-detection/measure.cjs control [--limit <identities>]
 *   node scripts-dev/research/approximate-detection/measure.cjs check  [--every <n>]
 *   node scripts-dev/research/approximate-detection/measure.cjs render --image <faces/001/front.jpg> --ghostyle <id> --to <file.jpg>
 *
 * Options:
 *   --dataset <folder>  face set. Default: ../gstmxx-backend/storage/research/false-positives/v0.1
 *   --output <folder>   raw files. Default: experiments/approximate-detection (Git ignores it)
 *
 * `control` repeats the stored measurement of 19 December 2026: the same images,
 * painted with the renderer and the Ghostyles of commit 058840c, which it takes
 * from the Git history.
 *
 * Each command writes one line of JSON for each image, immediately. When it
 * starts again it continues after the last complete line. The images and the
 * descriptors stay on the computer. The face set must be synthetic. `analyse.mjs` reads the raw files.
 */

const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');
const { resolveGhostyles } = require('../../ghostyle-list.cjs');
const { startStaticServer } = require('../../static-server.cjs');

const ROOT = path.resolve(__dirname, '../../..');
const HARNESS = '/scripts-dev/research/approximate-detection/harness.html';
const GHOSTYLES = ['fuzz-three-bands-opaque-1044', 'fuzz-six-thin-lines-1068', 'fuzz-six-thin-lines-1058'];
/** The one threshold of the measurement. stats.mjs calculates the higher ones. */
const SCORE_THRESHOLD = 0.05;
/** The commit of the stored measurement, and the same three Ghostyles in it. */
const OLD_COMMIT = '058840c';
const OLD_GHOSTYLES = ['ghostyles/d3-fuzz-1044.js', 'ghostyles/h6-fuzz-1068.js', 'ghostyles/l6-fuzz-1058.js'];
const COMMANDS = ['photos', 'faces', 'control', 'empty', 'check', 'render'];
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };

function parseArgs(argv) {
   const options = {
      command: argv[0],
      dataset: path.resolve(ROOT, '../gstmxx-backend/storage/research/false-positives/v0.1'),
      output: path.join(ROOT, 'experiments/approximate-detection'),
      every: 9,
   };
   for (let i = 1; i < argv.length; i += 2) {
      const key = argv[i].replace(/^--/, '');
      if (!['dataset', 'output', 'limit', 'every', 'image', 'ghostyle', 'to'].includes(key) || argv[i + 1] === undefined) throw new Error(`unknown option or no value: ${argv[i]}`);
      options[key] = ['limit', 'every'].includes(key) ? Number(argv[i + 1]) : argv[i + 1];
   }
   options.dataset = path.resolve(options.dataset);
   options.output = path.resolve(options.output);
   return options;
}

function findChrome() {
   if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
   return ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((file) => fs.existsSync(file) && fs.statSync(file).isFile());
}

/** The old renderer and the old Ghostyles, copied one time from the Git history. */
function oldCode(output) {
   const folder = path.join(output, `code-${OLD_COMMIT}`);
   if (!fs.existsSync(path.join(folder, 'lab-js'))) {
      fs.mkdirSync(folder, { recursive: true });
      const archive = path.join(output, `code-${OLD_COMMIT}.tar`);
      execFileSync('git', ['archive', '-o', archive, OLD_COMMIT, 'lab-js', 'ghostyles', 'data'], { cwd: ROOT });
      execFileSync('tar', ['-xf', archive, '-C', folder]);
      fs.rmSync(archive);
   }
   return folder;
}

/** The harness page, with `folder` at /__images/, and the old code at /__old/ when `old` is its folder. */
async function openHarness(folder, old = null) {
   const server = await startStaticServer({ root: ROOT });
   const browser = await chromium.launch({
      headless: true,
      executablePath: findChrome(),
      args: ['--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader'],
   });
   const page = await browser.newPage();
   const errors = [];
   page.on('pageerror', (error) => errors.push(error.message));
   const mount = (prefix, base) => page.route(`**${prefix}**`, async (route) => {
      const name = decodeURIComponent(new URL(route.request().url()).pathname.slice(prefix.length));
      const file = path.resolve(base, name);
      if (!file.startsWith(base + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 });
      return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)], body: fs.readFileSync(file) });
   });
   await mount('/__images/', folder);
   if (old) await mount('/__old/', old);
   await page.goto(`${server.baseUrl}${HARNESS}`);
   await page.waitForFunction(() => window.adReady === true, null, { timeout: 60000 }).catch(() => { throw new Error(`the harness did not load: ${errors.join(' | ')}`); });
   const call = (name, value) => page.evaluate(([fn, arg]) => window.ad[fn](arg), [name, value]);
   const ghostyles = resolveGhostyles(GHOSTYLES);
   const environment = await call('init', {
      ghostyles, scoreThreshold: SCORE_THRESHOLD, old: old && { root: '/__old/', ghostyles: ghostyles.map(({ id }, i) => ({ id, url: OLD_GHOSTYLES[i] })) },
   });
   return { call, environment: { ...environment, browser: browser.version(), ghostyles: ghostyles.map((g) => g.id) }, close: async () => { await browser.close(); await server.close(); } };
}

/** The complete lines of a raw file. A line that a stop cut is removed. */
function readRaw(file) {
   if (!fs.existsSync(file)) return [];
   const text = fs.readFileSync(file, 'utf8');
   const complete = text.slice(0, text.lastIndexOf('\n') + 1);
   if (complete.length !== text.length) fs.writeFileSync(file, complete);
   return complete.split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

/** Measure each job that is not in the raw file. */
async function run({ file, folder, jobs, method, old }) {
   const done = new Set(readRaw(file).map((row) => row.file));
   const todo = jobs.filter((job) => !done.has(job.file));
   process.stdout.write(`${path.basename(file)}: ${done.size} done, ${todo.length} to do\n`);
   if (!todo.length) return;
   fs.mkdirSync(path.dirname(file), { recursive: true });
   const harness = await openHarness(folder, old);
   fs.writeFileSync(file.replace(/\.ndjson$/, '.environment.json'), `${JSON.stringify(harness.environment, null, 1)}\n`);
   const start = Date.now();
   try {
      for (let i = 0; i < todo.length; i += 1) {
         const url = `/__images/${todo[i].file.split('/').map(encodeURIComponent).join('/')}`;
         const row = await harness.call(method, { url });
         fs.appendFileSync(file, `${JSON.stringify({ ...todo[i], ...row })}\n`);
         if ((i + 1) % 25 === 0 || i + 1 === todo.length) process.stdout.write(`  ${i + 1} / ${todo.length}, ${((Date.now() - start) / 1000).toFixed(0)} s\n`);
      }
   } finally {
      await harness.close();
   }
}

function faceJobs(options) {
   const dataset = JSON.parse(fs.readFileSync(path.join(options.dataset, 'dataset.json'), 'utf8'));
   // The raw files have descriptors: a descriptor of a real person must not go to the disk.
   if (dataset.synthetic !== true) throw new Error('this measurement is for generated faces only: dataset.json must have "synthetic": true');
   return dataset.identities.slice(0, options.limit || undefined)
      .flatMap((identity) => dataset.poses.map(({ key }) => ({ file: identity.images[key], identity: identity.id, pose: key })));
}

const readPhotos = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'photos.json'), 'utf8'));
const photoName = (photo) => `${photo.source}/${photo.path}`;

async function downloadPhotos(options) {
   const { sources, photos } = readPhotos();
   for (const photo of photos) {
      const target = path.join(options.output, 'photos', photoName(photo));
      const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');
      if (fs.existsSync(target) && sha(fs.readFileSync(target)) === photo.sha256) continue;
      const url = `${sources[photo.source].files}${photo.path}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      const data = Buffer.from(await response.arrayBuffer());
      if (sha(data) !== photo.sha256) throw new Error(`${url}: the SHA-256 is not the one of photos.json`);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, data);
   }
   process.stdout.write(`photos: ${photos.length} files in ${path.join(options.output, 'photos')}\n`);
}

async function main() {
   const options = parseArgs(process.argv.slice(2));
   const raw = (name) => path.join(options.output, `${name}.ndjson`);
   if (options.command === 'photos') await downloadPhotos(options);
   else if (options.command === 'faces') await run({ file: raw('faces'), folder: options.dataset, jobs: faceJobs(options), method: 'face' });
   else if (options.command === 'control') await run({ file: raw('control'), folder: options.dataset, jobs: faceJobs(options), method: 'control', old: oldCode(options.output) });
   else if (options.command === 'check') await run({ file: raw('check'), folder: options.dataset, jobs: faceJobs(options).filter((_, i) => i % options.every === Math.floor(i / 9) % options.every), method: 'check' });
   else if (options.command === 'empty') {
      const jobs = readPhotos().photos.map((photo) => ({ file: photoName(photo), group: photo.group }));
      await run({ file: raw('empty'), folder: path.join(options.output, 'photos'), jobs, method: 'photo' });
   } else if (options.command === 'render') {
      const harness = await openHarness(options.dataset);
      try {
         const data = await harness.call('render', { url: `/__images/${options.image}`, ghostyle: options.ghostyle });
         fs.writeFileSync(options.to, Buffer.from(data.split(',')[1], 'base64'));
      } finally { await harness.close(); }
   } else throw new Error(`commands: ${COMMANDS.join(', ')}`);
}

main().catch((error) => {
   process.stderr.write(`approximate-detection: ${error.message}\n`);
   process.exit(1);
});
