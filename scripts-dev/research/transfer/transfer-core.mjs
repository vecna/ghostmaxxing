/**
 * @module research-transfer/core
 * @description
 * Pure helpers of the research on the transfer of a pattern from one
 * recognition model to another one: `scripts-dev/research/transfer/transfer.mjs`.
 * No DOM, no file and no model. Unit tests: `tests/unit/research-transfer.test.js`.
 *
 * The parts:
 *
 *   split      two fixed groups of identities, one for the search and one for
 *              the test, and the images of each step
 *   area       the area of each triangle of the face mesh in cm², and the
 *              cells of a square grid on the UV map with their area
 *   patterns   a pattern is one state for each cell: no paint, dark or light.
 *              A seed gives a random pattern with a fixed painted area.
 *   search     the guided search, an evolution strategy
 *   scores     the score of the search, and the images recognised
 *   statistics an interval that resamples identities, a threshold for a
 *              false match rate, and the rank correlation of two models
 */

import { ZONES, mulberry32, round } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { paintableTriangles } from '../../../lab-js/face-paint-mesh.mjs';
import { GHOSTYLE_FORMAT, GHOSTYLE_MESH, nearestPoint } from '../../../lab-js/ghostyle-format.mjs';

/** The states of a cell. */
export const SKIN = 0;
export const DARK = 1;
export const LIGHT = 2;
const STATE_LETTERS = '.DL';

/** A detection that found a face. `weak` is the second pass of face-api. */
export const FOUND = ['ok', 'weak'];

/**
 * The larger files of InsightFace, `buffalo_l`. No step of the search uses
 * this engine: it measures the test group only. The files are not in the
 * repository and no script downloads them: give their folder with
 * `--models-dir`. The licence permits non-commercial research only. The
 * settings are the ones of `scrfd-arcface`. The threshold is not here:
 * `calibrate` calculates it on the search group.
 */
export const LARGE_ENGINE = Object.freeze({
   id: 'buffalo-l',
   name: 'SCRFD 10GF and ArcFace ResNet50 (InsightFace buffalo_l)',
   label: 'InsightFace large',
   models: ['det_10g.onnx', 'w600k_r50.onnx'],
   sha256: {
      'det_10g.onnx': '5838f7fe053675b1c7a08b633df49e7af5495cee0493c7dcf6697200b85b5b91',
      'w600k_r50.onnx': '4c06341c33c2ca1f86781dab0e829f88ad5b64be9fba56e56bc9ebdefc619e43',
   },
   detector: { family: 'scrfd', file: 'det_10g.onnx', inputSize: 640, scoreThreshold: 0.5, nmsThreshold: 0.4, channels: 'rgb', mean: 127.5, scale: 1 / 128 },
   recogniser: { file: 'w600k_r50.onnx', inputSize: 112, channels: 'rgb', mean: 127.5, scale: 1 / 127.5 },
});

// ---------------------------------------------------------------------------
// Random numbers
// ---------------------------------------------------------------------------

/** A seed from a text and a number: FNV-1a. The same text gives the same seed on each computer. */
export function seedOf(text, base = 0) {
   let h = (0x811c9dc5 ^ base) >>> 0;
   for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
   }
   return h >>> 0;
}

/** An integer from 0 to n - 1. */
const pick = (rng, n) => Math.min(n - 1, Math.floor(rng() * n));

/** A copy of a list in a random order (Fisher-Yates). */
export function shuffled(list, rng) {
   const out = [...list];
   for (let i = out.length - 1; i > 0; i -= 1) {
      const j = pick(rng, i + 1);
      [out[i], out[j]] = [out[j], out[i]];
   }
   return out;
}

// ---------------------------------------------------------------------------
// Split
// ---------------------------------------------------------------------------

/** The pairs of poses of the first test set: one turn to a side and one turn up or down, or two diagonal turns. */
const PAIRED_POSES = [['left', 'down'], ['right', 'up'], ['up-left', 'down-right'], ['up-right', 'down-left']];

/**
 * Two fixed groups of identities, and the images of each step. The reference
 * of each painted image is the clean frontal image of the same identity.
 *
 * - `fit`: the images of one evaluation of the search. One pose for each identity.
 * - `validation`: the other identities of the search group. One pose for each identity.
 * - `testA`: two poses for each identity of the test group.
 * - `testB`: the other poses of the test group. `testA` and `testB` together are all
 *   the poses without the frontal one. The search never reads the test group.
 *
 * @param {string[]} ids The identities of the face set.
 * @param {string[]} poses The pose keys, without the frontal one.
 * @param {{seed: number, searchShare?: number, fitIdentities?: number}} options
 * @returns {{search: string[], test: string[], fit: string[][], validation: string[][], testA: string[][], testB: string[][]}}
 *   The pairs are `[identity, pose]`.
 */
export function splitIdentities(ids, poses, { seed, searchShare = 0.5, fitIdentities = 16 }) {
   const order = shuffled([...ids].sort(), mulberry32(seed));
   const searchCount = Math.round(order.length * searchShare);
   const search = order.slice(0, searchCount);
   const test = order.slice(searchCount).sort();
   if (fitIdentities >= search.length) throw new Error('the search group needs identities for the validation too');
   const fit = search.slice(0, fitIdentities).map((id, i) => [id, poses[i % poses.length]]);
   const validation = search.slice(fitIdentities).map((id, i) => [id, poses[i % poses.length]]);
   const paired = (i) => PAIRED_POSES[i % PAIRED_POSES.length].filter((pose) => poses.includes(pose));
   const testA = test.flatMap((id, i) => paired(i).map((pose) => [id, pose]));
   const testB = test.flatMap((id, i) => poses.filter((pose) => !paired(i).includes(pose)).map((pose) => [id, pose]));
   return { search: [...search].sort(), test, fit, validation, testA, testB };
}

// ---------------------------------------------------------------------------
// Area
// ---------------------------------------------------------------------------

/** The mean of some lists of numbers, position by position. */
export function meanLists(lists) {
   const out = new Array(lists[0].length).fill(0);
   for (const list of lists) for (let i = 0; i < out.length; i += 1) out[i] += list[i] / lists.length;
   return out;
}

/**
 * The area of each pixel of a square raster of the UV map, in cm². A pixel
 * outside the triangles with paint has no area.
 *
 * @param {number[][]} uv UV coordinates of the mesh vertices.
 * @param {number[][]} triangles The triangles of the UV map.
 * @param {number[]} triangleCm2 The area of each triangle on a frontal face, in cm².
 * @param {number} size Side of the raster in pixels.
 * @returns {Float32Array} `size * size` values. The pixel `(x, y)` is the UV point `((x + 0.5) / size, (y + 0.5) / size)`.
 */
export function areaRaster(uv, triangles, triangleCm2, size) {
   const raster = new Float32Array(size * size);
   const paintable = new Set(paintableTriangles(triangles));
   triangles.forEach((triangle, t) => {
      if (!paintable.has(triangle)) return;
      const [a, b, c] = triangle.map((i) => uv[i]);
      const uvArea = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
      if (uvArea < 1e-10) return;
      const density = triangleCm2[t] / uvArea / (size * size);
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) * size));
      const x1 = Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0]) * size));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) * size));
      const y1 = Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1]) * size));
      const edge = (p, q, x, y) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
      for (let y = y0; y <= y1; y += 1) {
         for (let x = x0; x <= x1; x += 1) {
            const u = (x + 0.5) / size;
            const v = (y + 0.5) / size;
            const [e0, e1, e2] = [edge(a, b, u, v), edge(b, c, u, v), edge(c, a, u, v)];
            if ((e0 >= 0 && e1 >= 0 && e2 >= 0) || (e0 <= 0 && e1 <= 0 && e2 <= 0)) raster[y * size + x] = density;
         }
      }
   });
   return raster;
}

/**
 * The cells of a square grid on the UV map. A cell is a square of
 * `size / columns` raster pixels. A cell with less area than `minCm2` is not a
 * cell: the paint there is at the edge of the face, or on an eye.
 *
 * @param {Float32Array} raster From `areaRaster`.
 * @param {number} size Side of the raster.
 * @param {{columns: number, minCm2: number}} grid
 * @returns {{columns: number, cells: {column: number, row: number, cm2: number, u: number, v: number}[], index: Map<number, number>, neighbours: number[][], totalCm2: number}}
 *   `u` and `v` are the centre of the cell. `index` gives the place of a cell in `cells` from `row * columns + column`.
 */
export function buildLattice(raster, size, { columns, minCm2 }) {
   if (size % columns) throw new Error('the raster side must be a multiple of the number of columns');
   const side = size / columns;
   const cells = [];
   const index = new Map();
   for (let row = 0; row < columns; row += 1) {
      for (let column = 0; column < columns; column += 1) {
         let cm2 = 0;
         for (let y = row * side; y < (row + 1) * side; y += 1) for (let x = column * side; x < (column + 1) * side; x += 1) cm2 += raster[y * size + x];
         if (cm2 < minCm2) continue;
         index.set(row * columns + column, cells.length);
         cells.push({ column, row, cm2: round(cm2, 3), u: (column + 0.5) / columns, v: (row + 0.5) / columns });
      }
   }
   const neighbours = cells.map(({ column, row }) => [[-1, 0], [1, 0], [0, -1], [0, 1]]
      .filter(([dx, dy]) => column + dx >= 0 && column + dx < columns && row + dy >= 0 && row + dy < columns)
      .map(([dx, dy]) => index.get((row + dy) * columns + column + dx))
      .filter((i) => i !== undefined));
   return { columns, cells, index, neighbours, totalCm2: round(cells.reduce((sum, cell) => sum + cell.cm2, 0), 2) };
}

/**
 * The cells of the centre of the face: the nearest cells to the centre, until
 * their area is `cm2` or more. The distance is in an ellipse with the half
 * axes `a` and `b`.
 *
 * @param {object} lattice From `buildLattice`.
 * @param {{u: number, v: number, a: number, b: number, cm2: number}} centre
 * @returns {number[]} Places in `lattice.cells`, in the order of the distance.
 */
export function centreCells(lattice, { u, v, a, b, cm2 }) {
   const order = lattice.cells
      .map((cell, i) => ({ i, d: Math.hypot((cell.u - u) / a, (cell.v - v) / b) }))
      .sort((p, q) => p.d - q.d || p.i - q.i);
   const out = [];
   let sum = 0;
   for (const { i } of order) {
      if (sum >= cm2) break;
      out.push(i);
      sum += lattice.cells[i].cm2;
   }
   return out;
}

/**
 * The centre of the face on the UV map, from the mesh: the middle between the
 * point above the nose (9) and the point below the lower lip (17), and half of
 * the distance between the outer corners of the eyes (33, 263).
 */
export function centreOfFace(uv) {
   return {
      u: (uv[33][0] + uv[263][0]) / 2,
      v: (uv[9][1] + uv[17][1]) / 2,
      a: Math.abs(uv[263][0] - uv[33][0]) / 2,
      b: Math.abs(uv[9][1] - uv[17][1]) / 2,
   };
}

/**
 * The zone of each cell: the four bands of the Ghostyle Fuzzer (`ZONES`), with
 * the same three cuts on the UV map. The cuts are the brow line (the points 70
 * and 300), the middle between the eye line (33, 263) and the base of the nose
 * (2), and the centre of the mouth (13, 14). On the UV map, `v` grows to the
 * forehead.
 *
 * @param {object} lattice From `buildLattice`.
 * @param {number[][]} uv UV coordinates of the mesh vertices.
 * @returns {string[]} One zone for each cell.
 */
export function zonesOfCells(lattice, uv) {
   const v = (i) => uv[i][1];
   const brow = (v(70) + v(300)) / 2;
   const eyeNose = ((v(33) + v(263)) / 2 + v(2)) / 2;
   const mouth = (v(13) + v(14)) / 2;
   return lattice.cells.map((cell) => (cell.v > brow ? ZONES[0] : cell.v > eyeNose ? ZONES[1] : cell.v > mouth ? ZONES[2] : ZONES[3]));
}

/**
 * Where the paint of a pattern is: the painted area in each zone and of each
 * colour, in cm².
 *
 * @returns {{zones: Record<string, number>, dark: number, light: number}}
 */
export function paintByZone(states, lattice, zones) {
   const out = { zones: Object.fromEntries(ZONES.map((zone) => [zone, 0])), dark: 0, light: 0 };
   for (let i = 0; i < states.length; i += 1) {
      if (states[i] === SKIN) continue;
      out.zones[zones[i]] += lattice.cells[i].cm2;
      out[states[i] === DARK ? 'dark' : 'light'] += lattice.cells[i].cm2;
   }
   for (const zone of ZONES) out.zones[zone] = round(out.zones[zone], 1);
   return { zones: out.zones, dark: round(out.dark, 1), light: round(out.light, 1) };
}

// ---------------------------------------------------------------------------
// Patterns
// ---------------------------------------------------------------------------

/** The painted area of a pattern, in cm²: the sum of its cells. */
export function patternCm2(states, lattice) {
   let sum = 0;
   for (let i = 0; i < states.length; i += 1) if (states[i] !== SKIN) sum += lattice.cells[i].cm2;
   return sum;
}

/** A pattern as a text: one letter for each cell, `.` for skin, `D` for dark and `L` for light. */
export const patternText = (states) => Array.from(states, (s) => STATE_LETTERS[s]).join('');

/** The pattern of a text of `patternText`. */
export function patternFromText(text) {
   return Uint8Array.from(text, (letter) => {
      const state = STATE_LETTERS.indexOf(letter);
      if (state < 0) throw new Error(`"${letter}" is not a cell state`);
      return state;
   });
}

/** The cells without paint that touch a cell with paint, and that the pattern can use. */
function frontier(states, lattice, allowed) {
   const out = [];
   for (let i = 0; i < states.length; i += 1) {
      if (states[i] !== SKIN || (allowed && !allowed.has(i))) continue;
      if (lattice.neighbours[i].some((n) => states[n] !== SKIN)) out.push(i);
   }
   return out;
}

/** The colour of a new cell: the colour of one painted neighbour, or a random one. */
function colourBeside(rng, states, lattice, i) {
   const painted = lattice.neighbours[i].filter((n) => states[n] !== SKIN);
   return painted.length ? states[painted[pick(rng, painted.length)]] : 1 + pick(rng, 2);
}

/**
 * Add or remove cells until the painted area is as near to the target as one
 * cell permits. A new cell touches the paint and takes the colour of a
 * neighbour. A removed cell is a random painted cell at the edge of the paint.
 */
export function repairArea(rng, states, lattice, areaCm2, allowed = null) {
   let area = patternCm2(states, lattice);
   for (let guard = 0; guard < 4 * states.length; guard += 1) {
      if (area < areaCm2) {
         let options = frontier(states, lattice, allowed);
         if (!options.length) options = [...states.keys()].filter((i) => states[i] === SKIN && (!allowed || allowed.has(i)));
         if (!options.length) break;
         const i = options[pick(rng, options.length)];
         if (Math.abs(area + lattice.cells[i].cm2 - areaCm2) >= Math.abs(area - areaCm2)) break;
         states[i] = colourBeside(rng, states, lattice, i);
         area += lattice.cells[i].cm2;
      } else {
         const painted = [...states.keys()].filter((i) => states[i] !== SKIN);
         const edge = painted.filter((i) => lattice.neighbours[i].length < 4 || lattice.neighbours[i].some((n) => states[n] === SKIN));
         const options = edge.length ? edge : painted;
         if (!options.length) break;
         const i = options[pick(rng, options.length)];
         if (Math.abs(area - lattice.cells[i].cm2 - areaCm2) >= Math.abs(area - areaCm2)) break;
         states[i] = SKIN;
         area -= lattice.cells[i].cm2;
      }
   }
   return states;
}

/**
 * A random pattern with a fixed painted area. Two to six patches start on
 * random cells, each with a random colour, dark or light. Then one random
 * patch at a time takes one random cell beside it, until the area is
 * `areaCm2`.
 *
 * @param {number} seed
 * @param {object} lattice From `buildLattice`.
 * @param {{areaCm2: number, allowed?: ?Set<number>, patches?: number[]}} options `allowed`: the cells that the pattern can use. Null: all.
 * @returns {Uint8Array} One state for each cell.
 */
export function randomPattern(seed, lattice, { areaCm2, allowed = null, patches = [2, 6] }) {
   const rng = mulberry32(seed);
   const usable = allowed ? [...allowed].sort((a, b) => a - b) : [...lattice.cells.keys()];
   const usableCm2 = usable.reduce((sum, i) => sum + lattice.cells[i].cm2, 0);
   if (usableCm2 < areaCm2) throw new Error(`the cells have ${round(usableCm2, 1)} cm², less than the ${areaCm2} cm² of the pattern`);
   const states = new Uint8Array(lattice.cells.length);
   const count = patches[0] + pick(rng, patches[1] - patches[0] + 1);
   const members = [];
   for (const i of shuffled(usable, rng).slice(0, count)) {
      states[i] = 1 + pick(rng, 2);
      members.push([i]);
   }
   let area = patternCm2(states, lattice);
   for (let guard = 0; guard < 8 * states.length; guard += 1) {
      const patch = members[pick(rng, members.length)];
      const free = [...new Set(patch.flatMap((i) => lattice.neighbours[i]))].filter((i) => states[i] === SKIN && (!allowed || allowed.has(i)));
      if (!free.length) {
         if (frontier(states, lattice, allowed).length) continue;
         break;
      }
      const i = free[pick(rng, free.length)];
      if (Math.abs(area + lattice.cells[i].cm2 - areaCm2) >= Math.abs(area - areaCm2)) break;
      states[i] = states[patch[0]];
      patch.push(i);
      area += lattice.cells[i].cm2;
   }
   return repairArea(rng, states, lattice, areaCm2, allowed);
}

/** The groups of painted cells with the same colour that touch each other. */
export function patchesOf(states, lattice) {
   const seen = new Uint8Array(states.length);
   const out = [];
   for (let start = 0; start < states.length; start += 1) {
      if (states[start] === SKIN || seen[start]) continue;
      const patch = [];
      const queue = [start];
      seen[start] = 1;
      while (queue.length) {
         const i = queue.pop();
         patch.push(i);
         for (const n of lattice.neighbours[i]) {
            if (!seen[n] && states[n] === states[start]) { seen[n] = 1; queue.push(n); }
         }
      }
      out.push(patch);
   }
   return out;
}

/**
 * A changed copy of a pattern, with the same painted area. One of three
 * changes, at random:
 *
 * - move: `strength` of the painted cells lose their paint, and the same area
 *   of paint goes to cells beside the paint that stays
 * - colour: one patch changes from dark to light or from light to dark
 * - split: the cells of one patch on one side of a random line change colour
 *
 * @param {function(): number} rng
 * @param {Uint8Array} states
 * @param {object} lattice
 * @param {{areaCm2: number, strength?: number, allowed?: ?Set<number>}} options
 * @returns {Uint8Array}
 */
export function mutatePattern(rng, states, lattice, { areaCm2, strength = 0.2, allowed = null }) {
   const out = Uint8Array.from(states);
   const kind = rng();
   const patches = patchesOf(out, lattice);
   if (kind < 0.5 || !patches.length) {
      const painted = shuffled([...out.keys()].filter((i) => out[i] !== SKIN), rng);
      for (const i of painted.slice(0, Math.max(1, Math.round(painted.length * strength)))) out[i] = SKIN;
   } else {
      const patch = patches[pick(rng, patches.length)];
      const flip = (i) => { out[i] = out[i] === DARK ? LIGHT : DARK; };
      if (kind < 0.75 || patch.length < 4) patch.forEach(flip);
      else {
         const origin = lattice.cells[patch[pick(rng, patch.length)]];
         const angle = rng() * Math.PI;
         patch.filter((i) => (lattice.cells[i].u - origin.u) * Math.cos(angle) + (lattice.cells[i].v - origin.v) * Math.sin(angle) >= 0).forEach(flip);
      }
   }
   return repairArea(rng, out, lattice, areaCm2, allowed);
}

/**
 * A pattern with the cells of one parent on one side of a random line through
 * the centre of the face, and the cells of the other parent on the other side.
 */
export function crossPatterns(rng, a, b, lattice, { areaCm2, allowed = null }) {
   const angle = rng() * Math.PI;
   const origin = lattice.cells[pick(rng, lattice.cells.length)];
   const out = Uint8Array.from(a, (state, i) => ((lattice.cells[i].u - origin.u) * Math.cos(angle) + (lattice.cells[i].v - origin.v) * Math.sin(angle) >= 0 ? state : b[i]));
   return repairArea(rng, out, lattice, areaCm2, allowed);
}

/**
 * The Ghostyle of a pattern: one shape for each colour, with one rectangle
 * for each run of cells in a row of the grid. The renderer keeps the eyes and
 * the mouth free.
 *
 * @param {object} args
 * @param {string} args.id
 * @param {Uint8Array} args.states
 * @param {object} args.lattice
 * @param {number[][]} args.uv UV coordinates of the mesh vertices.
 * @param {{dark: string, light: string}} args.colours
 * @param {string} args.method `generator.method`: how the search made the pattern.
 * @param {string} [args.created] Date as YYYY-MM-DD.
 * @returns {object} A Ghostyle.
 */
export function patternGhostyle({ id, states, lattice, uv, colours, method, created = null }) {
   const { columns, index } = lattice;
   const shapes = [];
   for (const [state, fill] of [[DARK, colours.dark], [LIGHT, colours.light]]) {
      const paths = [];
      for (let row = 0; row < columns; row += 1) {
         let start = null;
         for (let column = 0; column <= columns; column += 1) {
            const i = column < columns ? index.get(row * columns + column) : undefined;
            const on = i !== undefined && states[i] === state;
            if (on && start === null) start = column;
            if (!on && start !== null) {
               const [u0, u1, v0, v1] = [start / columns, column / columns, row / columns, (row + 1) / columns];
               paths.push([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => nearestPoint(u, v, uv)));
               start = null;
            }
         }
      }
      if (paths.length) shapes.push({ paths, fill, closePath: true });
   }
   if (!shapes.length) throw new Error(`the pattern ${id} has no paint`);
   return { format: GHOSTYLE_FORMAT, id, mesh: GHOSTYLE_MESH, ...(created && { created }), generator: { tool: 'research-transfer', method }, shapes };
}

// ---------------------------------------------------------------------------
// Guided search
// ---------------------------------------------------------------------------

/**
 * The map of the guided search: for each cell and each colour, how much the
 * score of the measured patterns with this colour on this cell is above the
 * score of the patterns with no paint on this cell. A cell with few patterns
 * counts less (`shrink`), and each value is the mean of the cell and of the
 * cells beside it, because few patterns give a rough estimate.
 *
 * @param {{states: Uint8Array, score: number}[]} measured
 * @param {object} lattice
 * @param {{shrink?: number}} [options]
 * @returns {{dark: Float64Array, light: Float64Array, spread: number}} `spread`: the standard deviation of the scores.
 */
export function gainMap(measured, lattice, { shrink = 2 } = {}) {
   const cells = lattice.cells.length;
   const mean = measured.reduce((sum, item) => sum + item.score, 0) / measured.length;
   const spread = Math.sqrt(measured.reduce((sum, item) => sum + (item.score - mean) ** 2, 0) / measured.length);
   const sums = [new Float64Array(cells), new Float64Array(cells), new Float64Array(cells)];
   const counts = [new Float64Array(cells), new Float64Array(cells), new Float64Array(cells)];
   for (const { states, score } of measured) {
      for (let i = 0; i < cells; i += 1) {
         sums[states[i]][i] += score - mean;
         counts[states[i]][i] += 1;
      }
   }
   const value = (state, i) => sums[state][i] / (counts[state][i] + shrink);
   const raw = [DARK, LIGHT].map((state) => Float64Array.from({ length: cells }, (_, i) => value(state, i) - value(SKIN, i)));
   const smooth = (list) => Float64Array.from(list, (v, i) => {
      const beside = lattice.neighbours[i];
      return beside.length ? (v + beside.reduce((sum, n) => sum + list[n], 0) / beside.length) / 2 : v;
   });
   return { dark: smooth(raw[0]), light: smooth(raw[1]), spread };
}

/** A random number with a normal distribution (Box-Muller). */
function normal(rng) {
   return Math.sqrt(-2 * Math.log(Math.max(rng(), 1e-12))) * Math.cos(2 * Math.PI * rng());
}

/**
 * A pattern from the map: each cell takes its better colour, and the cells
 * with the highest values get the paint, until the area is `areaCm2`. `noise`
 * adds a random part to each value, in units of the spread of the scores,
 * thus two patterns from one map are different.
 */
export function patternFromMap(rng, map, lattice, { areaCm2, noise = 0.25 }) {
   const picks = lattice.cells.map((cell, i) => {
      const dark = map.dark[i] + noise * map.spread * normal(rng);
      const light = map.light[i] + noise * map.spread * normal(rng);
      return { i, state: dark >= light ? DARK : LIGHT, value: Math.max(dark, light) };
   }).sort((a, b) => b.value - a.value || a.i - b.i);
   const states = new Uint8Array(lattice.cells.length);
   let area = 0;
   for (const { i, state } of picks) {
      if (Math.abs(area + lattice.cells[i].cm2 - areaCm2) >= Math.abs(area - areaCm2)) break;
      states[i] = state;
      area += lattice.cells[i].cm2;
   }
   return states;
}

/**
 * The plan of the guided search: an evolution strategy with a map, with the
 * same number of evaluations as the random search.
 *
 * 1. The first generation is `first` random patterns, the same ones that the
 *    random search makes from the same seeds.
 * 2. Each next generation makes `children` new patterns from all the
 *    patterns measured until then. Half of them come from the map
 *    (`gainMap`, `patternFromMap`): they paint the cells where paint was in
 *    the patterns with a high score. The other half are changed copies of
 *    the `parents` best patterns (`mutatePattern`, and `crossPatterns` for
 *    one copy in four). The changes and the noise become smaller in each
 *    generation.
 *
 * The search knows only the score of each pattern. It does not read the
 * model, thus it works with each model, and with a detector that finds no
 * face.
 *
 * The search is a generator. It gives one pattern at a time and takes its
 * score, thus a program can save each measurement and start again: with the
 * same seed and the same scores, the search gives the same patterns.
 *
 * @param {object} options
 * @param {number} options.seed
 * @param {object} options.lattice
 * @param {number} options.areaCm2
 * @param {number} options.evaluations The total number of patterns.
 * @param {number} [options.first] Patterns of the first generation.
 * @param {number} [options.children] Patterns of each next generation.
 * @param {number} [options.parents]
 * @param {function(number): number} options.randomSeed The seed of the random pattern `n`.
 * @yields {{n: number, generation: number, states: Uint8Array, from: (number|string)[]}} `from`: the numbers of the parents, or `map`.
 */
export function* guidedSearch({ seed, lattice, areaCm2, evaluations, first = 20, children = 10, parents = 4, mapShare = 0.5, noise: [noiseFirst, noiseLast] = [0.15, 0.05], randomSeed }) {
   const rng = mulberry32(seed);
   const measured = [];
   const known = new Set();
   const offer = function* (states, generation, from) {
      const n = measured.length;
      known.add(patternText(states));
      const score = yield { n, generation, states, from };
      if (!Number.isFinite(score)) throw new Error(`the pattern ${n} has no score`);
      measured.push({ n, states, score });
   };
   for (let n = 0; n < Math.min(first, evaluations); n += 1) yield* offer(randomPattern(randomSeed(n), lattice, { areaCm2 }), 0, []);
   const generations = Math.max(1, Math.ceil((evaluations - first) / children));
   for (let generation = 1; measured.length < evaluations; generation += 1) {
      const best = [...measured].sort((a, b) => b.score - a.score || a.n - b.n).slice(0, parents);
      const cooling = generations > 1 ? (generation - 1) / (generations - 1) : 1;
      const strength = 0.3 - 0.2 * cooling;
      const noise = noiseFirst + (noiseLast - noiseFirst) * cooling;
      const map = gainMap(measured, lattice);
      for (let child = 0; child < children && measured.length < evaluations; child += 1) {
         let states;
         let from;
         for (let attempt = 0; attempt < 50; attempt += 1) {
            if (child < Math.round(children * mapShare)) {
               from = ['map'];
               states = repairArea(rng, patternFromMap(rng, map, lattice, { areaCm2, noise: noise * (1 + attempt / 10) }), lattice, areaCm2);
            } else {
               const a = best[pick(rng, best.length)];
               from = [a.n];
               states = a.states;
               if (best.length > 1 && rng() < 0.25) {
                  const others = best.filter((item) => item !== a);
                  const b = others[pick(rng, others.length)];
                  from.push(b.n);
                  states = crossPatterns(rng, a.states, b.states, lattice, { areaCm2 });
               }
               states = mutatePattern(rng, states, lattice, { areaCm2, strength });
            }
            if (!known.has(patternText(states))) break;
         }
         yield* offer(states, generation, from);
      }
   }
}

// ---------------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------------

/** The highest value of one image in the score of the search. An image with no face has it. */
export const SCORE_CAP = 1.25;

/**
 * The score of the search for one pattern and one model. For each image it is
 * the distance divided by the match threshold, and not more than `SCORE_CAP`.
 * An image with no face counts as `SCORE_CAP`. The score is the mean. A larger
 * score is a stronger pattern. Do not compare the scores of two models.
 *
 * @param {Array<[string, ?number]>} rows For each image: the detection and the distance.
 * @param {number} threshold The match threshold of the model.
 */
export function searchScore(rows, threshold) {
   if (!rows.length) return NaN;
   let sum = 0;
   for (const [detection, distance] of rows) sum += FOUND.includes(detection) && distance !== null ? Math.min(distance / threshold, SCORE_CAP) : SCORE_CAP;
   return sum / rows.length;
}

/** True if the model found a face in the image. */
export const isFound = ([detection, distance]) => FOUND.includes(detection) && distance !== null;

/** True if the model recognised the image: a face, and a distance at or below the threshold. */
export const isRecognised = (row, threshold) => isFound(row) && row[1] <= threshold;

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

/**
 * The share of the true values, with a 95% interval. The interval resamples
 * the identities and not the images: the images of one identity are not
 * independent. It is the percentile interval of `resamples` bootstrap samples.
 *
 * @param {boolean[]} values One value for each image.
 * @param {string[]} groups The identity of each image.
 * @param {{resamples?: number, seed?: number}} [options]
 * @returns {{share: number, low: number, high: number, n: number, groups: number}}
 */
export function shareWithInterval(values, groups, { resamples = 2000, seed = 1 } = {}) {
   if (values.length !== groups.length) throw new Error('each value needs a group');
   const byGroup = new Map();
   values.forEach((value, i) => {
      const entry = byGroup.get(groups[i]) ?? [0, 0];
      entry[0] += value ? 1 : 0;
      entry[1] += 1;
      byGroup.set(groups[i], entry);
   });
   const list = [...byGroup.values()];
   const hits = list.reduce((sum, [h]) => sum + h, 0);
   const rng = mulberry32(seed);
   const shares = [];
   for (let r = 0; r < resamples; r += 1) {
      let h = 0;
      let n = 0;
      for (let i = 0; i < list.length; i += 1) {
         const [gh, gn] = list[pick(rng, list.length)];
         h += gh;
         n += gn;
      }
      shares.push(h / n);
   }
   shares.sort((a, b) => a - b);
   const at = (q) => shares[Math.min(shares.length - 1, Math.max(0, Math.round(q * (shares.length - 1))))];
   return { share: hits / values.length, low: at(0.025), high: at(0.975), n: values.length, groups: list.length };
}

/**
 * The difference between two shares on the same images, `a` minus `b`, with a
 * 95% interval. Each sample takes the same identities for the two lists, thus
 * the interval is the one of a paired comparison.
 *
 * @param {boolean[]} a One value for each image.
 * @param {boolean[]} b The values of the same images, in the same order.
 * @param {string[]} groups The identity of each image.
 * @param {{resamples?: number, seed?: number}} [options]
 * @returns {{difference: number, low: number, high: number, n: number, groups: number}}
 */
export function differenceWithInterval(a, b, groups, { resamples = 2000, seed = 1 } = {}) {
   if (a.length !== b.length || a.length !== groups.length) throw new Error('the two lists need the same images, each with a group');
   const byGroup = new Map();
   groups.forEach((group, i) => {
      const entry = byGroup.get(group) ?? [0, 0];
      entry[0] += (a[i] ? 1 : 0) - (b[i] ? 1 : 0);
      entry[1] += 1;
      byGroup.set(group, entry);
   });
   const list = [...byGroup.values()];
   const rng = mulberry32(seed);
   const differences = [];
   for (let r = 0; r < resamples; r += 1) {
      let d = 0;
      let n = 0;
      for (let i = 0; i < list.length; i += 1) {
         const [gd, gn] = list[pick(rng, list.length)];
         d += gd;
         n += gn;
      }
      differences.push(d / n);
   }
   differences.sort((x, y) => x - y);
   const at = (q) => differences[Math.min(differences.length - 1, Math.max(0, Math.round(q * (differences.length - 1))))];
   return { difference: list.reduce((sum, [d]) => sum + d, 0) / a.length, low: at(0.025), high: at(0.975), n: a.length, groups: list.length };
}

/**
 * The largest threshold that accepts not more than `rate` of the distances
 * between different persons.
 *
 * @param {number[]} distances Distances between images of different persons.
 * @param {number} rate From 0 to 1.
 * @returns {number} The threshold, rounded down to three decimals.
 */
export function thresholdForRate(distances, rate) {
   const sorted = [...distances].sort((a, b) => a - b);
   const accepted = Math.floor(rate * sorted.length);
   if (accepted >= sorted.length) return Infinity;
   // All the distances below the next one are accepted: the threshold is just below it.
   return Math.floor((sorted[accepted] - 1e-9) * 1000) / 1000;
}

/** The share of the distances at or below a threshold. */
export const rateAt = (distances, threshold) => distances.filter((d) => d <= threshold).length / distances.length;

/** The rank of each value, with the mean rank for equal values. */
function ranks(values) {
   const order = values.map((value, i) => [value, i]).sort((a, b) => a[0] - b[0]);
   const out = new Array(values.length);
   for (let i = 0; i < order.length;) {
      let j = i;
      while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j += 1;
      for (let k = i; k <= j; k += 1) out[order[k][1]] = (i + j) / 2 + 1;
      i = j + 1;
   }
   return out;
}

/** The rank correlation of Spearman between two lists. It compares the order, thus two scales are no problem. */
export function spearman(a, b) {
   if (a.length !== b.length || a.length < 3) return NaN;
   const [x, y] = [ranks(a), ranks(b)];
   const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
   const [mx, my] = [mean(x), mean(y)];
   let [sxy, sxx, syy] = [0, 0, 0];
   for (let i = 0; i < x.length; i += 1) {
      sxy += (x[i] - mx) * (y[i] - my);
      sxx += (x[i] - mx) ** 2;
      syy += (y[i] - my) ** 2;
   }
   return sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN;
}

/**
 * The rule of the report: a pattern has an effect on a model if the upper
 * limit of the 95% interval of the images recognised is below `limit`.
 */
export const hasEffect = (interval, limit) => interval.high < limit;
