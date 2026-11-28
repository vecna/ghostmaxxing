import { describe, expect, it } from 'vitest';
import {
   OCCLUSION_FADE_AT, OCCLUSION_RESTORE_AT, OCCLUSION_RESTORE_FRAMES, REFERENCE_SETTLE_MS,
   blendReference, createGuideFade, estimateOcclusion, sampleFace, samplePoints, unstablePoints,
} from '../../lab-js/ghostmaxxing/occlusion.js';

const WIDTH = 40;
const HEIGHT = 40;

/** Builds a frame filled with one colour, with optional recoloured rectangles. */
function frame(base, patches = []) {
   const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
   for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
         const patch = patches.find(item => x >= item.x && x < item.x + item.w && y >= item.y && y < item.y + item.h);
         const [r, g, b] = patch ? patch.rgb : base;
         data.set([r, g, b, 255], (y * WIDTH + x) * 4);
      }
   }
   return { data, width: WIDTH, height: HEIGHT };
}

/** A 10 x 10 grid of mesh points inside the frame. */
const mesh = Array.from({ length: 100 }, (_, index) => ({
   x: (4 + (index % 10) * 3.5) / WIDTH,
   y: (4 + Math.floor(index / 10) * 3.5) / HEIGHT,
}));
const indices = mesh.map((_, index) => index);
const skin = [200, 150, 130];

describe('occlusion sampling', () => {
   it('leaves lips and eyes out and samples every third point', () => {
      const topology = {
         FACE_LANDMARKS_LIPS: [{ start: 0, end: 3 }],
         FACE_LANDMARKS_LEFT_EYE: [{ start: 6, end: 9 }],
         FACE_LANDMARKS_RIGHT_EYE: [{ start: 12, end: 12 }],
      };
      expect([...unstablePoints(topology)].sort((a, b) => a - b)).toEqual([0, 3, 6, 9, 12]);
      expect(samplePoints(unstablePoints(topology), 3, 20)).toEqual([15, 18]);
      expect(samplePoints().length).toBe(156);
      expect(unstablePoints(null).size).toBe(0);
   });

   it('reads brightness and colour and marks points outside the frame', () => {
      const samples = sampleFace(frame(skin), [...mesh, { x: 1.5, y: 0.5 }, { x: 0, y: 0 }], [0, 100, 101, 250]);
      expect(samples[0]).toBeCloseTo(0.299 * 200 + 0.587 * 150 + 0.114 * 130, 3);
      expect(Number.isNaN(samples[3])).toBe(true);
      expect(Number.isNaN(samples[6])).toBe(true);
      expect(Number.isNaN(samples[9])).toBe(true);
   });
});

describe('estimateOcclusion', () => {
   const reference = sampleFace(frame(skin), mesh, indices);

   it('reports nothing covered for an unchanged face', () => {
      expect(estimateOcclusion(reference, sampleFace(frame(skin), mesh, indices))).toEqual({ fraction: 0, compared: 100 });
   });

   it('reports the share of points under a differently coloured object', () => {
      // A dark object over the three left columns of the grid: 30 of 100 points.
      const covered = sampleFace(frame(skin, [{ x: 0, y: 0, w: 13, h: HEIGHT, rgb: [40, 40, 60] }]), mesh, indices);
      const estimate = estimateOcclusion(reference, covered);
      expect(estimate.fraction).toBeCloseTo(0.3, 5);
      expect(estimate.fraction).toBeGreaterThanOrEqual(OCCLUSION_FADE_AT);
   });

   it('does not read an overall change of light as cover', () => {
      const brighter = sampleFace(frame(skin.map(channel => channel + 35)), mesh, indices);
      expect(estimateOcclusion(reference, brighter).fraction).toBe(0);
   });

   it('stays under the fade level for a small covered area', () => {
      const small = sampleFace(frame(skin, [{ x: 0, y: 0, w: 6, h: HEIGHT, rgb: [40, 40, 60] }]), mesh, indices);
      expect(estimateOcclusion(reference, small).fraction).toBeCloseTo(0.1, 5);
   });

   it('misses an object with the colour of the skin under it (documented limit)', () => {
      const sameTone = sampleFace(frame(skin, [{ x: 0, y: 0, w: 13, h: HEIGHT, rgb: [205, 152, 128] }]), mesh, indices);
      expect(estimateOcclusion(reference, sameTone).fraction).toBe(0);
   });

   it('treats a missing mesh as fully covered and a missing reference as clear', () => {
      expect(estimateOcclusion(reference, null).fraction).toBe(1);
      expect(estimateOcclusion(null, reference).fraction).toBe(0);
   });
});

describe('reference and fade', () => {
   it('moves the reference towards the picture with the settle time', () => {
      const start = new Float32Array([0, 0, 0]);
      const target = new Float32Array([100, Number.NaN, 50]);
      const next = blendReference(start, target, REFERENCE_SETTLE_MS);
      expect(next[0]).toBeCloseTo(100 * (1 - Math.exp(-1)), 3);
      expect(next[1]).toBe(0);
      expect(next[2]).toBeCloseTo(50 * (1 - Math.exp(-1)), 3);
      expect([...blendReference(null, start, 100)]).toEqual([0, 0, 0]);
      expect([...blendReference(start, target, 0)].slice(0, 1)).toEqual([0]);
   });

   it('absorbs fresh paint after a few settle times', () => {
      const clean = sampleFace(frame(skin), mesh, indices);
      const painted = sampleFace(frame(skin, [{ x: 0, y: 0, w: 13, h: HEIGHT, rgb: [40, 40, 60] }]), mesh, indices);
      let reference = clean;
      expect(estimateOcclusion(reference, painted).fraction).toBeGreaterThanOrEqual(OCCLUSION_FADE_AT);
      for (let step = 0; step < 30; step += 1) reference = blendReference(reference, painted, REFERENCE_SETTLE_MS / 5);
      expect(estimateOcclusion(reference, painted).fraction).toBe(0);
   });

   it('hides at the fade level and returns after consecutive clear estimates', () => {
      const fade = createGuideFade();
      expect(fade.update(0.05)).toBe(true);
      expect(fade.update(OCCLUSION_FADE_AT)).toBe(false);
      // Between the two levels the guide stays hidden.
      expect(fade.update((OCCLUSION_FADE_AT + OCCLUSION_RESTORE_AT) / 2)).toBe(false);
      for (let frameIndex = 1; frameIndex < OCCLUSION_RESTORE_FRAMES; frameIndex += 1) {
         expect(fade.update(0)).toBe(false);
      }
      expect(fade.update(0)).toBe(true);
      fade.update(0.5);
      fade.update(0);
      fade.update(0.15); // interrupts the clear run
      fade.update(0);
      expect(fade.update(0)).toBe(false);
      fade.reset();
      expect(fade.update(0.1)).toBe(true);
   });
});
