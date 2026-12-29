#!/usr/bin/env node
/**
 * The skin tone research: does the contrast between the skin and the paint
 * change the result, when the shapes are the same? Report and results:
 * tutorials/research-skin-tone.md. The steps are in FOLDER-DESCRIPTION.md.
 *
 * Usage:
 *   node scripts-dev/research/skin-tone/skin-tone.mjs list     [--dataset <folder>]
 *   node scripts-dev/research/skin-tone/skin-tone.mjs look     --dir <folder> --output <file.json> [--age]
 *   node scripts-dev/research/skin-tone/skin-tone.mjs skin     --faces <list.json> --output <file.json>
 *   node scripts-dev/research/skin-tone/skin-tone.mjs select   --faces <list.json> --skin <file.json> --experiment a|b --count <n> --output <list.json>
 *   node scripts-dev/research/skin-tone/skin-tone.mjs measure  --faces <list.json> --experiment a|b [--shard 1/2]
 *   node scripts-dev/research/skin-tone/skin-tone.mjs pictures --faces <list.json> --output <folder>
 *
 * Each measurement is one line of a file that only grows. A command that
 * starts again skips the lines that are there. No image and no descriptor
 * leaves the computer. The faces must be generated faces.
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkModels, ASSETS } from '../../recognition-models/models.mjs';
import { DELTAS, FACE_RULES, LEVELS, bandSample, evenSample, reasonNotUsed } from './skin-core.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const { startStaticServer } = require('../../static-server.cjs');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const WORK = path.join(ROOT, 'scratch', 'research', 'skin-tone');
const DATASET = path.resolve(ROOT, '..', 'gstmxx-backend', 'storage', 'research', 'false-positives', 'v0.1');
export const GHOSTYLES = ['fuzz-three-bands-opaque-1044', 'dazzle-split-lines', 'science-negative-centre', 'panda'];
/** The frontal image is the reference. The paint is measured on the two other head poses. */
const REFERENCE = 'front';
const PROBES = ['left', 'down'];

const T0 = Date.now();
const progress = (message) => process.stderr.write(`[${((Date.now() - T0) / 1000).toFixed(0).padStart(5)}s] ${message}\n`);
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJson = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 1)}\n`); };

function parseArgs(argv) {
   const options = { command: argv[0], dataset: DATASET, work: WORK, shard: '1/1' };
   for (let i = 1; i < argv.length; i += 1) {
      const name = argv[i].replace(/^--/, '');
      if (name === 'age') { options.age = true; continue; }
      if (!['dataset', 'work', 'dir', 'output', 'faces', 'experiment', 'shard', 'tfjs-wasm', 'limit', 'skin', 'count'].includes(name) || i + 1 >= argv.length) throw new Error(`unknown option or no value: ${argv[i]}`);
      i += 1;
      options[name] = argv[i];
   }
   return options;
}

/**
 * The browser with the harness. A file outside the repository gets a URL below
 * `/__files/`: Playwright answers it, and the server has the repository only.
 */
async function openHarness(options, { engines = true } = {}) {
   const server = await startStaticServer({ root: ROOT });
   const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined;
   const browser = await chromium.launch({ headless: true, executablePath, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader'] });
   const page = await browser.newPage();
   const files = new Map();
   await page.route('**/__files/**', (route) => {
      const file = files.get(decodeURIComponent(new URL(route.request().url()).pathname.slice('/__files/'.length)));
      return file ? route.fulfill({ path: file }) : route.abort();
   });
   const url = (file) => { files.set(file, file); return `/__files/${encodeURIComponent(file)}`; };
   let wasm = null;
   if (options['tfjs-wasm']) {
      for (const name of fs.readdirSync(options['tfjs-wasm'])) files.set(`wasm/${name}`, path.resolve(options['tfjs-wasm'], name));
      wasm = `${server.baseUrl}/__files/wasm/`;
   }
   const logs = [];
   page.on('console', (message) => logs.push(message.text().slice(0, 300)));
   page.on('pageerror', (error) => logs.push(error.message.slice(0, 300)));
   await page.goto(`${server.baseUrl}/scripts-dev/research/skin-tone/harness.html`);
   await page.waitForFunction(() => window.skinReady, null, { timeout: 60000 }).catch(() => { throw new Error(`the harness did not load: ${logs.slice(-4).join(' | ')}`); });
   const call = (name, value) => page.evaluate(([fn, arg]) => window.skin[fn](arg), [name, value]);
   const ghostyles = GHOSTYLES.map((id) => ({ id, text: fs.readFileSync(path.join(ROOT, 'ghostyles', `${id}.json`), 'utf8') }));
   const info = await call('init', { ghostyles, wasm, engines });
   progress(`harness ready: face-api on ${info.backend}`);
   return { call, url, info, close: async () => { await browser.close(); await server.close(); } };
}

/**
 * A face list. Only generated faces are accepted: `measure` writes the
 * templates of the clean images to the disk, and the template of a real person
 * must not be there.
 */
function readFaces(file) {
   const faces = readJson(file);
   if (faces.synthetic !== true) throw new Error(`${file} does not have "synthetic": true. This research uses generated faces only`);
   return faces;
}

/** The face list of a face set of the backend, with the three head poses that this research uses. */
function list(options) {
   const dataset = readJson(path.join(options.dataset, 'dataset.json'));
   if (dataset.synthetic !== true) throw new Error('this research uses generated faces only');
   const faces = dataset.identities.map(({ id, seed, images }) => ({ id: `v${id}`, seed, images: Object.fromEntries([REFERENCE, ...PROBES].map((key) => [key, images[key]])) }));
   const output = options.output || path.join(options.work, 'faces-v0.1.json');
   writeJson(output, { synthetic: true, root: options.dataset, faces });
   console.log(`list: ${faces.length} faces -> ${output}`);
}

async function look(options) {
   const names = fs.readdirSync(options.dir).filter((name) => /\.(jpe?g|png)$/i.test(name)).sort();
   const harness = await openHarness(options, { engines: false });
   const rows = {};
   for (const [n, name] of names.entries()) {
      rows[name] = await harness.call('look', { url: harness.url(path.resolve(options.dir, name)), age: Boolean(options.age) });
      if ((n + 1) % 200 === 0) progress(`${n + 1} / ${names.length}`);
   }
   await harness.close();
   writeJson(options.output, rows);
   console.log(`look: ${names.length} images -> ${options.output}`);
}

const filesOf = (options, faces, face, key, url) => ({ url: url(path.resolve(faces.root, face.images[key])), mask: url(path.join(options.work, 'masks', `${face.id}_${key}.png`)) });

async function skin(options) {
   const faces = readFaces(options.faces);
   const harness = await openHarness(options, { engines: false });
   const rows = [];
   for (const face of faces.faces) {
      const images = {};
      for (const key of Object.keys(face.images)) {
         const files = filesOf(options, faces, face, key, harness.url);
         images[key] = await harness.call('look', { ...files, age: key === REFERENCE });
      }
      rows.push({ id: face.id, seed: face.seed, images });
      if (rows.length % 25 === 0) progress(`${rows.length} / ${faces.faces.length} faces`);
   }
   await harness.close();
   writeJson(options.output, rows);
   console.log(`skin: ${rows.length} faces -> ${options.output}`);
}

/** Choose the faces of one experiment. The output has the rules and the number of faces that each rule removed. */
function select(options) {
   const faces = readFaces(options.faces);
   const excluded = readJson(path.join(HERE, 'excluded.json'));
   const removed = {};
   const usable = readJson(options.skin).filter((face) => {
      const reason = reasonNotUsed(face, excluded);
      if (reason) removed[reason] = (removed[reason] || 0) + 1;
      return !reason;
   });
   const count = Number(options.count);
   const chosen = options.experiment === 'a' ? evenSample(usable, count) : Object.values(bandSample(usable, count)).flat();
   const byId = new Map(faces.faces.map((face) => [face.id, face]));
   const describe = (face) => ({ ...byId.get(face.id), skinL: face.images.front.skin.L, patchL: face.images.front.patches.L });
   writeJson(options.output, { synthetic: true, root: faces.root, rules: { ...FACE_RULES, count }, looked: faces.faces.length, removed, usable: usable.length, faces: chosen.map(describe) });
   const values = chosen.map((face) => face.images.front.skin.L);
   console.log(`select ${options.experiment}: ${usable.length} of ${faces.faces.length} faces can be used, ${chosen.length} chosen, L* ${Math.min(...values)} to ${Math.max(...values)}. Removed: ${JSON.stringify(removed)}`);
   if (options.experiment === 'b') for (const [band, list] of Object.entries(bandSample(usable, Infinity))) console.log(`  ${band}: ${list.length}, chosen ${Math.min(list.length, count)}`);
}

/** The conditions of one head pose: the clean image, then each Ghostyle with its colours and with each fixed difference. */
export function conditions() {
   return [{ ghostyle: null, delta: null }, ...GHOSTYLES.flatMap((ghostyle) => [null, ...DELTAS].map((delta) => ({ ghostyle, delta })))];
}
const keyOf = ({ face, pose, level, ghostyle, delta }) => [face, pose, level, ghostyle, delta].join('|');

async function measure(options) {
   if (!['a', 'b'].includes(options.experiment)) throw new Error('measure needs --experiment a or b');
   const faces = readFaces(options.faces);
   const [shard, shards] = options.shard.split('/').map(Number);
   const mine = faces.faces.filter((_, i) => i % shards === shard - 1).slice(0, options.limit ? Number(options.limit) : undefined);
   const levels = options.experiment === 'a' ? LEVELS : [null];
   const models = ['yunet-sface', 'scrfd-arcface'].flatMap((id) => checkModels(id, { folders: [ASSETS] }));
   const folder = path.join(options.work, 'measurements');
   fs.mkdirSync(folder, { recursive: true });
   // Each process writes its own file. All the files are read, thus the number of processes can change between two runs.
   const done = new Set();
   for (const name of fs.readdirSync(folder).filter((n) => n.startsWith(`${options.experiment}-`) && n.endsWith('.ndjson'))) {
      for (const text of fs.readFileSync(path.join(folder, name), 'utf8').split('\n')) {
         if (!text) continue;
         try { done.add(keyOf(JSON.parse(text))); } catch { /* the last line of a run that was stopped: it is measured again */ }
      }
   }
   const harness = await openHarness(options);
   const target = path.join(folder, `${options.experiment}-${shard}of${shards}.ndjson`);
   // A partial last line must not swallow the first new one.
   if (fs.existsSync(target) && !fs.readFileSync(target, 'utf8').endsWith('\n')) fs.appendFileSync(target, '\n');
   writeJson(path.join(folder, `${options.experiment}-environment.json`), { date: new Date().toISOString().slice(0, 10), ...harness.info, models, levels, deltas: DELTAS, ghostyles: GHOSTYLES });
   const save = (rows) => fs.appendFileSync(target, rows.map((row) => `${JSON.stringify(row)}\n`).join(''));
   let count = 0;
   for (const [n, face] of mine.entries()) {
      for (const level of levels) {
         const base = { face: face.id, level };
         const plan = PROBES.map((pose) => ({ pose, todo: conditions().filter((c) => !done.has(keyOf({ ...base, pose, ...c }))) }));
         const reference = { ...base, pose: REFERENCE, ghostyle: null, delta: null };
         if (done.has(keyOf(reference)) && plan.every(({ todo }) => !todo.length)) continue;
         const opened = await harness.call('open', { face: face.id, front: filesOf(options, faces, face, REFERENCE, harness.url), level });
         if (!done.has(keyOf(reference))) save([{ ...reference, ...opened }]);
         for (const { pose, todo } of plan) {
            if (!todo.length) continue;
            const rows = await harness.call('measure', { files: filesOf(options, faces, face, pose, harness.url), level, conditions: todo });
            save(rows.map((row) => ({ ...base, pose, ...row })));
            count += rows.length;
         }
      }
      progress(`experiment ${options.experiment}, part ${options.shard}: ${n + 1} / ${mine.length} faces, ${count} images`);
   }
   await harness.close();
   console.log(`measure: ${count} new images -> ${target}`);
}

/** Pictures to check by eye. They stay in the work folder. */
async function pictures(options) {
   const faces = readFaces(options.faces);
   const harness = await openHarness(options, { engines: false });
   fs.mkdirSync(options.output, { recursive: true });
   const levels = options.experiment === 'b' ? [null] : [null, ...LEVELS];
   for (const face of faces.faces.slice(0, Number(options.limit || 3))) {
      for (const level of levels) {
         for (const { ghostyle, delta } of conditions()) {
            const data = await harness.call('picture', { files: filesOf(options, faces, face, 'left', harness.url), level, ghostyle, delta });
            fs.writeFileSync(path.join(options.output, `${[face.id, level ?? 'own', ghostyle ?? 'clean', delta ?? 'original'].join('_')}.png`), Buffer.from(data.split(',')[1], 'base64'));
         }
      }
   }
   await harness.close();
   console.log(`pictures -> ${options.output}`);
}

const COMMANDS = { list, look, skin, select, measure, pictures };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
   try {
      const options = parseArgs(process.argv.slice(2));
      if (!Object.hasOwn(COMMANDS, options.command)) throw new Error(`commands: ${Object.keys(COMMANDS).join(', ')}`);
      await COMMANDS[options.command](options);
   } catch (error) {
      console.error(`skin-tone: ${error.message}`);
      // The browser can still be open.
      process.exit(1);
   }
}
