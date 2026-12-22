/**
 * @module ghostyle-transfer/polygons
 * @description Traces the paint areas of the UV map as polygons and writes
 * them as a Ghostyle. The module has no side effects at load and runs in
 * Node for the unit tests.
 */
import {
   GHOSTYLE_FORMAT, GHOSTYLE_MESH, LIMITS, nearestPoint, stringifyGhostyle,
} from '../ghostyle-format.mjs';
import { readableGhostyleId } from '../ghostyle-id.mjs';
import { PALETTE } from './palette.js';
import { NO_PAINT } from './regions.js';

const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

/**
 * A colored region in canonical UV coordinates.
 * @typedef {object} TransferPolygon
 * @property {string} color Color of the list, as CSS hex.
 * @property {number} index Index of the color in the list.
 * @property {number[][][]} rings Perimeter and any inner boundaries.
 */

/**
 * Walks the directed perimeter of one connected component. The rightmost
 * available turn keeps the filled area on the same side of the contour, even
 * at a corner shared by two edges. Inner loops become holes when filled.
 * @param {Set<number>} edges Corner IDs multiplied by four plus direction.
 * @param {number} stride Number of corners in a grid row.
 * @returns {number[][][]} Closed rings, each without a repeated first vertex.
 */
function traceRings(edges, stride) {
   const rings = [];
   while (edges.size) {
      const start = edges.values().next().value;
      const ring = [];
      let edge = start;
      do {
         edges.delete(edge);
         const corner = Math.floor(edge / 4);
         const direction = edge % 4;
         ring.push([corner % stride, Math.floor(corner / stride)]);
         const next = (corner + DX[direction] + DY[direction] * stride) * 4;
         edge = [1, 0, 3].map(turn => next + (direction + turn) % 4)
            .find(candidate => candidate === start || edges.has(candidate));
      } while (edge !== start && edge !== undefined);
      if (edge === start && ring.length >= 3) rings.push(ring);
   }
   return rings;
}

/**
 * Keeps vertices farther than a fraction of a texel from a replacement
 * segment. Using an explicit stack also handles long, jagged boundaries.
 * @param {number[][]} points Closed boundary with its first vertex repeated.
 * @param {number} tolerance Maximum replacement error in grid pixels.
 * @returns {number[][]} Simplified vertices in original order.
 */
function simplify(points, tolerance) {
   const last = points.length - 1;
   const keep = new Uint8Array(points.length);
   keep[0] = keep[last] = 1;
   const pending = [[0, last]];
   while (pending.length) {
      const [start, end] = pending.pop();
      const [ax, ay] = points[start];
      const [bx, by] = points[end];
      const dx = bx - ax;
      const dy = by - ay;
      const length = dx * dx + dy * dy;
      let farthest = -1;
      let maxDistance = tolerance * tolerance;
      for (let i = start + 1; i < end; i += 1) {
         const [x, y] = points[i];
         const along = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length)) : 0;
         const distance = (x - ax - along * dx) ** 2 + (y - ay - along * dy) ** 2;
         if (distance > maxDistance) {
            maxDistance = distance;
            farthest = i;
         }
      }
      if (farthest !== -1) {
         keep[farthest] = 1;
         pending.push([start, farthest], [farthest, end]);
      }
   }
   return points.filter((_, i) => i < last && keep[i]);
}

/**
 * Turns each connected area of one colour into a polygon. Four-way
 * connectivity keeps areas that touch only at a corner separate.
 * @param {object} paint Output of `findPaint`.
 * @param {object} [options] Selection and contour settings.
 * @param {Iterable<number>} [options.removed] Colour indices that the person removed. Their areas are not traced.
 * @param {number} [options.tolerance=0.6] Contour simplification in UV samples.
 * @returns {TransferPolygon[]} Polygons with normalized UV rings, from the largest colour to the smallest.
 */
export function extractPolygons({ size, labels, colours }, { removed = [], tolerance = 0.6 } = {}) {
   const skip = new Set(removed);
   const rank = new Map(colours.map(({ index }, position) => [index, position]));
   const seen = new Uint8Array(labels.length);
   const queue = new Uint32Array(labels.length);
   const stride = size + 1;
   const polygons = [];

   for (let seed = 0; seed < labels.length; seed += 1) {
      const label = labels[seed];
      if (seen[seed] || label === NO_PAINT || skip.has(label)) continue;
      queue[0] = seed;
      seen[seed] = 1;
      let end = 1;
      for (let i = 0; i < end; i += 1) {
         const pixel = queue[i];
         const x = pixel % size;
         const y = Math.floor(pixel / size);
         for (let d = 0; d < 4; d += 1) {
            const nx = x + DX[d];
            const ny = y + DY[d];
            const neighbor = ny * size + nx;
            if (nx < 0 || nx >= size || ny < 0 || ny >= size || seen[neighbor] || labels[neighbor] !== label) continue;
            seen[neighbor] = 1;
            queue[end++] = neighbor;
         }
      }

      const edges = new Set();
      for (let i = 0; i < end; i += 1) {
         const pixel = queue[i];
         const x = pixel % size;
         const y = Math.floor(pixel / size);
         const topLeft = y * stride + x;
         if (y === 0 || labels[pixel - size] !== label) edges.add(topLeft * 4);
         if (x === size - 1 || labels[pixel + 1] !== label) edges.add((topLeft + 1) * 4 + 1);
         if (y === size - 1 || labels[pixel + size] !== label) edges.add((topLeft + stride + 1) * 4 + 2);
         if (x === 0 || labels[pixel - 1] !== label) edges.add((topLeft + stride) * 4 + 3);
      }
      const rings = traceRings(edges, stride).map(ring => {
         const simplified = simplify([...ring, ring[0]], tolerance);
         return (simplified.length >= 3 ? simplified : ring)
            .map(point => point.map(value => Number((value / size).toFixed(5))));
      });
      if (rings.length) polygons.push({ color: PALETTE[label], index: label, rings, area: end });
   }
   return polygons
      .sort((a, b) => rank.get(a.index) - rank.get(b.index) || b.area - a.area)
      .map(({ color, index, rings }) => ({ color, index, rings }));
}

/**
 * Writes a Ghostyle from the extracted polygons. Each polygon becomes one
 * shape with the even-odd fill rule, so the holes of a region stay clear.
 * Each corner becomes the nearest mesh vertex and an offset.
 * @param {TransferPolygon[]} polygons Extracted shapes.
 * @param {number[][]} uv UV coordinates of the mesh vertices.
 * @param {object} [options] Values for tests.
 * @param {string} [options.id] Ghostyle id. The default is a new random id.
 * @param {string} [options.created] Date as YYYY-MM-DD. The default is today.
 * @returns {object} A Ghostyle. Check it with `validateGhostyle` before use.
 */
export function buildTransferGhostyle(polygons, uv, {
   id = readableGhostyleId('transfer'),
   created = new Date().toISOString().slice(0, 10),
} = {}) {
   return {
      format: GHOSTYLE_FORMAT,
      id,
      mesh: GHOSTYLE_MESH,
      created,
      generator: { tool: 'ghostyle-transfer' },
      shapes: polygons.map(({ color, rings }) => ({
         paths: rings.map(ring => ring.map(([u, v]) => nearestPoint(u, v, uv))),
         fill: color,
         fillRule: 'evenodd',
      })),
   };
}

/**
 * Traces the paint and writes a Ghostyle inside the size limits of the
 * format. If the first Ghostyle is too large, the function traces again
 * with simpler contours.
 * @param {object} paint Output of `findPaint`.
 * @param {number[][]} uv UV coordinates of the mesh vertices.
 * @param {object} [options] Selection, and values for tests.
 * @param {Iterable<number>} [options.removed] Colour indices that the person removed.
 * @param {string} [options.id] Ghostyle id.
 * @param {string} [options.created] Date as YYYY-MM-DD.
 * @returns {{ghostyle: object, polygons: TransferPolygon[]}} The Ghostyle and its polygons. The Ghostyle has no shapes if no paint is left.
 */
export function traceGhostyle(paint, uv, { removed = [], ...identity } = {}) {
   let result;
   for (const tolerance of [0.6, 1, 1.6, 2.5, 4]) {
      const polygons = extractPolygons(paint, { removed, tolerance }).slice(0, LIMITS.shapes);
      const ghostyle = buildTransferGhostyle(polygons, uv, identity);
      result = { ghostyle, polygons };
      const points = ghostyle.shapes.reduce((sum, shape) => sum + shape.paths.reduce((n, path) => n + path.length, 0), 0);
      if (points <= LIMITS.points && stringifyGhostyle(ghostyle).length <= LIMITS.bytes) break;
   }
   return result;
}
