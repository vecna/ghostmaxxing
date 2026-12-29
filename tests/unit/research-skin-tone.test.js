import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseGhostyle, validateGhostyle } from '../../lab-js/ghostyle-format.mjs';
import { ENGINES } from '../../scripts-dev/recognition-models/engines.mjs';
import { differences, flatten, readMeasurements, summary } from '../../scripts-dev/research/skin-tone/analyse.mjs';
import { GHOSTYLES, conditions } from '../../scripts-dev/research/skin-tone/skin-tone.mjs';
import {
   BANDS, DELTAS, LEVELS, bandOf, bandSample, bootstrapMean, colourLightness, evenSample, greyOf, lightnessOf, lightnessStats,
   luminanceOf, paintContrast, pairedDifference, pixelLightness, reasonNotUsed, relightSkin, wilson, withFixedDifference,
} from '../../scripts-dev/research/skin-tone/skin-core.mjs';

const image = (...colours) => Uint8ClampedArray.from(colours.flatMap((c) => [...c, 255]));
const ghostyle = (id) => parseGhostyle(readFileSync(`ghostyles/${id}.json`, 'utf8'));

describe('skin tone research: lightness', () => {
   it('converts L* to luminance and back, and to a grey with the same L*', () => {
      for (const L of [0, 5, 8, 30, 50, 70, 100]) {
         expect(lightnessOf(luminanceOf(L))).toBeCloseTo(L, 6);
         expect(Math.abs(colourLightness(greyOf(L)) - L)).toBeLessThan(0.4);
      }
      expect(greyOf(-20)).toBe('#000000');
      expect(greyOf(120)).toBe('#ffffff');
   });

   it('reads the median of the pixels of the mask only', () => {
      const rgba = image([0, 0, 0], [128, 128, 128], [128, 128, 128], [255, 255, 255]);
      const stats = lightnessStats(rgba, (i) => i === 1 || i === 2);
      expect(stats.pixels).toBe(2);
      expect(stats.L).toBeCloseTo(pixelLightness(128, 128, 128), 6);
      expect(lightnessStats(rgba, () => false).L).toBeNull();
   });

   it('changes the skin and nothing else, and keeps the ratio between a shadow and the skin', () => {
      const rgba = image([200, 150, 120], [100, 75, 60], [10, 200, 30]);
      const from = pixelLightness(200, 150, 120);
      const { rgba: dark, clipped } = relightSkin(rgba, [255, 255, 0], from, 30);
      expect(pixelLightness(dark[0], dark[1], dark[2])).toBeCloseTo(30, 0);
      expect([...dark.slice(8, 12)]).toEqual([10, 200, 30, 255]);
      expect(clipped).toBe(0);
      const ratio = (p) => luminanceOf(pixelLightness(p[4], p[5], p[6])) / luminanceOf(pixelLightness(p[0], p[1], p[2]));
      expect(Math.abs(ratio(dark) - ratio(rgba))).toBeLessThan(0.01);
   });

   it('tells which part of the skin would be above white', () => {
      const rgba = image([250, 240, 230], [90, 70, 60]);
      expect(relightSkin(rgba, [255, 255], 60, 70).clipped).toBe(0.5);
   });
});

describe('skin tone research: Ghostyles', () => {
   it('gives each Ghostyle the same shapes with greys at the fixed difference, at each level', () => {
      for (const id of GHOSTYLES) {
         const original = ghostyle(id);
         for (const level of LEVELS) for (const delta of DELTAS) {
            const { ghostyle: changed, limited } = withFixedDifference(original, level, delta);
            expect(limited).toBe(false);
            expect(validateGhostyle(changed)).toEqual({ ok: true, errors: [] });
            changed.shapes.forEach((shape, i) => {
               const { fill, stroke, ...geometry } = shape;
               const { fill: oldFill, stroke: oldStroke, ...oldGeometry } = original.shapes[i];
               expect(geometry).toEqual(oldGeometry);
               for (const [now, before] of [[fill, oldFill], [stroke, oldStroke]]) {
                  if (!before) continue;
                  const sign = colourLightness(before) < 50 ? -1 : 1;
                  expect(Math.abs(colourLightness(now) - (level + sign * delta))).toBeLessThan(0.5);
               }
            });
         }
      }
   });

   it('tells when a grey cannot have the difference', () => {
      expect(withFixedDifference(ghostyle('panda'), 20, 30).limited).toBe(true);
   });

   it('weights the contrast by the painted pixels', () => {
      const overlay = Uint8ClampedArray.from([255, 255, 255, 255, 0, 0, 0, 255, 9, 9, 9, 0, 9, 9, 9, 0]);
      const result = paintContrast(overlay, 40, 8);
      expect(result.contrast).toBeCloseTo(50, 4);
      expect(result.signed).toBeCloseTo(10, 4);
      expect(result.area).toBe(0.25);
      expect(paintContrast(new Uint8ClampedArray(8), 40, 8).contrast).toBeNull();
   });

   it('measures the clean image one time and each Ghostyle in six ways', () => {
      expect(conditions()).toHaveLength(1 + GHOSTYLES.length * (1 + DELTAS.length));
   });
});

describe('skin tone research: faces', () => {
   const row = (id, L, over = {}) => ({ id, seed: Number(id.slice(1)), images: { front: { pose: {}, age: 40, glasses: 0, hat: 0, skinShare: 0.9, skin: { L }, ...over } } });

   it('has bands without a gap', () => {
      expect([10, 39.99, 40, 49.99, 50, 60, 90].map(bandOf)).toEqual(['below-40', 'below-40', '40-to-50', '40-to-50', '50-to-60', '60-and-more', '60-and-more']);
      BANDS.slice(1).forEach((band, i) => expect(band.from).toBe(BANDS[i].to));
   });

   it('gives the reason why a face is not used', () => {
      expect(reasonNotUsed(row('s1', 50))).toBeNull();
      expect(reasonNotUsed(row('s1', 50, { age: 21 }))).toBe('estimated age');
      expect(reasonNotUsed(row('s1', 50, { glasses: 0.1 }))).toBe('glasses');
      expect(reasonNotUsed(row('s1', 50, { hat: 0.3 }))).toBe('a hat');
      expect(reasonNotUsed(row('s1', 50, { skinShare: 0.5 }))).toBe('covered skin');
      expect(reasonNotUsed(row('s1', 50, { pose: null }))).toBe('no mesh');
      expect(reasonNotUsed(row('s1', 50), { s1: 'a hand near the face' })).toBe('a hand near the face');
   });

   it('takes the darkest and the lightest face, and the first seeds of each band', () => {
      const faces = [55, 42, 70, 35, 61, 58, 44].map((L, i) => row(`s${9 - i}`, L));
      expect(evenSample(faces, 3).map((f) => f.images.front.skin.L)).toEqual([35, 55, 70]);
      expect(evenSample(faces, 20)).toHaveLength(7);
      const bands = bandSample(faces, 1);
      expect(Object.values(bands).map((list) => list.map((f) => f.id))).toEqual([['s6'], ['s3'], ['s4'], ['s5']]);
   });
});

describe('skin tone research: statistics', () => {
   it('has the face as the unit, not the image', () => {
      const rows = (values) => values.map(([face, pose, value]) => ({ face, pose, value }));
      const read = { face: (r) => r.face, pair: (r) => r.pose, value: (r) => r.value };
      const result = pairedDifference(rows([['a', 'l', 1], ['a', 'd', 1], ['b', 'l', 1], ['c', 'l', null]]), rows([['a', 'l', 2], ['a', 'd', 4], ['b', 'l', 1], ['b', 'd', 9], ['c', 'l', 5]]), read);
      expect(result).toMatchObject({ faces: 2, pairs: 3, mean: 1 });
   });

   it('gives the same interval for the same values', () => {
      const values = [0, 0, 1, 1, 1, 0.5];
      expect(bootstrapMean(values)).toEqual(bootstrapMean(values));
      expect(bootstrapMean([1, 1, 1])).toMatchObject({ mean: 1, low: 1, high: 1 });
      expect(bootstrapMean([]).mean).toBeNull();
      expect(wilson(0, 10).high).toBeCloseTo(0.2775, 3);
   });

   it('uses the threshold of each engine, and a lost face is not recognised', () => {
      const engines = Object.fromEntries(Object.keys(ENGINES).map((id) => [id, { found: 'ok', score: 0.9, distance: 1, toOriginal: 1 }]));
      const rows = flatten([{ face: 'a', pose: 'left', level: 30, ghostyle: 'panda', delta: null, contrast: 20, engines }]);
      expect(rows.map((r) => [r.engine, r.recognised])).toEqual([['face-api', 0], ['yunet-sface', 1], ['scrfd-arcface', 1]]);
      const [lost] = flatten([{ face: 'a', pose: 'left', engines: { 'face-api': { found: 'lost', score: 0.05, distance: null, toOriginal: null } } }]);
      expect(lost).toMatchObject({ found: 0, standard: 0, recognised: 0 });
      const [weak] = flatten([{ face: 'a', pose: 'left', engines: { 'face-api': { found: 'weak', score: 0.3, distance: 0.4, toOriginal: 0.4 } } }]);
      expect(weak).toMatchObject({ found: 1, standard: 0, recognised: 1 });
      const [off] = flatten([{ face: 'a', pose: 'left', engines: { 'face-api': { found: 'weak', score: 0.2, overlap: 0.05, distance: 0.4, toOriginal: 0.4 } } }]);
      expect(off).toMatchObject({ found: 0, standard: 0, recognised: 0, offFace: true });
   });

   it('keeps the detection and the distance separate', () => {
      const row = (face, found, distance, recognised, score) => ({ face, pose: 'left', found, standard: found, distance, recognised, score });
      const before = [row('a', 1, 0.4, 1, 0.9), row('b', 1, 0.4, 1, 0.9)];
      const after = [row('a', 1, 0.5, 1, 0.8), row('b', 0, null, 0, null)];
      const result = differences(before, after, (r) => r.pose);
      expect(result.found.mean).toBe(-0.5);
      expect(result.recognised.mean).toBe(-0.5);
      expect(result.distance).toMatchObject({ faces: 1 });
      expect(result.distance.mean).toBeCloseTo(0.1, 6);
      expect(summary(after)).toMatchObject({ images: 2, faces: 2, recognisedWhenFound: { images: 1, share: 1 } });
   });
});

describe('skin tone research: files', () => {
   let folder;
   afterEach(() => { if (folder) rmSync(folder, { recursive: true, force: true }); });

   it('refuses a face list that is not marked as generated', () => {
      folder = mkdtempSync(path.join(os.tmpdir(), 'skin-tone-'));
      const list = path.join(folder, 'faces.json');
      writeFileSync(list, JSON.stringify({ root: folder, faces: [] }));
      const { status, stderr } = spawnSync(process.execPath, ['scripts-dev/research/skin-tone/skin-tone.mjs', 'measure', '--faces', list, '--experiment', 'a', '--work', folder], { encoding: 'utf8' });
      expect(status).toBe(1);
      expect(stderr).toContain('generated faces only');
   });

   it('reads the files of each part, one time each line, and ignores a line that was cut', () => {
      folder = mkdtempSync(path.join(os.tmpdir(), 'skin-tone-'));
      const row = (face, value) => JSON.stringify({ face, pose: 'left', level: 30, ghostyle: null, delta: null, value });
      writeFileSync(path.join(folder, 'a-1of2.ndjson'), `${row('x', 1)}\n${row('y', 2).slice(0, 20)}`);
      writeFileSync(path.join(folder, 'a-2of2.ndjson'), `${row('x', 3)}\n${row('z', 4)}\n`);
      writeFileSync(path.join(folder, 'b-1of1.ndjson'), `${row('w', 5)}\n`);
      expect(readMeasurements(folder, 'a').map((r) => [r.face, r.value])).toEqual([['x', 1], ['z', 4]]);
   });
});
