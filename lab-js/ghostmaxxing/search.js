/**
 * @module ghostmaxxing/search
 * @description
 * The automatic search of the Showroom: it changes a Ghostyle step by step
 * and keeps a change only when the result on the start images allows it.
 *
 *   - Less paint: remove a shape, make a filled shape smaller, or make a line
 *     thinner. A change is kept when the paint share is lower and no start
 *     image has a worse result than with the original Ghostyle.
 *   - Colours: give a shape, a line or a gradient stop another colour. A
 *     change is kept when the result on the start images is better.
 *
 * Each test paints the changed Ghostyle on every start image and measures it
 * (`evaluate`, given by the page). This module has no access to the camera
 * or to the models, so it can run in tests with a fake `evaluate`.
 *
 * The result of a start image has one of the statuses of the reading:
 * `matched` (0.60 or below), `near` (up to 0.65), `far` (above 0.65) or
 * `absent` (no face found). `far` and `absent` are equally good: in both
 * cases the model does not match the face.
 */
import { GHOSTYLE_FORMAT, GHOSTYLE_MESH, hasPaint, nearestPoint, resolvePoint, validateGhostyle } from '../ghostyle-format.mjs';
import { readableGhostyleId } from '../ghostyle-id.mjs';
import { APP_VERSION } from '../version.mjs';
import { MATCH_THRESHOLD, NEAR_MARGIN } from './reading.js';

/** The searches, as `generator.method` writes them. */
export const METHODS = Object.freeze(['less-paint', 'colours']);
/** Rank of each status: a higher rank is a better result for the person. */
export const STATUS_RANK = Object.freeze({ matched: 0, near: 1, far: 2, absent: 2 });
/** A filled shape is made smaller by this factor around its centre. */
export const SHRINK = 0.85;
/** A line is made thinner by this factor. */
export const THIN = 0.75;
/** Smallest line width, in thousandths of the UV map. */
export const MIN_LINE_WIDTH = 0.5;

/**
 * A seeded random generator (mulberry32), so that a search can be repeated.
 * @param {number} seed Integer seed.
 * @returns {function(): number} Numbers from 0 to 1.
 */
export function createRng(seed) {
   let state = seed >>> 0;
   return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
   };
}

/**
 * Status of one distance, as in the reading of the Showroom.
 * @param {?number} distance Distance, or null when no face was found.
 * @returns {string} matched, near, far or absent.
 */
export function statusOf(distance) {
   if (!Number.isFinite(distance)) return 'absent';
   if (distance <= MATCH_THRESHOLD) return 'matched';
   return distance <= MATCH_THRESHOLD + NEAR_MARGIN ? 'near' : 'far';
}

/**
 * Summary of the results on the start images.
 * @param {Array<?number>} distances One distance per start image, null when no face was found.
 * @returns {{statuses: string[], ranks: number[], worst: string, escaped: number, median: ?number, total: number}}
 *   `escaped` is the share of images that the model does not match; `median` counts an image
 *   without a face as the largest distance, and is null when no image has a face.
 */
export function scoreResults(distances) {
   const statuses = distances.map(statusOf);
   const ranks = statuses.map(status => STATUS_RANK[status]);
   const sorted = distances.map(value => (Number.isFinite(value) ? value : Infinity)).sort((a, b) => a - b);
   const middle = Math.floor(sorted.length / 2);
   const median = !sorted.length ? null : sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
   const worstRank = ranks.length ? Math.min(...ranks) : 0;
   const worst = statuses[ranks.indexOf(worstRank)] ?? 'matched';
   return {
      statuses,
      ranks,
      worst,
      escaped: ranks.length ? ranks.filter(rank => rank > 0).length / ranks.length : 0,
      median: Number.isFinite(median) ? median : null,
      total: ranks.reduce((sum, rank) => sum + rank, 0),
   };
}

/**
 * Whether a result is better than another: a higher sum of ranks, or the same
 * sum with a larger median distance (no face found is the largest).
 * @param {object} next Result of scoreResults.
 * @param {object} current Result of scoreResults.
 * @returns {boolean} Better.
 */
export function isBetter(next, current) {
   if (next.total !== current.total) return next.total > current.total;
   const a = next.median ?? Infinity;
   const b = current.median ?? Infinity;
   return a > b;
}

/**
 * Whether a result is at least as good as the original on each start image.
 * @param {object} next Result of scoreResults.
 * @param {object} original Result of scoreResults.
 * @returns {boolean} No image is worse.
 */
export function keepsEffect(next, original) {
   return next.ranks.length === original.ranks.length && next.ranks.every((rank, index) => rank >= original.ranks[index]);
}

const clone = value => JSON.parse(JSON.stringify(value));
const pick = (list, rng) => list[Math.floor(rng() * list.length)];

/** A random shape with paint, as its place in the list. A change of an eraser gives more paint, or no other colour. */
function pickPainted(shapes, rng) {
   return pick(shapes.flatMap((shape, index) => (hasPaint(shape) ? [index] : [])), rng);
}

/** Makes the outlines of a shape smaller around their common centre, in UV. */
function shrinkShape(shape, uv, factor) {
   const outlines = shape.paths ?? [shape.points];
   const all = outlines.flat().map(point => resolvePoint(point, uv));
   const cu = all.reduce((sum, [u]) => sum + u, 0) / all.length;
   const cv = all.reduce((sum, [, v]) => sum + v, 0) / all.length;
   const scaled = outlines.map(outline => outline.map(point => {
      const [u, v] = resolvePoint(point, uv);
      return nearestPoint(cu + (u - cu) * factor, cv + (v - cv) * factor, uv);
   }));
   const next = { ...shape };
   if (shape.paths) next.paths = scaled;
   else next.points = scaled[0];
   return next;
}

/**
 * A Ghostyle with less paint: one shape removed, made smaller or thinner.
 * @param {object} ghostyle Ghostyle.
 * @param {number[][]} uv UV coordinates of the mesh vertices.
 * @param {function(): number} rng Random generator.
 * @returns {{shapes: object[], change: string}} New shapes and the change.
 */
export function lessPaintVariant(ghostyle, uv, rng) {
   const shapes = clone(ghostyle.shapes);
   const index = pickPainted(shapes, rng);
   if (index === undefined) return { shapes, change: 'none' };
   const shape = shapes[index];
   const canRemove = shapes.filter(hasPaint).length > 1;
   if (canRemove && rng() < 0.4) {
      shapes.splice(index, 1);
      return { shapes, change: `remove ${index}` };
   }
   if (shape.fill !== undefined) {
      shapes[index] = shrinkShape(shape, uv, SHRINK);
      return { shapes, change: `shrink ${index}` };
   }
   const width = Number.isFinite(shape.lineWidth) ? shape.lineWidth : 1;
   if (width * THIN >= MIN_LINE_WIDTH) {
      shapes[index] = { ...shape, lineWidth: Math.round(width * THIN * 10) / 10 };
      return { shapes, change: `thin ${index}` };
   }
   if (canRemove) {
      shapes.splice(index, 1);
      return { shapes, change: `remove ${index}` };
   }
   return { shapes, change: 'none' };
}

/**
 * A random colour, as #rrggbb.
 * @param {function(): number} rng Random generator.
 * @returns {string} Colour.
 */
export function randomColour(rng) {
   const hue = rng() * 360;
   const saturation = 0.35 + rng() * 0.65;
   const lightness = 0.08 + rng() * 0.84;
   const k = n => (n + hue / 30) % 12;
   const a = saturation * Math.min(lightness, 1 - lightness);
   const channel = n => Math.round(255 * (lightness - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
   return '#' + [channel(0), channel(8), channel(4)].map(value => value.toString(16).padStart(2, '0')).join('');
}

/**
 * A Ghostyle with one colour changed: the fill, the line or a stop of a gradient of one shape.
 * @param {object} ghostyle Ghostyle.
 * @param {function(): number} rng Random generator.
 * @returns {{shapes: object[], change: string}} New shapes and the change.
 */
export function colourVariant(ghostyle, rng) {
   const shapes = clone(ghostyle.shapes);
   const index = pickPainted(shapes, rng);
   if (index === undefined) return { shapes, change: 'none' };
   const shape = shapes[index];
   const key = pick(['fill', 'stroke'].filter(name => shape[name] !== undefined), rng);
   const colour = randomColour(rng);
   if (typeof shape[key] === 'string') {
      shape[key] = colour;
      return { shapes, change: `${key} ${index} ${colour}` };
   }
   const stops = shape[key].addColorStop;
   const stop = Math.floor(rng() * stops.length);
   stops[stop] = [stops[stop][0], colour];
   return { shapes, change: `${key} ${index} stop ${stop} ${colour}` };
}

/**
 * Time that a search takes: the original and each test, on each start image.
 * @param {object} args Size of the search.
 * @param {number} args.tests Number of tests.
 * @param {number} args.images Number of start images.
 * @param {number} args.msPerImage Time to paint and measure one image.
 * @returns {number} Milliseconds.
 */
export function estimateMs({ tests, images, msPerImage }) {
   return (tests + 1) * images * msPerImage;
}

/**
 * Runs a search.
 * @param {object} args Search.
 * @param {object} args.ghostyle The Ghostyle to start from.
 * @param {string} args.method `less-paint` or `colours`.
 * @param {number} args.tests Number of tests.
 * @param {number} args.seed Seed of the random generator.
 * @param {number[][]} args.uv UV coordinates of the mesh vertices.
 * @param {function(object): Promise<{distances: Array<?number>, coverage: ?number}>} args.evaluate
 *   Paints a Ghostyle on each start image and measures it.
 * @param {function(object): void} [args.onProgress] Called after each test.
 * @param {function(): boolean} [args.stopped] Returns true to stop after the current test.
 * @returns {Promise<object>} The original and the best result, the best shapes, and the counts.
 */
export async function runSearch({ ghostyle, method, tests, seed, uv, evaluate, onProgress = () => {}, stopped = () => false }) {
   if (!METHODS.includes(method)) throw new Error('Unknown search: ' + method);
   const rng = createRng(seed);
   const first = await evaluate(ghostyle);
   const original = { distances: first.distances, score: scoreResults(first.distances), coverage: first.coverage };
   let best = { shapes: ghostyle.shapes, ...original };
   let tested = 0;
   let accepted = 0;
   if (method === 'less-paint' && original.score.escaped === 0) {
      return { method, original, best, tested, accepted, reason: 'no-effect' };
   }
   for (let attempt = 0; tested < tests && attempt < tests * 3 && !stopped(); attempt += 1) {
      const current = { ...ghostyle, shapes: best.shapes };
      const variant = method === 'less-paint' ? lessPaintVariant(current, uv, rng) : colourVariant(current, rng);
      if (variant.change === 'none') break;
      const candidate = { ...ghostyle, shapes: variant.shapes };
      if (!validateGhostyle(candidate).ok) continue;
      tested += 1;
      const measured = await evaluate(candidate);
      const result = { shapes: variant.shapes, distances: measured.distances, score: scoreResults(measured.distances), coverage: measured.coverage };
      const keep = method === 'less-paint'
         ? keepsEffect(result.score, original.score) && (result.coverage ?? 1) < (best.coverage ?? 1) - 0.001
         : isBetter(result.score, best.score);
      if (keep) {
         best = result;
         accepted += 1;
      }
      onProgress({ tested, tests, accepted, best, change: variant.change, kept: keep });
   }
   return { method, original, best, tested, accepted, reason: accepted ? 'improved' : 'no-change' };
}

/**
 * Writes the result of a search as a new Ghostyle.
 * @param {object} parent The Ghostyle the search started from.
 * @param {object} search Result of runSearch.
 * @param {object} args Details for `generator` and `measured`.
 * @param {number} args.seed Seed of the search.
 * @param {number} args.images Number of start images.
 * @param {string} [args.id] Id of the new Ghostyle. The default is a new random id.
 * @param {string} [args.created] Date as YYYY-MM-DD. The default is today.
 * @returns {object} A Ghostyle.
 */
export function deriveGhostyle(parent, search, { seed, images, id = readableGhostyleId('showroom'), created = new Date().toISOString().slice(0, 10) }) {
   const { score, coverage } = search.best;
   return {
      format: GHOSTYLE_FORMAT,
      id,
      mesh: GHOSTYLE_MESH,
      created,
      generator: {
         tool: 'ghostyle-showroom',
         version: APP_VERSION,
         parent: parent.id,
         method: search.method,
         tests: search.tested,
         kept: search.accepted,
         images,
         seed,
      },
      measured: {
         tool: 'ghostyle-showroom',
         escape_rate: Math.round(score.escaped * 1000) / 1000,
         threshold: MATCH_THRESHOLD,
         images,
         ...(Number.isFinite(coverage) && { paint_share: Math.round(coverage * 1000) / 1000 }),
         note: 'Measured on the start images of one person in Ghostyle Showroom.',
      },
      shapes: search.best.shapes,
   };
}
