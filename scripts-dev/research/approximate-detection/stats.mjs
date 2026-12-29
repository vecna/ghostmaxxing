/**
 * @module research/approximate-detection/stats
 * @description
 * Pure functions for the measurement of the approximate detection. No file and
 * no browser. A box is [x, y, width, height] in pixels. A detection is
 * { score, box, five, descriptor }, and a list of detections starts with the
 * highest score.
 */

/** The threshold of the standard detection of the tools. */
export const STANDARD_THRESHOLD = 0.5;
export const MATCH_THRESHOLD = 0.6;
/** Eye error at or below this value: the box is on the face. See `eyeError`. */
export const EYE_LIMIT = 0.25;
export const SCORE_THRESHOLDS = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5];

/**
 * Three measures of the overlap of a detection with a reference box.
 * `iou` is the shared area divided by the area of the two together. `inside`
 * is the part of the detection that is in the reference. `covers` is the part
 * of the reference that is in the detection.
 */
export function overlap(box, reference) {
   const width = Math.min(box[0] + box[2], reference[0] + reference[2]) - Math.max(box[0], reference[0]);
   const height = Math.min(box[1] + box[3], reference[1] + reference[3]) - Math.max(box[1], reference[1]);
   const shared = Math.max(0, width) * Math.max(0, height);
   const a = box[2] * box[3];
   const b = reference[2] * reference[3];
   return { iou: shared / (a + b - shared), inside: shared / a, covers: shared / b };
}

/** True when the centre of the detection is in the reference box. */
export function centreInside(box, reference) {
   const x = box[0] + box[2] / 2;
   const y = box[1] + box[3] / 2;
   return x >= reference[0] && x <= reference[0] + reference[2] && y >= reference[1] && y <= reference[1] + reference[3];
}

/**
 * The larger distance between an eye of the detection and the same eye of the
 * reference, divided by the distance between the two eyes of the reference.
 * It does not use the box, thus it can test a rule for the box.
 */
export function eyeError(five, reference) {
   const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
   return Math.max(far(five[0], reference[0]), far(five[1], reference[1])) / far(reference[0], reference[1]);
}

/**
 * The detections that a pass with a higher score threshold gives.
 *
 * TinyFaceDetector keeps a cell when its score is above the threshold, then it
 * removes each box that overlaps a box with a higher score. A box with a lower
 * score never removes a box with a higher one, thus the detections of a higher
 * threshold are the first ones of the detections of a lower threshold.
 */
export function atThreshold(detections, threshold) {
   return detections.filter((d) => d.score > threshold);
}

/** What a tool reads: the standard detection, then a second try with `threshold`. */
export function twoPasses(detections, threshold) {
   const [first] = atThreshold(detections, STANDARD_THRESHOLD);
   if (first) return { detection: 'standard', face: first };
   const [second] = atThreshold(detections, threshold);
   return second ? { detection: 'approximate', face: second } : { detection: 'none', face: null };
}

export function distance(a, b) {
   let sum = 0;
   for (let i = 0; i < a.length; i += 1) sum += (a[i] - b[i]) ** 2;
   return Math.sqrt(sum);
}

export function quantile(values, q) {
   if (!values.length) return null;
   const sorted = [...values].sort((a, b) => a - b);
   const at = (sorted.length - 1) * q;
   const low = Math.floor(at);
   return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (at - low);
}

/** The 95% interval of Wilson for `k` of `n`. For images that do not depend on each other. */
export function wilson(k, n) {
   if (!n) return null;
   const z = 1.959964;
   const p = k / n;
   const centre = (p + z * z / (2 * n)) / (1 + z * z / n);
   const half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n);
   return [k === 0 ? 0 : Math.max(0, centre - half), k === n ? 1 : Math.min(1, centre + half)];
}

/** Small random generator with a seed: the same intervals at each run. */
function mulberry32(seed) {
   let a = seed;
   return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
   };
}

/**
 * The 95% interval of the share `yes / all`, with the identities drawn again.
 * The images of one identity are similar, thus an interval that counts each
 * image as independent is too small. When all the images have the same result,
 * a new draw changes nothing: the interval is then the one of Wilson for the
 * number of identities.
 *
 * @param {object[]} rows Each row has `identity`.
 * @param {function(object): boolean} yes
 * @param {function(object): boolean} [all] The rows of the denominator.
 */
export function shareByIdentity(rows, yes, all = () => true, { draws = 2000, seed = 1 } = {}) {
   const groups = new Map();
   for (const item of rows) {
      const group = groups.get(item.identity) || { yes: 0, all: 0 };
      if (all(item)) { group.all += 1; if (yes(item)) group.yes += 1; }
      groups.set(item.identity, group);
   }
   const list = [...groups.values()];
   const k = list.reduce((sum, g) => sum + g.yes, 0);
   const n = list.reduce((sum, g) => sum + g.all, 0);
   if (!n) return { k, n, share: null, interval: null };
   if (k === 0 || k === n) {
      const people = list.filter((g) => g.all).length;
      return { k, n, share: k / n, interval: wilson(k ? people : 0, people) };
   }
   const random = mulberry32(seed);
   const shares = [];
   for (let d = 0; d < draws; d += 1) {
      let a = 0;
      let b = 0;
      for (let i = 0; i < list.length; i += 1) {
         const g = list[Math.floor(random() * list.length)];
         a += g.yes;
         b += g.all;
      }
      if (b) shares.push(a / b);
   }
   return { k, n, share: k / n, interval: [quantile(shares, 0.025), quantile(shares, 0.975)] };
}

/**
 * How a rule agrees with the eyes.
 * @param {{accept: boolean, onFace: boolean}[]} rows
 */
export function confusion(rows) {
   const count = (accept, onFace) => rows.filter((r) => r.accept === accept && r.onFace === onFace).length;
   return { accepted: count(true, true), wronglyAccepted: count(true, false), wronglyRejected: count(false, true), rejected: count(false, false) };
}
