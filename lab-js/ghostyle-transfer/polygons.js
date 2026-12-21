/** @module ghostyle-transfer/polygons */
import { GHOSTYLE_FORMAT, GHOSTYLE_MESH, nearestPoint, randomGhostyleId } from '../ghostyle-format.mjs';
import { medianBin } from './uv-diff.js';

const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

/**
 * A colored region in canonical UV coordinates.
 * @typedef {object} TransferPolygon
 * @property {string} color Representative color as CSS hex.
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
 * Turns connected changed UV samples into editable polygons. Four-way
 * connectivity keeps strokes that touch only at a corner separate. Tiny
 * components are filtered before tracing to suppress scattered photo noise.
 * @param {object} diff Cached output of compareFaces.
 * @param {number} sensitivity Slider value from 0 to 100.
 * @param {object} [options] Contour settings for tests or alternate grids.
 * @param {number} [options.minArea] Minimum area in UV samples.
 * @param {number} [options.tolerance=0.6] Contour simplification in UV samples.
 * @returns {TransferPolygon[]} Flat colors and normalized UV rings.
 */
export function extractPolygons({ size, scores, rgb }, sensitivity, {
   minArea = Math.max(4, Math.ceil(size * size * 0.0004)),
   tolerance = 0.6,
} = {}) {
   const threshold = 90 - 0.82 * sensitivity;
   const mask = Uint8Array.from(scores, score => Number(score > threshold));
   const queue = new Uint32Array(mask.length);
   const stride = size + 1;
   const polygons = [];

   for (let seed = 0; seed < mask.length; seed += 1) {
      if (mask[seed] !== 1) continue;
      queue[0] = seed;
      mask[seed] = 2;
      let end = 1;
      for (let i = 0; i < end; i += 1) {
         const pixel = queue[i];
         const x = pixel % size;
         const y = Math.floor(pixel / size);
         for (let d = 0; d < 4; d += 1) {
            const nx = x + DX[d];
            const ny = y + DY[d];
            const neighbor = ny * size + nx;
            if (nx < 0 || nx >= size || ny < 0 || ny >= size || mask[neighbor] !== 1) continue;
            mask[neighbor] = 2;
            queue[end++] = neighbor;
         }
      }
      if (end < minArea) continue;

      const edges = new Set();
      const colors = Array.from({ length: 3 }, () => new Uint32Array(256));
      for (let i = 0; i < end; i += 1) {
         const pixel = queue[i];
         const x = pixel % size;
         const y = Math.floor(pixel / size);
         const topLeft = y * stride + x;
         if (y === 0 || !mask[pixel - size]) edges.add(topLeft * 4);
         if (x === size - 1 || !mask[pixel + 1]) edges.add((topLeft + 1) * 4 + 1);
         if (y === size - 1 || !mask[pixel + size]) edges.add((topLeft + stride + 1) * 4 + 2);
         if (x === 0 || !mask[pixel - 1]) edges.add((topLeft + stride) * 4 + 3);
         for (let channel = 0; channel < 3; channel += 1) {
            colors[channel][rgb[pixel * 3 + channel]] += 1;
         }
      }
      const rings = traceRings(edges, stride).map(ring => {
         const simplified = simplify([...ring, ring[0]], tolerance);
         return (simplified.length >= 3 ? simplified : ring)
            .map(point => point.map(value => Number((value / size).toFixed(5))));
      });
      if (!rings.length) continue;
      const color = '#' + colors.map(histogram => medianBin(histogram, end).toString(16).padStart(2, '0')).join('');
      polygons.push({ color, rings });
   }
   return polygons;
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
   id = randomGhostyleId('transfer'),
   created = new Date().toISOString().slice(0, 10),
} = {}) {
   return {
      format: GHOSTYLE_FORMAT,
      id,
      mesh: GHOSTYLE_MESH,
      description: 'Flat colour polygons extracted from two photos by Ghostyle Transfer.',
      created,
      generator: { tool: 'ghostyle-transfer' },
      shapes: polygons.map(({ color, rings }) => ({
         paths: rings.map(ring => ring.map(([u, v]) => nearestPoint(u, v, uv))),
         fill: color,
         fillRule: 'evenodd',
      })),
   };
}
