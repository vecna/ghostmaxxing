/**
 * @module ghostmaxxing/coverage
 * @description
 * How much of the face a Ghostyle paints: the painted area divided by the
 * area of the face oval. The face oval is the convex hull of the MediaPipe
 * face oval points in the current frame, the same hull that the Ghostyle
 * Fuzzer uses for its coverage. The eyes and the mouth are not counted: a
 * Ghostyle never paints them.
 *
 * The share is read from the Ghostyle layer, the canvas that the renderer
 * paints over the camera picture: a sample point counts as painted when the
 * layer is not transparent there. So the share is measured on the face as the
 * camera sees it, and it changes a little when the head turns.
 */
import { faceOpenings } from '../face-paint-mesh.mjs';

/** MediaPipe FaceLandmarker face oval, in order around the face. */
export const FACE_OVAL = Object.freeze([
   10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
   152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
]);
/** Distance between two sample points, in pixels of the layer. */
export const SAMPLE_STEP = 4;
/** Alpha (0 to 255) from which a sample point counts as painted: 10% opacity. */
export const PAINTED_ALPHA = 26;

/**
 * Convex hull of points, counter-clockwise (monotone chain).
 * @param {Array<{x: number, y: number}>} points Points.
 * @returns {Array<{x: number, y: number}>} Hull.
 */
export function convexHull(points) {
   const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
   if (sorted.length < 3) return sorted;
   const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
   const lower = [];
   for (const point of sorted) {
      while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), point) <= 0) lower.pop();
      lower.push(point);
   }
   const upper = [];
   for (const point of sorted.reverse()) {
      while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), point) <= 0) upper.pop();
      upper.push(point);
   }
   return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/**
 * Whether a point is inside a polygon (even-odd rule).
 * @param {number} x Horizontal position.
 * @param {number} y Vertical position.
 * @param {Array<{x: number, y: number}>} polygon Polygon.
 * @returns {boolean} Inside.
 */
export function pointInPolygon(x, y, polygon) {
   let inside = false;
   for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
      const a = polygon[i];
      const b = polygon[j];
      if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
   }
   return inside;
}

/**
 * Share of the face oval that the layer paints.
 * @param {{data: Uint8ClampedArray, width: number, height: number}} layer Pixels of the Ghostyle layer.
 * @param {Array<{x: number, y: number}>} mesh Normalised mesh landmarks of the same frame.
 * @param {object} [options] Sampling.
 * @param {number} [options.step] Distance between sample points, in pixels.
 * @param {number} [options.alpha] Alpha from which a point counts as painted.
 * @returns {?number} Share from 0 to 1, or null without a face.
 */
export function paintShare(layer, mesh, { step = SAMPLE_STEP, alpha = PAINTED_ALPHA } = {}) {
   if (!layer?.width || !layer?.height || !mesh) return null;
   const { data, width, height } = layer;
   const toPixels = point => ({ x: point.x * width, y: point.y * height });
   if (!FACE_OVAL.every(index => Number.isFinite(mesh[index]?.x) && Number.isFinite(mesh[index]?.y))) return null;
   const oval = convexHull(FACE_OVAL.map(index => toPixels(mesh[index])));
   const openings = (faceOpenings(mesh) ?? []).map(loop => loop.map(toPixels));
   const xs = oval.map(point => point.x);
   const ys = oval.map(point => point.y);
   const left = Math.max(0, Math.floor(Math.min(...xs)));
   const right = Math.min(width - 1, Math.ceil(Math.max(...xs)));
   const top = Math.max(0, Math.floor(Math.min(...ys)));
   const bottom = Math.min(height - 1, Math.ceil(Math.max(...ys)));
   let face = 0;
   let painted = 0;
   for (let y = top + step / 2; y <= bottom; y += step) {
      for (let x = left + step / 2; x <= right; x += step) {
         if (!pointInPolygon(x, y, oval) || openings.some(loop => pointInPolygon(x, y, loop))) continue;
         face += 1;
         if (data[(Math.floor(y) * width + Math.floor(x)) * 4 + 3] >= alpha) painted += 1;
      }
   }
   return face ? painted / face : null;
}

/** Width of the reduced Ghostyle layer that the paint share is read from. */
const LAYER_WIDTH = 160;

/**
 * Creates a function that reads the paint share of a live Ghostyle layer. It
 * reads a reduced copy of the layer.
 * @param {HTMLCanvasElement} layer Ghostyle layer, with the camera dimensions.
 * @returns {function(?Array<{x: number, y: number}>): ?number} Takes the mesh of the frame.
 *   Returns the share from 0 to 1, or null without a face.
 */
export function createPaintMeter(layer) {
   const canvas = document.createElement('canvas');
   const context = canvas.getContext('2d', { willReadFrequently: true });
   return mesh => {
      if (!mesh || !layer.width) return null;
      const width = LAYER_WIDTH;
      const height = Math.max(1, Math.round(width * layer.height / layer.width));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.drawImage(layer, 0, 0, width, height);
      return paintShare(context.getImageData(0, 0, width, height), mesh, { step: 2 });
   };
}
