#!/usr/bin/env node
/**
 * The numbers of the skin tone research. It reads the measurements of
 * `skin-tone.mjs measure`, and writes:
 *
 *   results/results.json   each summary of the report, for each engine separately
 *   results/faces.csv      one row for each face, skin level, engine and rule of colours
 *   tables.md              the tables of the report, in the work folder
 *   images.csv             one row for each image and engine, in the work folder
 *
 * Usage:
 *   node scripts-dev/research/skin-tone/analyse.mjs [--work <folder>] [--output <folder>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINES, getEngine } from '../../recognition-models/engines.mjs';
import { euclidean } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { SAME_FACE_OVERLAP } from '../../recognition-models/onnx.mjs';
import { BANDS, DELTAS, LEVELS, bandOf, bootstrapMean, groupBy, line, mean, median, pairedDifference, wilson } from './skin-core.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const ENGINE_IDS = Object.keys(ENGINES);
const DARK = LEVELS[0];
const LIGHT = LEVELS.at(-1);

/** Read the lines of one experiment. A key that is there two times counts one time. */
export function readMeasurements(folder, experiment) {
   const lines = new Map();
   for (const name of fs.readdirSync(folder).filter((n) => n.startsWith(`${experiment}-`) && n.endsWith('.ndjson')).sort()) {
      for (const text of fs.readFileSync(path.join(folder, name), 'utf8').split('\n')) {
         if (!text) continue;
         let row;
         try { row = JSON.parse(text); } catch { continue; }
         const key = [row.face, row.pose, row.level, row.ghostyle, row.delta].join('|');
         if (!lines.has(key)) lines.set(key, row);
      }
   }
   return [...lines.values()];
}

/**
 * One row for each image and engine. `found` is 1 when the engine finds a face
 * and it is on the MediaPipe mesh. `recognised` is 1 when the engine finds
 * the face and the distance from the clean frontal image of the same face, at
 * the same skin level, is at or below the threshold of the engine.
 */
export function flatten(measurements) {
   const rows = [];
   for (const { engines, ...image } of measurements) {
      for (const [engine, result] of Object.entries(engines)) {
         const threshold = getEngine(engine).matchThreshold;
         const { template, ...rest } = result;
         // The ONNX engines refuse a detection that is not on the mesh. face-api gives its box, and it gets the same rule here.
         const offFace = result.found !== 'lost' && result.overlap !== undefined && result.overlap !== null && result.overlap < SAME_FACE_OVERLAP;
         const found = result.found === 'lost' || offFace ? 0 : 1;
         const within = (distance) => (found && distance !== null && distance !== undefined ? Number(distance <= threshold) : 0);
         rows.push({
            ...image, engine, ...rest, detection: result.found, found, offFace,
            standard: found && result.found === 'ok' ? 1 : 0,
            recognised: within(result.distance),
            recognisedOriginal: within(result.toOriginal),
            template,
         });
      }
   }
   return rows;
}

const face = (row) => row.face;
const share = (rows, key) => bootstrapMean([...groupBy(rows, face).values()].map((list) => mean(list.map((row) => row[key]))));
/** The mean distance of the images with a face. Each face has the same weight. */
const distanceOf = (rows) => {
   const seen = rows.filter((row) => row.found);
   return { ...bootstrapMean([...groupBy(seen, face).values()].map((list) => mean(list.map((row) => row.distance)))), images: seen.length };
};

/** Found, recognised, and the distance, for one group of images. */
export function summary(rows) {
   const seen = rows.filter((row) => row.found);
   return {
      images: rows.length,
      faces: groupBy(rows, face).size,
      contrast: rows[0]?.contrast === undefined ? null : mean(rows.map((row) => row.contrast)),
      found: share(rows, 'found'),
      standard: share(rows, 'standard'),
      recognised: share(rows, 'recognised'),
      recognisedWhenFound: seen.length ? { images: seen.length, share: mean(seen.map((row) => row.recognised)) } : null,
      distance: distanceOf(rows),
      score: mean(rows.map((row) => row.score ?? 0)),
   };
}

const byLevel = (rows, make) => Object.fromEntries(LEVELS.map((level) => [level, make(rows.filter((row) => row.level === level))]));
const read = (value, pair) => ({ face, pair, value: (row) => row[value] ?? null });

/** The outcomes of a paired difference. A distance needs a face in the two images. A score below the floor is 0. */
const OUTCOMES = {
   recognised: (pair) => read('recognised', pair),
   found: (pair) => read('found', pair),
   score: (pair) => ({ face, pair, value: (row) => row.score ?? 0 }),
   distance: (pair) => ({ face, pair, value: (row) => (row.found ? row.distance : null) }),
};
export function differences(first, second, pair) {
   return Object.fromEntries(Object.entries(OUTCOMES).map(([name, make]) => [name, pairedDifference(first, second, make(pair))]));
}

/**
 * The difference of two differences inside each face: what the first change
 * has and the second one does not have. The colours of a Ghostyle also differ
 * from the skin in hue and in chroma, thus this is not the contrast of L* alone.
 */
function differenceOfDifferences([a0, a1], [b0, b1], outcome) {
   const perFace = (first, second, pair) => {
      const { value } = OUTCOMES[outcome](pair);
      const before = new Map(first.map((row) => [`${row.face}|${pair(row)}`, value(row)]));
      const groups = new Map();
      for (const row of second) {
         const a = before.get(`${row.face}|${pair(row)}`);
         const b = value(row);
         if (a === undefined || a === null || b === null) continue;
         if (!groups.has(row.face)) groups.set(row.face, []);
         groups.get(row.face).push(b - a);
      }
      return new Map([...groups].map(([id, list]) => [id, mean(list)]));
   };
   const first = perFace(a0, a1, (row) => row.pose);
   const second = perFace(b0, b1, (row) => `${row.pose}|${row.delta}`);
   return bootstrapMean([...first].filter(([id]) => second.has(id)).map(([id, value]) => value - second.get(id)));
}

/** Pairs of two different faces at one level: the part that the engine calls one person. */
function otherFaces(references, threshold) {
   const list = references.filter((row) => row.template);
   const distances = [];
   for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) distances.push(euclidean(list[i].template, list[j].template));
   return { pairs: distances.length, accepted: distances.filter((d) => d <= threshold).length, median: median(distances) };
}

function experimentA(rows) {
   const out = {};
   for (const engine of ENGINE_IDS) {
      const mine = rows.filter((row) => row.engine === engine);
      const clean = mine.filter((row) => row.ghostyle === null);
      const front = clean.filter((row) => row.pose === 'front');
      const probes = clean.filter((row) => row.pose !== 'front');
      const painted = mine.filter((row) => row.ghostyle !== null);
      const { matchThreshold } = getEngine(engine);
      const pose = (row) => row.pose;
      out[engine] = {
         threshold: matchThreshold,
         clean: byLevel(front, (list) => ({ ...summaryOfVersions(list), others: otherFaces(list, matchThreshold) })),
         cleanPoses: byLevel(probes, (list) => ({ ...summary(list), contrast: null })),
         // A second try of face-api can find something that is not the face.
         offFace: engine === 'face-api' ? { images: painted.length, found: painted.filter((row) => row.found).length, approximate: painted.filter((row) => row.found && row.detection === 'weak').length, off: painted.filter((row) => row.offFace).length, offWithinThreshold: painted.filter((row) => row.offFace && row.distance <= matchThreshold).length } : null,
         // The versions that the engine does not recognise as the original face.
         notTheOriginal: front.filter((row) => !row.recognisedOriginal).map((row) => ({ face: row.face, level: row.level, distance: row.toOriginal })),
         cleanSkin: differences(probes.filter((r) => r.level === LIGHT), probes.filter((r) => r.level === DARK), pose),
         ghostyles: Object.fromEntries([...groupBy(painted, (row) => row.ghostyle)].map(([ghostyle, list]) => {
            const own = list.filter((row) => row.delta === null);
            const fixed = list.filter((row) => row.delta !== null);
            const at = (from, level) => from.filter((row) => row.level === level);
            const delta = (value) => fixed.filter((row) => row.delta === value);
            const both = (row) => `${row.pose}|${row.level}`;
            const strong = fixed.filter((row) => row.delta !== 0);
            const change = (outcome) => ({
               total: pairedDifference(at(own, LIGHT), at(own, DARK), OUTCOMES[outcome](pose)),
               skin: pairedDifference(at(strong, LIGHT), at(strong, DARK), OUTCOMES[outcome]((row) => `${row.pose}|${row.delta}`)),
               rest: differenceOfDifferences([at(own, LIGHT), at(own, DARK)], [at(strong, LIGHT), at(strong, DARK)], outcome),
            });
            return [ghostyle, {
               original: byLevel(own, summary),
               fixed: Object.fromEntries(DELTAS.map((d) => [d, { all: summary(delta(d)), levels: byLevel(delta(d), summary) }])),
               // The same skin, and another contrast.
               contrastEffect: Object.fromEntries([-30, -15, 15, 30].map((d) => [d, differences(delta(0), delta(d), both)])),
               // The same contrast, and another skin.
               skinEffect: Object.fromEntries(DELTAS.map((d) => [d, differences(at(delta(d), LIGHT), at(delta(d), DARK), pose)])),
               originalColours: { recognised: change('recognised'), found: change('found'), distance: change('distance'), score: change('score') },
            }];
         })),
      };
   }
   return out;
}

function withoutBadVersions(rows) {
   const out = {};
   for (const engine of ENGINE_IDS) {
      const bad = new Set(rows.filter((row) => row.engine === engine && row.pose === 'front' && !row.recognisedOriginal).map(face));
      if (bad.size) out[engine] = { removed: [...bad], ghostyles: Object.fromEntries(Object.entries(experimentA(rows.filter((row) => !bad.has(row.face)))[engine].ghostyles).map(([id, g]) => [id, { contrastEffect: g.contrastEffect, originalColours: g.originalColours }])) };
   }
   return out;
}

/** The frontal image at one level against the frontal image as it was generated. */
function summaryOfVersions(rows) {
   const n = rows.length;
   const recognised = rows.filter((row) => row.recognisedOriginal).length;
   const distances = rows.filter((row) => row.found).map((row) => row.toOriginal);
   return { faces: n, found: rows.filter((row) => row.found).length, recognised, median: median(distances), largest: distances.length ? Math.max(...distances) : null };
}

function experimentB(rows, skin) {
   const banded = rows.map((row) => ({ ...row, band: bandOf(skin.get(row.face)), faceL: skin.get(row.face) }));
   const out = {};
   for (const engine of ENGINE_IDS) {
      const mine = banded.filter((row) => row.engine === engine);
      const clean = mine.filter((row) => row.ghostyle === null);
      const references = clean.filter((row) => row.pose === 'front');
      const usable = new Set(references.filter((row) => row.found).map(face));
      // Without a reference there is no distance: the face counts for the detection of the clean image only.
      const probes = mine.filter((row) => row.pose !== 'front' && usable.has(row.face));
      const byBand = (list, make) => Object.fromEntries(BANDS.map(({ id }) => [id, make(list.filter((row) => row.band === id))]));
      const trend = (list) => {
         const perFace = [...groupBy(list, face).values()];
         const L = perFace.map((group) => group[0].faceL);
         const shareOf = (key) => perFace.map((group) => mean(group.map((row) => row[key])));
         const seen = perFace.filter((group) => group.some((row) => row.found));
         const slope = (xs, ys) => {
            const { slope: value, r } = line(xs, ys);
            // 95% interval of r with the transformation of Fisher.
            const z = Math.atanh(Math.min(0.999999, Math.max(-0.999999, r ?? 0)));
            const half = 1.959964 / Math.sqrt(Math.max(1, xs.length - 3));
            return { n: xs.length, slopePer10: value === null ? null : value * 10, r, low: r === null ? null : Math.tanh(z - half), high: r === null ? null : Math.tanh(z + half) };
         };
         return { found: slope(L, shareOf('found')), recognised: slope(L, shareOf('recognised')), distance: slope(seen.map((g) => g[0].faceL), seen.map((g) => mean(g.filter((row) => row.found).map((row) => row.distance)))) };
      };
      out[engine] = {
         threshold: getEngine(engine).matchThreshold,
         reference: byBand(references, (list) => {
            const standard = list.filter((row) => row.standard).length;
            return { faces: list.length, found: list.filter((row) => row.found).length, standard, ...wilson(standard, list.length), others: otherFaces(list, getEngine(engine).matchThreshold) };
         }),
         clean: byBand(probes.filter((row) => row.ghostyle === null), summary),
         ghostyles: Object.fromEntries([...groupBy(probes.filter((row) => row.ghostyle !== null), (row) => row.ghostyle)].map(([ghostyle, list]) => [ghostyle, {
            original: { ...byBand(list.filter((row) => row.delta === null), summary), trend: trend(list.filter((row) => row.delta === null)) },
            fixed: Object.fromEntries(DELTAS.map((d) => {
               const some = list.filter((row) => row.delta === d);
               return [d, { ...byBand(some, summary), trend: trend(some), limited: some.filter((row) => row.limited).length }];
            })),
         }])),
      };
   }
   return out;
}

/** Numbers with four digits: the file is easier to compare. */
const tidy = (value) => JSON.parse(JSON.stringify(value, (_, v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : v)));

const plain = (value) => (value === null || value === undefined ? '' : value);

/** One row for each image and engine. It is large, thus it stays in the work folder. */
function imagesCsv(rowsOf) {
   const columns = ['face', 'pose', 'level', 'skinL', 'ghostyle', 'delta', 'contrast', 'area', 'limited', 'engine', 'detection', 'score', 'overlap', 'distance', 'toOriginal', 'recognised'];
   const lines = Object.entries(rowsOf).flatMap(([experiment, rows]) => rows.map((row) => [experiment, ...columns.map((key) => (key === 'recognised' && row.pose === 'front' ? '' : plain(row[key])))].join(',')));
   return `${[['experiment', ...columns].join(','), ...lines].join('\n')}\n`;
}

/**
 * One row for each face, level, engine and rule of colours, and columns for the
 * clean image and for each Ghostyle: how many of the two head poses have a
 * face, how many are recognised, and the mean distance.
 */
function facesCsv(rowsOf) {
   const patterns = [null, ...new Set(rowsOf.a.filter((row) => row.ghostyle).map((row) => row.ghostyle))];
   const head = ['experiment', 'face', 'level', 'skinL', 'engine', 'colours', ...patterns.flatMap((id) => [...(id ? ['contrast'] : []), 'found', 'recognised', 'distance'].map((name) => `${id ?? 'clean'}:${name}`))];
   const out = [head.join(',')];
   for (const [experiment, rows] of Object.entries(rowsOf)) {
      const probes = rows.filter((row) => row.pose !== 'front');
      for (const list of groupBy(probes, (row) => [row.face, row.level, row.engine].join('|')).values()) {
         for (const delta of [null, ...DELTAS]) {
            const cells = patterns.flatMap((id) => {
               const some = list.filter((row) => row.ghostyle === id && row.delta === (id ? delta : null));
               const seen = some.filter((row) => row.found);
               return [...(id ? [mean(some.map((row) => row.contrast))?.toFixed(1)] : []), seen.length, some.filter((row) => row.recognised).length, mean(seen.map((row) => row.distance))?.toFixed(3) ?? ''];
            });
            out.push([experiment, list[0].face, plain(list[0].level), mean(list.map((row) => row.skinL)).toFixed(1), list[0].engine, delta ?? 'original', ...cells].join(','));
         }
      }
   }
   return `${out.join('\n')}\n`;
}

const percent = (value) => (value === null || value === undefined ? 'no image' : `${Math.round(value * 1000) / 10}`);
const interval = (value, scale, digits) => (value.mean === null ? 'no pair' : `${(value.mean * scale).toFixed(digits)} (${(value.low * scale).toFixed(digits)} to ${(value.high * scale).toFixed(digits)})`);
const table = (head, body) => [head, head.map(() => '---'), ...body].map((cells) => `| ${cells.join(' | ')} |`).join('\n');
const both = (value) => `${percent(value.recognised.mean)} (${percent(value.found.mean)})`;

const PARTS = { total: 'original colours', skin: 'fixed difference', rest: 'the first less the second' };

/** The tables of the report as Markdown: a number is never copied by hand. */
function reportTables({ a, b, samples }, rows) {
   const parts = [];
   const add = (title, text) => parts.push(`## ${title}\n\n${text}`);
   const label = (engine) => ENGINES[engine].label;
   add('A clean versions', table(['Model', 'Skin L*', 'Found', 'Recognised as the original', 'Median distance', 'Largest distance', 'Pairs of two faces accepted'],
      ENGINE_IDS.flatMap((e) => LEVELS.map((level) => { const c = a[e].clean[level]; return [label(e), level, `${c.found} of ${c.faces}`, `${c.recognised} of ${c.faces}`, c.median.toFixed(3), c.largest.toFixed(3), `${c.others.accepted} of ${c.others.pairs}`]; }))));
   for (const e of ENGINE_IDS) {
      const patterns = Object.entries(a[e].ghostyles);
      add(`A fixed difference, ${label(e)}`, table(['Ghostyle', ...DELTAS.map(String), 'Original colours'],
         patterns.map(([id, g]) => [`\`${id}\``, ...DELTAS.map((d) => both(g.fixed[d].all)), both(summary(rows.a.filter((row) => row.engine === e && row.ghostyle === id && row.delta === null)))])));
      add(`A original colours by level, ${label(e)}`, table(['Ghostyle', ...LEVELS.map((level) => `L* ${level}`)], patterns.map(([id, g]) => [`\`${id}\``, ...LEVELS.map((level) => both(g.original[level]))])));
      add(`A effect of the contrast, ${label(e)}`, table(['Ghostyle', 'Difference', 'Found, points', 'Recognised, points', 'Distance'],
         patterns.flatMap(([id, g]) => [-30, 30].map((d) => { const c = g.contrastEffect[d]; return [`\`${id}\``, d, interval(c.found, 100, 1), interval(c.recognised, 100, 1), `${interval(c.distance, 1, 3)}, ${c.distance.faces} faces`]; }))));
      add(`A effect of the skin, ${label(e)}`, table(['Ghostyle', 'Colours', 'Found, points', 'Recognised, points', 'Distance'],
         patterns.flatMap(([id, g]) => ['total', 'skin', 'rest'].map((part) => [`\`${id}\``, PARTS[part], interval(g.originalColours.found[part], 100, 1), interval(g.originalColours.recognised[part], 100, 1), interval(g.originalColours.distance[part], 1, 3)]))));
      const bands = BANDS.map(({ id }) => id);
      const names = BANDS.map(({ label: name }) => name);
      add(`B clean, ${label(e)}`, table(['', ...names], [
         ['Reference found, standard detection', ...bands.map((id) => `${b[e].reference[id].standard} of ${b[e].reference[id].faces}`)],
         ['Reference found, all', ...bands.map((id) => `${b[e].reference[id].found} of ${b[e].reference[id].faces}`)],
         ['Pairs of two faces accepted', ...bands.map((id) => `${b[e].reference[id].others.accepted} of ${b[e].reference[id].others.pairs}`)],
         ['Clean, two poses', ...bands.map((id) => both(b[e].clean[id]))]]));
      add(`B by band, ${label(e)}`, table(['Ghostyle', 'Colours', ...names, 'r with found', 'r with recognised'],
         Object.entries(b[e].ghostyles).flatMap(([id, g]) => [['original', g.original], ...[-30, 0, 30].map((d) => [`${d}`, g.fixed[d]])].map(([name, c]) => [`\`${id}\``, name, ...bands.map((band) => both(c[band])),
            ...['found', 'recognised'].map((k) => (c.trend[k].r === null ? 'all the same' : `${c.trend[k].r.toFixed(2)} (${c.trend[k].low.toFixed(2)} to ${c.trend[k].high.toFixed(2)})`))]))));
   }
   add('B contrast of the original colours', table(['Ghostyle', ...BANDS.map(({ label: name }) => name)], Object.entries(b['face-api'].ghostyles).map(([id, g]) => [`\`${id}\``, ...BANDS.map((band) => g.original[band.id].contrast?.toFixed(1) ?? 'no image')])));
   const patterns = Object.keys(a['face-api'].ghostyles);
   for (const [name, sample, list] of [['B', samples.b, rows.b]]) {
      const cells = groupBy(list.filter((row) => row.ghostyle && row.delta === null), (row) => `${row.face}|${row.ghostyle}`);
      add(`${name} faces`, table(['Face', 'Skin L*', ...patterns.map((id) => `\`${id}\``)], [...sample.faces].sort((x, y) => x.skinL - y.skinL).map((f) => [f.id, f.skinL.toFixed(1), ...patterns.map((id) => {
         const some = cells.get(`${f.id}|${id}`) ?? [];
         return `${mean(some.map((row) => row.contrast))?.toFixed(0)}: ${ENGINE_IDS.map((e) => some.filter((row) => row.engine === e && row.recognised).length).join(' ')}`;
      })])));
   }
   return `${parts.join('\n\n')}\n`;
}

function main() {
   const argv = process.argv.slice(2);
   const option = (name, fallback) => (argv.includes(name) ? path.resolve(argv[argv.indexOf(name) + 1]) : fallback);
   const work = option('--work', path.join(ROOT, 'scratch', 'research', 'skin-tone'));
   const output = option('--output', path.join(HERE, 'results'));
   const folder = path.join(work, 'measurements');
   const readJson = (name) => JSON.parse(fs.readFileSync(path.join(work, name), 'utf8'));
   const samples = { a: readJson('sample-a.json'), b: readJson('sample-b.json') };
   const rows = Object.fromEntries(['a', 'b'].map((e) => {
      const chosen = new Set(samples[e].faces.map(({ id }) => id));
      return [e, flatten(readMeasurements(folder, e)).filter((row) => chosen.has(row.face))];
   }));
   const { patches, zone } = skinOfSet(readJson('skin-v0.1.json'));
   const list = (sample) => ({ ...sample, root: undefined, faces: sample.faces.map(({ id, seed, skinL, patchL }) => ({ id, seed, skinL, patchL })) });
   const results = {
      environment: { a: readJson('measurements/a-environment.json'), b: readJson('measurements/b-environment.json') },
      set01: { zone, patches },
      samples: { a: list(samples.a), b: list(samples.b) },
      clipped: byLevel(rows.a.filter((row) => row.engine === 'face-api' && row.ghostyle === null), (some) => Math.max(...some.map((row) => row.clipped))),
      a: experimentA(rows.a),
      // The same numbers without each face that has a version that the engine does not recognise as the original.
      aOnlyRecognisedVersions: withoutBadVersions(rows.a),
      b: experimentB(rows.b, new Map(samples.b.faces.map(({ id, skinL }) => [id, skinL]))),
   };
   fs.mkdirSync(output, { recursive: true });
   fs.writeFileSync(path.join(output, 'results.json'), `${JSON.stringify(tidy(results))}\n`);
   fs.writeFileSync(path.join(output, 'faces.csv'), facesCsv(rows));
   fs.writeFileSync(path.join(work, 'tables.md'), reportTables(results, rows));
   fs.writeFileSync(path.join(work, 'images.csv'), imagesCsv(rows));
   console.log(`analyse: ${rows.a.length / 3} images of experiment A, ${rows.b.length / 3} of experiment B -> ${output}`);
}

/** How many faces of a set are below some values of L*, with the two ways to read the skin. */
function skinOfSet(faces) {
   const count = (key) => {
      const values = faces.map((f) => f.images.front[key].L).sort((a, b) => a - b);
      return { n: values.length, min: values[0], median: median(values), max: values.at(-1), below40: values.filter((v) => v < 40).length, below50: values.filter((v) => v < 50).length, bands: Object.fromEntries(BANDS.map(({ id }) => [id, values.filter((v) => bandOf(v) === id).length])) };
   };
   return { zone: count('skin'), patches: count('patches') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
