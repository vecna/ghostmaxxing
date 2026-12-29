import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGhostyle, resolvePoint } from '../../lab-js/ghostyle-format.mjs';
import { analyse, bootstrap, concordance, guidedAgainstRandom, sameStep } from '../../scripts-dev/research/least-makeup/analysis.mjs';
import {
   NOT_FOUND, cheapest, checkGroups, effects, guidedRemoval, orderedRemoval, patternKey, patternShapes, randomOrders,
   reduce, scaleShape, selectFaces, splitShapes, works,
} from '../../scripts-dev/research/least-makeup/core.mjs';
import { replay } from '../../scripts-dev/research/least-makeup/least-makeup.mjs';
import { commonLeast } from '../../scripts-dev/research/least-makeup/patterns.mjs';

const FOLDER = 'scripts-dev/research/least-makeup';
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const design = json(`${FOLDER}/design.json`);
const { uv } = json('data/face_canonical_uv.json');

/** An invented row: `null` is a pose without a face. */
const row = (parts, distances, extra = {}) => ({
   key: patternKey({ parts }), parts, scale: 1, coverage: parts.length / 10, deltaL: 30, deltaE: 30,
   poses: Object.fromEntries(distances.map((distance, i) => [`p${i}`, { found: distance !== null, distance }])), ...extra,
});

/** An invented model: a pattern works when it has all the parts of one of the `needed` sets. */
const model = (needed) => async (patterns) => patterns.map(({ parts, scale = 1, opacity = 1 }) => {
   const ok = needed.some((set) => set.every((part) => parts.includes(part))) && scale >= 0.7 && opacity >= 0.5;
   return row(parts, ok ? [1.1 + parts.length / 100, 1.2] : [0.5, 1.2], { scale, opacity, key: patternKey({ parts, scale, opacity }) });
});

describe('least makeup: the design', () => {
   it('gives each shape of each Ghostyle to one part', () => {
      for (const [id, { groups, split }] of Object.entries(design.candidates)) {
         const ghostyle = splitShapes(parseGhostyle(readFileSync(`ghostyles/${id}.json`, 'utf8')), split);
         expect(() => checkGroups(ghostyle, groups)).not.toThrow();
         expect(() => checkGroups(ghostyle, groups.slice(1))).toThrow(id);
      }
      for (const id of design.ghostyles) expect(design.candidates).toHaveProperty(id);
   });

   it('selects the same faces each time, and no face for two purposes', () => {
      const ids = Array.from({ length: 98 }, (_, i) => String(i + 1).padStart(3, '0'));
      const chosen = selectFaces(ids, design.faceSet);
      expect(selectFaces([...ids].reverse(), design.faceSet)).toEqual(chosen);
      expect(chosen.measure).toHaveLength(design.faceSet.measure);
      expect(new Set([...chosen.measure, ...chosen.screen]).size).toBe(design.faceSet.measure + design.faceSet.screen);
   });
});

describe('least makeup: the patterns', () => {
   const shape = { fill: '#000', paths: [[1, 4, 5], [[33, 0, 0], [133, 0, 0], [159, 0, 0]]] };
   const box = (path) => [0, 1].map((k) => { const v = path.map((p) => resolvePoint(p, uv)[k]); return [Math.min(...v), Math.max(...v)]; });
   const centre = (path) => box(path).map(([a, b]) => (a + b) / 2);

   it('makes an area smaller around its own centre', () => {
      const small = scaleShape(shape, 0.5, uv);
      small.paths.forEach((path, i) => {
         centre(path).forEach((value, k) => expect(value).toBeCloseTo(centre(shape.paths[i])[k], 3));
         box(path).forEach(([a, b], k) => expect(b - a).toBeCloseTo((box(shape.paths[i])[k][1] - box(shape.paths[i])[k][0]) / 2, 3));
      });
      expect(scaleShape(shape, 1, uv)).toBe(shape);
   });

   it('keeps one centre for a drawing with holes, and makes a line thinner', () => {
      const hole = scaleShape({ ...shape, fillRule: 'evenodd' }, 0.5, uv);
      centre(hole.paths.flat()).forEach((value, k) => expect(value).toBeCloseTo(centre(shape.paths.flat())[k], 3));
      expect(centre(hole.paths[1])[1]).not.toBeCloseTo(centre(shape.paths[1])[1], 3);
      expect(scaleShape({ stroke: '#000', lineWidth: 40, points: [1, 4] }, 0.5, uv).lineWidth).toBe(20);
   });

   it('keeps the order of the shapes when it removes a part', () => {
      const ghostyle = { shapes: ['a', 'b', 'c', 'd'].map((fill) => ({ fill, points: [1, 4, 5] })) };
      const groups = [{ shapes: [3] }, { shapes: [0, 2] }, { shapes: [1] }];
      expect(patternShapes(ghostyle, groups, { parts: [0, 1] }, uv).map((s) => s.fill)).toEqual(['a', 'c', 'd']);
      expect(patternShapes(ghostyle, groups, { parts: [] }, uv)).toEqual([]);
   });
});

describe('least makeup: the searches', () => {
   it('needs a result in each pose', () => {
      expect(works(row([0], [0.7, null, 0.61]), 0.6)).toBe(true);
      // A distance equal to the threshold is a match.
      expect(works(row([0], [0.7, null, 0.6]), 0.6)).toBe(false);
      expect(effects(row([0], [1.2, null, 0.6]), 0.6)).toEqual([1, 2, NOT_FOUND]);
   });

   it('keeps the most effect: the weakest pose first, and less paint if the poses are equal', () => {
      const [a, b, c] = [row([0], [0.7, 0.7]), row([1], [0.65, null]), row([2], [0.7, 0.8])];
      expect(cheapest([a, b, c], 0.6)).toBe(c);
      const [little, much] = [row([0], [null, null], { coverage: 0.1 }), row([1], [null, null], { coverage: 0.3 })];
      expect(cheapest([much, little], 0.6)).toBe(little);
   });

   it('stops before the pattern that the model recognises', async () => {
      const measure = model([[1, 3]]);
      const [full] = await measure([{ parts: [0, 1, 2, 3] }]);
      const { path, tried, stop } = await guidedRemoval(full, measure, 1);
      expect(path.at(-1).parts).toEqual([1, 3]);
      expect(tried.map((rows) => rows.length)).toEqual([4, 3, 2]);
      expect(works(stop, 1)).toBe(false);
      const smaller = await reduce(path.at(-1), 'scale', [0.9, 0.8, 0.7, 0.6, 0.5], measure, 1);
      expect(smaller.path.at(-1).scale).toBe(0.7);
      expect(smaller.stop.scale).toBe(0.6);
      const fainter = await reduce(path.at(-1), 'opacity', [0.6, 0.5, 0.4], measure, 1);
      expect([fainter.path.at(-1).opacity, fainter.path.at(-1).scale]).toEqual([0.5, 1]);
      // The names of two patterns are different when only the opacity is different.
      expect(new Set([...fainter.path, fainter.stop].map((r) => r.key)).size).toBe(4);
   });

   it('has two rules for a random order: stop at the first failure, or put the part back and go on', async () => {
      const measure = model([[1, 3]]);
      const [full] = await measure([{ parts: [0, 1, 2, 3] }]);
      const { first, skip } = await orderedRemoval(full, [0, 1, 2, 3], measure, 1);
      expect(first.parts).toEqual([1, 2, 3]);
      expect(skip.parts).toEqual([1, 3]);
   });

   it('makes different orders, and the same ones each time', () => {
      const orders = randomOrders([0, 1, 2, 3, 4], 5, 9);
      expect(new Set(orders.map(String)).size).toBe(5);
      expect(randomOrders([0, 1, 2, 3, 4], 5, 9)).toEqual(orders);
      // Two parts have two orders only.
      expect(randomOrders([0, 1], 5, 9)).toEqual([[0, 1], [1, 0]]);
   });
});

describe('least makeup: the statistics', () => {
   const settings = { seed: 1, samples: 200 };
   const cellOf = async (faceIndex, needed) => {
      const measure = model(needed);
      const [full] = await measure([{ parts: [0, 1, 2] }]);
      const random = [];
      for (const order of [[0, 1, 2], [2, 1, 0]]) random.push({ order, ...await orderedRemoval(full, order, measure, 1) });
      const guided = await guidedRemoval(full, measure, 1);
      const least = guided.path.at(-1);
      return { face: String(faceIndex), faceIndex, state: 'measured', full, guided, random, smaller: await reduce(least, 'scale', [0.9], measure, 1), fainter: await reduce(least, 'opacity', [0.9, 0.4], measure, 1) };
   };

   it('counts the pairs in the right order, and a tie as one half', () => {
      const value = (x) => x;
      expect(concordance([3, 2], [1, 2], value)).toEqual([3.5, 4]);
      expect(concordance([], [1], value)).toEqual([0, 0]);
   });

   it('compares only patterns of the same step', async () => {
      const cells = [await cellOf(0, [[1]]), await cellOf(1, [[1]])];
      const result = sameStep(cells, 1, 2, settings);
      // In one step each pattern has the same number of parts, thus here the same area: the area says nothing.
      expect(result.pairs).toBeGreaterThan(0);
      expect(result.coverage.share).toBe(0.5);
   });

   it('gives the paint that a random order leaves in excess', async () => {
      const cells = [await cellOf(0, [[1]]), await cellOf(1, [[1]])];
      const { first, skip } = guidedAgainstRandom(cells, 2, settings);
      expect(first.extraParts).toBe(1);
      expect(first.extraCoverage).toBeCloseTo(0.1);
      expect(skip.extraParts).toBe(0);
      expect(skip.samePaint).toBe(skip.orders);
   });

   it('gives an interval that does not change from run to run', () => {
      const statistic = (counts) => counts[0] / 4;
      expect(bootstrap(4, statistic, settings)).toEqual(bootstrap(4, statistic, settings));
      expect(bootstrap(4, () => NaN, settings)).toBeNull();
   });

   it('names the least pattern of the most faces', async () => {
      const cells = [await cellOf(0, [[1]]), await cellOf(1, [[2]]), await cellOf(2, [[2]]), { state: 'complete pattern recognised' }];
      expect(commonLeast(cells)).toEqual({ parts: [2], faces: ['1', '2'] });
      expect(commonLeast([])).toBeNull();
   });

   it('keeps the models separate, and says when a Ghostyle has no effect', async () => {
      const small = { bootstrap: settings, poses: ['p0', 'p1'], ghostyles: ['x', 'y'], candidates: { x: { groups: [{ name: 'a' }, { name: 'b' }, { name: 'c' }] }, y: { groups: [] } } };
      const cells = { x: [await cellOf(0, [[1]]), await cellOf(1, [[1]])], y: [{ face: '0', state: 'complete pattern recognised' }, { face: '1', state: 'clean image not recognised' }] };
      const { engines } = analyse(small, { one: { head: { threshold: 1 }, rows: [], cells }, two: { head: { threshold: 2 }, rows: [], cells: { x: cells.y, y: cells.y } } });
      expect(engines.one.ghostyles.x).toMatchObject({ faces: 2, worksComplete: 2, parts: { start: 3, least: { median: 1 } } });
      expect(engines.one.ghostyles.y).toMatchObject({ worksComplete: 0, cleanNotRecognised: 1, completeRecognised: 1 });
      expect(engines.two.ghostyles.x.worksComplete).toBe(0);
   });
});

describe('least makeup: the files of the measurement', () => {
   const results = json(`${FOLDER}/results/results.json`);

   it('gives the published results again from the measurements', async () => {
      const engine = 'scrfd-arcface';
      const again = analyse(design, { [engine]: await replay(`${FOLDER}/results`, engine) });
      expect(JSON.parse(JSON.stringify(again.engines[engine]))).toEqual(results.engines[engine]);
   });

   it('has the same faces for each model, and no descriptor', () => {
      const engines = Object.entries(results.engines);
      expect(engines).toHaveLength(3);
      for (const [engine, { faces }] of engines) {
         expect(faces).toEqual(engines[0][1].faces);
         const [head, row] = readFileSync(`${FOLDER}/results/measurements.${engine}.ndjson`, 'utf8').split('\n', 2).map((line) => JSON.parse(line));
         expect(head.engine).toBe(engine);
         expect(Object.keys(row.poses.front).sort()).toEqual(['coverage', 'deltaE', 'deltaL', 'detection', 'distance', 'found', 'score']);
      }
   });

   it('keeps the reduced patterns valid and out of the gallery', () => {
      const gallery = json('ghostyles.json').map(({ id }) => id);
      const files = readdirSync(`${FOLDER}/patterns`);
      expect(files.length).toBeGreaterThan(0);
      for (const file of files) {
         const ghostyle = parseGhostyle(readFileSync(`${FOLDER}/patterns/${file}`, 'utf8'));
         expect(`${ghostyle.id}.json`).toBe(file);
         expect(gallery).not.toContain(ghostyle.id);
         expect(gallery).toContain(ghostyle.generator.parent);
      }
   });
});
