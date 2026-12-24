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
 *
 * Two kinds of face set (tutorials/face-sets.md in gstmxx-backend):
 *   format 1    synthetic: each identity has the same named poses
 *   format 2    real persons: each identity has one frontal picture and up
 *               to eight other pictures, each one with its measured angles
 * `normaliseDataset` gives the two kinds one shape. The pictures and the
 * descriptors of real persons are private. `publicResults` makes the file
 * that can be published: sums and rates only.
 *
 * The thresholds and the scale of the histograms are rules of the recognition
 * engine (`scripts-dev/recognition-models/engines.mjs`). Without an engine they
 * are the rules of face-api. A distance of one engine is not a distance of
 * another engine: to compare two engines, use `calibration`, which has the
 * threshold with the same false match rate for each one, on the same face set.
 */

import { APP_VERSION } from '../../lab-js/version.mjs';
import { MATCH_THRESHOLD, euclidean, mulberry32 } from '../ghostyle-fuzz/fuzz-core.mjs';
import { getEngine } from '../recognition-models/engines.mjs';

/** The false match rate of the calibrated threshold: 1 in 1000 comparisons between clean faces. */
export const CALIBRATION_FMR = 0.001;
export const GALLERY_SIZES = [100, 1000, 10000, 100000, 1000000];
const BOOTSTRAP_RESAMPLES = 1000;
const BOOTSTRAP_SEED = 20261219;

/** Names of the head poses, as the place where the person looks. The first one is the frontal pose. */
export const POSE_CLASSES = ['front', 'left', 'right', 'up', 'down', 'up-left', 'up-right', 'down-left', 'down-right'];
/** A measured angle below this number of degrees is "not turned" for the name of the pose. */
export const POSE_DEAD_ZONE = 8;
/** Head turn from the template, in degrees: the lower edge of each group. */
export const TURN_BINS = [0, 10, 20, 30];
/** A set of real persons with fewer identities than this gives no public file. */
export const MIN_PUBLIC_IDENTITIES = 10;
/** In the public file, a group with fewer probes than this shows its size only. */
export const MIN_PUBLIC_CELL = 5;
const MAX_IMAGES = 9;
const SAFE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/;

/** The name of a pose from its angles. Yaw: negative is left. Pitch: positive is up. */
export function poseClass(yaw, pitch) {
   const side = yaw <= -POSE_DEAD_ZONE ? 'left' : yaw >= POSE_DEAD_ZONE ? 'right' : '';
   const height = pitch >= POSE_DEAD_ZONE ? 'up' : pitch <= -POSE_DEAD_ZONE ? 'down' : '';
   return height && side ? `${height}-${side}` : height || side || 'front';
}

/**
 * Give a face set of format 1 or 2 one shape.
 *
 * @param {object} dataset dataset.json
 * @returns {{version: string, synthetic: boolean, format: number, exportedAt: ?string,
 *   poses: {key: string, yaw: ?number, pitch: ?number}[],
 *   identities: {id: string, template: string, images: {key: string, file: string, pose: string, yaw: number, pitch: number}[]}[]}}
 *   `template` is the key of the frontal image. `pose` is the name of the pose of an image.
 */
export function normaliseDataset(dataset) {
   if (!dataset || !Array.isArray(dataset.identities) || !dataset.identities.length) throw new Error('dataset.json has no identities');
   const format = dataset.format === 2 ? 2 : 1;
   const seen = new Set();
   const checkId = (identity) => {
      const id = String(identity && identity.id);
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || seen.has(id)) throw new Error(`dataset.json: identity id ${id} is not valid or is there twice`);
      seen.add(id);
      return id;
   };
   const checkFile = (id, file) => {
      if (typeof file !== 'string' || !SAFE_FILE.test(file) || file.includes('..')) throw new Error(`identity ${id}: the image path is not a plain path in the face set folder`);
      return file;
   };
   const base = { version: String(dataset.version), synthetic: dataset.synthetic === true, format, exportedAt: dataset.exportedAt || null };
   if (format === 1) {
      const poses = Array.isArray(dataset.poses) ? dataset.poses : [];
      if (!poses.length || poses.some((p) => typeof p.key !== 'string' || !Number.isFinite(p.yaw) || !Number.isFinite(p.pitch))) throw new Error('dataset.json: format 1 needs a list of poses with key, yaw and pitch');
      return {
         ...base,
         poses: poses.map(({ key, yaw, pitch }) => ({ key, yaw, pitch })),
         identities: dataset.identities.map((identity) => {
            const id = checkId(identity);
            return {
               id,
               template: poses[0].key,
               images: poses.map((p) => {
                  if (!identity.images || !identity.images[p.key]) throw new Error(`identity ${id}: no image for pose ${p.key}`);
                  return { key: p.key, file: checkFile(id, identity.images[p.key]), pose: p.key, yaw: p.yaw, pitch: p.pitch };
               }),
            };
         }),
      };
   }
   const used = new Set();
   const identities = dataset.identities.map((identity) => {
      const id = checkId(identity);
      const frames = Array.isArray(identity.frames) ? identity.frames : [];
      if (!frames.length || frames.length > MAX_IMAGES) throw new Error(`identity ${id}: a face set has 1 to ${MAX_IMAGES} pictures`);
      if (frames.filter((f) => f.anchor === true).length !== 1) throw new Error(`identity ${id}: exactly one picture must be the frontal anchor`);
      const keys = new Set();
      let template = null;
      const images = frames.map((frame) => {
         const file = checkFile(id, frame.file);
         const key = file.split('/').pop().replace(/\.[A-Za-z0-9]+$/, '');
         if (keys.has(key)) throw new Error(`identity ${id}: picture ${key} is there twice`);
         keys.add(key);
         if (!Number.isFinite(frame.yaw) || !Number.isFinite(frame.pitch)) throw new Error(`identity ${id}: picture ${key} has no head angles`);
         // The anchor is the frontal picture by definition, also when its measured angle is some degrees off.
         const pose = frame.anchor === true ? POSE_CLASSES[0] : poseClass(frame.yaw, frame.pitch);
         if (frame.anchor === true) template = key;
         used.add(pose);
         return { key, file, pose, yaw: frame.yaw, pitch: frame.pitch };
      });
      return { id, template, images };
   });
   return { ...base, poses: POSE_CLASSES.filter((key) => used.has(key)).map((key) => ({ key, yaw: null, pitch: null })), identities };
}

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

export function histogram(values, spec = getEngine().histogram) {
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
 * The largest threshold, with four decimals, where the false match rate is not
 * above `rate`.
 *
 * @param {number[]} sorted Distances between different persons, in ascending order.
 * @returns {?number} null when there are not enough comparisons to see one false match at this rate.
 */
export function thresholdAtFmr(sorted, rate = CALIBRATION_FMR) {
   const allowed = Math.floor(sorted.length * rate + 1e-9);
   if (allowed < 1) return null;
   const next = allowed < sorted.length ? sorted[allowed] : Infinity;
   const up = Math.ceil(sorted[allowed - 1] * 1e4) / 1e4;
   if (up < next) return up;
   let down = Math.floor(sorted[allowed - 1] * 1e4) / 1e4;
   while (down >= next) down = Math.round(down * 1e4 - 1) / 1e4;
   return down;
}

/**
 * What can be compared between engines, for one set of probes. The shares are
 * of all the probes, and a probe with no face counts as not found, not first
 * and not matched.
 *
 * @param {{search: object, detection: string}[]} probes
 * @param {?number} threshold The calibrated threshold of the engine.
 */
function comparableShares(probes, threshold) {
   const share = (test) => (probes.length ? round(probes.filter(test).length / probes.length) : null);
   return {
      probes: probes.length,
      detected: share((p) => p.search.own !== null),
      detectedStandard: share((p) => p.detection === 'ok'),
      first: share((p) => p.search.nearer === 0),
      matched: threshold === null ? null : share((p) => p.search.own !== null && p.search.own <= threshold),
   };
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
 * @param {string[]} poseKeys
 * @param {import('../recognition-models/engines.mjs').EngineRules} [rules] The rules of the engine. Default: face-api.
 */
export function probeSetStats(probes, galleryOthers, poseKeys, rules = getEngine()) {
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
   const thresholds = rules.thresholds.map((t) => {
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
         return [key, { probes: list.length, noFace: list.length - f.length, own: summary(f.map((p) => p.search.own)), matched: share(list, (p) => p.search.own !== null && p.search.own <= rules.matchThreshold) }];
      })),
      // The same, by the head turn between the probe and its template.
      byTurn: TURN_BINS.map((from, k) => {
         const to = k + 1 < TURN_BINS.length ? TURN_BINS[k + 1] : null;
         const list = probes.filter((p) => Number.isFinite(p.turn) && p.turn >= from && (to === null || p.turn < to));
         const f = list.filter((p) => p.search.own !== null);
         return { from, to, probes: list.length, noFace: list.length - f.length, own: summary(f.map((p) => p.search.own)), matched: share(list, (p) => p.search.own !== null && p.search.own <= rules.matchThreshold) };
      }),
      histogram: { own: histogram(ownValues, rules.histogram), other: histogram(otherValues, rules.histogram), nearestOther: histogram(found.map((p) => p.search.nearestOther), rules.histogram) },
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
 * @param {object} measurements measurements.json, or measurements.<engine>.json.
 *   The file says its engine. A file with no engine is from face-api.
 * @param {{tool: string}} meta
 */
export function analyse(dataset, measurements, meta = {}) {
   const rules = getEngine(measurements.engine ? measurements.engine.id : undefined);
   const data = normaliseDataset(dataset);
   const ids = data.identities.map((i) => i.id);
   const image = new Map(measurements.images.map((row) => [`${row.identity}/${row.pose}`, row]));
   const get = (id, key) => {
      const row = image.get(`${id}/${key}`);
      if (!row) throw new Error(`measurements.json has no image ${id}/${key}: the face set changed after the measurement. Run measure again`);
      return row;
   };
   const templateImage = data.identities.map((identity) => identity.images.find((img) => img.key === identity.template));
   const templates = data.identities.map((identity) => get(identity.id, identity.template).clean.descriptor);
   const enrolled = templates.filter(Boolean).length;
   const others = enrolled - 1;
   const probeImages = data.identities.map((identity) => identity.images.filter((img) => img.key !== identity.template));
   // Format 1: each pose but the frontal one. Format 2: each pose name that a probe has, the frontal name too.
   const probeKeys = data.format === 1 ? data.poses.slice(1).map((p) => p.key) : POSE_CLASSES.filter((key) => probeImages.some((list) => list.some((img) => img.pose === key)));

   const makeProbes = (pick) => data.identities.flatMap((identity, i) => (templates[i] ? probeImages[i].map((img) => {
      const row = pick(get(identity.id, img.key));
      return {
         identity: i, id: identity.id, key: img.key, pose: img.pose,
         turn: Math.hypot(img.yaw - templateImage[i].yaw, img.pitch - templateImage[i].pitch),
         detection: row.detection, descriptor: row.descriptor, search: searchProbe(row.descriptor, i, templates),
      };
   }) : []));

   const cleanProbes = makeProbes((row) => row.clean);
   const clean = probeSetStats(cleanProbes, others, probeKeys, rules);

   // Clean false match rate for each threshold, and the same rate from a normal curve fitted to the `other` distances.
   const otherAll = cleanProbes.filter((p) => p.search.own !== null).flatMap((p) => p.search.others).sort((a, b) => a - b);
   const identityPairs = (enrolled * (enrolled - 1)) / 2;
   const curvePoint = (t, threshold) => {
      let count = 0;
      while (count < otherAll.length && otherAll[count] <= t + 1e-9) count += 1;
      return { threshold, fmr: otherAll.length ? count / otherAll.length : null, model: normalCdf((t - clean.other.mean) / clean.other.sd) };
   };
   const curve = [];
   for (let t = rules.curve.from; t <= rules.curve.to + 0.0001; t += rules.curve.step) curve.push(curvePoint(t, round(t, 2)));
   // A threshold with three decimals is not a point of the curve.
   const fmrAt = (t) => curve.find((c) => Math.abs(c.threshold - t) < 1e-6) || curvePoint(t, t);
   const extrapolation = rules.thresholds.map((t) => {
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

   const calibrated = thresholdAtFmr(otherAll);

   // Head turn alone: every pair of clean images of the same identity.
   const intra = [];
   for (const identity of data.identities) {
      const list = identity.images.map((img) => get(identity.id, img.key).clean.descriptor).filter(Boolean);
      for (let a = 0; a < list.length; a += 1) for (let b = a + 1; b < list.length; b += 1) intra.push(euclidean(list[a], list[b]));
   }

   const comparable = [];
   const ghostyles = measurements.ghostyles.map((ghostyle) => {
      const probes = makeProbes((row) => row.ghostyles[ghostyle.id]);
      const stats = probeSetStats(probes, others, probeKeys, rules);
      comparable.push({ id: ghostyle.id, ...comparableShares(probes, calibrated) });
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
      const paintedTemplates = data.identities.map((identity, i) => (templates[i] ? get(identity.id, identity.template).ghostyles[ghostyle.id].descriptor : null));
      const wearers = probes.filter((p) => p.descriptor).flatMap((p) => searchProbe(p.descriptor, p.identity, paintedTemplates).others);
      const wearersOwn = probes.filter((p) => p.descriptor && paintedTemplates[p.identity]).map((p) => euclidean(p.descriptor, paintedTemplates[p.identity]));
      const frontRows = data.identities.map((identity, i) => (templates[i] ? get(identity.id, identity.template).ghostyles[ghostyle.id] : null)).filter(Boolean);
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
            thresholds: rules.thresholds.map((t) => ({ threshold: t, falseMatches: wearers.filter((d) => d <= t).length, comparisons: wearers.length, fmr: wearers.length ? wearers.filter((d) => d <= t).length / wearers.length : null })),
            histogram: histogram(wearers, rules.histogram),
         },
      };
   });

   // Map: principal components of the clean descriptors; the painted ones use the same axes.
   // One object for each identity, in the order of the face set: image key -> point.
   const cleanRows = [];
   for (const identity of data.identities) for (const img of identity.images) { const d = get(identity.id, img.key).clean.descriptor; if (d) cleanRows.push(d); }
   const pca = pca2(cleanRows);
   const points = (pick) => data.identities.map((identity) => Object.fromEntries(identity.images.map((img) => { const d = pick(get(identity.id, img.key)).descriptor; return [img.key, d ? pca.project(d) : null]; })));
   const map = {
      varianceShare: pca.shares,
      templateKeys: data.format === 1 ? null : data.identities.map((identity) => identity.template),
      clean: points((row) => row.clean),
      ghostyles: Object.fromEntries(measurements.ghostyles.map((g) => [g.id, points((row) => row.ghostyles[g.id])])),
   };
   if (map.templateKeys === null) delete map.templateKeys;

   const perIdentity = ids.map((id, i) => {
      const mine = cleanProbes.filter((p) => p.identity === i && p.search.own !== null);
      const ownMax = mine.length ? Math.max(...mine.map((p) => p.search.own)) : null;
      let nearest = Infinity;
      let nearestId = null;
      if (templates[i]) templates.forEach((t, j) => { if (j !== i && t) { const d = euclidean(templates[i], t); if (d < nearest) { nearest = d; nearestId = ids[j]; } } });
      return { id, ownMax: round(ownMax), nearestTemplate: round(nearest), nearestTemplateId: nearestId };
   });

   const poses = data.poses.map((pose) => {
      const members = data.identities.flatMap((identity) => identity.images.filter((img) => img.pose === pose.key).map((img) => ({ img, row: get(identity.id, img.key) })));
      const rows = members.map((m) => m.row).filter((r) => r.headPose);
      const mean = (list, f) => (list.length ? round(list.reduce((s, r) => s + f(r), 0) / list.length, 2) : null);
      const out = { key: pose.key, targetYaw: pose.yaw, targetPitch: pose.pitch, measuredYaw: mean(rows, (r) => r.headPose.yaw), measuredPitch: mean(rows, (r) => r.headPose.pitch), images: rows.length };
      // Format 2 has no target: the angles that came with the pictures take its place.
      if (data.format === 2) Object.assign(out, { declaredYaw: mean(members, (m) => m.img.yaw), declaredPitch: mean(members, (m) => m.img.pitch), images: members.length });
      return out;
   });

   const sizes = data.identities.map((identity) => identity.images.length).sort((a, b) => a - b);
   const allRows = data.identities.flatMap((identity) => identity.images.map((img) => get(identity.id, img.key)));
   return {
      tool: meta.tool || null,
      statsVersion: APP_VERSION,
      date: measurements.date,
      measuredWith: measurements.tool,
      engine: {
         id: rules.id, name: rules.name, models: (measurements.engine && measurements.engine.models) || [],
         publishedThreshold: rules.publishedThreshold, matchThresholdFrom: rules.matchThresholdFrom,
      },
      dataset: { version: data.version, synthetic: data.synthetic, ...(data.format === 2 ? { format: 2, exportedAt: data.exportedAt } : {}) },
      environment: measurements.environment,
      compositesFor: measurements.compositesFor || [],
      matchThreshold: rules.matchThreshold,
      histogramSpec: rules.histogram,
      counts: {
         identities: ids.length, enrolled, images: sizes.reduce((s, v) => s + v, 0), posesPerIdentity: data.format === 1 ? data.poses.length : null,
         cleanProbes: cleanProbes.length, identityPairs, otherComparisons: otherAll.length,
         cleanNoFace: allRows.filter((r) => !r.clean.descriptor).length,
         cleanWeak: allRows.filter((r) => r.clean.detection === 'weak').length,
         imagesPerIdentity: { min: sizes[0], median: quantileSorted(sizes, 0.5), max: sizes[sizes.length - 1] },
      },
      poses,
      clean: { ...clean, intra: summary(intra), intraHistogram: histogram(intra, rules.histogram) },
      fmrCurve: curve.map((c) => ({ threshold: c.threshold, fmr: round(c.fmr, 7), model: round(c.model, 9) })),
      smallestMeasurableFmr: otherAll.length ? 1 / otherAll.length : null,
      extrapolation,
      // The threshold depends on the faces that gave it: `on` always says which ones.
      calibration: {
         fmr: CALIBRATION_FMR,
         threshold: calibrated,
         falseMatches: calibrated === null ? null : otherAll.filter((d) => d <= calibrated).length,
         on: { faceSet: data.version, synthetic: data.synthetic, identities: enrolled, comparisons: otherAll.length },
         clean: comparableShares(cleanProbes, calibrated),
         ghostyles: comparable,
      },
      ghostyles,
      perIdentity,
      map,
   };
}

/**
 * The part of the results of a set of real persons that can be published:
 * counts, rates, summaries and histograms. An explicit allow-list: a new field
 * of `analyse` is private until it is added here.
 *
 * Not in the public file: the identities and their ids, the rows for one
 * identity, the descriptors, the names of the pictures and the points of the
 * map. A group with fewer than MIN_PUBLIC_CELL probes shows its size only.
 *
 * @param {object} results from `analyse`
 * @param {{map?: boolean}} [options] `map: true` adds the points of the map
 *   (two numbers for each picture), with the identities in a random order.
 */
export function publicResults(results, { map = false } = {}) {
   if (results.counts.enrolled < MIN_PUBLIC_IDENTITIES) {
      throw new Error(`${results.counts.enrolled} identities: fewer than ${MIN_PUBLIC_IDENTITIES}. With so few persons a number can describe one person, so there is no public file`);
   }
   const cell = (c) => (c.probes < MIN_PUBLIC_CELL ? { ...Object.fromEntries(Object.keys(c).filter((k) => ['from', 'to'].includes(k)).map((k) => [k, c[k]])), probes: c.probes, suppressed: true } : c);
   const set = (s) => {
      const { byPose, byTurn, ...rest } = s;
      return { ...rest, byPose: Object.fromEntries(Object.entries(byPose).map(([key, c]) => [key, cell(c)])), byTurn: byTurn.map(cell) };
   };
   const out = {
      tool: results.tool,
      statsVersion: results.statsVersion,
      public: true,
      date: results.date,
      measuredWith: results.measuredWith,
      engine: results.engine,
      dataset: { version: results.dataset.version, synthetic: results.dataset.synthetic, format: results.dataset.format || 1 },
      environment: { backend: results.environment && results.environment.backend, detector: results.environment && results.environment.detector },
      matchThreshold: results.matchThreshold,
      histogramSpec: results.histogramSpec,
      counts: results.counts,
      poses: results.poses.map((p) => (p.images < MIN_PUBLIC_CELL ? { key: p.key, images: p.images, suppressed: true } : p)),
      clean: set(results.clean),
      fmrCurve: results.fmrCurve,
      smallestMeasurableFmr: results.smallestMeasurableFmr,
      extrapolation: results.extrapolation,
      ghostyles: results.ghostyles.map(set),
   };
   if (map) {
      // The order of the identities in the face set is the order of the export: it is not kept.
      const order = results.map.clean.map((_, i) => i);
      const rng = mulberry32(BOOTSTRAP_SEED ^ order.length);
      for (let i = order.length - 1; i > 0; i -= 1) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const templateKeys = results.map.templateKeys;
      const shape = (list) => order.map((i) => {
         const entries = Object.entries(list[i]);
         const frontKey = templateKeys ? templateKeys[i] : entries[0][0];
         return { front: list[i][frontKey], poses: entries.filter(([key]) => key !== frontKey).map(([, point]) => point) };
      });
      out.map = { varianceShare: results.map.varianceShare, clean: shape(results.map.clean), ghostyles: Object.fromEntries(Object.entries(results.map.ghostyles).map(([id, list]) => [id, shape(list)])) };
   }
   return out;
}

/**
 * Check that a file is a public results file of real persons, before a page is
 * built from it. It throws for results.json and for a file that was changed.
 *
 * @param {object} value The content of the file.
 * @returns {object} The same value.
 */
export function assertPublicResults(value) {
   const bad = (why) => { throw new Error(`this is not a public results file: ${why}`); };
   if (!value || value.public !== true) bad('it does not say "public": true. Use results.public.json, not results.json');
   if (!value.dataset || value.dataset.synthetic !== false) bad('it is not for a face set of real persons');
   for (const key of ['perIdentity', 'compositesFor']) if (key in value) bad(`it has "${key}"`);
   if (!value.counts || !(value.counts.enrolled >= MIN_PUBLIC_IDENTITIES)) bad(`it has fewer than ${MIN_PUBLIC_IDENTITIES} identities`);
   if (value.map && (value.map.templateKeys || !Array.isArray(value.map.clean) || value.map.clean.some((item) => !item || !Array.isArray(item.poses)))) bad('its map has the names of pictures');
   if (/faceSetId|linkedResultId|nearestTemplateId|"descriptor"|frame-\d\d|faces\//.test(JSON.stringify(value))) bad('it has the names of pictures or of identities');
   return value;
}

const pct = (v, digits = 1) => (v === null || v === undefined ? 'n/a' : `${(v * 100).toFixed(digits)} %`);

/** Short text summary for the terminal. */
export function summaryLines(results) {
   const t = results.clean.thresholds[0];
   const lines = [
      `clean: own distance median ${results.clean.own.median} (95th percentile ${results.clean.own.p95}); other distance median ${results.clean.other.median}, smallest ${results.clean.other.min}`,
      `clean at ${t.threshold}: ${t.falseMatches} false matches in ${t.comparisons} comparisons (FMR ${pct(t.fmr, 3)}); correct ${pct(t.outcomeShare.correct)}, wrong person ${pct(t.outcomeShare.wrongPerson)}, no match ${pct(t.outcomeShare.noMatch)}`,
   ];
   const c = results.calibration;
   const rates = (row) => `face found ${pct(row.detected)}, nearest template is the same person ${pct(row.first)}, match ${pct(row.matched)}`;
   lines.push(c.threshold === null
      ? `no calibrated threshold: ${c.on.comparisons} comparisons are too few for a false match rate of ${pct(c.fmr)}`
      : `calibrated threshold ${c.threshold}: ${c.falseMatches} false matches in ${c.on.comparisons} comparisons of face set ${c.on.faceSet} (${c.on.synthetic ? 'synthetic' : 'real persons'}). It is valid for this face set. Clean: ${rates(c.clean)}`);
   for (const g of results.ghostyles) {
      const o = g.thresholds[0].outcomeShare;
      lines.push(`${g.id}: own median ${g.own.median}, no face ${pct(g.noFaceRate)}; correct ${pct(o.correct)}, wrong person ${pct(o.wrongPerson)}, no match ${pct(o.noMatch)}; rank 1 ${pct(g.rank1)}; moved nearer to another person ${pct(g.paired.movedNearerToAnother)}`);
      if (c.threshold !== null) lines.push(`${g.id} at the calibrated threshold: ${rates(c.ghostyles.find((row) => row.id === g.id))}`);
   }
   return lines;
}
