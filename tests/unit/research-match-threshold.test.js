import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
   agreementOfSmallGroups, compareGroups, comparePatterns, differenceOfGroups, falseMatchRate, jackknifeInterval, kendallTauB, resampleCounts, selectIds, smallShareInterval, studentT, thresholdsWithIntervals, weightedThreshold,
} from '../../scripts-dev/research/match-threshold/core.mjs';
import { analyseDistances } from '../../scripts-dev/research/match-threshold/run.mjs';
import { measure, selectFrames, summarise } from '../../scripts-dev/research/match-threshold/persons.mjs';
import { fillTables, strongWithEachModel } from '../../scripts-dev/research/match-threshold/tables.mjs';
import { mulberry32 } from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';

const FOLDER = 'scripts-dev/research/match-threshold';
const readJson = (name) => JSON.parse(readFileSync(`${FOLDER}/${name}`, 'utf8'));
const OPTIONS = { resamples: 200, seed: 1 };

/** Identities as points on a line: the distance of a pair is the distance of the two points. */
function linePairs(count) {
   const rng = mulberry32(5);
   const at = Array.from({ length: count }, () => rng());
   return at.flatMap((x, a) => at.slice(a + 1).map((y, k) => ({ a, b: a + 1 + k, distance: Math.abs(x - y) })));
}

describe('thresholds at a false match rate', () => {
   const pairs = linePairs(50);

   it('accept as many pairs as the rate permits, and no more', () => {
      const [one, tenth] = thresholdsWithIntervals(pairs, 50, [0.01, 0.001], OPTIONS);
      expect(pairs).toHaveLength(1225);
      expect(one.acceptedPairs).toBe(12);
      expect(pairs.filter((p) => p.distance <= one.threshold)).toHaveLength(12);
      expect(tenth.acceptedPairs).toBe(1);
      expect(tenth.threshold).toBeLessThan(one.threshold);
      for (const { threshold, interval } of [one, tenth]) {
         expect(interval[0]).toBeLessThanOrEqual(threshold);
         expect(interval[1]).toBeGreaterThanOrEqual(threshold);
      }
   });

   it('do not exist when the rate is less than one pair', () => {
      expect(thresholdsWithIntervals(pairs, 50, [0.0001], OPTIONS)).toEqual([{ rate: 0.0001, expectedPairs: 0.1225, threshold: null }]);
   });

   it('give the same interval with the same seed', () => {
      expect(thresholdsWithIntervals(pairs, 50, [0.01], OPTIONS)).toEqual(thresholdsWithIntervals([...pairs].reverse(), 50, [0.01], OPTIONS));
   });

   it('weigh a pair with the number of copies of its two identities', () => {
      const three = [{ a: 0, b: 1, distance: 1 }, { a: 0, b: 2, distance: 2 }, { a: 1, b: 2, distance: 3 }];
      // Identity 1 is not in the sample: the pairs with it have no weight.
      expect(weightedThreshold(three, [2, 0, 1], 1)).toEqual({ distance: 2, below: false });
      // Weights 4, 2, 2: half of the weight is the first pair only.
      expect(weightedThreshold(three, [2, 2, 1], 0.5)).toEqual({ distance: 1, below: false });
      // The first pair is already more than the rate.
      expect(weightedThreshold(three, [2, 2, 1], 0.4)).toEqual({ distance: 1, below: true });
   });

   it('give the rate of a known threshold with its interval', () => {
      const rate = falseMatchRate(pairs, 50, 0.1, OPTIONS);
      expect(rate.matched).toBe(pairs.filter((p) => p.distance <= 0.1).length);
      expect(rate.rate).toBeCloseTo(rate.matched / 1225, 6);
      expect(rate.interval[0]).toBeLessThan(rate.rate);
      expect(rate.interval[1]).toBeGreaterThan(rate.rate);
   });
});

describe('samples of identities', () => {
   it('a selection has no identity two times and depends on the seed only', () => {
      const ids = Array.from({ length: 30 }, (_, i) => String(i));
      const chosen = selectIds(ids, 10, 3);
      expect(new Set(chosen).size).toBe(10);
      expect(selectIds(ids, 10, 3)).toEqual(chosen);
      expect(() => selectIds(ids, 31, 3)).toThrow();
   });

   it('a resample has as many identities as the set', () => {
      expect(resampleCounts(24, mulberry32(1)).reduce((s, v) => s + v, 0)).toBe(24);
   });
});

describe('patterns at several thresholds', () => {
   const rates = [{ key: 'loose', threshold: 1, interval: null }, { key: 'strict', threshold: 0.5, interval: [0.45, 0.55] }];
   const twenty = (list) => Array.from({ length: 20 }, () => list);
   const result = comparePatterns({
      rates,
      clean: twenty([0.3, 0.3]),
      patterns: {
         nothing: twenty([0.3, 0.3]),
         lost: twenty([null, null]),
         moved: twenty([0.7, 0.7]),
         'half-lost': twenty([null, 0.3]),
         edge: twenty([0.52, 0.52]),
      },
   }, OPTIONS);
   const pattern = (id) => result.patterns.find((p) => p.id === id);

   it('count a face that is not found as not recognised', () => {
      expect(pattern('lost').noFace).toBe(40);
      expect(pattern('lost').at.loose.recognised).toBe(0);
      expect(result.clean.strict.recognised).toBe(40);
   });

   it('separate an effect at all the rates from an effect at a strict one', () => {
      expect(pattern('nothing').effect).toEqual([]);
      expect(pattern('lost').effect).toEqual(['loose', 'strict']);
      expect(pattern('moved').effect).toEqual(['strict']);
   });

   it('mark an answer that changes inside the interval of the threshold', () => {
      expect(pattern('edge')).toMatchObject({ effect: ['strict'], stable: false });
      expect(pattern('moved').stable).toBe(true);
   });

   it('find the patterns that change place', () => {
      const [order] = result.orders;
      // At the loose threshold half-lost is stronger than moved and edge. At the strict one it is weaker.
      expect(order).toMatchObject({ comparisons: 10, reversed: 2, supported: 2 });
      expect(order.examples).toEqual([['moved', 'half-lost'], ['half-lost', 'edge']]);
   });

   it('the jackknife interval of a mean is the usual one', () => {
      // The mean of 1, 2, 3, 4 is 2.5 and its standard error is 0.6455.
      const [low, high] = jackknifeInterval(2.5, [3, 8 / 3, 7 / 3, 2]);
      expect(low).toBeCloseTo(2.5 - 1.96 * 0.6455, 3);
      expect(high).toBeCloseTo(2.5 + 1.96 * 0.6455, 3);
   });

   it('Kendall tau-b is 1 for the same order, -1 for the opposite one, and has no value without an order', () => {
      expect(kendallTauB([1, 2, 3], [4, 5, 9])).toBe(1);
      expect(kendallTauB([1, 2, 3], [3, 2, 1])).toBe(-1);
      expect(kendallTauB([1, 2, 3], [0, 0, 0])).toBe(null);
   });
});

describe('two groups of identities', () => {
   it('the points of Student agree with the table', () => {
      for (const [df, t] of [[4, 2.776], [5, 2.571], [10, 2.228], [23, 2.069]]) expect(Math.abs(studentT(df) - t)).toBeLessThan(0.01);
   });

   it('five persons who do not agree give no clear effect', () => {
      expect(smallShareInterval([2, 2, 2, 0, 0], 4)[0]).toBeLessThan(0);
      expect(smallShareInterval([4, 3, 4, 3, 4], 4)[0]).toBeGreaterThan(0);
   });

   it('the difference of two groups has the interval of Welch', () => {
      const { difference, interval } = differenceOfGroups([0.2, 0.4, 0.2, 0.4], [0.7, 0.9, 0.8, 0.6, 1]);
      expect(difference).toBeCloseTo(0.5, 6);
      // Standard error 0.0913, 6.98 degrees of freedom: t is 2.366.
      expect(interval[0]).toBeCloseTo(0.5 - 2.366 * 0.0913, 2);
      expect(interval[1]).toBeCloseTo(0.5 + 2.366 * 0.0913, 2);
   });

   it('finds a pattern that is different with the persons only', () => {
      const rows = (count, list) => Array.from({ length: count }, () => list);
      const generated = { clean: rows(20, [0.3, 0.3]), patterns: { same: rows(20, [0.9, 0.9]), other: rows(20, [0.9, 0.9]), weak: rows(20, [0.3, 0.9]) } };
      const persons = { clean: rows(5, [0.3, 0.3]), patterns: { same: rows(5, [null, 0.9]), other: rows(5, [0.3, 0.3]), weak: rows(5, [0.3, null]) } };
      const { only } = compareGroups([{ key: 'only', threshold: 0.6 }], generated, persons, 0.15);
      expect(only).toMatchObject({ near: 2, clear: 1 });
      expect(only.patterns.find((p) => p.id === 'other')).toMatchObject({ generated: 0, persons: 1, difference: 1, clear: true, near: false });
      expect(only.clean).toMatchObject({ generated: 1, persons: 1, near: true, clear: false });
   });

   it('a small group of equal identities agrees with the rest', () => {
      const rows = (list) => Array.from({ length: 12 }, () => list);
      const group = { clean: rows([0.3, 0.3]), patterns: { strong: rows([null, null]), half: rows([0.3, null]), none: rows([0.3, 0.3]) } };
      const result = agreementOfSmallGroups([{ key: 'only', threshold: 0.6 }], group, { strong: ['only'], half: ['only'], none: [] }, { count: 5, margin: 0.15, repeats: 10, seed: 1 });
      expect(result.sameEffect.median).toBe(3);
      expect(result.only).toMatchObject({ tau: { median: 1 }, near: { median: 3 }, clear: { median: 0 } });
   });
});

describe('videos of real persons', () => {
   const rules = { turn: [8, 25], perPerson: 3, minSecondsApart: 0.2 };
   const frame = (t, yaw, pitch, found = true) => ({ file: `p1-${t}.png`, t, yaw, pitch, found });

   it('the reference is the most frontal frame with a face, and the turned frames are far from each other', () => {
      const frames = [frame(0, 0, 0, false), frame(1, 1, -1), frame(2, 5, 0), frame(3, 15, 0), frame(3.1, 24, 0), frame(4, 16, 0), frame(5, -15, 0), frame(6, 0, 12), frame(7, 60, 0)];
      const { reference, turned } = selectFrames(frames, rules);
      expect(reference.t).toBe(1);
      // 3 and 3.1 seconds are too near in time. 60 degrees and 4 degrees are outside the limits.
      expect(turned.map((f) => f.t)).toEqual([3.1, 5, 6]);
      expect(() => selectFrames(frames, { ...rules, perPerson: 6 })).toThrow('of 6');
   });

   it('no descriptor goes to the disk, also when the measurement stops', async () => {
      const work = mkdtempSync(path.join(os.tmpdir(), 'match-threshold-'));
      try {
         const selection = Object.fromEntries(['p1', 'p2', 'p3'].map((id) => [id, { reference: { file: `${id}-0.png` }, turned: [{ file: `${id}-1.png` }, { file: `${id}-2.png` }] }]));
         writeFileSync(path.join(work, 'selection.json'), JSON.stringify(selection));
         const descriptors = [];
         let calls = 0;
         let stopAt = 7;
         const open = async (_, { ghostyles }) => ({
            close: async () => {},
            call: async (name, { url }) => {
               calls += 1;
               if (calls === stopAt) throw new Error('the browser stopped');
               const rng = mulberry32(url.charCodeAt(url.length - 7) * 1000 + calls);
               const row = () => { const descriptor = Array.from({ length: 128 }, () => Number(rng().toFixed(6))); descriptors.push(descriptor); return { detection: 'ok', descriptor }; };
               return { clean: row(), ghostyles: Object.fromEntries(ghostyles.map(({ id }) => [id, row()])) };
            },
         });
         const read = () => readdirSync(work).map((name) => readFileSync(path.join(work, name), 'utf8')).join('\n');
         const rows = () => read().split('\n').filter((line) => line.startsWith('{"person"')).length;
         await expect(measure({ work, engines: ['face-api'] }, open)).rejects.toThrow('stopped');
         // Three references and three images were complete.
         expect(rows()).toBe(3);
         stopAt = -1;
         await measure({ work, engines: ['face-api'] }, open);
         expect(rows()).toBe(6);
         // The invented descriptors have numbers from 0 to 1, and their distances are larger. Three decimals also find a rounded copy.
         const numbers = new Set(read().match(/\d+\.\d+/g).map((v) => Number(v).toFixed(3)));
         for (const descriptor of descriptors) expect(descriptor.filter((v) => numbers.has(v.toFixed(3))).length).toBeLessThan(3);
      } finally {
         rmSync(work, { recursive: true, force: true });
      }
   });
});

describe('the results of the persons that are published', () => {
   const PATTERNS = ['strong', 'half', 'none'];
   const before = {
      probes: 24, today: { threshold: 0.6 },
      calibration: [{ rate: 0.01, threshold: 0.5, interval: [0.45, 0.55] }, { rate: 0.0001, threshold: null }],
      clean: { today: { recognised: 24 }, 0.01: { recognised: 24 } }, floor: { today: 1, 0.01: 1 },
      patterns: PATTERNS.map((id) => ({ id, effect: id === 'none' ? [] : ['today', '0.01'] })),
   };
   const group = (count, half) => ({
      clean: Array.from({ length: count }, () => [0.3, 0.31]),
      patterns: { strong: Array.from({ length: count }, () => [null, 0.9]), half: Array.from({ length: count }, half), none: Array.from({ length: count }, () => [0.3, 0.32]) },
   });
   // Each person has a different result with one pattern.
   const persons = { ...group(6, (_, i) => [i < 3 ? 0.2 : 0.9, i % 2 ? 0.2 : 0.9]), pairs: [0.55, 0.7, 0.8], others: [0.58, null, 0.9, 0.95] };
   const summary = summarise(persons, group(12, () => [0.3, 0.9]), before, [4, 5]);

   it('are sums for all the persons together', () => {
      expect(summary).toMatchObject({ persons: 6, images: 12 });
      expect(summary.rates.today).toMatchObject({ references: { accepted: 1, comparisons: 3 }, turned: { accepted: 1, comparisons: 3 }, clean: { recognised: 12 }, tau: 1 });
      expect(summary.patterns.find((p) => p.id === 'half').at.today).toMatchObject({ recognised: 6, generated: 0.5, difference: 0 });
      expect(Object.keys(summary.rates.today.groups)).toEqual(['earlier', 'new']);
   });

   it('have no list with one value for each person', () => {
      const lists = [];
      const walk = (value) => {
         if (Array.isArray(value)) lists.push(value);
         if (value && typeof value === 'object') Object.values(value).forEach(walk);
      };
      const { patterns, ...rest } = summary;
      patterns.forEach(walk);
      walk(rest);
      expect(lists.length).toBeGreaterThan(5);
      for (const list of lists.filter((item) => item.length >= 5)) expect(list).toBe('no list of five values or more');
   });

   it('are the only thing in the saved file', () => {
      const text = readFileSync(`${FOLDER}/results-persons.json`, 'utf8');
      const saved = JSON.parse(text);
      for (const model of Object.values(saved.engines)) {
         expect(Object.keys(model)).toEqual(Object.keys(summary));
         expect(Object.keys(model.patterns[0])).toEqual(Object.keys(summary.patterns[0]));
         expect(model.persons).toBeGreaterThanOrEqual(5);
      }
      // A distance has five decimals, and a rounded share has four.
      expect(text).not.toMatch(/\d\.\d{5}/);
      expect(text).not.toMatch(/"p\d+"|\.png|\.mp4|descriptor|"file"/);
   });
});

describe('the saved measurement', () => {
   const plan = readJson('plan.json');
   const distances = readJson('distances.json');

   it('has the subset of the plan for each model and each pattern', () => {
      expect(distances.identities).toHaveLength(plan.dataset.identities);
      expect(selectIds(distances.identities, plan.subset.identities.length, plan.subset.seed)).toEqual(plan.subset.identities);
      expect(distances.subset).toEqual({ identities: plan.subset.identities, poses: plan.subset.poses });
      const names = Object.keys(distances.engines['face-api'].patterns);
      for (const id of plan.engines) {
         const engine = distances.engines[id];
         expect(engine.pairs.flat()).toHaveLength(plan.calibration.pairs);
         expect(Object.keys(engine.patterns)).toEqual(names);
         for (const rows of [engine.clean, ...Object.values(engine.patterns)]) {
            expect(rows).toHaveLength(plan.subset.identities.length);
            expect(rows.every((list) => list.length === plan.subset.poses.length)).toBe(true);
         }
      }
   });

   it('gives the results, the thresholds of the Fuzzer report and the tables of the text', () => {
      const results = analyseDistances(distances);
      expect(JSON.parse(JSON.stringify(results))).toEqual(readJson('results.json'));
      const thresholds = readJson('thresholds.json');
      for (const id of plan.engines) {
         expect(thresholds[id].map((t) => t.rate)).toEqual([0.01, 0.001]);
         expect(thresholds[id].map((t) => t.threshold)).toEqual(results[id].calibration.slice(0, 2).map((c) => c.threshold));
      }
      const report = readFileSync('tutorials/research-match-threshold.md', 'utf8');
      const persons = readJson('results-persons.json');
      expect(fillTables(report, results, persons)).toBe(report);
      // The first result of the report: a pattern that is strong with each model at each rate is strong on persons too.
      const strong = strongWithEachModel(results, persons);
      expect(strong.generated.length).toBeGreaterThan(0);
      expect(strong.generated.filter((id) => !strong.persons.includes(id))).toEqual([]);
      for (const id of strong.generated) expect(report).toContain(`\`${id}\``);
   }, 60000);
});
