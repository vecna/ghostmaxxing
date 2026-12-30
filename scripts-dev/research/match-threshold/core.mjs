/**
 * @module research-match-threshold/core
 * @description
 * Statistics of the research on the match threshold
 * (`tutorials/research-match-threshold.md`). Pure functions: no file, no
 * browser, no model. `run.mjs` calls them.
 *
 * Words used here:
 *   pair        two different identities, each with its clean frontal image
 *   probe       one image with a head turn, clean or with a pattern, compared
 *               with the clean frontal image of the same identity
 *   recognised  the detector finds the face and the distance is at or below
 *               the threshold
 *
 * The unit of each interval is the identity, not the pair and not the image:
 * two pairs with the same person, or two images of the same person, are not
 * independent.
 */

import { mulberry32 } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { quantileSorted, round, thresholdAtFmr } from '../../false-positives/stats.mjs';

/** Select `count` ids with a seed, without replacement. The result has the order of `ids`. */
export function selectIds(ids, count, seed) {
   if (count > ids.length) throw new Error(`${count} identities of ${ids.length}`);
   const rng = mulberry32(seed);
   const pool = [...ids];
   for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
   }
   const chosen = new Set(pool.slice(0, count));
   return ids.filter((id) => chosen.has(id));
}

/** How many times a sample with replacement of `n` identities has each identity. */
export function resampleCounts(n, rng) {
   const counts = new Array(n).fill(0);
   for (let k = 0; k < n; k += 1) counts[Math.floor(rng() * n)] += 1;
   return counts;
}

const interval = (values) => {
   const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
   return sorted.length ? [quantileSorted(sorted, 0.025), quantileSorted(sorted, 0.975)] : null;
};

/**
 * The largest distance that a threshold can accept with no more than `rate` of
 * the weight. `pairs` is in ascending order of distance.
 *
 * @param {{a: number, b: number, distance: number}[]} pairs
 * @param {number[]} counts The weight of each identity. The weight of a pair is the product.
 * @returns {{distance: number, below: boolean}} `below`: also the nearest pair is too
 *   heavy, thus the threshold is below `distance`.
 */
export function weightedThreshold(pairs, counts, rate) {
   let total = 0;
   for (const { a, b } of pairs) total += counts[a] * counts[b];
   const allowed = total * rate + 1e-9;
   let sum = 0;
   let last = null;
   let first = null;
   for (const { a, b, distance } of pairs) {
      const weight = counts[a] * counts[b];
      if (!weight) continue;
      first ??= distance;
      sum += weight;
      if (sum > allowed) break;
      last = distance;
   }
   return last === null ? { distance: first, below: true } : { distance: last, below: false };
}

/**
 * The threshold for each false match rate, with a 95 % percentile interval.
 * The bootstrap draws identities with replacement. A pair of an identity with
 * its own copy is not a pair of two persons: it has no weight.
 *
 * A rate that gives less than one pair has no threshold and no interval.
 *
 * @param {{a: number, b: number, distance: number}[]} pairs `a` and `b` are indexes of identities.
 */
export function thresholdsWithIntervals(pairs, identities, rates, { resamples, seed }) {
   const sorted = [...pairs].sort((p, q) => p.distance - q.distance);
   const distances = sorted.map((p) => p.distance);
   const rng = mulberry32(seed);
   const draws = Array.from({ length: resamples }, () => resampleCounts(identities, rng));
   return rates.map((rate) => {
      const expectedPairs = round(pairs.length * rate, 4);
      const threshold = thresholdAtFmr(distances, rate);
      if (threshold === null) return { rate, expectedPairs, threshold: null };
      const accepted = sorted.filter((p) => p.distance <= threshold);
      const boot = draws.map((counts) => weightedThreshold(sorted, counts, rate));
      return {
         rate,
         expectedPairs,
         threshold,
         interval: interval(boot.map((b) => b.distance)).map((v) => round(v)),
         acceptedPairs: accepted.length,
         acceptedIdentities: new Set(accepted.flatMap(({ a, b }) => [a, b])).size,
         // In these resamples the nearest pair is already too heavy: the true value is lower.
         resamplesAtTheLimit: boot.filter((b) => b.below).length,
      };
   });
}

/** The false match rate at one threshold, with a 95 % interval over the identities. */
export function falseMatchRate(pairs, identities, threshold, { resamples, seed }) {
   const rng = mulberry32(seed);
   const matched = pairs.filter((p) => p.distance <= threshold).length;
   const values = [];
   for (let r = 0; r < resamples; r += 1) {
      const counts = resampleCounts(identities, rng);
      let total = 0;
      let hits = 0;
      for (const { a, b, distance } of pairs) {
         const weight = counts[a] * counts[b];
         total += weight;
         if (distance <= threshold) hits += weight;
      }
      if (total) values.push(hits / total);
   }
   return { threshold, matched, pairs: pairs.length, rate: round(matched / pairs.length, 6), interval: interval(values).map((v) => round(v, 6)) };
}

/** Is this distance a recognition? `null` is a face that the detector did not find. */
export const recognised = (distance, threshold) => distance !== null && distance <= threshold;

/** Poses recognised, for each identity. `rows` has one list of distances for each identity. */
export const recognisedByIdentity = (rows, threshold) => rows.map((list) => list.filter((d) => recognised(d, threshold)).length);

/**
 * The 95 % interval of a share, or of a difference of two shares, over the
 * identities.
 *
 * @param {number[]} values One count, or one difference of counts, for each identity.
 * @param {number} poses Poses of each identity.
 * @param {number[][]} draws From `resampleCounts`: the same for each pattern, thus two patterns are paired.
 */
export function shareInterval(values, poses, draws) {
   const n = values.length;
   return interval(draws.map((counts) => counts.reduce((sum, count, i) => sum + count * values[i], 0) / (n * poses))).map((v) => round(v));
}

/** The 97.5 % point of Student's t. An approximation for 4 degrees of freedom or more: the error is below 0.01. */
export function studentT(df) {
   const z = 1.959964;
   return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2) + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * df ** 3);
}

const meanAndError = (values) => {
   const n = values.length;
   const mean = values.reduce((s, v) => s + v, 0) / n;
   return { n, mean, variance: values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1) / n };
};

/** The same as `shareInterval` for a few persons: the bootstrap is too narrow for them. */
export function smallShareInterval(values, poses) {
   const { n, mean, variance } = meanAndError(values.map((v) => v / poses));
   const half = studentT(n - 1) * Math.sqrt(variance);
   return [mean - half, mean + half].map((v) => round(v));
}

/** The difference of two means from two groups of identities, b minus a, with the interval of Welch. */
export function differenceOfGroups(a, b) {
   const [x, y] = [meanAndError(a), meanAndError(b)];
   const variance = x.variance + y.variance;
   const difference = y.mean - x.mean;
   const df = variance ? variance ** 2 / (x.variance ** 2 / (x.n - 1) + y.variance ** 2 / (y.n - 1)) : Infinity;
   const half = variance ? studentT(df) * Math.sqrt(variance) : 0;
   return { difference: round(difference), interval: [round(difference - half), round(difference + half)] };
}

/** Kendall's tau-b: the agreement of two orders, with a correction for equal values. null when one list has one value only. */
export function kendallTauB(x, y) {
   let score = 0;
   let tiesX = 0;
   let tiesY = 0;
   let total = 0;
   for (let i = 0; i < x.length; i += 1) {
      for (let j = i + 1; j < x.length; j += 1) {
         const dx = Math.sign(x[i] - x[j]);
         const dy = Math.sign(y[i] - y[j]);
         total += 1;
         score += dx * dy;
         if (!dx) tiesX += 1;
         if (!dy) tiesY += 1;
      }
   }
   const scale = Math.sqrt((total - tiesX) * (total - tiesY));
   return scale ? score / scale : null;
}

/**
 * The 95 % interval of a statistic from its values without one identity each
 * time (jackknife). The percentile bootstrap is not correct for tau: the copies
 * in a resample make the two orders look less alike.
 */
export function jackknifeInterval(value, without) {
   const n = without.length;
   const mean = without.reduce((s, v) => s + v, 0) / n;
   const error = Math.sqrt(((n - 1) / n) * without.reduce((s, v) => s + (v - mean) ** 2, 0));
   return [value - 1.96 * error, value + 1.96 * error];
}

/**
 * All the results of one model.
 *
 * @param {object} input
 * @param {{key: string, threshold: number, interval: ?number[]}[]} input.rates From permissive to strict.
 * @param {(number|null)[][]} input.clean The distances of the clean probes: one list for each identity.
 * @param {Record<string, (number|null)[][]>} input.patterns The same for each pattern.
 * @param {{resamples: number, seed: number, small?: boolean}} options `small`: a few persons, with the intervals of Student.
 */
export function comparePatterns({ rates, clean, patterns }, { resamples, seed, small = false }) {
   const n = clean.length;
   const poses = clean[0].length;
   const probes = n * poses;
   const rng = mulberry32(seed);
   const draws = Array.from({ length: resamples }, () => resampleCounts(n, rng));
   const intervalOf = small ? (values) => smallShareInterval(values, poses) : (values) => shareInterval(values, poses, draws);
   const ids = Object.keys(patterns);
   const cleanAt = rates.map(({ threshold }) => recognisedByIdentity(clean, threshold));
   const sum = (list) => list.reduce((s, v) => s + v, 0);
   const measure = (base, rows, threshold) => {
      const found = recognisedByIdentity(rows, threshold);
      const drop = base.map((v, i) => v - found[i]);
      return { found, drop, dropInterval: intervalOf(drop) };
   };
   const counts = {};
   const list = ids.map((id) => {
      const rows = patterns[id];
      const at = {};
      const flags = [];
      const low = [];
      const high = [];
      counts[id] = [];
      rates.forEach((rate, k) => {
         const { found, drop, dropInterval } = measure(cleanAt[k], rows, rate.threshold);
         counts[id].push(found);
         at[rate.key] = {
            recognised: sum(found), interval: intervalOf(found),
            drop: round(sum(drop) / probes), dropInterval, effect: dropInterval[0] > 0,
         };
         flags.push(dropInterval[0] > 0);
         // The threshold is an estimate too: the same question at the two ends of its interval.
         const ends = rate.interval || [rate.threshold, rate.threshold];
         [low, high].forEach((target, e) => target.push(measure(recognisedByIdentity(clean, ends[e]), rows, ends[e]).dropInterval[0] > 0));
      });
      return {
         id, noFace: rows.flat().filter((d) => d === null).length, at,
         // The rates where the pattern has an effect.
         effect: rates.filter((_, k) => flags[k]).map((rate) => rate.key),
         // The answer is stable when it is the same at the two ends of the interval of each threshold.
         stable: flags.every((flag, k) => low[k] === flag && high[k] === flag),
      };
   });
   const totals = (k) => ids.map((id) => sum(counts[id][k]));
   const totalsWithout = (k, i) => ids.map((id) => sum(counts[id][k]) - counts[id][k][i]);
   const orders = [];
   for (let a = 0; a < rates.length; a += 1) {
      for (let b = a + 1; b < rates.length; b += 1) {
         const [x, y] = [totals(a), totals(b)];
         let reversed = 0;
         let supported = 0;
         let tiedAtOne = 0;
         const examples = [];
         for (let i = 0; i < ids.length; i += 1) {
            for (let j = i + 1; j < ids.length; j += 1) {
               const [dx, dy] = [x[i] - x[j], y[i] - y[j]];
               if (!dx !== !dy) tiedAtOne += 1;
               if (dx * dy >= 0) continue;
               reversed += 1;
               // A reversal is supported when the difference of the two patterns has an interval without 0 at each rate.
               const clear = [a, b].every((k) => {
                  const [lo, hi] = intervalOf(counts[ids[i]][k].map((v, m) => v - counts[ids[j]][k][m]));
                  return lo > 0 || hi < 0;
               });
               if (clear) { supported += 1; examples.push([ids[i], ids[j]]); }
            }
         }
         const tau = kendallTauB(x, y);
         const without = clean.map((_, i) => kendallTauB(totalsWithout(a, i), totalsWithout(b, i)));
         const tauInterval = tau === null || without.includes(null) ? null : jackknifeInterval(tau, without).map((v) => round(Math.min(1, v), 3));
         orders.push({
            from: rates[a].key, to: rates[b].key, tau: round(tau, 3), tauInterval,
            comparisons: (ids.length * (ids.length - 1)) / 2, reversed, supported, tiedAtOne, examples,
         });
      }
   }
   return {
      identities: n, poses, probes,
      clean: Object.fromEntries(rates.map((rate, k) => [rate.key, { recognised: sum(cleanAt[k]), interval: intervalOf(cleanAt[k]) }])),
      cleanNoFace: clean.flat().filter((d) => d === null).length,
      patterns: list,
      orders,
      // Patterns with no recognised pose: this rate cannot put them in order.
      floor: Object.fromEntries(rates.map((rate, k) => [rate.key, totals(k).filter((v) => v === 0).length])),
   };
}

/**
 * Are the results of two groups of identities equivalent? One model.
 *
 * @param {{key: string, threshold: number}[]} rates
 * @param {{clean: (number|null)[][], patterns: Record<string, (number|null)[][]>}} generated
 * @param {{clean: (number|null)[][], patterns: Record<string, (number|null)[][]>}} persons The same patterns.
 * @param {number} margin The largest difference of two shares that is "near".
 */
export function compareGroups(rates, generated, persons, margin) {
   const shares = (rows, threshold) => rows.map((list) => list.filter((d) => recognised(d, threshold)).length / list.length);
   const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;
   const ids = Object.keys(generated.patterns);
   return Object.fromEntries(rates.map(({ key, threshold }) => {
      const compare = (a, b) => {
         const [x, y] = [shares(a, threshold), shares(b, threshold)];
         const result = differenceOfGroups(x, y);
         return { generated: round(mean(x)), persons: round(mean(y)), ...result, near: Math.abs(result.difference) <= margin + 1e-9, clear: result.interval[0] > 0 || result.interval[1] < 0 };
      };
      const list = ids.map((id) => ({ id, ...compare(generated.patterns[id], persons.patterns[id]) }));
      const tau = kendallTauB(list.map((p) => p.generated), list.map((p) => p.persons));
      return [key, { clean: compare(generated.clean, persons.clean), tau: tau === null ? null : round(tau, 3), near: list.filter((p) => p.near).length, clear: list.filter((p) => p.clear).length, patterns: list }];
   }));
}

/**
 * How well do a few identities of a group agree with the rest of the same
 * group? It is the scale for `compareGroups` with a few persons: a small group
 * alone makes the results different, also when nothing else changes.
 *
 * @param {Record<string, string[]>} effects The rates where each pattern has an effect in the complete group.
 * @returns {object} For each number, the median and the range of 90 % of the repeats.
 */
export function agreementOfSmallGroups(rates, group, effects, { count, margin, repeats, seed }) {
   const indexes = group.clean.map((_, i) => i);
   const poses = group.clean[0].length;
   const ids = Object.keys(group.patterns);
   const pick = (list) => ({ clean: list.map((i) => group.clean[i]), patterns: Object.fromEntries(ids.map((id) => [id, list.map((i) => group.patterns[id][i])])) });
   const values = Object.fromEntries(rates.map(({ key }) => [key, { tau: [], near: [], clear: [] }]));
   const same = [];
   for (let r = 0; r < repeats; r += 1) {
      const chosen = selectIds(indexes, count, seed + r);
      const few = pick(chosen);
      const compared = compareGroups(rates, pick(indexes.filter((i) => !chosen.includes(i))), few, margin);
      for (const { key } of rates) for (const name of ['tau', 'near', 'clear']) if (compared[key][name] !== null) values[key][name].push(compared[key][name]);
      same.push(ids.filter((id) => rates.every(({ key, threshold }) => {
         const base = recognisedByIdentity(few.clean, threshold);
         const found = recognisedByIdentity(few.patterns[id], threshold);
         return (smallShareInterval(base.map((v, i) => v - found[i]), poses)[0] > 0) === effects[id].includes(key);
      })).length);
   }
   const describe = (list) => { const sorted = [...list].sort((a, b) => a - b); return { median: round(quantileSorted(sorted, 0.5), 3), range: [0.05, 0.95].map((q) => round(quantileSorted(sorted, q), 3)) }; };
   return { sameEffect: describe(same), ...Object.fromEntries(Object.entries(values).map(([key, v]) => [key, Object.fromEntries(Object.entries(v).map(([name, list]) => [name, describe(list)]))])) };
}
