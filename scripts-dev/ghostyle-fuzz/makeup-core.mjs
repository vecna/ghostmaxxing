/**
 * @module ghostyle-fuzz/makeup-core
 * @description
 * Pure helpers for the makeup recipes of the Ghostyle Fuzzer: the makeup
 * elements on the MediaPipe mesh, their everyday colours, and the shapes of a
 * makeup plan. No DOM and no model.
 *
 * The method follows "Dodging Attack Using Carefully Crafted Natural Makeup"
 * (Guetta and others, 2021, https://arxiv.org/abs/2109.06467): conventional
 * techniques only, everyday colours only, more makeup step by step where the
 * recognition model looks, and a stop at the first non-match. In the article a
 * person applied each step with a photo application. Here a step is one level
 * of one element.
 *
 * A **kit** has one colour for each product (contour, lips and so on): the seed
 * of a trial draws it. A **plan** is a list of elements, in the order in which
 * the search chose them. The level of an element is the number of its steps.
 * The same kit and plan always give the same Ghostyle shapes.
 */

import { MESH_POINT_COUNT } from '../../lab-js/ghostyle-format.mjs';

/**
 * How a recipe chooses the next step:
 *   greedy   paint each possible next step, measure it, keep the best one.
 *   heatmap  the element where the gradient of the loss is strongest, as in the article.
 *   random   any element: the control, with the same kit and the same limit of steps.
 */
export const MAKEUP_SEARCHES = Object.freeze(['greedy', 'heatmap', 'random']);

/** Steps from no makeup to the strongest makeup of one element. */
export const MAKEUP_LEVELS = 4;

/** Everyday colours. Blue, green and white are not in the list, as in the article. */
export const MAKEUP_SHADES = Object.freeze({
   contour: ['#5a3a28', '#8f6246'],
   shadow: ['#4a3026', '#80604f'],
   liner: ['#1f1715', '#3d2a22'],
   brow: ['#33241c', '#7a5b45'],
   lips: ['#7d2f3c', '#b4535c', '#b07a66'],
   blush: ['#c9626a', '#d98068'],
});

/**
 * The makeup elements. The points are those of the right side of the person;
 * `mirror` adds the left side. `alpha` is the opacity at the highest level.
 * `line` is a soft brush stroke with a width in thousandths of the UV map,
 * `area` a filled contour. The eyes and the open mouth stay clear: the
 * renderer cuts them.
 */
export const MAKEUP_ELEMENTS = Object.freeze({
   eyeshadow: { shades: 'shadow', alpha: 0.75, mirror: true, parts: [
      { area: [33, 246, 161, 160, 159, 158, 157, 173, 133, 190, 56, 28, 27, 29, 30, 247], blur: 8 },
      { area: [33, 246, 161, 160, 159, 158, 157, 173, 133, 189, 221, 222, 223, 224, 225, 113], blur: 12, weight: 0.5 },
   ] },
   eyeliner: { shades: 'liner', alpha: 0.9, mirror: true, parts: [
      { line: [130, 33, 246, 161, 160, 159, 158, 157, 173], width: 14 },
      { line: [130, 33, 7, 163, 144, 145, 153, 154], width: 9, weight: 0.7 },
   ] },
   brows: { shades: 'brow', alpha: 0.85, mirror: true, parts: [
      { area: [46, 53, 52, 65, 55, 107, 66, 105, 63, 70], blur: 4 },
   ] },
   'nose-contour': { shades: 'contour', alpha: 0.6, mirror: true, parts: [
      { line: [193, 245, 188, 174, 236, 134, 220], width: 45 },
   ] },
   'cheek-contour': { shades: 'contour', alpha: 0.6, mirror: true, parts: [
      { line: [137, 147, 187, 207, 216], width: 95 },
   ] },
   'jaw-contour': { shades: 'contour', alpha: 0.6, mirror: true, parts: [
      { line: [58, 172, 136, 150, 149, 176, 148, 152], width: 95 },
   ] },
   'forehead-contour': { shades: 'contour', alpha: 0.6, mirror: true, parts: [
      { line: [162, 21, 54, 103, 67, 109, 10], width: 110 },
   ] },
   blush: { shades: 'blush', alpha: 0.5, mirror: true, parts: [
      { line: [205, 50, 117], width: 150 },
   ] },
   lipstick: { shades: 'lips', alpha: 0.85, mirror: false, parts: [
      { area: [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146], blur: 3 },
   ] },
});

export const MAKEUP_ELEMENT_IDS = Object.freeze(Object.keys(MAKEUP_ELEMENTS));

/** For each mesh vertex, the vertex on the other side of the face. The UV map is symmetric. */
export function mirrorTable(uv) {
   return Array.from({ length: MESH_POINT_COUNT }, (_, i) => {
      let best = 0;
      let distance = Infinity;
      for (let j = 0; j < MESH_POINT_COUNT; j += 1) {
         const d = Math.hypot(uv[j][0] - (1 - uv[i][0]), uv[j][1] - uv[i][1]);
         if (d < distance) { distance = d; best = j; }
      }
      return best;
   });
}

/** Rings of a soft brush stroke, from the full width to the middle. */
const BRUSH_RINGS = 5;
/** Opacity of one of `n` layers that together have the opacity `alpha`. */
const layerAlpha = (alpha, n) => 1 - (1 - alpha) ** (1 / n);
const round3 = (value) => Math.round(value * 1000) / 1000;

function partShapes(part, colour, alpha, sides) {
   const opacity = alpha * (part.weight ?? 1);
   if (part.area) {
      const paths = sides.map((side) => part.area.map(side));
      return [{ paths, closePath: true, fill: colour, globalAlpha: round3(opacity), shadowBlur: part.blur, shadowColor: colour }];
   }
   return Array.from({ length: BRUSH_RINGS }, (_, ring) => ({
      paths: sides.map((side) => part.line.map(side)),
      stroke: colour,
      lineWidth: round3(part.width * (1 - ring / BRUSH_RINGS)),
      lineCap: 'round',
      lineJoin: 'round',
      globalAlpha: round3(layerAlpha(opacity, BRUSH_RINGS)),
   }));
}

/** The shapes of one element at a level from 1 to MAKEUP_LEVELS. */
export function elementShapes(element, colour, level, mirror) {
   const spec = MAKEUP_ELEMENTS[element];
   if (!spec) throw new Error(`unknown makeup element ${element}`);
   const sides = spec.mirror ? [(i) => i, (i) => mirror[i]] : [(i) => i];
   return spec.parts.flatMap((part) => partShapes(part, colour, spec.alpha * level / MAKEUP_LEVELS, sides));
}

/** One colour for each product, drawn from the random stream of the trial. */
export function drawKit(rng) {
   return Object.fromEntries(Object.entries(MAKEUP_SHADES).map(([product, shades]) => [product, shades[Math.floor(rng() * shades.length)]]));
}

/** The colour of an element with this kit. */
export const elementColour = (element, kit) => kit[MAKEUP_ELEMENTS[element].shades];

/** The level of each element after the steps of a plan. */
export function planLevels(plan) {
   const levels = Object.fromEntries(MAKEUP_ELEMENT_IDS.map((id) => [id, 0]));
   for (const element of plan) {
      if (!(element in levels)) throw new Error(`unknown makeup element ${element}`);
      levels[element] += 1;
   }
   return levels;
}

/** The Ghostyle shapes of a plan, element by element: the order of the steps does not change the picture. */
export function planShapes(plan, kit, mirror) {
   const levels = planLevels(plan);
   return MAKEUP_ELEMENT_IDS.filter((id) => levels[id]).flatMap((id) => elementShapes(id, elementColour(id, kit), levels[id], mirror));
}

/** The elements that can still get more makeup. */
export function openElements(plan) {
   const levels = planLevels(plan);
   return MAKEUP_ELEMENT_IDS.filter((id) => levels[id] < MAKEUP_LEVELS);
}

/** The colours that a plan uses, one time each. */
export function planColours(plan, kit) {
   return [...new Set(MAKEUP_ELEMENT_IDS.filter((id) => plan.includes(id)).map((id) => elementColour(id, kit)))];
}

/**
 * Colourfulness of Hasler and Süsstrunk (2003) of the difference between a
 * picture with makeup and the same picture without it: the measure of makeup
 * intensity in the article.
 *
 * @param {Uint8ClampedArray} painted RGBA pixels.
 * @param {Uint8ClampedArray} clean RGBA pixels of the same size.
 */
export function makeupIntensity(painted, clean) {
   let n = 0; let rg = 0; let yb = 0; let rg2 = 0; let yb2 = 0;
   for (let i = 0; i < painted.length; i += 4) {
      const r = painted[i] - clean[i];
      const g = painted[i + 1] - clean[i + 1];
      const b = painted[i + 2] - clean[i + 2];
      const x = r - g;
      const y = (r + g) / 2 - b;
      rg += x; yb += y; rg2 += x * x; yb2 += y * y; n += 1;
   }
   if (!n) return 0;
   rg /= n; yb /= n;
   const deviation = Math.sqrt(Math.max(0, rg2 / n - rg * rg) + Math.max(0, yb2 / n - yb * yb));
   return deviation + 0.3 * Math.hypot(rg, yb);
}
