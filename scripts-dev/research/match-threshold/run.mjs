#!/usr/bin/env node
/**
 * Research on the match threshold: how much does the result of a pattern
 * change with a stricter threshold?
 *
 * The measurements come from `scripts-dev/false-positives.cjs measure`, on the
 * generated face set of the backend. That command writes in the folder of the
 * face set, thus this script gives it a copy. No image and no descriptor
 * leaves the computer.
 *
 * Usage:
 *   node scripts-dev/research/match-threshold/run.mjs measure [--engine <id>] [--dataset <folder>] [--work <folder>]
 *   node scripts-dev/research/match-threshold/run.mjs collect [--dataset <folder>] [--work <folder>]
 *   node scripts-dev/research/match-threshold/run.mjs analyse
 *
 *   measure   measure the clean frontal images of the face set, then the images
 *             of the subset in plan.json with each pattern. Start it again to
 *             continue: a part that is complete is not measured again. A part
 *             is 14 frontal images, or one identity with each pattern.
 *   collect   calculate the distances from the parts and write distances.json.
 *             The descriptors stay in the work folder.
 *   analyse   write results.json and thresholds.json from distances.json, and
 *             the tables of tutorials/research-match-threshold.md. It needs no
 *             browser and no face set.
 *
 * Options:
 *   --engine <id>        one model only. Default: each model of plan.json
 *   --dataset <folder>   the face set. Default: the one in the backend checkout beside this repository
 *   --work <folder>      the copy of the face set and the parts. Default: scratch/research-match-threshold
 *
 * The models yunet-sface and scrfd-arcface need their files one time:
 *   node scripts-dev/recognition-models/setup.mjs yunet-sface scrfd-arcface
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { euclidean } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { round } from '../../false-positives/stats.mjs';
import { engineFiles, getEngine } from '../../recognition-models/engines.mjs';
import { comparePatterns, falseMatchRate, thresholdsWithIntervals } from './core.mjs';
import { fillTables, strongWithEachModel } from './tables.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const CLI = path.join(ROOT, 'scripts-dev', 'false-positives.cjs');
const DATASET = path.resolve(ROOT, '..', 'gstmxx-backend', 'storage', 'research', 'false-positives', 'v0.1');
const REPORT = path.join(ROOT, 'tutorials', 'research-match-threshold.md');
const CLEAN_PART = 14;
const FRONT = 'front';

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const out = (line) => process.stdout.write(`${line}\n`);
const plan = readJson(path.join(HERE, 'plan.json'));

/** Write a file in one step: an interruption leaves the old file or the new one. */
function writeText(file, text) {
   fs.writeFileSync(`${file}.tmp`, text);
   fs.renameSync(`${file}.tmp`, file);
}

function parseArgs([command, ...argv]) {
   const options = { command, engines: plan.engines, dataset: DATASET, work: path.join(ROOT, 'scratch', 'research-match-threshold') };
   while (argv.length) {
      const name = argv.shift();
      const value = argv.shift();
      if (!value) throw new Error(`${name} needs a value`);
      if (name === '--engine') options.engines = [getEngine(value).id];
      else if (name === '--dataset') options.dataset = path.resolve(value);
      else if (name === '--work') options.work = path.resolve(value);
      else throw new Error(`unknown option ${name}`);
   }
   return options;
}

/** Copy the face set one time. The parts read the copy, and the original stays as it is. */
function copyDataset({ dataset, work }) {
   const target = path.join(work, 'set');
   if (!fs.existsSync(path.join(target, 'dataset.json'))) {
      const data = readJson(path.join(dataset, 'dataset.json'));
      // The rule of the project: no file with the descriptors of real persons.
      if (data.synthetic !== true) throw new Error('this research is for generated faces only');
      if (data.version !== plan.dataset.version || data.identities.length !== plan.dataset.identities) throw new Error('the face set is not the one of plan.json');
      fs.cpSync(path.join(dataset, 'faces'), path.join(target, 'faces'), { recursive: true });
      writeText(path.join(target, 'dataset.json'), JSON.stringify(data));
   }
   return target;
}

/** The parts of one model: a small face set for each one, with its own dataset.json. */
function partsOf(engine, data) {
   const ids = data.identities.map((identity) => identity.id);
   const parts = [];
   for (let i = 0; i < ids.length; i += CLEAN_PART) parts.push({ name: `clean-${ids[i]}`, ids: ids.slice(i, i + CLEAN_PART), poses: [FRONT], ghostyles: 'none' });
   for (const id of plan.subset.identities) parts.push({ name: `painted-${id}`, ids: [id], poses: plan.subset.poses, ghostyles: plan.patterns.join(',') });
   return parts.map((part) => ({ ...part, engine }));
}

/** The measurements of a part, or null when it is not complete. */
function readPart(folder, part) {
   try {
      const file = readJson(path.join(folder, engineFiles(part.engine).measurements));
      const complete = file.images.length === part.ids.length * part.poses.length && (part.ghostyles === 'none') === (file.ghostyles.length === 0);
      return complete ? file : null;
   } catch {
      return null;
   }
}

const partFolder = (work, part) => path.join(work, 'parts', part.engine, part.name);

function measure(options) {
   const set = copyDataset(options);
   const data = readJson(path.join(set, 'dataset.json'));
   const started = Date.now();
   for (const engine of options.engines) {
      const parts = partsOf(engine, data);
      parts.forEach((part, i) => {
         const folder = partFolder(options.work, part);
         if (readPart(folder, part)) return;
         fs.mkdirSync(folder, { recursive: true });
         const faces = path.join(folder, 'faces');
         if (!fs.existsSync(faces)) fs.symlinkSync(path.join(set, 'faces'), faces, 'junction');
         writeText(path.join(folder, 'dataset.json'), JSON.stringify({ ...data, poses: data.poses.filter((p) => part.poses.includes(p.key)), identities: data.identities.filter((d) => part.ids.includes(d.id)) }));
         const args = [CLI, 'measure', '--dataset', folder, '--engine', engine, '--ghostyles', part.ghostyles];
         if (engine === 'face-api') args.push('--composites', '0');
         const run = spawnSync(process.execPath, args, { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' });
         if (!readPart(folder, part)) throw new Error(`${engine} ${part.name}: ${run.stderr.trim().split('\n').pop()}`);
         out(`${engine}: ${i + 1} of ${parts.length} parts, ${Math.round((Date.now() - started) / 1000)} s`);
      });
   }
}

/** One row of the pair distances for each identity: its distances to the identities after it. */
function collect(options) {
   const data = readJson(path.join(options.work, 'set', 'dataset.json'));
   const ids = data.identities.map((identity) => identity.id);
   const engines = {};
   let patterns = null;
   for (const engine of plan.engines) {
      const files = partsOf(engine, data).map((part) => {
         const file = readPart(partFolder(options.work, part), part);
         if (!file) throw new Error(`${engine} ${part.name} is not complete. Run measure again`);
         return { part, file };
      });
      const clean = files.filter(({ part }) => part.ghostyles === 'none').flatMap(({ file }) => file.images);
      const template = new Map(clean.map((image) => [image.identity, image.clean.descriptor]));
      if (ids.some((id) => !template.get(id))) throw new Error(`${engine}: a frontal image has no face`);
      const painted = files.filter(({ part }) => part.ghostyles !== 'none');
      patterns ??= painted[0].file.ghostyles.map((g) => g.id);
      const distance = (image, row) => (row.descriptor ? round(euclidean(row.descriptor, template.get(image.identity)), 5) : null);
      const probes = (pick) => painted.map(({ file }) => plan.subset.poses.map((pose) => {
         const image = file.images.find((item) => item.pose === pose);
         const row = pick(image);
         // `no-mesh` would mean that the pattern was not painted: it is not a result of the detector.
         if (row.detection === 'no-mesh') throw new Error(`${engine} ${image.identity} ${pose}: no mesh, the pattern was not painted`);
         return distance(image, row);
      }));
      // The turned clean images against the other persons: the comparison of the probes, not of the calibration.
      const others = painted.flatMap(({ file }) => file.images).filter((image) => image.clean.descriptor)
         .flatMap((image) => ids.filter((id) => id !== image.identity).map((id) => euclidean(image.clean.descriptor, template.get(id))));
      const { userAgent, ghostyles, ...environment } = files[0].file.environment;
      engines[engine] = {
         tool: files[0].file.tool,
         environment,
         pairs: ids.map((id, i) => ids.slice(i + 1).map((other) => round(euclidean(template.get(id), template.get(other)), 5))),
         turned: { comparisons: others.length, near: others.filter((d) => d <= getEngine(engine).matchThreshold).map((d) => round(d, 5)).sort((a, b) => a - b) },
         clean: probes((image) => image.clean),
         patterns: Object.fromEntries(patterns.map((id) => [id, probes((image) => image.ghostyles[id])])),
      };
   }
   const row = (value) => JSON.stringify(value);
   const body = Object.entries(engines).map(([id, e]) => ` ${row(id)}: {\n  "tool": ${row(e.tool)},\n  "environment": ${row(e.environment)},\n  "pairs": [\n${e.pairs.map((list) => `   ${row(list)}`).join(',\n')}\n  ],\n  "turned": ${row(e.turned)},\n  "clean": ${row(e.clean)},\n  "patterns": {\n${Object.entries(e.patterns).map(([key, list]) => `   ${row(key)}: ${row(list)}`).join(',\n')}\n  }\n }`);
   const note = 'Distances only. pairs: identity i against each identity after it, clean frontal images. turned: the turned clean images of the subset against the frontal images of the other identities, how many comparisons and the distances at or below the threshold of today. clean and patterns: one list for each identity of the subset, one distance for each pose, against the clean frontal image. null: no face found.';
   writeText(path.join(HERE, 'distances.json'), `{\n "note": ${row(note)},\n "identities": ${row(ids)},\n "subset": ${row({ identities: plan.subset.identities, poses: plan.subset.poses })},\n "engines": {\n${body.join(',\n')}\n }\n}\n`);
   out(`collect: distances.json, ${patterns.length} patterns, ${plan.subset.identities.length * plan.subset.poses.length} poses, ${plan.engines.length} models`);
}

/** The results of each model. The thresholds of today are a third rate: the most permissive one. */
export function analyseDistances(distances) {
   const options = plan.bootstrap;
   const n = distances.identities.length;
   return Object.fromEntries(plan.engines.map((id) => {
      const engine = distances.engines[id];
      const pairs = engine.pairs.flatMap((list, a) => list.map((distance, k) => ({ a, b: a + 1 + k, distance })));
      if (pairs.length !== plan.calibration.pairs) throw new Error(`${id}: ${pairs.length} pairs, and the plan has ${plan.calibration.pairs}`);
      const calibration = thresholdsWithIntervals(pairs, n, plan.calibration.falseMatchRates, options);
      const today = falseMatchRate(pairs, n, getEngine(id).matchThreshold, options);
      const rates = [
         { key: 'today', threshold: today.threshold, interval: null },
         ...calibration.filter((c) => c.threshold !== null).map((c) => ({ key: String(c.rate), threshold: c.threshold, interval: c.interval })),
      ];
      const turned = { comparisons: engine.turned.comparisons, matched: Object.fromEntries(rates.map(({ key, threshold }) => [key, engine.turned.near.filter((d) => d <= threshold).length])) };
      return [id, { name: getEngine(id).label, today, calibration, turned, ...comparePatterns({ rates, clean: engine.clean, patterns: engine.patterns }, options) }];
   }));
}

function analyse() {
   const results = analyseDistances(readJson(path.join(HERE, 'distances.json')));
   writeText(path.join(HERE, 'results.json'), `${JSON.stringify(results, null, 1)}\n`);
   const thresholds = Object.fromEntries(Object.entries(results).map(([id, r]) => [id, r.calibration.filter((c) => c.threshold !== null).map(({ rate, threshold, interval }) => ({ rate, threshold, interval }))]));
   writeText(path.join(HERE, 'thresholds.json'), `${JSON.stringify(thresholds, null, 1)}\n`);
   // The results of the persons come from persons.mjs. Their distances are not in the repository.
   const persons = readJson(path.join(HERE, 'results-persons.json'));
   writeText(REPORT, fillTables(fs.readFileSync(REPORT, 'utf8'), results, persons));
   const strong = strongWithEachModel(results, persons);
   out(`strong with each model at each rate: ${strong.generated.length} patterns on generated faces, ${strong.persons.length} on persons, ${strong.generated.filter((id) => strong.persons.includes(id)).length} on both (${strong.generated.join(', ')})`);
   for (const [id, r] of Object.entries(results)) {
      out(`${id}: ${r.today.threshold} accepts ${r.today.matched} of ${r.today.pairs} pairs; ${r.calibration.map((c) => `${c.rate}: ${c.threshold ?? 'not enough pairs'}${c.interval ? ` (${c.interval.join(' to ')})` : ''}`).join('; ')}`);
   }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
   try {
      const options = parseArgs(process.argv.slice(2));
      const commands = { measure, collect, analyse };
      if (!Object.hasOwn(commands, options.command)) throw new Error('give a command: measure, collect or analyse');
      commands[options.command](options);
   } catch (error) {
      process.stderr.write(`match-threshold: ${error.message}\n`);
      process.exitCode = 1;
   }
}
