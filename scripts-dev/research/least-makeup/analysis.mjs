/**
 * @module research/least-makeup/analysis
 * @description
 * The statistics of the least-makeup experiment, from the cells that
 * `searchCell` gives. Each number is for one model, at its own threshold.
 * There is no mean of the models. The intervals come from a bootstrap over
 * the faces: the patterns of one face are not independent.
 */

import { median, mulberry32, quantile, round } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { recognised, works } from './core.mjs';

/**
 * The measures of a pattern, on the frontal image. In each one, a larger value
 * must mean that the pattern works. `product` is area times lightness contrast.
 */
export const MEASURES = {
   coverage: (row) => row.coverage,
   deltaL: (row) => row.deltaL,
   deltaE: (row) => row.deltaE,
   product: (row) => row.coverage * row.deltaL,
};

const spread = (values, digits = 3) => (values.length
   ? { n: values.length, median: round(median(values), digits), min: round(Math.min(...values), digits), max: round(Math.max(...values), digits), q1: round(quantile(values, 0.25), digits), q3: round(quantile(values, 0.75), digits) }
   : { n: 0 });

/**
 * Interval of 95% of `statistic(counts)`. `counts[f]` is how many times the
 * face `f` is in the sample. A sample where the statistic is not defined is left out.
 */
export function bootstrap(faces, statistic, { seed, samples }) {
   const next = mulberry32(seed);
   const values = [];
   for (let k = 0; k < samples; k += 1) {
      const counts = new Array(faces).fill(0);
      for (let i = 0; i < faces; i += 1) counts[Math.floor(next() * faces)] += 1;
      const value = statistic(counts);
      if (Number.isFinite(value)) values.push(value);
   }
   return values.length ? [round(quantile(values, 0.025)), round(quantile(values, 0.975))] : null;
}

/** How often the pattern that works has the larger value: [sum, pairs]. A tie is one half. */
export function concordance(working, failing, measure) {
   let sum = 0;
   for (const a of working) for (const b of failing) sum += Math.sign(measure(a) - measure(b)) / 2 + 0.5;
   return [sum, working.length * failing.length];
}

/** Share of the pairs in the right order for each measure, with intervals. `pairs[measure]` is a list of `{ i, j, sum, n }`: i and j are the faces of the pair. */
function orderShares(pairs, faces, settings) {
   const share = (list) => (counts) => {
      let sum = 0;
      let n = 0;
      for (const p of list) {
         const weight = p.i === p.j ? counts[p.i] : counts[p.i] * counts[p.j];
         sum += weight * p.sum;
         n += weight * p.n;
      }
      return n ? sum / n : NaN;
   };
   const ones = new Array(faces).fill(1);
   const statistics = Object.fromEntries(Object.entries(pairs).map(([name, list]) => [name, share(list)]));
   const out = { pairs: pairs.coverage.reduce((sum, p) => sum + p.n, 0), faces: new Set(pairs.coverage.filter((p) => p.n).flatMap((p) => [p.i, p.j])).size };
   if (!out.pairs) return out;
   for (const [name, statistic] of Object.entries(statistics)) out[name] = { share: round(statistic(ones)), interval: bootstrap(faces, statistic, settings) };
   for (const name of Object.keys(statistics).filter((key) => key !== 'coverage')) {
      const difference = (counts) => statistics.coverage(counts) - statistics[name](counts);
      out[`coverageMinus_${name}`] = { difference: round(difference(ones)), interval: bootstrap(faces, difference, settings) };
   }
   return out;
}

/**
 * Same step: the patterns that a step of the guided removal compares have the
 * same parent and the same number of parts. Only the part that is missing is
 * different. Thus a measure has no advantage because it always decreases when
 * parts go away.
 */
export function sameStep(cells, threshold, faces, settings) {
   const pairs = Object.fromEntries(Object.keys(MEASURES).map((name) => [name, []]));
   for (const { faceIndex, guided } of cells) {
      for (const rows of guided.tried) {
         const [good, bad] = [rows.filter((row) => works(row, threshold)), rows.filter((row) => !works(row, threshold))];
         for (const [name, measure] of Object.entries(MEASURES)) {
            const [sum, n] = concordance(good, bad, measure);
            pairs[name].push({ i: faceIndex, j: faceIndex, sum, n });
         }
      }
   }
   return orderShares(pairs, faces, settings);
}

const randomRows = ({ full, random }) => [full, ...random.flatMap((r) => r.rows)];
/** The least pattern with a different size, and with a different opacity: in each of the two series only one of the two measures changes. */
export const controlledRows = ({ smaller, fainter }) => [...smaller.path, smaller.stop, ...fainter.path, fainter.stop].filter(Boolean);

/** One limit for all the faces: a pattern that works on one face against a pattern that does not work on another one. The patterns are those of the random orders, if `rowsOf` does not select others. */
export function acrossFaces(cells, threshold, faces, settings, rowsOf = randomRows) {
   const byFace = new Map();
   for (const cell of cells) {
      const rows = byFace.get(cell.faceIndex) ?? new Map();
      byFace.set(cell.faceIndex, rows);
      for (const row of rowsOf(cell)) if (row.parts.length) rows.set(`${row.ghostyle}|${row.key}`, row);
   }
   const split = [...byFace].map(([i, rows]) => {
      const list = [...rows.values()];
      return { i, good: list.filter((row) => works(row, threshold)), bad: list.filter((row) => !works(row, threshold)) };
   });
   const parts = (row) => row.parts.length;
   const pairs = Object.fromEntries([...Object.keys(MEASURES), 'parts'].map((name) => [name, []]));
   for (const a of split) {
      for (const b of split) {
         if (a.i === b.i) continue;
         for (const name of Object.keys(pairs)) {
            const [sum, n] = concordance(a.good, b.bad, MEASURES[name] ?? parts);
            pairs[name].push({ i: a.i, j: b.i, sum, n });
         }
      }
   }
   return orderShares(pairs, faces, settings);
}

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Paint that the random orders leave, against the paint that the guided removal leaves. A positive difference: the random order leaves more paint. */
export function guidedAgainstRandom(cells, faces, settings) {
   const out = {};
   for (const rule of ['first', 'skip']) {
      const rows = cells.map(({ faceIndex, guided, random }) => {
         const least = guided.path.at(-1);
         return { faceIndex, difference: mean(random.map((r) => r[rule].coverage)) - least.coverage, parts: mean(random.map((r) => r[rule].parts.length)) - least.parts.length, coverage: mean(random.map((r) => r[rule].coverage)), orders: random.map((r) => Math.sign(Math.round((r[rule].coverage - least.coverage) * 1e4))) };
      });
      const statistic = (key) => (counts) => {
         const weight = rows.reduce((sum, row) => sum + counts[row.faceIndex], 0);
         return weight ? rows.reduce((sum, row) => sum + counts[row.faceIndex] * row[key], 0) / weight : NaN;
      };
      const ones = new Array(faces).fill(1);
      const orders = rows.flatMap((row) => row.orders);
      out[rule] = {
         meanCoverage: round(statistic('coverage')(ones)),
         extraCoverage: round(statistic('difference')(ones)), extraCoverageInterval: bootstrap(faces, statistic('difference'), settings),
         extraParts: round(statistic('parts')(ones), 2), extraPartsInterval: bootstrap(faces, statistic('parts'), settings),
         orders: orders.length, morePaint: orders.filter((o) => o > 0).length, samePaint: orders.filter((o) => o === 0).length, lessPaint: orders.filter((o) => o < 0).length,
      };
   }
   return out;
}

const compact = (row) => row && {
   parts: row.parts, scale: row.scale, opacity: row.opacity ?? 1, coverage: row.coverage, deltaL: row.deltaL, deltaE: row.deltaE,
   poses: Object.fromEntries(Object.entries(row.poses).map(([key, pose]) => [key, pose.found ? round(pose.distance, 3) : null])),
};

function summarise(cells, groups, threshold) {
   const least = cells.map((cell) => cell.guided.path.at(-1));
   const smaller = cells.map((cell) => cell.smaller.path.at(-1));
   const fainter = cells.map((cell) => cell.fainter.path.at(-1));
   const removed = (rows) => rows.map((row, i) => 1 - row.coverage / cells[i].full.coverage);
   const poses = (rows) => rows.flatMap((row) => Object.values(row.poses));
   const state = (rows) => ({ poses: poses(rows).length, notFound: poses(rows).filter((pose) => !pose.found).length, aboveThreshold: poses(rows).filter((pose) => pose.found && !recognised(pose, threshold)).length });
   const stops = cells.map((cell) => cell.guided.stop);
   const kept = {};
   for (const row of least) kept[row.parts.join('.')] = (kept[row.parts.join('.')] ?? 0) + 1;
   return {
      parts: { start: groups.length, least: spread(least.map((row) => row.parts.length), 1) },
      coverage: { start: spread(cells.map((cell) => cell.full.coverage)), least: spread(least.map((row) => row.coverage)), smaller: spread(smaller.map((row) => row.coverage)) },
      deltaL: { start: spread(cells.map((cell) => cell.full.deltaL), 1), least: spread(least.map((row) => row.deltaL), 1), smaller: spread(smaller.map((row) => row.deltaL), 1) },
      deltaE: { start: spread(cells.map((cell) => cell.full.deltaE), 1), least: spread(least.map((row) => row.deltaE), 1), smaller: spread(smaller.map((row) => row.deltaE), 1) },
      removed: { parts: spread(removed(least)), partsAndSize: spread(removed(smaller)) },
      scale: spread(smaller.map((row) => row.scale), 2),
      opacity: spread(fainter.map((row) => row.opacity ?? 1), 2),
      // The least pattern is 1. How much of the area is left at the smallest size that works, and how much of the contrast at the lowest opacity that works?
      left: { areaAtSmallestSize: spread(smaller.map((row, i) => row.coverage / least[i].coverage)), contrastAtLowestOpacity: spread(fainter.map((row, i) => row.deltaL / least[i].deltaL)) },
      stateAtStart: state(cells.map((cell) => cell.full)), stateAtLeast: state(least),
      keptSets: Object.entries(kept).sort((a, b) => b[1] - a[1]).map(([key, faces]) => ({ parts: key.split('.').map(Number), faces })),
      keptParts: groups.map(({ name }, i) => ({ name, faces: least.filter((row) => row.parts.includes(i)).length })),
      // The first patterns that the model recognises again (fewer parts, smaller, fainter): in which poses?
      recognisedAgain: (() => {
         const rows = cells.flatMap((cell) => [cell.guided.stop, cell.smaller.stop, cell.fainter.stop]).filter((row) => row?.parts.length);
         const lists = rows.map((row) => Object.keys(row.poses).filter((key) => recognised(row.poses[key], threshold)));
         return { patterns: rows.length, ...Object.fromEntries(Object.keys(cells[0].full.poses).map((key) => [key, lists.filter((list) => list.includes(key)).length])), firstPoseOnly: lists.filter((list) => list.length === 1 && list[0] === Object.keys(cells[0].full.poses)[0]).length };
      })(),
      // At the step where the result changes: is the measure of the best next pattern smaller than the one of the last pattern that works?
      change: { cells: stops.filter((row) => row?.parts.length).length, noPaintLeft: stops.filter((row) => row && !row.parts.length).length,
         contrastFell: cells.filter((cell) => cell.guided.stop?.parts.length && cell.guided.stop.deltaL < cell.guided.path.at(-1).deltaL).length,
         coverageFell: cells.filter((cell) => cell.guided.stop?.parts.length && cell.guided.stop.coverage < cell.guided.path.at(-1).coverage).length },
   };
}

export function analyse(design, runs) {
   const settings = design.bootstrap;
   const engines = {};
   for (const [engine, { head, rows, cells: byGhostyle }] of Object.entries(runs)) {
      const { threshold } = head;
      const faces = Object.values(byGhostyle)[0].map((cell) => cell.face);
      const ghostyles = {};
      const everything = [];
      for (const [id, list] of Object.entries(byGhostyle)) {
         const cells = list.map((cell, faceIndex) => ({ ...cell, faceIndex })).filter((cell) => cell.state === 'measured');
         everything.push(...cells);
         ghostyles[id] = {
            faces: list.length, worksComplete: cells.length,
            cleanNotRecognised: list.filter((cell) => cell.state.startsWith('clean')).length,
            completeRecognised: list.filter((cell) => cell.state.startsWith('complete')).length,
            ...(cells.length && {
               ...summarise(cells, design.candidates[id].groups, threshold),
               random: guidedAgainstRandom(cells, faces.length, settings),
               sameStep: sameStep(cells, threshold, faces.length, settings),
               acrossFaces: acrossFaces(cells, threshold, faces.length, settings),
               controlled: acrossFaces(cells, threshold, faces.length, settings, controlledRows),
            }),
            cells: list.map((cell) => ({ face: cell.face, state: cell.state, ...(cell.state === 'measured' && {
               steps: cell.guided.path.map(compact), stop: compact(cell.guided.stop), smaller: compact(cell.smaller.path.at(-1)), smallerStop: compact(cell.smaller.stop), fainter: compact(cell.fainter.path.at(-1)), fainterStop: compact(cell.fainter.stop),
               random: cell.random.map(({ order, first, skip }) => ({ order, first: { parts: first.parts, coverage: first.coverage }, skip: { parts: skip.parts, coverage: skip.coverage } })),
            }) })),
         };
      }
      const clean = rows.filter((row) => !row.parts.length);
      engines[engine] = {
         threshold, date: head.date, browser: head.browser, models: head.models, patterns: rows.length, images: rows.length * design.poses.length, faces,
         skinLightness: spread(faces.map((face) => clean.find((row) => row.face === face)?.skin?.[0]).filter(Number.isFinite), 1),
         ghostyles, sameStep: sameStep(everything, threshold, faces.length, settings), acrossFaces: acrossFaces(everything, threshold, faces.length, settings),
         controlled: acrossFaces(everything, threshold, faces.length, settings, controlledRows),
      };
   }
   return { design: { faceSet: design.faceSet, poses: design.poses, success: design.success, ghostyles: design.ghostyles, contrast: design.contrast, bootstrap: settings }, engines };
}

const percent = (value) => (value === undefined ? '-' : `${Math.round(value * 100)}`);
const range = (s, f = percent) => (s.n ? `${f(s.median)} (${f(s.min)}-${f(s.max)})` : '-');
const pair = (list) => (list ? `${list[0]}..${list[1]}` : '-');

/** The tables of the report, as Markdown. */
export function textTables(results) {
   const lines = [];
   for (const [engine, e] of Object.entries(results.engines)) {
      lines.push(`\n## ${engine}, threshold ${e.threshold}, ${e.patterns} patterns, ${e.images} images, skin L* ${range(e.skinLightness, String)}`,
         '', '| Ghostyle | works | parts | area start | area least | area smaller | size | removed % | removed+size % | dL start | dL least | not found at least |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
      for (const [id, g] of Object.entries(e.ghostyles)) {
         if (!g.worksComplete) { lines.push(`| ${id} | 0/${g.faces} (clean not recognised ${g.cleanNotRecognised}) |`); continue; }
         lines.push(`| ${id} | ${g.worksComplete}/${g.faces} (clean ${g.cleanNotRecognised}) | ${g.parts.start} > ${range(g.parts.least, String)} | ${range(g.coverage.start)} | ${range(g.coverage.least)} | ${range(g.coverage.smaller)} | ${range(g.scale, String)} | ${range(g.removed.parts)} | ${range(g.removed.partsAndSize)} | ${range(g.deltaL.start, String)} | ${range(g.deltaL.least, String)} | ${g.stateAtLeast.notFound}/${g.stateAtLeast.poses} |`);
      }
      for (const [id, g] of Object.entries(e.ghostyles)) {
         if (!g.worksComplete) continue;
         lines.push(`- ${id} keeps: ${g.keptParts.map((p) => `${p.name} ${p.faces}`).join(', ')}; sets ${g.keptSets.slice(0, 4).map((s) => `${s.parts.join('.')}×${s.faces}`).join(' ')}; change ${JSON.stringify(g.change)}; opacity ${range(g.opacity, String)}, area left ${range(g.left.areaAtSmallestSize)}, contrast left ${range(g.left.contrastAtLowestOpacity)}; recognised again ${JSON.stringify(g.recognisedAgain)}`);
         for (const rule of ['first', 'skip']) {
            const r = g.random[rule];
            lines.push(`  random ${rule}: extra area ${r.extraCoverage} [${pair(r.extraCoverageInterval)}], extra parts ${r.extraParts} [${pair(r.extraPartsInterval)}], orders more/same/less ${r.morePaint}/${r.samePaint}/${r.lessPaint} of ${r.orders}`);
         }
      }
      for (const name of ['sameStep', 'acrossFaces', 'controlled']) {
         for (const [id, s] of [['ALL', e[name]], ...Object.entries(e.ghostyles).filter(([, g]) => g.worksComplete).map(([key, g]) => [key, g[name]])]) {
            lines.push(`- ${name} ${id}: pairs ${s.pairs}, faces ${s.faces}${s.pairs ? `; ${['coverage', 'deltaL', 'deltaE', 'product', 'parts'].filter((m) => s[m]).map((m) => `${m} ${s[m].share} [${pair(s[m].interval)}]`).join(', ')}; coverage-deltaL ${s.coverageMinus_deltaL.difference} [${pair(s.coverageMinus_deltaL.interval)}], coverage-deltaE ${s.coverageMinus_deltaE.difference} [${pair(s.coverageMinus_deltaE.interval)}]` : ''}`);
         }
      }
   }
   return lines.join('\n');
}
