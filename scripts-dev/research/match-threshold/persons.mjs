#!/usr/bin/env node
/**
 * The research on the match threshold with videos of real persons: do the
 * results with generated faces stay the same? The rules are in
 * plan-persons.json.
 *
 * A descriptor is biometric data. This script keeps the descriptors in memory.
 * The disk gets the frames and the distances, in a work folder that is outside
 * the repository, and `delete` removes them. No name of a video goes in a
 * file: the persons are p1, p2, and so on. `analyse` writes in the terminal.
 * With `--publish` it also writes results-persons.json, which has sums for all
 * the persons together. Ask each person for consent before you use a video, and
 * for a second consent before you publish the sums.
 *
 * Usage:
 *   node scripts-dev/research/match-threshold/persons.mjs frames --videos <folder>
 *   node scripts-dev/research/match-threshold/persons.mjs measure [--engine <id>]
 *   node scripts-dev/research/match-threshold/persons.mjs analyse [--patterns] [--new <p1,p2>] [--publish]
 *   node scripts-dev/research/match-threshold/persons.mjs delete
 *
 *   frames    take the frames of each video, measure the head pose and select
 *             the reference and the turned images. One video for each person.
 *             It needs ffmpeg.
 *   measure   measure each selected image, clean and with each pattern. Each
 *             image is saved at once: start the command again to continue.
 *   analyse   compare with distances.json, which is from generated faces.
 *             --patterns also shows one line for each pattern. --new compares
 *             these persons apart from the others: use it for persons that no
 *             earlier measurement had.
 *   delete    remove the work folder.
 *
 * Options:
 *   --engine <id>     one model only. Default: each model of plan.json
 *   --work <folder>   Default: match-threshold-persons in the temporary folder of the computer
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { euclidean } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { round } from '../../false-positives/stats.mjs';
import { DEFAULT_ENGINE, getEngine } from '../../recognition-models/engines.mjs';
import { ASSETS, checkModels } from '../../recognition-models/models.mjs';
import ghostyleList from '../../ghostyle-list.cjs';
import { agreementOfSmallGroups, compareGroups, comparePatterns } from './core.mjs';
import { effectLabel, RATES } from './tables.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const HARNESS = '/scripts-dev/false-positives/harness.html';
const NEAR = 0.15;
/** With fewer persons, a sum says too much about each one. */
const MIN_PERSONS = 5;
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const out = (line = '') => process.stdout.write(`${line}\n`);
const plan = readJson(path.join(HERE, 'plan.json'));
const rules = readJson(path.join(HERE, 'plan-persons.json')).frames;

// ---------------------------------------------------------------------------
// The selection of the frames: head poses only, no recognition
// ---------------------------------------------------------------------------

const apart = (a, b) => Math.hypot(a.yaw - b.yaw, a.pitch - b.pitch);

/**
 * The reference and the turned images of one person.
 *
 * @param {{file: string, t: number, yaw: number, pitch: number, found: boolean}[]} frames
 *   `found`: the standard detection of face-api finds the face.
 */
export function selectFrames(frames, { turn, perPerson, minSecondsApart }) {
   const flat = (f) => Math.abs(f.yaw) + Math.abs(f.pitch);
   const reference = frames.filter((f) => f.found).sort((a, b) => flat(a) - flat(b) || a.t - b.t)[0];
   if (!reference) throw new Error('no frame can be the reference');
   const pool = frames.filter((f) => apart(f, reference) >= turn[0] && apart(f, reference) <= turn[1]);
   const selected = [];
   const free = (f) => [reference, ...selected].every((s) => Math.abs(s.t - f.t) >= minSecondsApart - 1e-9);
   while (selected.length < perPerson) {
      const nearest = (f) => Math.min(...[reference, ...selected].map((s) => apart(s, f)));
      const next = pool.filter(free).sort((a, b) => nearest(b) - nearest(a) || a.t - b.t)[0];
      if (!next) throw new Error(`only ${selected.length} turned images of ${perPerson}`);
      selected.push(next);
   }
   return { reference, turned: selected.sort((a, b) => a.t - b.t) };
}

// ---------------------------------------------------------------------------
// The page that measures: the one of false-positives.cjs
// ---------------------------------------------------------------------------

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png' };

async function openHarness(work, init) {
   const { chromium } = await import('@playwright/test');
   const server = http.createServer((req, res) => {
      const pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
      const [base, name] = pathname.startsWith('/__frames/') ? [path.join(work, 'frames'), pathname.slice(9)] : [ROOT, pathname];
      const target = path.resolve(base, `.${name}`);
      if (!target.startsWith(base + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(target).pipe(res);
   });
   await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
   const local = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((file) => fs.existsSync(file));
   const browser = await chromium.launch({ headless: true, executablePath: local, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader'] });
   const close = async () => { await browser.close(); await new Promise((resolve) => { server.close(resolve); }); };
   try {
      const page = await browser.newPage();
      await page.goto(`http://127.0.0.1:${server.address().port}${HARNESS}`);
      await page.waitForFunction(() => window.fpReady, null, { timeout: 60000 });
      const call = async (name, value) => {
         try {
            return await page.evaluate(([fn, arg]) => window.fp[fn](arg), [name, value]);
         } catch (error) {
            // The text of a browser error can have a part of a descriptor in it.
            throw new Error(error.message.split('\n')[0].replace(/-?\d*\.\d{3,}(?:e[-+]?\d+)?/gi, '#'));
         }
      };
      await call('init', init);
      return { call, close };
   } catch (error) {
      await close();
      throw error;
   }
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

async function takeFrames({ videos, work }, open) {
   if (!videos) throw new Error('frames needs --videos <folder>');
   if (path.resolve(work).startsWith(ROOT + path.sep)) throw new Error('the work folder must be outside the repository');
   const files = fs.readdirSync(videos).filter((name) => /\.(mp4|mov|webm|mkv)$/i.test(name));
   if (files.length < 2) throw new Error('two videos or more are necessary, one for each person');
   // A random order: the number of a person does not follow the name of the video.
   for (let i = files.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [files[i], files[j]] = [files[j], files[i]]; }
   fs.mkdirSync(path.join(work, 'frames'), { recursive: true, mode: 0o700 });
   const persons = [];
   files.forEach((name, i) => {
      const id = `p${i + 1}`;
      const run = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(videos, name), '-vf', `fps=${rules.perSecond},scale='if(gt(iw,ih),min(iw,${rules.longSide}),-2)':'if(gt(iw,ih),-2,min(ih,${rules.longSide}))'`, path.join(work, 'frames', `${id}-%04d.png`)]);
      if (run.status !== 0) throw new Error(`ffmpeg cannot read a video (${id})`);
      persons.push(id);
   });
   const harness = await open(work, { ghostyles: [], age: false });
   const poses = {};
   try {
      for (const id of persons) {
         const frames = [];
         for (const file of fs.readdirSync(path.join(work, 'frames')).filter((name) => name.startsWith(`${id}-`)).sort()) {
            const { pose, score } = await harness.call('probe', { url: `/__frames/${file}` });
            if (pose) frames.push({ file, t: round((Number(file.slice(-8, -4)) - 1) / rules.perSecond, 2), yaw: pose.yaw, pitch: pose.pitch, found: score !== null });
         }
         poses[id] = frames;
         // The number of frames says which video it is, for --new.
         out(`${id}: ${frames.length} frames with a head pose`);
      }
   } finally {
      await harness.close();
   }
   fs.writeFileSync(path.join(work, 'poses.json'), JSON.stringify(poses));
   const selection = Object.fromEntries(Object.entries(poses).map(([id, frames]) => {
      try { return [id, selectFrames(frames, rules)]; } catch (error) { throw new Error(`${id}: ${error.message}`); }
   }));
   const keep = new Set(Object.values(selection).flatMap(({ reference, turned }) => [reference, ...turned].map((f) => f.file)));
   for (const file of fs.readdirSync(path.join(work, 'frames'))) if (!keep.has(file)) fs.rmSync(path.join(work, 'frames', file));
   fs.writeFileSync(path.join(work, 'selection.json'), JSON.stringify(selection));
}

const rowsFile = (work, engine) => path.join(work, `distances.${engine}.ndjson`);
function readRows(work, engine) {
   const file = rowsFile(work, engine);
   if (!fs.existsSync(file)) return [];
   // An interruption can leave a part of the last line.
   return fs.readFileSync(file, 'utf8').split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
}

/** Measure the selected images. A row has distances only: the descriptors stay in this function. */
export async function measure({ work, engines }, open = openHarness) {
   const selection = readJson(path.join(work, 'selection.json'));
   const patterns = ghostyleList.resolveGhostyles(plan.patterns);
   for (const engine of engines) {
      if (open === openHarness && engine !== DEFAULT_ENGINE) checkModels(engine, { folders: [ASSETS] });
      const done = new Set(readRows(work, engine).map((row) => row.file));
      const jobs = Object.entries(selection).flatMap(([person, { turned }]) => turned.map(({ file }) => ({ person, file })));
      if (jobs.every(({ file }) => done.has(file))) continue;
      const references = {};
      const templates = await open(work, { ghostyles: [], age: false, engine });
      try {
         for (const [person, { reference }] of Object.entries(selection)) {
            const { clean } = await templates.call('measure', { url: `/__frames/${reference.file}` });
            if (!clean.descriptor) throw new Error(`${engine}: the reference of ${person} has no face`);
            references[person] = clean.descriptor;
         }
      } finally {
         await templates.close();
      }
      const between = (descriptor, person) => (descriptor ? round(euclidean(descriptor, references[person]), 5) : null);
      const harness = await open(work, { ghostyles: patterns, age: false, engine });
      try {
         for (const { person, file } of jobs) {
            if (done.has(file)) continue;
            const image = await harness.call('measure', { url: `/__frames/${file}` });
            const rows = Object.entries(image.ghostyles);
            if (rows.some(([, row]) => row.detection === 'no-mesh')) throw new Error(`${file}: no mesh, the patterns were not painted`);
            fs.appendFileSync(rowsFile(work, engine), `${JSON.stringify({
               person, file,
               clean: between(image.clean.descriptor, person),
               others: Object.keys(references).filter((id) => id !== person).map((id) => between(image.clean.descriptor, id)),
               patterns: Object.fromEntries(rows.map(([id, row]) => [id, between(row.descriptor, person)])),
            })}\n`, { mode: 0o600 });
            done.add(file);
            out(`${engine}: ${done.size} of ${jobs.length} images`);
         }
         // The pairs of two references. Only the distances: they have no person.
         const ids = Object.keys(references);
         const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => between(references[a], b)));
         fs.writeFileSync(path.join(work, `pairs.${engine}.json`), JSON.stringify(pairs.sort((a, b) => a - b)), { mode: 0o600 });
      } finally {
         await harness.close();
      }
   }
}

/** The distances of the persons in the form of distances.json: one list for each person. */
function personsOf(work, engine) {
   const selection = readJson(path.join(work, 'selection.json'));
   const rows = new Map(readRows(work, engine).map((row) => [row.file, row]));
   const lists = (pick) => Object.values(selection).map(({ turned }) => turned.map(({ file }) => {
      if (!rows.has(file)) throw new Error(`${engine}: the measurement is not complete. Run measure again`);
      return pick(rows.get(file));
   }));
   const patterns = Object.keys(rows.values().next().value?.patterns ?? {});
   return {
      clean: lists((row) => row.clean),
      patterns: Object.fromEntries(patterns.map((id) => [id, lists((row) => row.patterns[id])])),
      others: lists((row) => row.others).flat(2),
      pairs: readJson(path.join(work, `pairs.${engine}.json`)),
   };
}

/** The persons of `list` in the form of `personsOf`, without the comparisons between persons. */
const subset = ({ clean, patterns }, list) => ({ clean: list.map((i) => clean[i]), patterns: Object.fromEntries(Object.entries(patterns).map(([id, rows]) => [id, list.map((i) => rows[i])])) });
const extremes = (list) => [Math.min(...list), Math.max(...list)];

/**
 * The results of one model for all the persons together. No value is for one
 * person, and there is no list with one value for each person: the publication
 * of this object is what the persons gave consent for.
 *
 * @param {ReturnType<typeof personsOf>} persons
 * @param {object} generated The model in distances.json.
 * @param {object} before The model in results.json.
 * @param {number[]} fresh The indexes of the persons that no earlier measurement had.
 */
export function summarise(persons, generated, before, fresh = []) {
   const rates = [{ key: 'today', threshold: before.today.threshold, interval: null }, ...before.calibration.filter((c) => c.threshold !== null).map((c) => ({ key: String(c.rate), threshold: c.threshold, interval: c.interval }))];
   const result = comparePatterns({ rates, clean: persons.clean, patterns: persons.patterns }, { ...plan.bootstrap, small: true });
   const groups = compareGroups(rates, generated, persons, NEAR);
   const all = persons.clean.map((_, i) => i);
   const against = (list) => compareGroups(rates, generated, subset(persons, list), NEAR);
   const without = all.map((i) => against(all.filter((k) => k !== i)));
   const parts = fresh.length ? { earlier: against(all.filter((i) => !fresh.includes(i))), new: against(fresh) } : {};
   const sides = (g) => ({ tau: g.tau, more: g.patterns.filter((p) => p.difference > NEAR).length, less: g.patterns.filter((p) => p.difference < -NEAR).length });
   // Not in plan-persons.json: it was added after the first model, to know what a small group changes alone.
   const scaleFor = (count) => agreementOfSmallGroups(rates, generated, Object.fromEntries(before.patterns.map((p) => [p.id, p.effect])), { count, margin: NEAR, repeats: 200, seed: plan.bootstrap.seed });
   const small = scaleFor(result.identities);
   const smallNew = fresh.length > 1 ? scaleFor(fresh.length) : null;
   const accepted = (list, threshold) => { const found = list.filter((d) => d !== null); return { accepted: found.filter((d) => d <= threshold).length, comparisons: found.length }; };
   const old = Object.fromEntries(before.patterns.map((p) => [p.id, p]));
   return {
      persons: result.identities, images: result.probes, generatedImages: before.probes,
      rates: Object.fromEntries(rates.map(({ key, threshold }) => {
         const g = groups[key];
         return [key, {
            threshold,
            references: accepted(persons.pairs, threshold), turned: accepted(persons.others, threshold),
            clean: { recognised: result.clean[key].recognised, interval: result.clean[key].interval, generated: before.clean[key].recognised, difference: g.clean.difference, differenceInterval: g.clean.interval },
            tau: g.tau, near: g.near, clearMore: g.patterns.filter((p) => p.clear && p.difference > 0).length, clearLess: g.patterns.filter((p) => p.clear && p.difference < 0).length,
            floor: result.floor[key], generatedFloor: before.floor[key],
            small: small[key],
            without: Object.fromEntries(['tau', 'more', 'less'].map((name) => [name, extremes(without.map((w) => sides(w[key])[name]))])),
            groups: Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, { ...sides(part[key]), ...(name === 'new' && smallNew ? { small: smallNew[key].tau } : {}) }])),
         }];
      })),
      sameEffect: result.patterns.filter((p) => p.effect.join() === old[p.id].effect.join()).length,
      sameEffectSmall: small.sameEffect,
      cleanNoFace: result.cleanNoFace,
      orders: result.orders.map(({ from, to, tau, reversed, supported, examples }) => ({ from, to, tau, reversed, supported, examples })),
      patterns: result.patterns.map((p) => ({
         id: p.id, noFace: p.noFace, effect: p.effect,
         at: Object.fromEntries(rates.map(({ key }) => { const g = groups[key].patterns.find((item) => item.id === p.id); return [key, { recognised: p.at[key].recognised, interval: p.at[key].interval, generated: g.generated, difference: g.difference, clear: g.clear }]; })),
      })),
   };
}

const percent = (value) => `${(100 * value).toFixed(1)}%`;
const range = ([low, high]) => `${percent(Math.max(-1, low))} to ${percent(Math.min(1, high))}`;

function print(name, r, before, each) {
   const scale = ({ median, range: [low, high] }) => `${median} (${low} to ${high})`;
   out(`\n== ${name}: ${r.persons} persons, ${r.images} turned images, ${r.cleanNoFace} clean images with no face`);
   for (const [key, at] of Object.entries(r.rates)) {
      const of = ({ accepted, comparisons }) => `${accepted} of ${comparisons}`;
      out(`${key}, threshold ${at.threshold}`);
      out(`  different persons accepted: ${of(at.references)} pairs of references, ${of(at.turned)} turned images against a reference`);
      out(`  no paint: persons ${at.clean.recognised} of ${r.images} (${range(at.clean.interval)}), generated ${at.clean.generated} of ${r.generatedImages}, difference ${range(at.clean.differenceInterval)}`);
      out(`  ${r.patterns.length} patterns: tau-b ${at.tau}, near ${at.near}, clear difference: more recognised ${at.clearMore}, less ${at.clearLess}; no pose recognised: persons ${at.floor}, generated ${at.generatedFloor}`);
      out(`    ${r.persons} generated faces against the other generated faces: tau-b ${scale(at.small.tau)}, near ${scale(at.small.near)}, clear difference ${scale(at.small.clear)}`);
      out(`    without one person: tau-b ${at.without.tau.join(' to ')}, more recognised ${at.without.more.join(' to ')}, less ${at.without.less.join(' to ')}`);
      for (const [group, g] of Object.entries(at.groups)) out(`    ${group} persons only: tau-b ${g.tau}, more recognised ${g.more}, less ${g.less}${g.small ? `; the same number of generated faces: tau-b ${scale(g.small)}` : ''}`);
   }
   const labels = Object.groupBy(r.patterns, effectLabel);
   out(`  effect: ${Object.entries(labels).map(([label, list]) => `${label} ${list.length}`).join(', ')}`);
   out(`  the same rates as with generated faces: ${r.sameEffect} of ${r.patterns.length}. With ${r.persons} generated faces: ${scale(r.sameEffectSmall)}`);
   for (const o of r.orders) out(`  order ${o.from} to ${o.to}: tau-b ${o.tau}, reversed ${o.reversed}, clear ${o.supported} ${o.examples.map((pair) => pair.join(' / ')).join('; ')}`);
   if (!each) return;
   const old = Object.fromEntries(before.patterns.map((p) => [p.id, effectLabel(p)]));
   out(`  ${'pattern'.padEnd(34)}${RATES.map(([, label]) => label.padEnd(16)).join('')}no face  effect (generated)`);
   for (const p of r.patterns) out(`  ${p.id.padEnd(34)}${RATES.map(([key]) => { const at = p.at[key]; return `${Math.round((100 * at.recognised) / r.images)} (${Math.round(100 * at.generated)})${at.clear ? ' !' : ''}`.padEnd(16); }).join('')}${String(p.noFace).padEnd(9)}${effectLabel(p)} (${old[p.id]})`);
}

function analyse({ work, engines, patterns: each, publish, fresh = [] }) {
   const distances = readJson(path.join(HERE, 'distances.json'));
   const results = readJson(path.join(HERE, 'results.json'));
   const ids = Object.keys(readJson(path.join(work, 'selection.json')));
   if (fresh.some((id) => !ids.includes(id))) throw new Error(`the persons are ${ids.join(', ')}`);
   if (publish && engines.length !== plan.engines.length) throw new Error('--publish needs all the models');
   if (publish && ids.length < MIN_PERSONS) throw new Error(`--publish needs ${MIN_PERSONS} persons or more`);
   const summary = Object.fromEntries(engines.map((engine) => [engine, summarise(personsOf(work, engine), distances.engines[engine], results[engine], fresh.map((id) => ids.indexOf(id)))]));
   for (const engine of engines) print(getEngine(engine).label, summary[engine], results[engine], each);
   if (!publish) { out('\nThese numbers are from a few persons. Do not publish them without the consent of each one.'); return; }
   fs.writeFileSync(path.join(HERE, 'results-persons.json'), `${JSON.stringify({ note: 'Sums for all the persons together. Each person gave consent to publish the results of the group.', engines: summary }, null, 1)}\n`);
   out('\nresults-persons.json is written. Run the command analyse of run.mjs for the tables of the report.');
}

function parseArgs([command, ...argv]) {
   const options = { command, engines: plan.engines, work: path.join(os.tmpdir(), 'match-threshold-persons') };
   while (argv.length) {
      const name = argv.shift();
      if (name === '--patterns' || name === '--publish') { options[name.slice(2)] = true; continue; }
      const value = argv.shift();
      if (!value) throw new Error(`${name} needs a value`);
      if (name === '--engine') options.engines = [getEngine(value).id];
      else if (name === '--videos') options.videos = path.resolve(value);
      else if (name === '--new') options.fresh = value.split(',');
      else if (name === '--work') options.work = path.resolve(value);
      else throw new Error(`unknown option ${name}`);
   }
   return options;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
   try {
      const options = parseArgs(process.argv.slice(2));
      if (options.command === 'frames') await takeFrames(options, openHarness);
      else if (options.command === 'measure') await measure(options);
      else if (options.command === 'analyse') analyse(options);
      else if (options.command === 'delete') fs.rmSync(options.work, { recursive: true, force: true });
      else throw new Error('give a command: frames, measure, analyse or delete');
   } catch (error) {
      process.stderr.write(`match-threshold persons: ${error.message}\n`);
      process.exitCode = 1;
   }
}
