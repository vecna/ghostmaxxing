import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
   EYE_LIMIT, SCORE_THRESHOLDS, atThreshold, centreInside, confusion, eyeError, overlap, quantile, shareByIdentity, twoPasses, wilson,
} from '../../scripts-dev/research/approximate-detection/stats.mjs';

const FOLDER = 'scripts-dev/research/approximate-detection';
const readJson = (name) => JSON.parse(fs.readFileSync(`${FOLDER}/${name}`, 'utf8'));

/** The suppression of face-api: from the highest score, remove each box that overlaps more than 0.4. */
function suppress(cells, threshold) {
   let rest = cells.filter((c) => c.score > threshold).sort((a, b) => b.score - a.score);
   const kept = [];
   while (rest.length) {
      const [top, ...others] = rest;
      kept.push(top);
      rest = others.filter((c) => overlap(c.box, top.box).iou <= 0.4);
   }
   return kept;
}

describe('approximate detection research: boxes', () => {
   it('measures the overlap in three ways', () => {
      const reference = [0, 0, 100, 100];
      expect(overlap(reference, reference)).toEqual({ iou: 1, inside: 1, covers: 1 });
      const eye = overlap([10, 10, 30, 30], reference);
      expect(eye.inside).toBe(1);
      expect(eye.iou).toBeCloseTo(0.09, 6);
      expect(overlap([200, 0, 50, 50], reference)).toEqual({ iou: 0, inside: 0, covers: 0 });
      expect(centreInside([10, 10, 30, 30], reference)).toBe(true);
      expect(centreInside([90, 90, 60, 60], reference)).toBe(false);
   });

   it('gives the eye error without the scale of the image', () => {
      const reference = [[100, 100], [200, 100]];
      expect(eyeError([[100, 100], [200, 100]], reference)).toBe(0);
      expect(eyeError([[110, 100], [200, 125]], reference)).toBeCloseTo(EYE_LIMIT, 6);
      expect(eyeError([[220, 200], [400, 250]], [[200, 200], [400, 200]])).toBeCloseTo(EYE_LIMIT, 6);
   });
});

describe('approximate detection research: score thresholds', () => {
   it('gets each higher threshold from one pass at the lowest threshold', () => {
      let seed = 7;
      const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let trial = 0; trial < 50; trial += 1) {
         const cells = Array.from({ length: 40 }, () => ({ score: random(), box: [random() * 300, random() * 300, 40 + random() * 200, 40 + random() * 200] }));
         const once = suppress(cells, SCORE_THRESHOLDS[0]);
         for (const threshold of SCORE_THRESHOLDS) expect(atThreshold(once, threshold)).toEqual(suppress(cells, threshold));
      }
   });

   it('reads a face as the tools do: standard, approximate, none', () => {
      const faces = [{ score: 0.3 }, { score: 0.08 }];
      expect(twoPasses([{ score: 0.8 }, ...faces], 0.1)).toEqual({ detection: 'standard', face: { score: 0.8 } });
      expect(twoPasses(faces, 0.1)).toEqual({ detection: 'approximate', face: { score: 0.3 } });
      expect(twoPasses(faces, 0.3).detection).toBe('none');
      expect(twoPasses([], 0.05)).toEqual({ detection: 'none', face: null });
   });
});

describe('approximate detection research: shares', () => {
   it('gives an interval also when nothing was found', () => {
      expect(wilson(0, 34)[0]).toBe(0);
      expect(wilson(0, 34)[1]).toBeCloseTo(0.1015, 3);
      expect(wilson(4, 34)[0]).toBeCloseTo(0.0467, 3);
      expect(wilson(0, 0)).toBeNull();
      expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
      expect(quantile([], 0.5)).toBeNull();
   });

   it('draws identities, not images', () => {
      // Two images of one identity always have the same result: the interval must be as large as for 10 identities.
      const rows = Array.from({ length: 10 }, (_, i) => [{ identity: i, yes: i < 5 }, { identity: i, yes: i < 5 }]).flat();
      const { k, n, share, interval } = shareByIdentity(rows, (x) => x.yes);
      expect([k, n, share]).toEqual([10, 20, 0.5]);
      expect(interval[1] - interval[0]).toBeGreaterThan(0.5);
      expect(shareByIdentity(rows, (x) => x.yes)).toEqual(shareByIdentity(rows, (x) => x.yes));
      expect(shareByIdentity(rows, () => false).interval).toEqual(wilson(0, 10));
      expect(shareByIdentity(rows, (x) => x.yes, () => false)).toEqual({ k: 0, n: 0, share: null, interval: null });
   });

   it('counts the two errors of a rule separately', () => {
      expect(confusion([
         { accept: true, onFace: true }, { accept: true, onFace: false }, { accept: false, onFace: true }, { accept: false, onFace: false }, { accept: false, onFace: false },
      ])).toEqual({ accepted: 1, wronglyAccepted: 1, wronglyRejected: 1, rejected: 2 });
   });
});

describe('approximate detection research: files', () => {
   it('names each photo one time, with its source and its SHA-256', () => {
      const { sources, photos } = readJson('photos.json');
      expect(new Set(photos.map((p) => p.sha256)).size).toBe(photos.length);
      for (const photo of photos) {
         expect(sources).toHaveProperty(photo.source);
         expect(photo.sha256).toMatch(/^[0-9a-f]{64}$/);
         expect(['no-face', 'face-like']).toContain(photo.group);
      }
   });

   it('has results that agree with each other and no descriptor', () => {
      const results = readJson('results.json');
      const { paintedImages } = results.sample;
      expect(paintedImages).toBe(results.sample.cleanImages * results.environment.ghostyles.length);
      expect(results.thresholds.map((row) => row.threshold)).toEqual(SCORE_THRESHOLDS);
      results.thresholds.forEach((row, i) => {
         const parts = results.thresholdsByGhostyle.map((g) => g.rows[i]);
         expect(parts.reduce((sum, p) => sum + p.secondTry, 0)).toBe(row.secondTry);
         expect(row.imagesWithFace.n).toBe(paintedImages);
         expect(row.secondTryAccepted - row.acceptedOffFace + row.rejectedOnFace).toBe(row.secondTryOnFace.k);
         if (i) expect(row.secondTry).toBeLessThanOrEqual(results.thresholds[i - 1].secondTry);
      });
      const { standard, approximate, none } = results.control.newPaint;
      expect(standard + approximate + none).toBe(paintedImages);
      expect(JSON.stringify(results)).not.toMatch(/"descriptor":/);
   });
});
