/**
 * @module research/skin-tone/skin-core
 * @description
 * Pure functions of the skin tone research: the L* of the skin, the change of
 * its lightness, the Ghostyles with a fixed difference of L*, the bands, and
 * the statistics inside one face. No file, no browser, no model. Unit tests:
 * `tests/unit/research-skin-tone.test.js`.
 *
 * L* is the lightness of CIELAB with the D65 white: 0 is black, 100 is white.
 * It is a value of the pixels of a picture. It depends on the light and on the
 * camera, and it is not the reflectance of the skin.
 */

import { hasPaint } from '../../../lab-js/ghostyle-format.mjs';
import { median, mulberry32, parseCssColour, rgbToHex, rgbToLab } from '../../ghostyle-fuzz/fuzz-core.mjs';

/** Experiment A: the L* that the skin of each face gets. */
export const LEVELS = Object.freeze([30, 40, 50, 60, 70]);

/**
 * The fixed differences between the L* of the paint and the L* of the skin.
 * 30 is the largest one that a grey can have in the two directions at each
 * level of `LEVELS`. A negative value exchanges the dark and the light parts.
 */
export const DELTAS = Object.freeze([-30, -15, 0, 15, 30]);

/** A colour of a Ghostyle below this L* is a dark part, and the others are light parts. It is the same for each face. */
export const DARK_BELOW = 50;

/** Experiment B: the bands of L*. `from` is in the band, `to` is not. */
export const BANDS = Object.freeze([
   { id: 'below-40', label: 'L* below 40', from: -Infinity, to: 40 },
   { id: '40-to-50', label: 'L* 40 to 50', from: 40, to: 50 },
   { id: '50-to-60', label: 'L* 50 to 60', from: 50, to: 60 },
   { id: '60-and-more', label: 'L* 60 and more', from: 60, to: Infinity },
]);

/** The band of a value of L*. */
export const bandOf = (L) => BANDS.find((band) => L >= band.from && L < band.to).id;

// ---------------------------------------------------------------------------
// Lightness
// ---------------------------------------------------------------------------

/** sRGB value (0 to 255) to linear light (0 to 1). */
export const LINEAR = Float64Array.from({ length: 256 }, (_, v) => {
   const c = v / 255;
   return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** Linear light (0 to 1) to an sRGB value (0 to 255, not rounded). Values outside are limited. */
export function encode(linear) {
   const v = Math.min(1, Math.max(0, linear));
   return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
}

/** Relative luminance (0 to 1) of an L*. */
export const luminanceOf = (L) => (L > 8 ? ((L + 16) / 116) ** 3 : (L * 27) / 24389);

/** L* of a relative luminance (0 to 1). */
export const lightnessOf = (Y) => (Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (Y * 24389) / 27);

/** L* of one sRGB pixel. */
export const pixelLightness = (r, g, b) => lightnessOf(0.2126729 * LINEAR[r] + 0.7151522 * LINEAR[g] + 0.072175 * LINEAR[b]);

/** The grey with this L*, as a hexadecimal colour. An L* outside 0 to 100 is limited. */
export function greyOf(L) {
   const v = encode(luminanceOf(Math.min(100, Math.max(0, L))));
   return rgbToHex([v, v, v]);
}

/**
 * The L* of the pixels in a mask.
 *
 * @param {ArrayLike<number>} rgba Pixels, four values each.
 * @param {(index: number) => boolean} inside Tells if a pixel is in the mask.
 * @returns {{L: ?number, p10: ?number, p90: ?number, pixels: number}} Median, 10th and 90th percentile.
 */
export function lightnessStats(rgba, inside) {
   const values = [];
   for (let i = 0; i < rgba.length / 4; i += 1) if (inside(i)) values.push(pixelLightness(rgba[4 * i], rgba[4 * i + 1], rgba[4 * i + 2]));
   values.sort((a, b) => a - b);
   const at = (q) => (values.length ? values[Math.round(q * (values.length - 1))] : null);
   return { L: at(0.5), p10: at(0.1), p90: at(0.9), pixels: values.length };
}

/**
 * Change the lightness of the skin. The linear light of each skin pixel is
 * multiplied by one factor, as if the skin had another reflectance under the
 * same light. Thus the ratio between a shadow and the skin beside it stays the
 * same, and so does the chromaticity. A pixel with weight 0 does not change.
 *
 * @param {ArrayLike<number>} rgba Pixels. They are not changed.
 * @param {ArrayLike<number>} weights One value from 0 to 255 for each pixel: how much of it is skin.
 * @param {number} from The L* of the skin now.
 * @param {number} to The L* that the skin must get.
 * @returns {{rgba: Uint8ClampedArray, factor: number, clipped: number}} `clipped` is the part of the skin pixels with a channel that would be above white.
 */
export function relightSkin(rgba, weights, from, to) {
   const factor = luminanceOf(to) / luminanceOf(from);
   const out = Uint8ClampedArray.from(rgba);
   let skin = 0;
   let clipped = 0;
   for (let i = 0; i < weights.length; i += 1) {
      if (!weights[i]) continue;
      const gain = 1 + (weights[i] / 255) * (factor - 1);
      let over = false;
      for (let c = 0; c < 3; c += 1) {
         const value = LINEAR[rgba[4 * i + c]] * gain;
         if (value > 1) over = true;
         out[4 * i + c] = Math.round(encode(value));
      }
      skin += 1;
      if (over) clipped += 1;
   }
   return { rgba: out, factor, clipped: skin ? clipped / skin : 0 };
}

// ---------------------------------------------------------------------------
// Ghostyles
// ---------------------------------------------------------------------------

/** L* of a CSS colour of a Ghostyle. Only opaque hexadecimal and rgb() colours. */
export function colourLightness(text) {
   return rgbToLab(parseCssColour(text))[0];
}

/**
 * The same shapes with greys that have a fixed difference of L* from the skin.
 * A light part gets `skin + delta` and a dark part gets `skin - delta`. With 0
 * each part has the L* of the skin.
 *
 * @param {object} ghostyle A valid Ghostyle with plain colours.
 * @param {number} skinL
 * @param {number} delta
 * @returns {{ghostyle: object, limited: boolean}} `limited`: a grey was outside 0 to 100, thus the difference is smaller.
 */
export function withFixedDifference(ghostyle, skinL, delta) {
   let limited = false;
   const change = (colour) => {
      if (typeof colour !== 'string') throw new Error(`${ghostyle.id}: only plain colours can be changed`);
      const L = skinL + (colourLightness(colour) < DARK_BELOW ? -delta : delta);
      if (L < -0.5 || L > 100.5) limited = true;
      return greyOf(L);
   };
   const shapes = ghostyle.shapes.map((shape) => {
      if (!hasPaint(shape)) return { ...shape };
      const copy = { ...shape };
      for (const key of ['fill', 'stroke']) if (copy[key] !== undefined) copy[key] = change(copy[key]);
      return copy;
   });
   return { ghostyle: { ...ghostyle, shapes }, limited };
}

/**
 * The contrast between the paint and the skin, weighted by the area on the image.
 *
 * @param {ArrayLike<number>} overlay Pixels of the paint alone.
 * @param {number} skinL
 * @param {number} faceArea Pixels of the face.
 * @returns {{contrast: ?number, signed: ?number, area: number}} `contrast` is the mean of |L* of the paint - L* of the skin|.
 */
export function paintContrast(overlay, skinL, faceArea) {
   let sum = 0;
   let signed = 0;
   let count = 0;
   for (let i = 0; i < overlay.length; i += 4) {
      if (overlay[i + 3] < 128) continue;
      const difference = pixelLightness(overlay[i], overlay[i + 1], overlay[i + 2]) - skinL;
      sum += Math.abs(difference);
      signed += difference;
      count += 1;
   }
   return { contrast: count ? sum / count : null, signed: count ? signed / count : null, area: count / faceArea };
}

// ---------------------------------------------------------------------------
// Selection of the faces. The rules read no result with paint.
// ---------------------------------------------------------------------------

/** The rules for a face. The parts of the picture are in shares of the area of the face. `excluded.json` has the faces that a check by eye removed before the measurement. */
export const FACE_RULES = Object.freeze({ minAge: 22, maxGlasses: 0.01, maxHat: 0.05, minSkinShare: 0.7 });

/**
 * Why a face is not used, or null.
 *
 * @param {{id: string, images: Record<string, object>}} face A row of `skin-tone.mjs skin`.
 * @param {Record<string, string>} excluded Reasons of the check by eye.
 * @returns {?string}
 */
export function reasonNotUsed(face, excluded = {}) {
   const images = Object.values(face.images);
   if (images.some((image) => !image.pose || !image.skin?.L)) return 'no mesh';
   if (face.images.front.age < FACE_RULES.minAge) return 'estimated age';
   if (images.some((image) => image.glasses >= FACE_RULES.maxGlasses)) return 'glasses';
   if (images.some((image) => image.hat >= FACE_RULES.maxHat)) return 'a hat';
   if (images.some((image) => image.skinShare < FACE_RULES.minSkinShare)) return 'covered skin';
   return Object.hasOwn(excluded, face.id) ? excluded[face.id] : null;
}

const skinOf = (face) => face.images.front.skin.L;

/** `count` faces at equal steps in the order of their L*, thus the dark and the light ones of the set are there. */
export function evenSample(faces, count) {
   const sorted = [...faces].sort((a, b) => skinOf(a) - skinOf(b));
   if (sorted.length <= count) return sorted;
   return Array.from({ length: count }, (_, i) => sorted[Math.round((i * (sorted.length - 1)) / (count - 1))]);
}

/** The first `count` faces of each band, in the order of the seeds. */
export function bandSample(faces, count) {
   const sorted = [...faces].sort((a, b) => a.seed - b.seed);
   return Object.fromEntries(BANDS.map(({ id }) => [id, sorted.filter((face) => bandOf(skinOf(face)) === id).slice(0, count)]));
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

export const mean = (values) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);

/**
 * The mean over the faces, with a 95% interval from a bootstrap that draws
 * whole faces. The images of one face are not independent, thus a face is the unit.
 *
 * @param {number[]} perFace One value for each face.
 * @param {{rounds?: number, seed?: number}} [options]
 * @returns {{n: number, mean: ?number, low: ?number, high: ?number}}
 */
export function bootstrapMean(perFace, { rounds = 4000, seed = 1 } = {}) {
   const n = perFace.length;
   if (!n) return { n, mean: null, low: null, high: null };
   const rng = mulberry32(seed);
   const draws = [];
   for (let r = 0; r < rounds; r += 1) {
      let sum = 0;
      for (let i = 0; i < n; i += 1) sum += perFace[Math.floor(rng() * n)];
      draws.push(sum / n);
   }
   draws.sort((a, b) => a - b);
   return { n, mean: mean(perFace), low: draws[Math.floor(0.025 * rounds)], high: draws[Math.ceil(0.975 * rounds) - 1] };
}

/** The 95% interval of Wilson for a share. Use it only for independent images: one image for each face. */
export function wilson(count, n) {
   if (!n) return { low: null, high: null };
   const z = 1.959964;
   const p = count / n;
   const centre = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
   const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
   return { low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

/** Group rows by a key. */
export function groupBy(rows, key) {
   const groups = new Map();
   for (const row of rows) {
      const k = key(row);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(row);
   }
   return groups;
}

/**
 * The paired difference between two conditions inside each face: the mean of
 * `value` in the second one less the mean in the first one. A pair needs the
 * same `pair` key in the two conditions, and a value in the two.
 *
 * @param {object[]} first
 * @param {object[]} second
 * @param {{face: (row: object) => string, pair: (row: object) => string, value: (row: object) => ?number}} read
 * @returns {{faces: number, pairs: number, n: number, mean: ?number, low: ?number, high: ?number}}
 */
export function pairedDifference(first, second, { face, pair, value }) {
   const before = new Map(first.map((row) => [`${face(row)}|${pair(row)}`, value(row)]));
   const perFace = new Map();
   let pairs = 0;
   for (const row of second) {
      const a = before.get(`${face(row)}|${pair(row)}`);
      const b = value(row);
      if (a === undefined || a === null || b === null) continue;
      pairs += 1;
      if (!perFace.has(face(row))) perFace.set(face(row), []);
      perFace.get(face(row)).push(b - a);
   }
   const result = bootstrapMean([...perFace.values()].map(mean));
   return { faces: perFace.size, pairs, ...result };
}

/** Slope and r of a straight line through points. */
export function line(xs, ys) {
   const mx = mean(xs);
   const my = mean(ys);
   let xy = 0;
   let xx = 0;
   let yy = 0;
   for (let i = 0; i < xs.length; i += 1) {
      xy += (xs[i] - mx) * (ys[i] - my);
      xx += (xs[i] - mx) ** 2;
      yy += (ys[i] - my) ** 2;
   }
   return { slope: xx ? xy / xx : null, r: xx && yy ? xy / Math.sqrt(xx * yy) : null };
}

export { median };
