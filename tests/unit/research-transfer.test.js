import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseGhostyle } from '../../lab-js/ghostyle-format.mjs';
import { ENGINES } from '../../scripts-dev/recognition-models/engines.mjs';
import {
   DARK, LARGE_ENGINE, LIGHT, SCORE_CAP, SKIN, areaRaster, buildLattice, centreCells, centreOfFace, crossPatterns,
   differenceWithInterval, gainMap,
   guidedSearch, hasEffect, isFound, isRecognised, meanLists, mutatePattern, paintByZone, patchesOf, patternCm2, patternFromMap,
   patternFromText, patternGhostyle, patternText, randomPattern, rateAt, searchScore, seedOf, shareWithInterval, spearman,
   splitIdentities, thresholdForRate, zonesOfCells,
} from '../../scripts-dev/research/transfer/transfer-core.mjs';

const FOLDER = path.resolve('scripts-dev/research/transfer');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const protocol = readJson(path.join(FOLDER, 'protocol.json'));
const uv = readJson(path.resolve('data/face_canonical_uv.json'));
const areaMap = readJson(path.join(FOLDER, 'area-map.json'));
const size = protocol.grid.columns * protocol.grid.pixelsPerCell;
const lattice = buildLattice(areaRaster(uv.uv, uv.triangles, areaMap.triangleCm2, size), size, protocol.grid);
const POSES = ['left', 'right', 'up', 'down', 'up-left', 'up-right', 'down-left', 'down-right'];
const recipes = readdirSync(path.join(FOLDER, 'recipes')).map((file) => readJson(path.join(FOLDER, 'recipes', file)));
/** An invented score: paint near the centre is good, and dark paint is better than light paint. */
const centre = centreOfFace(uv.uv);
const inventedScore = (states) => Array.from(states).reduce((sum, state, i) => {
   const near = Math.exp(-(((lattice.cells[i].u - centre.u) / centre.a) ** 2 + ((lattice.cells[i].v - centre.v) / centre.b) ** 2));
   return sum + (state === DARK ? 1 : state === LIGHT ? 0.5 : 0) * near * lattice.cells[i].cm2;
}, 0);

describe('research transfer: the two groups', () => {
   const { split } = protocol;
   const ids = [...split.search, ...split.test].sort();

   it('keeps the test group out of each step of the search', () => {
      expect(split.search.filter((id) => split.test.includes(id))).toEqual([]);
      const searchImages = [...split.fit, ...split.validation].map(([id]) => id);
      expect(searchImages.every((id) => split.search.includes(id))).toBe(true);
      expect(new Set(searchImages).size).toBe(split.search.length);
      expect([...split.testA, ...split.testB].every(([id]) => split.test.includes(id))).toBe(true);
   });

   it('gives the groups of protocol.json again from the seed', () => {
      expect(splitIdentities(ids, POSES, { seed: protocol.seed, ...protocol.groups })).toEqual(split);
      expect(splitIdentities(ids, POSES, { seed: protocol.seed + 1, ...protocol.groups }).test).not.toEqual(split.test);
   });

   it('measures each pose of each test identity one time', () => {
      const keys = [...split.testA, ...split.testB].map(([id, pose]) => `${id}/${pose}`);
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys.length).toBe(split.test.length * POSES.length);
      expect(split.testA.length).toBe(split.test.length * 2);
      expect(keys.some((key) => key.endsWith('/front'))).toBe(false);
   });
});

describe('research transfer: the painted area', () => {
   it('gives each raster pixel of a triangle its part of the area', () => {
      const square = [[0, 0], [1, 0], [1, 1], [0, 1]];
      const raster = areaRaster(square, [[0, 1, 2], [0, 2, 3]], [10, 30], 20);
      // A pixel with its centre on the line between two triangles goes to one of them.
      expect(Math.abs(raster.reduce((sum, value) => sum + value, 0) - 40)).toBeLessThan(1.5);
      expect(raster[19 * 20]).toBeGreaterThan(raster[19]);
   });

   it('has cells with the area of the face, without the eyes and the mouth', () => {
      const mesh = areaMap.triangleCm2.reduce((sum, value) => sum + value, 0);
      expect(lattice.totalCm2).toBeGreaterThan(0.85 * mesh);
      expect(lattice.totalCm2).toBeLessThan(mesh);
      expect(lattice.cells.every((cell) => cell.cm2 >= protocol.grid.minCm2)).toBe(true);
      expect(meanLists([[1, 3], [3, 5]])).toEqual([2, 4]);
   });

   it('takes the cells of the centre in the order of the distance', () => {
      const cells = centreCells(lattice, { ...centre, cm2: 75 });
      const area = cells.reduce((sum, i) => sum + lattice.cells[i].cm2, 0);
      expect(area).toBeGreaterThanOrEqual(75);
      expect(area - lattice.cells[cells.at(-1)].cm2).toBeLessThan(75);
      const distance = (i) => Math.hypot((lattice.cells[i].u - centre.u) / centre.a, (lattice.cells[i].v - centre.v) / centre.b);
      expect(distance(cells[0])).toBeLessThan(distance(cells.at(-1)));
   });
});

describe('research transfer: patterns', () => {
   const largest = Math.max(...lattice.cells.map((cell) => cell.cm2));

   it('makes the same random pattern from the same seed, with the area of the recipe', () => {
      for (const areaCm2 of [60, 90, 120]) {
         for (let n = 0; n < 10; n += 1) {
            const seed = seedOf(`${areaCm2}|random|${n}`, protocol.seed);
            const states = randomPattern(seed, lattice, { areaCm2 });
            expect(Math.abs(patternCm2(states, lattice) - areaCm2)).toBeLessThan(largest);
            expect(patternText(randomPattern(seed, lattice, { areaCm2 }))).toBe(patternText(states));
         }
      }
      expect(patternText(randomPattern(1, lattice, { areaCm2: 60 }))).not.toBe(patternText(randomPattern(2, lattice, { areaCm2: 60 })));
   });

   it('keeps a pattern of the centre in the cells of the centre', () => {
      const allowed = new Set(centreCells(lattice, { ...centre, cm2: 75 }));
      const states = randomPattern(7, lattice, { areaCm2: 60, allowed });
      expect(Array.from(states).every((state, i) => state === SKIN || allowed.has(i))).toBe(true);
      expect(Math.abs(patternCm2(states, lattice) - 60)).toBeLessThan(largest);
      expect(() => randomPattern(7, lattice, { areaCm2: 120, allowed })).toThrow(/less than/);
   });

   it('keeps the area when a pattern changes or when two patterns mix', () => {
      let state = 11;
      const rng = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
      const a = randomPattern(3, lattice, { areaCm2: 90 });
      const b = randomPattern(4, lattice, { areaCm2: 90 });
      for (let i = 0; i < 20; i += 1) {
         expect(Math.abs(patternCm2(mutatePattern(rng, a, lattice, { areaCm2: 90 }), lattice) - 90)).toBeLessThan(largest);
         expect(Math.abs(patternCm2(crossPatterns(rng, a, b, lattice, { areaCm2: 90 }), lattice) - 90)).toBeLessThan(largest);
      }
      expect(patternText(a)).toBe(patternText(randomPattern(3, lattice, { areaCm2: 90 })));
   });

   it('writes a pattern as a text and reads it again', () => {
      const states = randomPattern(5, lattice, { areaCm2: 60 });
      expect(patternText(patternFromText(patternText(states)))).toBe(patternText(states));
      expect(() => patternFromText('.DX')).toThrow(/cell state/);
      const cells = patchesOf(states, lattice).flat();
      expect(cells.length).toBe(Array.from(states).filter((s) => s !== SKIN).length);
   });

   it('gives the painted area of each zone and of each colour', () => {
      const zones = zonesOfCells(lattice, uv.uv);
      expect(new Set(zones)).toEqual(new Set(['forehead', 'eyes', 'nose-cheeks', 'mouth-chin']));
      const nose = [...lattice.cells.keys()].reduce((best, i) => (Math.hypot(lattice.cells[i].u - uv.uv[4][0], lattice.cells[i].v - uv.uv[4][1]) < Math.hypot(lattice.cells[best].u - uv.uv[4][0], lattice.cells[best].v - uv.uv[4][1]) ? i : best), 0);
      expect(zones[nose]).toBe('nose-cheeks');
      const states = randomPattern(8, lattice, { areaCm2: 90 });
      const paint = paintByZone(states, lattice, zones);
      expect(Object.values(paint.zones).reduce((sum, value) => sum + value, 0)).toBeCloseTo(patternCm2(states, lattice), 0);
      expect(paint.dark + paint.light).toBeCloseTo(patternCm2(states, lattice), 0);
   });

   it('makes a valid Ghostyle with one shape for each colour', () => {
      const states = randomPattern(6, lattice, { areaCm2: 120 });
      const ghostyle = patternGhostyle({ id: 'rt-120-random-006', states, lattice, uv: uv.uv, colours: protocol.colours, method: 'random', created: protocol.date });
      const parsed = parseGhostyle(JSON.stringify(ghostyle));
      expect(parsed.generator).toEqual({ tool: 'research-transfer', method: 'random' });
      expect(parsed.shapes.map((shape) => shape.fill).every((fill) => Object.values(protocol.colours).includes(fill))).toBe(true);
      expect(() => patternGhostyle({ id: 'rt-empty', states: new Uint8Array(lattice.cells.length), lattice, uv: uv.uv, colours: protocol.colours, method: 'random' })).toThrow(/no paint/);
   });
});

describe('research transfer: the guided search', () => {
   const options = { seed: 9, lattice, areaCm2: 60, evaluations: 30, first: 10, children: 5, parents: 3, randomSeed: (n) => seedOf(`60|random|${n}`, 1) };
   const run = (score) => {
      const search = guidedSearch(options);
      const list = [];
      for (let step = search.next(); !step.done; step = search.next(score(step.value.states))) list.push(step.value);
      return list;
   };

   it('uses the number of evaluations of the recipe, and starts with the random patterns', () => {
      const list = run(inventedScore);
      expect(list.length).toBe(30);
      expect(list.filter((item) => item.generation === 0).length).toBe(10);
      expect(patternText(list[3].states)).toBe(patternText(randomPattern(seedOf('60|random|3', 1), lattice, { areaCm2: 60 })));
      expect(new Set(list.map((item) => patternText(item.states))).size).toBe(30);
   });

   it('gives the same patterns again from the same scores, thus a stopped search can continue', () => {
      expect(run(inventedScore).map((item) => patternText(item.states))).toEqual(run(inventedScore).map((item) => patternText(item.states)));
   });

   it('finds a better pattern than its first generation on an invented score', () => {
      const list = run(inventedScore);
      const best = (items) => Math.max(...items.map((item) => inventedScore(item.states)));
      expect(best(list)).toBeGreaterThan(best(list.filter((item) => item.generation === 0)));
   });

   it('refuses a pattern with no score', () => {
      const search = guidedSearch(options);
      search.next();
      expect(() => search.next(NaN)).toThrow(/no score/);
   });

   it('puts the paint of the map where the measured patterns with a high score have it', () => {
      const measured = Array.from({ length: 30 }, (_, n) => {
         const states = randomPattern(n + 1, lattice, { areaCm2: 60 });
         return { states, score: inventedScore(states) };
      });
      const map = gainMap(measured, lattice);
      let state = 3;
      const rng = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
      const fromMap = patternFromMap(rng, map, lattice, { areaCm2: 60, noise: 0 });
      const mean = measured.reduce((sum, item) => sum + item.score, 0) / measured.length;
      expect(inventedScore(fromMap)).toBeGreaterThan(mean);
   });
});

describe('research transfer: scores and statistics', () => {
   it('counts an image with no face as the best value of the score', () => {
      expect(searchScore([['ok', 0.3, 0.9], ['ok', 0.9, 0.9]], 0.6)).toBeCloseTo((0.5 + SCORE_CAP) / 2, 6);
      expect(searchScore([['lost', null, null], ['no-mesh', null, null]], 0.6)).toBe(SCORE_CAP);
      expect(searchScore([], 0.6)).toBeNaN();
   });

   it('recognises an image at the threshold, and not without a face', () => {
      expect(isRecognised(['ok', 0.6, 0.9], 0.6)).toBe(true);
      expect(isRecognised(['weak', 0.5, 0.2], 0.6)).toBe(true);
      expect(isRecognised(['ok', 0.61, 0.9], 0.6)).toBe(false);
      expect(isRecognised(['lost', null, null], 0.6)).toBe(false);
      expect(isFound(['weak', 0.9, 0.2])).toBe(true);
      expect(isFound(['lost', null, null])).toBe(false);
   });

   it('makes a wider interval when the images of one identity agree', () => {
      const groups = Array.from({ length: 80 }, (_, i) => `id-${Math.floor(i / 8)}`);
      const byIdentity = groups.map((group) => Number(group.split('-')[1]) < 5);
      const mixed = groups.map((_, i) => i % 2 === 0);
      const a = shareWithInterval(byIdentity, groups, { seed: 1 });
      const b = shareWithInterval(mixed, groups, { seed: 1 });
      expect(a.share).toBe(0.5);
      expect(b.share).toBe(0.5);
      expect(a.high - a.low).toBeGreaterThan(b.high - b.low);
      expect(a).toEqual(shareWithInterval(byIdentity, groups, { seed: 1 }));
      expect(a.groups).toBe(10);
      expect(shareWithInterval([true, true], ['a', 'b'])).toMatchObject({ share: 1, low: 1, high: 1 });
      expect(() => shareWithInterval([true], [])).toThrow(/group/);
   });

   it('compares two patterns on the same images, with the same identities in each sample', () => {
      const groups = Array.from({ length: 40 }, (_, i) => `id-${Math.floor(i / 2)}`);
      const a = groups.map((_, i) => i < 10);
      const b = groups.map((_, i) => i < 30);
      const d = differenceWithInterval(a, b, groups, { seed: 2 });
      expect(d.difference).toBe(-0.5);
      expect(d.high).toBeLessThan(0);
      expect(d).toMatchObject({ n: 40, groups: 20 });
      expect(differenceWithInterval(a, a, groups)).toMatchObject({ difference: 0, low: 0, high: 0 });
      expect(() => differenceWithInterval(a, b.slice(1), groups)).toThrow(/same images/);
   });

   it('says that a pattern has an effect only when the whole interval is below the limit', () => {
      expect(hasEffect({ share: 0.3, low: 0.2, high: 0.45 }, protocol.effectLimit)).toBe(true);
      expect(hasEffect({ share: 0.3, low: 0.2, high: 0.55 }, protocol.effectLimit)).toBe(false);
   });

   it('finds the largest threshold that does not accept more than a rate of different persons', () => {
      const distances = Array.from({ length: 1000 }, (_, i) => 1 + i / 1000);
      const threshold = thresholdForRate(distances, 0.055);
      expect(rateAt(distances, threshold)).toBeLessThanOrEqual(0.055);
      expect(rateAt(distances, threshold + 0.002)).toBeGreaterThan(0.055);
      expect(thresholdForRate([1, 2], 1)).toBe(Infinity);
   });

   it('compares the order that two models give to the same patterns', () => {
      expect(spearman([1, 2, 3, 4], [10, 20, 30, 400])).toBeCloseTo(1, 6);
      expect(spearman([1, 2, 3, 4], [4, 3, 2, 1])).toBeCloseTo(-1, 6);
      expect(spearman([1, 1, 1], [1, 2, 3])).toBeNaN();
      expect(spearman([1, 2], [1, 2])).toBeNaN();
   });
});

describe('research transfer: the files of the folder', () => {
   it('has a random and a guided recipe for each area, with the same number of evaluations', () => {
      for (const areaCm2 of [60, 90, 120]) {
         expect(recipes.filter((recipe) => recipe.areaCm2 === areaCm2).map((recipe) => recipe.mode).sort()).toEqual(expect.arrayContaining(['guided', 'random']));
      }
      expect(new Set(recipes.map((recipe) => recipe.evaluations)).size).toBe(1);
      expect(recipes.filter((recipe) => recipe.mode === 'centre').every((recipe) => recipe.areaCm2 * recipe.centreFactor <= lattice.totalCm2)).toBe(true);
   });

   it('searches with the engines of the repository and tests with one more engine', () => {
      expect(protocol.searchEngines.every((id) => Object.hasOwn(ENGINES, id))).toBe(true);
      expect(Object.hasOwn(ENGINES, LARGE_ENGINE.id)).toBe(false);
      expect(protocol.searchEngines).not.toContain(LARGE_ENGINE.id);
   });

   it('has no model file, and not more than three candidates that are valid Ghostyles out of the gallery', () => {
      const walk = (folder) => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(path.join(folder, entry.name)) : [path.join(folder, entry.name)]));
      expect(walk(FOLDER).filter((file) => /\.(onnx|zip|pth|bin)$/i.test(file))).toEqual([]);
      const folder = path.join(FOLDER, 'candidates');
      const files = existsSync(folder) ? readdirSync(folder).filter((file) => file.endsWith('.json')) : [];
      expect(files.length).toBeLessThanOrEqual(3);
      const gallery = readJson(path.resolve('ghostyles.json')).map((entry) => entry.id);
      for (const file of files) {
         const ghostyle = parseGhostyle(readFileSync(path.join(folder, file), 'utf8'));
         expect(`${ghostyle.id}.json`).toBe(file);
         expect(ghostyle.generator.tool).toBe('research-transfer');
         expect(gallery).not.toContain(ghostyle.id);
      }
   });

   it('has a summary where the smallest area agrees with the rule and with the rows of the test group', () => {
      const file = path.join(FOLDER, 'results', 'summary.json');
      if (!existsSync(file)) return;
      const summary = readJson(file);
      expect(summary.missing).toEqual([]);
      const engines = [...protocol.searchEngines, LARGE_ENGINE.id];
      const candidates = summary.main.filter((row) => row.kind === 'candidate');
      for (const row of summary.main) {
         for (const id of engines) {
            expect(row.engines[id].identities).toBe(protocol.split.test.length);
            expect(row.engines[id].images).toBe(protocol.split.testA.length + protocol.split.testB.length);
            if (Math.abs(row.engines[id].high - protocol.effectLimit * 100) > 0.1) expect(row.engines[id].effect).toBe(row.engines[id].high < protocol.effectLimit * 100);
         }
      }
      const withEffect = candidates.filter((row) => engines.every((id) => row.engines[id].effect)).map((row) => Number(row.id.split('-').pop()));
      expect(summary.smallestAreaCm2).toBe(withEffect.length ? Math.min(...withEffect) : null);
      expect(summary.matrix.every((row) => engines.every((id) => row.engines[id].images === protocol.split.testA.length))).toBe(true);
   });
});
