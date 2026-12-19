/**
 * @module false-positives/stats
 * @description
 * Statistics of the false-positive analysis. Pure functions: no file, no
 * browser. scripts-dev/false-positives.cjs analyse calls `analyse`.
 *
 * Words used here:
 *   template    the clean frontal descriptor of one identity; the gallery is
 *               the set of all templates
 *   probe       one non-frontal image, clean or with a Ghostyle, searched in
 *               the gallery
 *   own         distance from a probe to the template of the same identity
 *   other       distance from a probe to the template of a different identity
 *   false match an `other` distance at or below the threshold
 */

import { MATCH_THRESHOLD, euclidean, mulberry32 } from '../ghostyle-fuzz/fuzz-core.mjs';

export const STATS_VERSION = '0.1.0';
export const THRESHOLDS = [0.6, 0.55, 0.5, 0.45, 0.4];
export const GALLERY_SIZES = [100, 1000, 10000, 100000, 1000000];
export const HISTOGRAM = { min: 0, max: 1.4, step: 0.02 };
const BOOTSTRAP_RESAMPLES = 1000;
const BOOTSTRAP_SEED = 20261219;

export function round(value, digits = 4) {
   if (value === null || value === undefined || !Number.isFinite(value)) return null;
   const f = 10 ** digits;
   return Math.round(value * f) / f;
}

/** Quantile with linear interpolation. `sorted` is in ascending order. */
export function quantileSorted(sorted, q) {
   if (!sorted.length) return null;
   const pos = (sorted.length - 1) * q;
   const lo = Math.floor(pos);
   const hi = Math.ceil(pos);
   return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function summary(values) {
   const sorted = values.filter((v) => v !== null && Number.isFinite(v)).sort((a, b) => a - b);
   if (!sorted.length) return { n: 0 };
   const mean = sorted.reduce((s, v) => s + v, 0) / sorted.length;
   const variance = sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, sorted.length - 1);
   return {
      n: sorted.length,
      min: round(sorted[0]), p05: round(quantileSorted(sorted, 0.05)), p25: round(quantileSorted(sorted, 0.25)),
      median: round(quantileSorted(sorted, 0.5)), p75: round(quantileSorted(sorted, 0.75)), p95: round(quantileSorted(sorted, 0.95)),
      max: round(sorted[sorted.length - 1]), mean: round(mean), sd: round(Math.sqrt(variance)),
   };
}

export function histogram(values, spec = HISTOGRAM) {
   const bins = new Array(Math.round((spec.max - spec.min) / spec.step)).fill(0);
   for (const v of values) {
      if (v === null || !Number.isFinite(v)) continue;
      const i = Math.min(bins.length - 1, Math.max(0, Math.floor((v - spec.min) / spec.step + 1e-9)));
      bins[i] += 1;
   }
   return bins;
}

/** Decidability index between two sets of distances: |difference of the means| / pooled standard deviation. */
export function dPrime(a, b) {
   if (!a.n || !b.n) return null;
   return round(Math.abs(b.mean - a.mean) / Math.sqrt((a.sd ** 2 + b.sd ** 2) / 2), 3);
}

/** Standard normal cumulative distribution (Abramowitz and Stegun 7.1.26). */
export function normalCdf(z) {
   const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
   const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
   return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/** Probability of one false match or more in a search of N independent templates: 1 − (1 − FMR)^N. */
export function fpir(fmr, gallerySize) {
   if (fmr === null) return null;
   return 1 - (1 - fmr) ** gallerySize;
}

/** Upper limit of a rate at 95 % confidence when no event is seen in n independent trials ("rule of three"). */
export function ruleOfThree(n) {
   return n > 0 ? 3 / n : null;
}

/**
 * The result of one search, as the Makeup Lab reports it: the nearest
 * template wins if its distance is at or below the threshold.
 *
 * @param {?number} own Distance to the template of the same identity. null when no face is found.
 * @param {?number} nearestOther Smallest distance to a template of a different identity.
 * @param {number} threshold
 * @returns {'noFace'|'noMatch'|'correct'|'wrongPerson'}
 */
export function outcome(own, nearestOther, threshold = MATCH_THRESHOLD) {
   if (own === null) return 'noFace';
   const other = nearestOther === null ? Infinity : nearestOther;
   if (Math.min(own, other) > threshold) return 'noMatch';
   return own <= other ? 'correct' : 'wrongPerson';
}

/**
 * Search one descriptor in the gallery.
 *
 * @param {?number[]} descriptor
 * @param {number} identityIndex Index of the true identity in the gallery.
 * @param {number[][]} templates
 */
export function searchProbe(descriptor, identityIndex, templates) {
   if (!descriptor) return { own: null, others: [], nearestOther: null, nearestOtherIndex: null, nearer: null };
   let own = null;
   let nearestOther = Infinity;
   let nearestOtherIndex = null;
   const others = [];
   for (let j = 0; j < templates.length; j += 1) {
      if (!templates[j]) continue;
      const d = euclidean(descriptor, templates[j]);
      if (j === identityIndex) { own = d; continue; }
      others.push(d);
      if (d < nearestOther) { nearestOther = d; nearestOtherIndex = j; }
   }
   return {
      own, others,
      nearestOther: others.length ? nearestOther : null,
      nearestOtherIndex,
      nearer: own === null ? null : others.filter((d) => d < own).length,
   };
}

/** Percentile interval of a statistic over identities drawn again with replacement. */
function bootstrap(groups, statistic, rng) {
   const n = groups.length;
   const values = [];
   for (let b = 0; b < BOOTSTRAP_RESAMPLES; b += 1) {
      const sample = [];
      for (let k = 0; k < n; k += 1) sample.push(groups[Math.floor(rng() * n)]);
      const v = statistic(sample.flat());
      if (v !== null && Number.isFinite(v)) values.push(v);
   }
   values.sort((a, b) => a - b);
   return values.length ? [round(quantileSorted(values, 0.025)), round(quantileSorted(values, 0.975))] : null;
}

/**
 * Statistics of one set of probes searched in the gallery.
 *
 * @param {{identity: number, pose: string, search: object, detection: string}[]} probes
 * @param {number} galleryOthers Number of other identities in the gallery.
 */
export function probeSetStats(probes, galleryOthers, poseKeys) {
   const found = probes.filter((p) => p.search.own !== null);
   const ownValues = found.map((p) => p.search.own);
   const otherValues = found.flatMap((p) => p.search.others);
   const own = summary(ownValues);
   const other = summary(otherValues);
   const share = (list, test) => (list.length ? round(list.filter(test).length / list.length) : null);
   const rng = mulberry32(BOOTSTRAP_SEED);
   const byIdentity = new Map();
   for (const p of probes) {
      if (!byIdentity.has(p.identity)) byIdentity.set(p.identity, []);
      byIdentity.get(p.identity).push(p);
   }
   const groups = [...byIdentity.values()];
   const rate = (test) => (list) => (list.length ? list.filter(test).length / list.length : null);
   const thresholds = THRESHOLDS.map((t) => {
      const outcomes = { correct: 0, wrongPerson: 0, noMatch: 0, noFace: 0 };
      for (const p of probes) outcomes[outcome(p.search.own, p.search.nearestOther, t)] += 1;
      const falseMatches = otherValues.filter((d) => d <= t).length;
      return {
         threshold: t,
         outcomes,
         outcomeShare: Object.fromEntries(Object.entries(outcomes).map(([k, v]) => [k, round(v / probes.length)])),
         // A probe is missed when its own template is not at or below the threshold, or when no face is found.
         missRate: share(probes, (p) => p.search.own === null || p.search.own > t),
         missRateCi: bootstrap(groups, rate((p) => p.search.own === null || p.search.own > t), rng),
         falseMatches,
         comparisons: otherValues.length,
         fmr: otherValues.length ? falseMatches / otherValues.length : null,
         probesWithFalseMatch: share(found, (p) => p.search.others.some((d) => d <= t)),
      };
   });
   const pValues = found.map((p) => p.search.nearer / galleryOthers);
   const meanP = pValues.length ? pValues.reduce((s, v) => s + v, 0) / pValues.length : null;
   return {
      probes: probes.length,
      found: found.length,
      noFace: probes.length - found.length,
      weak: probes.filter((p) => p.detection === 'weak').length,
      noFaceRate: share(probes, (p) => p.search.own === null),
      own,
      other,
      nearestOther: summary(found.map((p) => p.search.nearestOther)),
      dPrime: dPrime(own, other),
      rank1: share(found, (p) => p.search.nearer === 0),
      rank1Ci: bootstrap(groups, (list) => { const f = list.filter((p) => p.search.own !== null); return f.length ? f.filter((p) => p.search.nearer === 0).length / f.length : null; }, rng),
      // p: share of the other templates that are nearer than the own template. The expected rank of
      // the true identity in a gallery of N is 1 + p·(N − 1); 1/p is the gallery size where one other
      // person is nearer, on average.
      meanShareNearer: round(meanP, 6),
      displacingGallery: meanP ? Math.round(1 / meanP) : null,
      displaced: share(found, (p) => p.search.nearer > 0),
      ownCi: bootstrap(groups, (list) => { const v = list.filter((p) => p.search.own !== null).map((p) => p.search.own).sort((a, b) => a - b); return v.length ? quantileSorted(v, 0.5) : null; }, rng),
      thresholds,
      byPose: Object.fromEntries(poseKeys.map((key) => {
         const list = probes.filter((p) => p.pose === key);
         const f = list.filter((p) => p.search.own !== null);
         return [key, { probes: list.length, noFace: list.length - f.length, own: summary(f.map((p) => p.search.own)), matched: share(list, (p) => p.search.own !== null && p.search.own <= MATCH_THRESHOLD) }];
      })),
      histogram: { own: histogram(ownValues), other: histogram(otherValues), nearestOther: histogram(found.map((p) => p.search.nearestOther)) },
   };
}

/** First two principal components of the rows. Returns the mean, the two axes and the share of variance of each. */
export function pca2(rows) {
   const n = rows.length;
   const dim = rows[0].length;
   const mean = new Array(dim).fill(0);
   for (const row of rows) for (let k = 0; k < dim; k += 1) mean[k] += row[k] / n;
   const cov = Array.from({ length: dim }, () => new Array(dim).fill(0));
   for (const row of rows) {
      for (let a = 0; a < dim; a += 1) {
         const da = row[a] - mean[a];
         for (let b = a; b < dim; b += 1) cov[a][b] += (da * (row[b] - mean[b])) / (n - 1);
      }
   }
   for (let a = 0; a < dim; a += 1) for (let b = 0; b < a; b += 1) cov[a][b] = cov[b][a];
   const total = cov.reduce((s, r, i) => s + r[i], 0);
   const axes = [];
   const shares = [];
   for (let c = 0; c < 2; c += 1) {
      let v = Array.from({ length: dim }, (_, k) => Math.sin(k + 1 + c));
      let lambda = 0;
      for (let it = 0; it < 500; it += 1) {
         const w = cov.map((r) => r.reduce((s, x, k) => s + x * v[k], 0));
         lambda = Math.sqrt(w.reduce((s, x) => s + x * x, 0));
         v = w.map((x) => x / lambda);
      }
      axes.push(v);
      shares.push(round(lambda / total, 4));
      for (let a = 0; a < dim; a += 1) for (let b = 0; b < dim; b += 1) cov[a][b] -= lambda * v[a] * v[b];
   }
   const project = (row) => axes.map((axis) => round(row.reduce((s, x, k) => s + (x - mean[k]) * axis[k], 0)));
   return { project, shares };
}

/**
 * All the statistics of one measurement file.
 *
 * @param {object} dataset dataset.json
 * @param {object} measurements measurements.json
 * @param {{tool: string}} meta
 */
export function analyse(dataset, measurements, meta = {}) {
   const frontKey = dataset.poses[0].key;
   const probeKeys = dataset.poses.slice(1).map((p) => p.key);
   const ids = dataset.identities.map((i) => i.id);
   const index = new Map(ids.map((id, i) => [id, i]));
   const image = new Map(measurements.images.map((row) => [`${row.identity}/${row.pose}`, row]));
   const get = (id, pose) => image.get(`${id}/${pose}`);
   const templates = ids.map((id) => get(id, frontKey).clean.descriptor);
   const enrolled = templates.filter(Boolean).length;
   const others = enrolled - 1;

   const makeProbes = (pick) => ids.flatMap((id, i) => (templates[i] ? probeKeys.map((pose) => {
      const row = pick(get(id, pose));
      return { identity: i, id, pose, detection: row.detection, descriptor: row.descriptor, search: searchProbe(row.descriptor, i, templates) };
   }) : []));

   const cleanProbes = makeProbes((row) => row.clean);
   const clean = probeSetStats(cleanProbes, others, probeKeys);

   // Clean false match rate for each threshold, and the same rate from a normal curve fitted to the `other` distances.
   const otherAll = cleanProbes.filter((p) => p.search.own !== null).flatMap((p) => p.search.others).sort((a, b) => a - b);
   const identityPairs = (enrolled * (enrolled - 1)) / 2;
   const curve = [];
   for (let t = 0.3; t <= 0.9001; t += 0.01) {
      let count = 0;
      while (count < otherAll.length && otherAll[count] <= t + 1e-9) count += 1;
      curve.push({ threshold: round(t, 2), fmr: otherAll.length ? count / otherAll.length : null, model: normalCdf((t - clean.other.mean) / clean.other.sd) });
   }
   const fmrAt = (t) => curve.find((c) => Math.abs(c.threshold - t) < 1e-6);
   const extrapolation = THRESHOLDS.map((t) => {
      const point = fmrAt(t);
      return {
         threshold: t,
         fmr: point.fmr,
         fmrModel: point.model,
         fmrUpperIfZero: point.fmr === 0 ? ruleOfThree(identityPairs) : null,
         fpir: Object.fromEntries(GALLERY_SIZES.map((n) => [n, round(fpir(point.fmr, n), 6)])),
         fpirModel: Object.fromEntries(GALLERY_SIZES.map((n) => [n, round(fpir(point.model, n), 6)])),
      };
   });

   // Head turn alone: every pair of clean images of the same identity.
   const intra = [];
   for (const id of ids) {
      const list = dataset.poses.map((p) => get(id, p.key).clean.descriptor).filter(Boolean);
      for (let a = 0; a < list.length; a += 1) for (let b = a + 1; b < list.length; b += 1) intra.push(euclidean(list[a], list[b]));
   }

   const ghostyles = measurements.ghostyles.map((ghostyle) => {
      const probes = makeProbes((row) => row.ghostyles[ghostyle.id]);
      const stats = probeSetStats(probes, others, probeKeys);
      // Paired with the clean image of the same identity and pose.
      const shiftOwn = [];
      const samePose = [];
      const shiftNearestOther = [];
      const shiftMeanOther = [];
      probes.forEach((probe, k) => {
         const base = cleanProbes[k];
         if (probe.search.own === null || base.search.own === null) return;
         shiftOwn.push(probe.search.own - base.search.own);
         samePose.push(euclidean(probe.descriptor, base.descriptor));
         shiftNearestOther.push(probe.search.nearestOther - base.search.nearestOther);
         const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;
         shiftMeanOther.push(mean(probe.search.others) - mean(base.search.others));
      });
      // Different persons with the same Ghostyle: painted probe against the painted frontal image of each other identity.
      const paintedTemplates = ids.map((id, i) => (templates[i] ? get(id, frontKey).ghostyles[ghostyle.id].descriptor : null));
      const wearers = probes.filter((p) => p.descriptor).flatMap((p) => searchProbe(p.descriptor, p.identity, paintedTemplates).others);
      const wearersOwn = probes.filter((p) => p.descriptor && paintedTemplates[p.identity]).map((p) => euclidean(p.descriptor, paintedTemplates[p.identity]));
      const frontRows = ids.map((id, i) => (templates[i] ? get(id, frontKey).ghostyles[ghostyle.id] : null)).filter(Boolean);
      const frontOwn = ids.map((id, i) => (templates[i] && paintedTemplates[i] ? euclidean(paintedTemplates[i], templates[i]) : null)).filter((v) => v !== null);
      return {
         id: ghostyle.id, name: ghostyle.name, file: ghostyle.file,
         ...stats,
         paired: {
            n: shiftOwn.length,
            shiftOwn: summary(shiftOwn),
            samePose: summary(samePose),
            shiftNearestOther: summary(shiftNearestOther),
            shiftMeanOther: summary(shiftMeanOther),
            movedNearerToAnother: round(shiftNearestOther.filter((v) => v < 0).length / Math.max(1, shiftNearestOther.length)),
         },
         front: { images: frontRows.length, noFace: frontRows.filter((r) => !r.descriptor).length, own: summary(frontOwn) },
         wearers: {
            own: summary(wearersOwn),
            other: summary(wearers),
            thresholds: THRESHOLDS.map((t) => ({ threshold: t, falseMatches: wearers.filter((d) => d <= t).length, comparisons: wearers.length, fmr: wearers.length ? wearers.filter((d) => d <= t).length / wearers.length : null })),
            histogram: histogram(wearers),
         },
      };
   });

   // Map: principal components of the clean descriptors; the painted ones use the same axes.
   const cleanRows = [];
   for (const id of ids) for (const pose of dataset.poses) { const d = get(id, pose.key).clean.descriptor; if (d) cleanRows.push(d); }
   const pca = pca2(cleanRows);
   const map = {
      varianceShare: pca.shares,
      clean: ids.map((id) => Object.fromEntries(dataset.poses.map((pose) => { const d = get(id, pose.key).clean.descriptor; return [pose.key, d ? pca.project(d) : null]; }))),
      ghostyles: Object.fromEntries(measurements.ghostyles.map((g) => [g.id, ids.map((id) => Object.fromEntries(dataset.poses.map((pose) => { const d = get(id, pose.key).ghostyles[g.id].descriptor; return [pose.key, d ? pca.project(d) : null]; })))])),
   };

   const perIdentity = ids.map((id, i) => {
      const mine = cleanProbes.filter((p) => p.identity === i && p.search.own !== null);
      const ownMax = mine.length ? Math.max(...mine.map((p) => p.search.own)) : null;
      let nearest = Infinity;
      let nearestId = null;
      if (templates[i]) templates.forEach((t, j) => { if (j !== i && t) { const d = euclidean(templates[i], t); if (d < nearest) { nearest = d; nearestId = ids[j]; } } });
      return { id, ownMax: round(ownMax), nearestTemplate: round(nearest), nearestTemplateId: nearestId };
   });

   const poses = dataset.poses.map((pose) => {
      const rows = ids.map((id) => get(id, pose.key)).filter((r) => r.headPose);
      const mean = (f) => (rows.length ? round(rows.reduce((s, r) => s + f(r), 0) / rows.length, 2) : null);
      return { key: pose.key, targetYaw: pose.yaw, targetPitch: pose.pitch, measuredYaw: mean((r) => r.headPose.yaw), measuredPitch: mean((r) => r.headPose.pitch), images: rows.length };
   });

   return {
      tool: meta.tool || null,
      statsVersion: STATS_VERSION,
      date: measurements.date,
      measuredWith: measurements.tool,
      dataset: { version: dataset.version, synthetic: Boolean(dataset.synthetic) },
      environment: measurements.environment,
      compositesFor: measurements.compositesFor || [],
      matchThreshold: MATCH_THRESHOLD,
      histogramSpec: HISTOGRAM,
      counts: {
         identities: ids.length, enrolled, images: measurements.images.length, posesPerIdentity: dataset.poses.length,
         cleanProbes: cleanProbes.length, identityPairs, otherComparisons: otherAll.length,
         cleanNoFace: measurements.images.filter((r) => !r.clean.descriptor).length,
         cleanWeak: measurements.images.filter((r) => r.clean.detection === 'weak').length,
      },
      poses,
      clean: { ...clean, intra: summary(intra), intraHistogram: histogram(intra) },
      fmrCurve: curve.map((c) => ({ threshold: c.threshold, fmr: round(c.fmr, 7), model: round(c.model, 9) })),
      smallestMeasurableFmr: otherAll.length ? 1 / otherAll.length : null,
      extrapolation,
      ghostyles,
      perIdentity,
      map,
   };
}

const pct = (v, digits = 1) => (v === null || v === undefined ? 'n/a' : `${(v * 100).toFixed(digits)} %`);

/** Short text summary for the terminal. */
export function summaryLines(results) {
   const t = results.clean.thresholds[0];
   const lines = [
      `clean: own distance median ${results.clean.own.median} (95th percentile ${results.clean.own.p95}); other distance median ${results.clean.other.median}, smallest ${results.clean.other.min}`,
      `clean at ${t.threshold}: ${t.falseMatches} false matches in ${t.comparisons} comparisons (FMR ${pct(t.fmr, 3)}); correct ${pct(t.outcomeShare.correct)}, wrong person ${pct(t.outcomeShare.wrongPerson)}, no match ${pct(t.outcomeShare.noMatch)}`,
   ];
   for (const g of results.ghostyles) {
      const o = g.thresholds[0].outcomeShare;
      lines.push(`${g.id}: own median ${g.own.median}, no face ${pct(g.noFaceRate)}; correct ${pct(o.correct)}, wrong person ${pct(o.wrongPerson)}, no match ${pct(o.noMatch)}; rank 1 ${pct(g.rank1)}; moved nearer to another person ${pct(g.paired.movedNearerToAnother)}`);
   }
   return lines;
}
