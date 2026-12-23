import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '../../lab-js/version.mjs';
import { ERASE, resolvePoint, validateGhostyle } from '../../lab-js/ghostyle-format.mjs';
import {
   colourVariant, createRng, deriveGhostyle, estimateMs, isBetter, keepsEffect, lessPaintVariant,
   randomColour, runSearch, scoreResults, statusOf,
} from '../../lab-js/ghostmaxxing/search.js';
import { createResults } from '../../lab-js/ghostmaxxing/results.js';

const UV = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../data/face_canonical_uv.json'), 'utf8')).uv;
const GHOSTYLE = {
   format: 'ghostyle/1',
   id: 'fuzz-test-1',
   mesh: 'mediapipe-face-468',
   generator: { tool: 'ghostyle-fuzz' },
   shapes: [
      { points: [123, 101, 206, 187], fill: '#000001' },
      { points: [330, 352, 411, 426], fill: { createLinearGradient: [330, 352], addColorStop: [[0, '#ff0000'], [1, 'transparent']] } },
      { points: [228, 230, 121], stroke: '#111111', lineWidth: 6 },
   ],
};
/** A generator that returns the given numbers, then 0. */
const sequence = (...values) => () => values.shift() ?? 0;
/** Area of the box around the outlines of a shape, in UV. */
function boxArea(shape) {
   const points = (shape.paths ?? [shape.points]).flat().map(point => resolvePoint(point, UV));
   const us = points.map(([u]) => u);
   const vs = points.map(([, v]) => v);
   return (Math.max(...us) - Math.min(...us)) * (Math.max(...vs) - Math.min(...vs));
}

describe('results on the start images', () => {
   it('gives each distance the status and colour of the reading', () => {
      expect([0.6, 0.61, 0.65, 0.66, null].map(statusOf)).toEqual(['matched', 'near', 'near', 'far', 'absent']);
      expect(scoreResults([0.5, null, 0.7, 0.62])).toEqual({
         statuses: ['matched', 'absent', 'far', 'near'],
         ranks: [0, 2, 2, 1],
         worst: 'matched',
         escaped: 0.75,
         median: expect.closeTo(0.66, 6),
         total: 5,
      });
      expect(scoreResults([null, null]).median).toBeNull();
   });

   it('compares two results, and checks that no image is worse than with the original', () => {
      expect(isBetter(scoreResults([0.7, 0.7]), scoreResults([0.7, 0.5]))).toBe(true);
      expect(isBetter(scoreResults([0.8]), scoreResults([0.7]))).toBe(true);
      expect(isBetter(scoreResults([0.7]), scoreResults([null]))).toBe(false);
      expect(keepsEffect(scoreResults([0.7, null]), scoreResults([0.66, 0.5]))).toBe(true);
      expect(keepsEffect(scoreResults([0.62, null]), scoreResults([0.66, 0.5]))).toBe(false);
   });
});

describe('changes of a Ghostyle', () => {
   it('removes a shape, makes a filled shape smaller, or makes a line thinner', () => {
      const removed = lessPaintVariant(GHOSTYLE, UV, sequence(0.1, 0.2));
      expect(removed.change).toBe('remove 0');
      expect(removed.shapes).toHaveLength(2);
      const shrunk = lessPaintVariant(GHOSTYLE, UV, sequence(0.1, 0.9));
      expect(shrunk.change).toBe('shrink 0');
      expect(boxArea(shrunk.shapes[0])).toBeLessThan(boxArea(GHOSTYLE.shapes[0]) * 0.8);
      const thin = lessPaintVariant(GHOSTYLE, UV, sequence(0.9, 0.9));
      expect(thin.change).toBe('thin 2');
      expect(thin.shapes[2].lineWidth).toBe(4.5);
      for (const variant of [removed, shrunk, thin]) {
         expect(validateGhostyle({ ...GHOSTYLE, shapes: variant.shapes }).ok).toBe(true);
      }
      expect(GHOSTYLE.shapes).toHaveLength(3);
   });

   it('changes one colour of a shape, a line or a gradient stop', () => {
      const fill = colourVariant(GHOSTYLE, sequence(0.1, 0, 0.5, 0.5, 0.5));
      expect(fill.change).toMatch(/^fill 0 #[0-9a-f]{6}$/);
      expect(fill.shapes[0].fill).not.toBe('#000001');
      expect(fill.shapes.slice(1)).toEqual(GHOSTYLE.shapes.slice(1));
      const stop = colourVariant(GHOSTYLE, sequence(0.5, 0, 0.5, 0.5, 0.5, 0.9));
      expect(stop.change).toMatch(/^fill 1 stop 1 #[0-9a-f]{6}$/);
      expect(stop.shapes[1].fill.addColorStop[1][0]).toBe(1);
      expect(randomColour(createRng(3))).toMatch(/^#[0-9a-f]{6}$/);
      expect(createRng(7)()).toBe(createRng(7)());
   });

   it('does not change an eraser: that gives more paint, or no other colour', () => {
      const eraser = { points: [101, 187], stroke: '#000000', lineWidth: 4, globalCompositeOperation: ERASE };
      const erased = { ...GHOSTYLE, shapes: [GHOSTYLE.shapes[0], eraser] };
      const rng = createRng(1);
      for (let attempt = 0; attempt < 20; attempt += 1) {
         // The one shape with paint can become smaller, but it stays.
         expect(lessPaintVariant(erased, UV, rng).change).toBe('shrink 0');
         expect(colourVariant(erased, rng).change).toMatch(/^fill 0 /);
      }
      expect(lessPaintVariant({ shapes: [eraser] }, UV, rng).change).toBe('none');
      expect(colourVariant({ shapes: [eraser] }, rng).change).toBe('none');
   });
});

describe('search', () => {
   /** The first shape hides the face; each shape paints 10% of it, a smaller shape less. */
   const lessPaintBench = vi.fn(async ghostyle => {
      const hides = ghostyle.shapes.some(shape => shape.fill === '#000001');
      return {
         distances: hides ? [0.7, null] : [0.4, 0.45],
         coverage: ghostyle.shapes.reduce((sum, shape) => sum + 0.1 * Math.min(1, boxArea(shape) / 0.01), 0),
      };
   });

   it('less paint keeps the shape that hides the face and removes paint', async () => {
      lessPaintBench.mockClear();
      const progress = vi.fn();
      const search = await runSearch({ ghostyle: GHOSTYLE, method: 'less-paint', tests: 20, seed: 1, uv: UV, evaluate: lessPaintBench, onProgress: progress });
      expect(search.reason).toBe('improved');
      expect(search.best.shapes.some(shape => shape.fill === '#000001')).toBe(true);
      expect(search.best.coverage).toBeLessThan(search.original.coverage);
      expect(keepsEffect(search.best.score, search.original.score)).toBe(true);
      expect(lessPaintBench).toHaveBeenCalledTimes(search.tested + 1);
      expect(progress).toHaveBeenCalledTimes(search.tested);
      expect(progress.mock.lastCall[0]).toMatchObject({ tested: search.tested, tests: 20, accepted: search.accepted });
   });

   it('less paint stops when the Ghostyle does not hide the face on any image', async () => {
      const evaluate = vi.fn(async () => ({ distances: [0.3, 0.4], coverage: 0.3 }));
      const search = await runSearch({ ghostyle: GHOSTYLE, method: 'less-paint', tests: 10, seed: 1, uv: UV, evaluate });
      expect(search).toMatchObject({ reason: 'no-effect', tested: 0, accepted: 0 });
      expect(evaluate).toHaveBeenCalledOnce();
   });

   it('colours keeps a colour when the result is better, and stops when asked', async () => {
      // A darker first shape gives a larger distance.
      const evaluate = async ghostyle => {
         const fill = typeof ghostyle.shapes[0].fill === 'string' ? ghostyle.shapes[0].fill : '#ffffff';
         const light = parseInt(fill.slice(1, 3), 16) / 255;
         return { distances: [0.75 - light * 0.3], coverage: 0.3 };
      };
      const start = { ...GHOSTYLE, shapes: [{ ...GHOSTYLE.shapes[0], fill: '#f0f0f0' }, GHOSTYLE.shapes[2]] };
      const search = await runSearch({ ghostyle: start, method: 'colours', tests: 30, seed: 4, uv: UV, evaluate });
      expect(search.reason).toBe('improved');
      expect(isBetter(search.best.score, search.original.score)).toBe(true);
      let tests = 0;
      const stopped = await runSearch({ ghostyle: start, method: 'colours', tests: 30, seed: 4, uv: UV, evaluate, onProgress: () => { tests += 1; }, stopped: () => tests >= 3 });
      expect(stopped.tested).toBe(3);
      await expect(runSearch({ ghostyle: start, method: 'shapes', tests: 1, seed: 1, uv: UV, evaluate })).rejects.toThrow('Unknown search');
   });

   it('writes the result as a new Ghostyle that names its parent and its measurement', async () => {
      const search = await runSearch({ ghostyle: GHOSTYLE, method: 'less-paint', tests: 10, seed: 2, uv: UV, evaluate: lessPaintBench });
      const made = deriveGhostyle(GHOSTYLE, search, { seed: 2, images: 2, id: 'showroom-quiet-falcon-42', created: '2026-12-21' });
      expect(validateGhostyle(made)).toEqual({ ok: true, errors: [] });
      expect(made.generator).toEqual({
         tool: 'ghostyle-showroom', version: APP_VERSION, parent: 'fuzz-test-1', method: 'less-paint',
         tests: search.tested, kept: search.accepted, images: 2, seed: 2,
      });
      expect(made.measured).toMatchObject({ tool: 'ghostyle-showroom', escape_rate: 1, threshold: 0.6, images: 2 });
      expect(made.measured.paint_share).toBeLessThan(search.original.coverage);
      expect(deriveGhostyle(GHOSTYLE, search, { seed: 2, images: 2 }).id).toMatch(/^showroom-[a-z]{3,8}-[a-z]{3,8}-\d{2}$/);
   });

   it('estimates the time from the number of tests and images', () => {
      expect(estimateMs({ tests: 39, images: 5, msPerImage: 200 })).toBe(40000);
   });
});

describe('ranking of the session', () => {
   it('keeps the worst reading of each direction and ranks the start images first', () => {
      const results = createResults();
      results.addLive('live-only', 'centre', 0.7, 0.3);
      results.addLive('live-only', 'centre', 0.55);
      results.addLive('live-only', 'left', null);
      results.addLive('live-only', null, 0.1);
      expect(results.get('live-only')).toMatchObject({
         directions: ['centre', 'left'],
         live: { centre: { distance: 0.55, status: 'matched' }, left: { distance: null, status: 'absent' } },
         worst: 'matched',
         coverage: 0.3,
         measuredOnImages: 0,
      });
      results.setImages('wide', [0.7, null], 0.4);
      results.setImages('small', [0.7, 0.68], 0.2);
      results.setImages('near', [0.62, 0.7], 0.1);
      results.setImages('seen', [0.3, 0.4], 0.05);
      results.addLive('seen', 'up', 0.8);
      expect(results.ranking().map(row => row.id)).toEqual(['small', 'wide', 'near', 'seen', 'live-only']);
      expect(results.get('seen').worst).toBe('matched');
      expect(results.hasImages('seen')).toBe(true);
      expect(results.hasImages('live-only')).toBe(false);
      results.clear();
      expect(results.ranking()).toEqual([]);
   });

   it('keeps the results of a Ghostyle when its id changes', () => {
      const results = createResults();
      results.setImages('old', [0.7, 0.68], 0.2);
      results.rename('old', 'new');
      results.rename('missing', 'other');
      expect(results.has('old')).toBe(false);
      expect(results.has('other')).toBe(false);
      expect(results.get('new')).toMatchObject({ id: 'new', coverage: 0.2 });
      expect(results.ranking().map(row => row.id)).toEqual(['new']);
   });
});
