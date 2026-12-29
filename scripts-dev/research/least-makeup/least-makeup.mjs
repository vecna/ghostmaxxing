#!/usr/bin/env node
/**
 * How much paint can a person remove from a Ghostyle before a model
 * recognises the face again?
 *
 *   node scripts-dev/research/least-makeup/least-makeup.mjs screen  [--engine <id>]
 *   node scripts-dev/research/least-makeup/least-makeup.mjs measure --engine <id> [--faces <n>] [--ghostyles <id,id>]
 *   node scripts-dev/research/least-makeup/least-makeup.mjs analyse
 *   node scripts-dev/research/least-makeup/least-makeup.mjs patterns
 *   node scripts-dev/research/least-makeup/least-makeup.mjs figure
 *
 * `--dataset <folder>` is the face set. Default: the backend checkout beside
 * this repository. `--output <folder>` is the folder of the measurements.
 *
 * `screen` and `measure` add one line to a file for each measured pattern. If
 * a run stops, the same command continues it. The files have distances and no
 * descriptor. The design is in `design.json`. Report:
 * tutorials/research-least-makeup.md.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINE_IDS, getEngine } from '../../recognition-models/engines.mjs';
import { ASSETS, checkModels } from '../../recognition-models/models.mjs';
import { analyse, textTables } from './analysis.mjs';
import { faceUrl, openHarness } from './browser.mjs';
import { guidedRemoval, orderedRemoval, patternKey, randomOrders, recognised, reduce, selectFaces, works } from './core.mjs';
import { writeFigure } from './figure.mjs';
import { writePatterns } from './patterns.mjs';

const FOLDER = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(FOLDER, '..', '..', '..');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const log = (text) => process.stderr.write(`${new Date().toISOString().slice(11, 19)} ${text}\n`);

function parseArgs([command, ...rest]) {
   const options = { command, output: path.join(FOLDER, 'results') };
   for (let i = 0; i < rest.length; i += 2) {
      const [name, value] = [rest[i], rest[i + 1]];
      if (value === undefined) throw new Error(`${name} needs a value`);
      if (name === '--engine') options.engine = getEngine(value).id;
      else if (name === '--faces') options.faces = Number(value);
      else if (name === '--ghostyles') options.ghostyles = value.split(',');
      else if (name === '--dataset') options.dataset = path.resolve(value);
      else if (name === '--output') options.output = path.resolve(value);
      else throw new Error(`unknown option ${name}`);
   }
   return options;
}

/** The part of the design that changes a measurement. */
const designHash = (design) => createHash('sha256').update(JSON.stringify([design.faceSet, design.poses, design.success, design.candidates])).digest('hex').slice(0, 16);

/**
 * The measurements of one model, on the disk. Each line is one pattern on one
 * face in all the poses. The first line has the conditions of the measurement.
 */
class Store {
   constructor(file, head) {
      this.file = file;
      this.rows = new Map();
      this.added = 0;
      if (fs.existsSync(file)) {
         const text = fs.readFileSync(file, 'utf8');
         const whole = text.slice(0, text.lastIndexOf('\n') + 1);
         // A run that stopped in the middle of a line: remove the part of the line.
         if (whole.length !== text.length) fs.writeFileSync(file, whole);
         const [first, ...lines] = whole.split('\n').filter(Boolean).map((line) => JSON.parse(line));
         for (const key of ['design', 'engine', 'threshold']) {
            if (first[key] !== head[key]) throw new Error(`${file} has another ${key} (${first[key]}, not ${head[key]}). Move it to start again`);
         }
         for (const row of lines) this.rows.set(Store.id(row), row);
      } else {
         fs.mkdirSync(path.dirname(file), { recursive: true });
         fs.writeFileSync(file, `${JSON.stringify(head)}\n`);
      }
   }

   static id = (row) => `${row.face}|${row.ghostyle}|${row.key}`;

   add(row) {
      fs.appendFileSync(this.file, `${JSON.stringify(row)}\n`);
      this.rows.set(Store.id(row), row);
      this.added += 1;
   }
}

/** One harness and one store for each model. */
async function session(options, { file, ghostyles, engine }) {
   const design = readJson(path.join(FOLDER, 'design.json'));
   const dataset = options.dataset ?? path.resolve(ROOT, '..', design.faceSet.path);
   const rules = getEngine(engine);
   const models = checkModels(engine, { folders: [ASSETS] });
   const harness = await openHarness({ dataset, engine, ghostyles: ghostyles.map((id) => ({ id, url: `/ghostyles/${id}.json`, groups: design.candidates[id].groups, split: design.candidates[id].split })) });
   const store = new Store(path.join(options.output, file), {
      design: designHash(design), engine, threshold: rules.matchThreshold, models, browser: harness.version, info: harness.info, date: new Date().toISOString().slice(0, 10),
   });
   let loaded = null;
   let skin = null;
   /** Measure the patterns that the file does not have, and give the row of each one. */
   const measurer = (face, ghostyle) => async (patterns) => {
      const missing = patterns.filter((pattern) => !store.rows.has(`${face}|${ghostyle}|${patternKey(pattern)}`));
      if (missing.length && loaded !== face) {
         ({ skin } = await harness.call('loadFace', { poses: Object.fromEntries(design.poses.map((pose) => [pose, faceUrl(face, pose)])) }));
         loaded = face;
      }
      for (const pattern of missing) {
         const [row] = await harness.call('measure', { ghostyle, patterns: [pattern] });
         const { coverage, deltaL, deltaE } = row.poses[design.poses[0]];
         store.add({ face, ghostyle, key: patternKey(pattern), parts: pattern.parts, scale: pattern.scale ?? 1, ...((pattern.opacity ?? 1) < 1 && { opacity: pattern.opacity }), coverage, deltaL, deltaE, ...(pattern.parts.length ? {} : { skin: skin[design.poses[0]] }), poses: row.poses });
      }
      return patterns.map((pattern) => store.rows.get(`${face}|${ghostyle}|${patternKey(pattern)}`));
   };
   return { design, dataset, rules, harness, store, measurer };
}

/** The complete candidates on faces that the measurement does not use. */
async function screen(options) {
   const design = readJson(path.join(FOLDER, 'design.json'));
   const ids = Object.keys(design.candidates);
   for (const engine of options.engine ? [options.engine] : ENGINE_IDS) {
      const s = await session(options, { file: `screen.${engine}.ndjson`, ghostyles: ids, engine });
      const started = Date.now();
      try {
         for (const face of facesOf(s.dataset, design).screen) {
            for (const id of ids) await s.measurer(face, id)([{ parts: design.candidates[id].groups.map((_, i) => i) }, { parts: [] }]);
         }
      } finally { await s.harness.close(); }
      log(`screen ${engine}: ${s.store.added} patterns, ${((Date.now() - started) / 1000 / Math.max(1, s.store.added)).toFixed(2)} s each`);
   }
}

const facesOf = (dataset, design) => selectFaces(readJson(path.join(dataset, 'dataset.json')).identities.map(({ id }) => id), design.faceSet);

/** The searches of one cell. */
export async function searchCell({ face, faceIndex, groups, design, threshold, measure }) {
   const all = groups.map((_, i) => i);
   const [full, clean] = await measure([{ parts: all, scale: 1 }, { parts: [], scale: 1 }]);
   if (!Object.values(clean.poses).every((pose) => recognised(pose, threshold))) return { face, state: 'clean image not recognised' };
   if (!works(full, threshold)) return { face, state: 'complete pattern recognised' };
   const guided = await guidedRemoval(full, measure, threshold);
   const orders = randomOrders(all, design.randomOrders.count, design.randomOrders.seed + faceIndex);
   const random = [];
   for (const order of orders) random.push({ order, ...await orderedRemoval(full, order, measure, threshold) });
   const least = guided.path.at(-1);
   const smaller = await reduce(least, 'scale', design.scales, measure, threshold);
   const fainter = await reduce(least, 'opacity', design.opacities, measure, threshold);
   return { face, state: 'measured', full, guided, random, smaller, fainter };
}

async function measureAll(options) {
   if (!options.engine) throw new Error(`measure needs --engine: ${ENGINE_IDS.join(', ')}`);
   const design = readJson(path.join(FOLDER, 'design.json'));
   const ghostyles = options.ghostyles ?? design.ghostyles;
   if (!ghostyles) throw new Error('design.json has no "ghostyles": run screen first and write the choice there');
   const s = await session(options, { file: `measurements.${options.engine}.ndjson`, ghostyles, engine: options.engine });
   const faces = facesOf(s.dataset, design).measure;
   const started = Date.now();
   try {
      for (const [faceIndex, face] of faces.slice(0, options.faces ?? faces.length).entries()) {
         const states = [];
         for (const id of ghostyles) {
            const cell = await searchCell({ face, faceIndex, groups: design.candidates[id].groups, design, threshold: s.rules.matchThreshold, measure: s.measurer(face, id) });
            states.push(cell.state === 'measured' ? `${cell.full.parts.length}>${cell.guided.path.at(-1).parts.length}@${cell.smaller.path.at(-1).scale}~${cell.fainter.path.at(-1).opacity ?? 1}` : cell.state.split(' ')[0]);
         }
         log(`${options.engine} face ${face} (${faceIndex + 1}/${faces.length}): ${states.join('  ')}  | ${s.store.added} patterns, ${((Date.now() - started) / 60000).toFixed(1)} min`);
      }
   } finally { await s.harness.close(); }
}

/** The same searches on the measurements of the files, without a model. It fails when a measurement is missing. */
export async function replay(output, engine) {
   const design = readJson(path.join(FOLDER, 'design.json'));
   const file = path.join(output, `measurements.${engine}.ndjson`);
   const [head, ...rows] = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
   if (head.design !== designHash(design)) throw new Error(`${file} has another design`);
   const index = new Map(rows.map((row) => [Store.id(row), row]));
   const faces = [...new Set(rows.map((row) => row.face))].sort();
   const cells = {};
   for (const id of design.ghostyles) {
      cells[id] = [];
      for (const [faceIndex, face] of faces.entries()) {
         const measure = async (patterns) => patterns.map((pattern) => {
            const row = index.get(`${face}|${id}|${patternKey(pattern)}`);
            if (!row) throw new Error(`${file}: ${face} ${id} ${patternKey(pattern)} is not measured. Run measure again`);
            return row;
         });
         cells[id].push(await searchCell({ face, faceIndex, groups: design.candidates[id].groups, design, threshold: head.threshold, measure }));
      }
   }
   return { head, rows, cells };
}

/** The results as JSON, with one line for each face: the file stays small and a change is easy to read. */
function resultsText(results) {
   const lines = [];
   const text = JSON.stringify(results, (key, value) => (key === 'cells' && Array.isArray(value) ? value.map((cell) => `@${lines.push(JSON.stringify(cell)) - 1}@`) : value), 1);
   return `${text.replace(/"@(\d+)@"/g, (_, i) => lines[i])}\n`;
}

async function main() {
   const options = parseArgs(process.argv.slice(2));
   if (options.command === 'screen') return screen(options);
   if (options.command === 'measure') return measureAll(options);
   if (!['analyse', 'patterns', 'figure'].includes(options.command)) throw new Error('commands: screen, measure, analyse, patterns, figure');
   const design = readJson(path.join(FOLDER, 'design.json'));
   const runs = {};
   for (const engine of ENGINE_IDS) runs[engine] = await replay(options.output, engine);
   const dataset = options.dataset ?? path.resolve(ROOT, '..', design.faceSet.path);
   if (options.command === 'patterns') return writePatterns({ design, runs, folder: FOLDER, root: ROOT });
   if (options.command === 'figure') return writeFigure({ design, runs, folder: FOLDER, dataset });
   const results = analyse(design, runs);
   fs.writeFileSync(path.join(options.output, 'results.json'), resultsText(results));
   process.stdout.write(`${textTables(results)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
   main().catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
}
