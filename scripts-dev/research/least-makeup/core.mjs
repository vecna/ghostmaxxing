/**
 * @module research/least-makeup/core
 * @description
 * Pure functions of the least-makeup experiment: the reduced patterns, the
 * order of the search, and the statistics. No DOM, no file and no model.
 *
 * Words. A **part** is one shape of a Ghostyle, or a group of shapes that the
 * experiment removes together (`design.json`). A **pattern** here is a set of
 * parts, a size and an opacity: `{ parts: [0, 2], scale: 1, opacity: 1 }`. A **cell** is one face, one
 * Ghostyle and one model. A pattern **works** in a cell when the model does
 * not recognise the face in each of the poses.
 */

import { nearestPoint, resolvePoint } from '../../../lab-js/ghostyle-format.mjs';
import { mulberry32 } from '../../ghostyle-fuzz/fuzz-core.mjs';

/**
 * Effect of a pose without a detected face. It is larger than each value of
 * distance / threshold that the three models can give, so "no face found" is
 * always the largest effect.
 */
export const NOT_FOUND = 10;

/** Fisher-Yates with a seed: the same seed always gives the same order. */
export function shuffled(items, seed) {
   const next = mulberry32(seed);
   const list = [...items];
   for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
   }
   return list;
}

/** The faces of the measurement and the faces of the choice of the Ghostyles: no face is in the two lists. */
export function selectFaces(ids, { seed, measure, screen }) {
   const order = shuffled([...ids].sort(), seed);
   return { measure: order.slice(0, measure).sort(), screen: order.slice(measure, measure + screen).sort() };
}

/** All the different orders of a small list, or null when there are more than `limit`. */
function permutations(items, limit) {
   let count = 1;
   for (let i = 2; i <= items.length; i += 1) count *= i;
   if (count > limit) return null;
   if (items.length < 2) return [[...items]];
   return items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)], limit).map((rest) => [item, ...rest]));
}

/** `count` different random orders of the parts. With few parts there can be fewer orders than `count`: then all of them. */
export function randomOrders(parts, count, seed) {
   const all = permutations(parts, count);
   if (all) return all;
   const found = new Map();
   for (let k = 0; found.size < count; k += 1) {
      const order = shuffled(parts, (seed + k * 7919) >>> 0);
      found.set(order.join(), order);
   }
   return [...found.values()];
}

/** Name of a pattern in the measurement file. The clean image has no parts. */
export const patternKey = ({ parts, scale = 1, opacity = 1 }) => `${[...parts].sort((a, b) => a - b).join('.') || 'clean'}@${scale}${opacity === 1 ? '' : `~${opacity}`}`;

const bounds = (points) => {
   const [us, vs] = [points.map((p) => p[0]), points.map((p) => p[1])];
   return [(Math.min(...us) + Math.max(...us)) / 2, (Math.min(...vs) + Math.max(...vs)) / 2];
};

/**
 * One shape with a different size, on the UV map. Each closed area keeps its
 * own centre (the middle of its box), so a mark on the left and its copy on
 * the right stay in their places. The areas of a shape with the `evenodd` rule
 * are one drawing, thus they have one centre. The width of a line changes too.
 */
export function scaleShape(shape, scale, uv) {
   if (scale === 1) return shape;
   const paths = (shape.paths ?? [shape.points]).map((path) => path.map((point) => resolvePoint(point, uv)));
   const common = shape.fillRule === 'evenodd' ? bounds(paths.flat()) : null;
   const scaled = paths.map((path) => {
      const [cu, cv] = common ?? bounds(path);
      return path.map(([u, v]) => nearestPoint(cu + (u - cu) * scale, cv + (v - cv) * scale, uv));
   });
   const out = { ...shape, ...(shape.paths ? { paths: scaled } : { points: scaled[0] }) };
   if ('stroke' in shape) out.lineWidth = Math.max(0.1, Math.round((shape.lineWidth ?? 1) * scale * 100) / 100);
   return out;
}

/** The shapes of a pattern, in the order of the Ghostyle file: a shape that covers another one still covers it. */
export function patternShapes(ghostyle, groups, { parts, scale = 1 }, uv) {
   const keep = new Set(parts.flatMap((part) => groups[part].shapes));
   return ghostyle.shapes.filter((_, i) => keep.has(i)).map((shape) => scaleShape(shape, scale, uv));
}

/**
 * The Ghostyle with some shapes divided: each path of such a shape becomes a
 * shape. Use it only for a shape with separate marks: the picture is the same.
 */
export function splitShapes(ghostyle, split = []) {
   const shapes = ghostyle.shapes.flatMap((shape, i) => {
      if (!split.includes(i)) return [shape];
      const { paths, fillRule: _rule, ...rest } = shape;
      return paths.map((points) => ({ points, ...rest }));
   });
   return { ...ghostyle, shapes };
}

/** Check that the groups have each shape of the Ghostyle exactly one time. */
export function checkGroups(ghostyle, groups) {
   const used = groups.flatMap((group) => group.shapes).sort((a, b) => a - b);
   if (used.length !== ghostyle.shapes.length || used.some((shape, i) => shape !== i)) throw new Error(`${ghostyle.id}: the groups do not have each shape one time`);
}

// ---------------------------------------------------------------------------
// The result of one pattern
// ---------------------------------------------------------------------------

/** A pose is recognised when the model finds the face and the distance is at or below its match threshold. */
export const recognised = ({ found, distance }, threshold) => found && distance <= threshold;

/** Distance divided by the threshold: 1 is the limit. It orders the poses of one model. It does not compare two models. */
export const poseEffect = ({ found, distance }, threshold) => (found ? distance / threshold : NOT_FOUND);

/** The effects of the poses, from the smallest one: the pose where the model is nearest to a match is the first. */
export const effects = (row, threshold) => Object.values(row.poses).map((pose) => poseEffect(pose, threshold)).sort((a, b) => a - b);

/** The rule of success: no pose is recognised. */
export const works = (row, threshold) => Object.values(row.poses).every((pose) => !recognised(pose, threshold));

/**
 * The row that keeps the most effect. The first difference decides: the
 * weakest pose, then the second one, then the third one. If the three are
 * equal (for example no face found in all of them), the row with less paint.
 */
export function cheapest(rows, threshold) {
   const keyed = rows.map((row) => ({ row, e: effects(row, threshold) }));
   keyed.sort((a, b) => {
      for (let i = 0; i < a.e.length; i += 1) if (a.e[i] !== b.e[i]) return b.e[i] - a.e[i];
      return a.row.coverage - b.row.coverage || (a.row.key < b.row.key ? -1 : 1);
   });
   return keyed[0].row;
}

// ---------------------------------------------------------------------------
// The searches. `measure(patterns)` is async and gives one row for each pattern.
// ---------------------------------------------------------------------------

/**
 * Remove one part at a time. Each step measures the pattern without each one
 * of its parts, and keeps the pattern that keeps the most effect. It stops
 * when no removal works.
 *
 * @returns {Promise<{path: object[], tried: object[][], stop: ?object}>} `path` has the patterns that work, from
 *   the full one to the least one. `tried` has all the patterns of each step. `stop` is the best pattern of the last
 *   step, where the model recognises the face again.
 */
export async function guidedRemoval(start, measure, threshold) {
   const path = [start];
   const tried = [];
   for (;;) {
      const { parts } = path.at(-1);
      if (!parts.length) return { path, tried, stop: null };
      const rows = await measure(parts.map((part) => ({ parts: parts.filter((p) => p !== part), scale: 1 })));
      tried.push(rows);
      const best = cheapest(rows, threshold);
      if (!works(best, threshold)) return { path, tried, stop: best };
      path.push(best);
   }
}

/**
 * Remove the parts in a given order.
 *
 * `first` is the pattern before the first failure: the order alone decides.
 * `skip` puts back a part that cannot be removed and goes on with the next
 * one: it tries each part one time, but nothing guides the order.
 */
export async function orderedRemoval(start, order, measure, threshold) {
   let row = start;
   let first = null;
   const rows = [];
   for (const part of order) {
      const [next] = await measure([{ parts: row.parts.filter((p) => p !== part), scale: 1 }]);
      rows.push(next);
      if (works(next, threshold)) row = next;
      else first ??= row;
   }
   return { first: first ?? row, skip: row, rows };
}

/**
 * Make one thing smaller, step by step, until the face is recognised again:
 * the size of all the parts (`scale`), or the opacity of all the paint
 * (`opacity`). With `scale` the area decreases and the contrast almost does
 * not change. With `opacity` it is the opposite.
 */
export async function reduce(start, name, values, measure, threshold) {
   const path = [start];
   for (const value of values) {
      const [row] = await measure([{ parts: start.parts, scale: 1, [name]: value }]);
      if (!works(row, threshold)) return { path, stop: row };
      path.push(row);
   }
   return { path, stop: null };
}
