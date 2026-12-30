/**
 * @module research/minified-recipes/core
 * @description
 * Pure functions: the candidates of a recipe, the effect of a pattern, the
 * selection of the minified recipe and its confirmation. No DOM, no model.
 */

import { median, normaliseRecipe, quantile, round, mulberry32 } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { shuffled } from '../least-makeup/core.mjs';

/** Two groups of faces with no face in common. */
export function selectFaces(ids, { seed, select, confirm }) {
   const order = shuffled([...ids].sort(), seed);
   return { select: order.slice(0, select).sort(), confirm: order.slice(select, select + confirm).sort() };
}

/** A recipe with other values. `pairedSeeds` gives two recipes with the same seed the same colours, and the same places if they have the same number of shapes. */
export const variant = (raw, change = {}) => normaliseRecipe({ ...raw, ...change, pairedSeeds: true });

/** From 0 (the reference image) to 1 (not recognised: at the threshold or above it, or no face). */
export const imageEffect = ({ found, distance }, threshold) => (found ? Math.min(1, distance / threshold) : 1);
export const imageRecognised = ({ found, distance }, threshold) => found && distance <= threshold;

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const patternEffect = (row, threshold) => mean(Object.values(row.poses).map((pose) => imageEffect(pose, threshold)));

/** The mean of `value` for each face, in the order of `faces`. */
const byFace = (rows, faces, value) => faces.map((face) => mean(rows.filter((row) => row.face === face).map(value)));

/** The numbers of one recipe with one model. */
export function describeRecipe(rows, threshold) {
   const images = rows.flatMap((row) => Object.values(row.poses));
   return {
      patterns: rows.length, images: images.length,
      coverage: { median: round(median(rows.map((row) => row.coverage)), 4), min: round(Math.min(...rows.map((row) => row.coverage)), 4), max: round(Math.max(...rows.map((row) => row.coverage)), 4), mean: round(mean(rows.map((row) => row.coverage)), 4) },
      effect: round(mean(rows.map((row) => patternEffect(row, threshold))), 4),
      notRecognised: images.filter((pose) => !imageRecognised(pose, threshold)).length,
      notFound: images.filter((pose) => !pose.found).length,
      worksInEachPose: rows.filter((row) => Object.values(row.poses).every((pose) => !imageRecognised(pose, threshold))).length,
   };
}

/** Candidate minus original, face by face: the mean difference, its standard error and its 95% interval (bootstrap over the faces). */
export function compare(candidate, original, threshold, { seed, samples }) {
   const faces = [...new Set(original.map((row) => row.face))].sort();
   const value = (row) => patternEffect(row, threshold);
   const [a, b] = [byFace(candidate, faces, value), byFace(original, faces, value)];
   const differences = a.map((x, i) => x - b[i]);
   const difference = mean(differences);
   const deviation = Math.sqrt(differences.reduce((sum, d) => sum + (d - difference) ** 2, 0) / (differences.length - 1));
   const next = mulberry32(seed);
   const means = Array.from({ length: samples }, () => mean(differences.map(() => differences[Math.floor(next() * differences.length)])));
   return { faces: faces.length, difference: round(difference, 4), standardError: round(deviation / Math.sqrt(differences.length), 4), interval: [round(quantile(means, 0.025), 4), round(quantile(means, 0.975), 4)] };
}

/**
 * The two rules of `design.json`. Each item has `coverage` (its mean) and
 * `comparisons`, one for each model. Without a tolerance: the careful rule.
 *
 * @returns {?object} The item, or null when no candidate follows the rule.
 */
export function choose(items, originalCoverage, tolerance = null) {
   const keeps = ({ difference, standardError }) => (tolerance === null ? difference > 0 && difference >= standardError : difference >= -tolerance);
   return items
      .filter((item) => item.coverage < originalCoverage && Object.values(item.comparisons).every(keeps))
      .sort((a, b) => a.coverage - b.coverage)[0] ?? null;
}

/** Is the effect kept with each model? */
export const confirmed = (comparisons, margin) => Object.values(comparisons).every(({ interval }) => interval[0] > -margin);

/** The file of the new recipe: the keys of the original in their order, with the new values and the new name. */
export const minifiedRecipe = (raw, change) => ({ ...raw, ...change, name: `${raw.name}-minified` });
