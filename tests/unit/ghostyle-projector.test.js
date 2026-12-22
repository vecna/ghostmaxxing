import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { findSpot, gridPoints } from '../../lab-js/ghostyle-projector/calibration.js';
import { CONTOURS, EYE_MASK_SCALE, NO_LIGHT, drawGuide } from '../../lab-js/ghostyle-projector/draw.js';
import { applyHomography, fitHomography, fitRobust } from '../../lab-js/ghostyle-projector/homography.js';
import { LEFT_EYE, RIGHT_EYE } from '../../lab-js/face-paint-mesh.mjs';

const atlas = JSON.parse(readFileSync(resolve(__dirname, '../../data/face_canonical_uv.json'), 'utf8'));
// A webcam image of 640 × 480 that sees a projector image of 1280 × 720 with perspective.
const truth = [2.1, 0.12, -160, -0.08, 2.2, -90, 0.00011, -0.00007, 1];
const cameraPoints = [[120, 90], [520, 80], [540, 400], [100, 380], [320, 240], [250, 150], [400, 330], [180, 300]];
const pairsOf = points => points.map(([x, y]) => ({ from: [x, y], to: applyHomography(truth, x, y) }));

describe('homography between the webcam and the projector', () => {
   it('finds the exact matrix from four points, and from more points', () => {
      for (const count of [4, 8]) {
         const matrix = fitHomography(pairsOf(cameraPoints.slice(0, count)));
         matrix.forEach((value, i) => expect(value).toBeCloseTo(truth[i], 6));
      }
      expect(applyHomography(truth, 0, 0)).toEqual([-160, -90]);
   });

   it('gives no matrix for three points, or for points on one line', () => {
      expect(fitHomography(pairsOf(cameraPoints.slice(0, 3)))).toBeNull();
      expect(fitHomography(pairsOf([[0, 0], [10, 10], [20, 20], [30, 30], [40, 40]]))).toBeNull();
      expect(fitRobust(pairsOf(cameraPoints.slice(0, 3)))).toBeNull();
   });

   it('removes one dot that the webcam found in a wrong place', () => {
      const pairs = pairsOf(cameraPoints);
      pairs[2] = { from: pairs[2].from, to: [pairs[2].to[0] + 140, pairs[2].to[1] - 90] };
      const plain = fitHomography(pairs);
      const robust = fitRobust(pairs);
      const miss = matrix => Math.hypot(...applyHomography(matrix, 320, 240).map((value, i) => value - applyHomography(truth, 320, 240)[i]));
      expect(miss(plain)).toBeGreaterThan(5);
      expect(robust.used).toBe(7);
      expect(robust.error).toBeLessThan(1e-6);
      expect(miss(robust.matrix)).toBeLessThan(1e-6);
   });

   it('reports the mean error of dots with noise', () => {
      let seed = 3;
      const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5;
      const pairs = pairsOf(cameraPoints).map(({ from, to }) => ({ from, to: [to[0] + random() * 2, to[1] + random() * 2] }));
      const { used, error } = fitRobust(pairs);
      expect(used).toBe(8);
      expect(error).toBeGreaterThan(0.01);
      expect(error).toBeLessThan(1);
   });
});

describe('calibration dots', () => {
   it('puts 16 dots on a grid inside the projector image', () => {
      const points = gridPoints(1280, 720);
      expect(points).toHaveLength(16);
      expect(points[0]).toEqual([256, 144]);
      expect(points[3]).toEqual([1024, 144]);
      expect(points[15]).toEqual([1024, 576]);
      expect(gridPoints(100, 100, { columns: 2, rows: 3, margin: 0.1 })).toEqual([[10, 10], [90, 10], [10, 50], [90, 50], [10, 90], [90, 90]]);
   });

   /** Makes two frames of a grey scene. `lights` are `[x, y, radius, rise]` discs in the second frame. */
   function frames(width, height, lights) {
      const off = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < off.length; i += 4) off.set([70 + (i / 4) % 7, 70, 70, 255], i);
      const on = Uint8ClampedArray.from(off);
      for (const [cx, cy, radius, rise] of lights) {
         for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
               if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > radius) continue;
               for (let c = 0; c < 3; c += 1) on[(y * width + x) * 4 + c] += rise;
            }
         }
      }
      return [on, off];
   }

   it('finds the centre of the dot to less than a pixel', () => {
      const [on, off] = frames(160, 120, [[101.5, 40, 4, 120]]);
      const spot = findSpot(on, off, 160, 120);
      expect(spot.x).toBeCloseTo(101.5, 0);
      expect(spot.y).toBeCloseTo(40, 0);
      expect(Math.hypot(spot.x - 101.5, spot.y - 40)).toBeLessThan(0.5);
      expect(spot.strength).toBeCloseTo(120);
   });

   it('finds no dot in the same frame, in a weak light, or in light at two places', () => {
      const [on, off] = frames(160, 120, [[60, 60, 4, 120]]);
      expect(findSpot(off, off, 160, 120)).toBeNull();
      expect(findSpot(...frames(160, 120, [[60, 60, 4, 12]]), 160, 120)).toBeNull();
      expect(findSpot(...frames(160, 120, [[60, 60, 4, 12]]), 160, 120, { minimum: 8 })).not.toBeNull();
      expect(findSpot(...frames(160, 120, [[30, 30, 4, 120], [130, 90, 8, 110]]), 160, 120)).toBeNull();
      // A frame that is darker with the dot has no light to find.
      expect(findSpot(off, on, 160, 120)).toBeNull();
   });
});

describe('picture of the projector', () => {
   const size = 400;
   const light = '#00ff00';
   // The UV map, with the forehead at the top, is a face shape for the test.
   const mesh = atlas.uv.map(([u, v]) => [u * size, (1 - v) * size]);
   const paint = options => {
      const ctx = createCanvas(size, size).getContext('2d');
      drawGuide(ctx, options.mesh === null ? null : mesh, { points: false, contours: false, hold: false, light, ...options });
      return ctx;
   };
   const pixel = (ctx, x, y) => [...ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data];
   const lit = ctx => {
      const { data } = ctx.getImageData(0, 0, size, size);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) count += data[i + 1] > 128 ? 1 : 0;
      return count;
   };
   const centre = indices => indices.reduce((sum, index) => [sum[0] + mesh[index][0] / indices.length, sum[1] + mesh[index][1] / indices.length], [0, 0]);

   it('is black without a face and without a layer', () => {
      expect(NO_LIGHT).toBe('#000000');
      expect(lit(paint({ mesh: null, points: true, contours: true }))).toBe(0);
      expect(lit(paint({}))).toBe(0);
      expect(pixel(paint({}), 200, 200)).toEqual([0, 0, 0, 255]);
   });

   it('shows the mesh points and the contours, and sends no light to the eyes', () => {
      const points = paint({ points: true });
      expect(pixel(points, ...mesh[10])).toEqual([0, 255, 0, 255]);
      expect(pixel(points, ...mesh[152])).toEqual([0, 255, 0, 255]);
      expect(lit(points)).toBeGreaterThan(1500);
      const contours = paint({ contours: true });
      const [ax, ay] = mesh[CONTOURS[0][0]];
      const [bx, by] = mesh[CONTOURS[0][1]];
      expect(pixel(contours, (ax + bx) / 2, (ay + by) / 2)[1]).toBeGreaterThan(128);
      expect(lit(contours)).toBeGreaterThan(500);

      expect(EYE_MASK_SCALE).toBeGreaterThanOrEqual(1.5);
      const all = paint({ points: true, contours: true });
      for (const eye of [LEFT_EYE, RIGHT_EYE]) {
         const [cx, cy] = centre(eye);
         const [ex, ey] = mesh[eye[0]];
         // Black at the centre of the eye, on its corner, and a little outside its corner.
         for (const reach of [0, 1, 1.5]) {
            expect(pixel(all, cx + (ex - cx) * reach, cy + (ey - cy) * reach)).toEqual([0, 0, 0, 255]);
         }
      }
   });

   it('marks a held picture with two bars in the lower left corner', () => {
      const held = paint({ mesh: null, hold: true });
      expect(pixel(held, 13, 380)).toEqual([0, 255, 0, 255]);
      expect(pixel(held, 25, 380)).toEqual([0, 255, 0, 255]);
      expect(pixel(held, 19, 380)).toEqual([0, 0, 0, 255]);
      expect(lit(held)).toBeLessThan(400);
   });
});
