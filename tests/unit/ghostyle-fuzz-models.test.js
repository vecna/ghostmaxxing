import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { recognisedPoses, scoreProfile } from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';
import { ENGINES } from '../../scripts-dev/recognition-models/engines.mjs';
import ghostyleList from '../../scripts-dev/ghostyle-list.cjs';

const row = (detection, dAtlas) => ({ detection, dAtlas });

describe('ghostyle-fuzz: scores with more models', () => {
   it('counts the poses that are still recognised with the threshold of the model', () => {
      const rows = [row('ok', 1), row('ok', 1.2), row('ok', 1.3), row('lost', null)];
      const recognised = (id) => recognisedPoses(scoreProfile(rows, ENGINES[id].matchThreshold));
      expect(recognised('face-api')).toBe(0);
      expect(recognised('yunet-sface')).toBe(1);
      expect(recognised('scrfd-arcface')).toBe(2);
   });

   it('is exact when the escape rate is a rounded number', () => {
      for (let n = 1; n <= 60; n += 1) for (let k = 0; k <= n; k += 1) {
         const rows = Array.from({ length: n }, (_, i) => row('ok', i < k ? 0.1 : 0.9));
         expect(recognisedPoses(scoreProfile(rows))).toBe(k);
      }
   });
});

describe('the Ghostyles of a measurement', () => {
   it('gives the gallery, the controls and single Ghostyles, one time each', () => {
      const gallery = JSON.parse(readFileSync('ghostyles.json', 'utf8')).map((entry) => entry.id);
      const ids = (list) => ghostyleList.resolveGhostyles(list).map((entry) => entry.id);
      expect(ids(['all'])).toEqual(gallery);
      expect(ids([gallery[1], 'all'])).toHaveLength(gallery.length);
      expect(ids(['controls']).every((id) => id.startsWith('control-'))).toBe(true);
      expect(ids([])).toEqual([]);
      expect(() => ids(['not-there'])).toThrow(/not-there/);
   });
});

describe('ghostyle-fuzz.cjs models and report', () => {
   let dir;
   const run = (...args) => spawnSync(process.execPath, ['scripts-dev/ghostyle-fuzz.cjs', ...args], { encoding: 'utf8' });
   const atlasFile = () => path.join(dir, 'pose-atlas.json');
   beforeEach(() => {
      dir = mkdtempSync(path.join(os.tmpdir(), 'fuzz-models-'));
      const imprint = (id, yaw) => ({ id, t: id, yaw, pitch: 0, roll: 0, bin: [yaw < 0 ? -1 : 0, 0], noise: 0.1, width: 160, height: 120 });
      writeFileSync(atlasFile(), JSON.stringify({
         schema: 1, anchorId: 0, imprints: [imprint(0, -5), imprint(1, 5)], unrecognisedBins: [], presence: { gaps: [], presentShare: 1 },
         source: { file: 'test.mp4', width: 160, height: 120, fps: 30, duration: 2 }, config: { bin: 10 },
         skinSwatch: { hexForDisplay: '#b98065', lab: [61, 18, 16], lRange: [48, 73] }, noiseFloor: { median: 0.1, p90: 0.1 },
      }));
   });
   afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

   it('refuses a model that it does not know, and an atlas with nothing to measure', () => {
      expect(run('models', '--atlas', atlasFile(), '--engine', 'pico').stderr).toMatch(/unknown engine pico/);
      expect(run('models', '--atlas', atlasFile(), '--engine', 'face-api').stderr).toMatch(/nothing to measure/);
      const trial = (...args) => run('trial', '--atlas', atlasFile(), '--recipe', 'scripts-dev/ghostyle-fuzz/recipes/three-bands.json', ...args).stderr;
      expect(trial('--engine', 'pico')).toMatch(/unknown engine pico/);
      expect(trial('--engine', 'yunet-sface,scrfd-arcface')).toMatch(/one --engine/);
      expect(trial('--engine', 'yunet-sface', '--prune-margin', '0.1')).toMatch(/--prune-margin/);
      expect(run('report', '--atlas', atlasFile(), '--engine', 'face-api').stderr).toMatch(/--engine/);
      expect(run('models', '--atlas', atlasFile(), '--all', '--top', '3').stderr).toMatch(/exclude each other/);
   });

   it('puts the latest measurement of each model in the report', () => {
      const header = (engine, threshold) => ({ type: 'model', engine, name: engine, threshold, thresholdFrom: 'a test', clean: { imprints: 2, found: 2, recognised: 2 } });
      const pattern = (engine, ghostyle, distances, threshold) => {
         const rows = distances.map((dAtlas, id) => ({ id, yaw: id ? 5 : -5, detection: 'ok', dAtlas, dPair: dAtlas }));
         return { type: 'pattern', engine, pattern: { ghostyle }, scores: scoreProfile(rows, threshold), rows };
      };
      const lines = [
         header('scrfd-arcface', 1.093), pattern('scrfd-arcface', 'panda', [1.2, 1.2], 1.093),
         header('yunet-sface', 1.128), pattern('yunet-sface', 'panda', [1, 1], 1.128), pattern('yunet-sface', 'tiger', [1.3, 1.3], 1.128),
         // Again, with another threshold: the old pattern of this model is not valid. The other model does not change.
         header('scrfd-arcface', 1.24), pattern('scrfd-arcface', 'tiger', [1.2, 1.3], 1.24),
         header('yunet-sface', 1.128), pattern('yunet-sface', 'panda', [1.2, 1], 1.128),
      ];
      writeFileSync(path.join(dir, 'models.ndjson'), lines.map((line) => JSON.stringify(line)).join('\n'));
      const result = run('report', '--atlas', atlasFile());
      expect(result.status, result.stderr).toBe(0);
      const data = JSON.parse(/<script type="application\/json" id="data">(.*?)<\/script>/s.exec(readFileSync(path.join(dir, 'report.html'), 'utf8'))[1]);
      const seen = Object.fromEntries(data.models.map((model) => [model.engine, Object.fromEntries(model.patterns.map((item) => [item.ghostyle, recognisedPoses(item.scores)]))]));
      expect(seen).toEqual({ 'scrfd-arcface': { tiger: 1 }, 'yunet-sface': { panda: 1, tiger: 0 } });
      expect(data.models.map((model) => model.threshold)).toEqual([1.24, 1.128]);
   });

   it('gives the summary and the files of a recipe that only another model measured', () => {
      const threshold = 1.128;
      const line = (seed, distances) => {
         const rows = distances.map((dAtlas, id) => ({ id, yaw: id, detection: 'ok', dAtlas, dPair: dAtlas }));
         return { type: 'pattern', engine: 'yunet-sface', pattern: { recipeId: 'r-1', seed }, scores: scoreProfile(rows, threshold), coverage: 0.2, palette: { colours: [{ hex: '#ff0000' }] }, rows, ms: 500 };
      };
      const lines = [{ type: 'model', engine: 'yunet-sface', name: 'YuNet and SFace', threshold, thresholdFrom: 'a test', clean: { imprints: 2, found: 2, recognised: 2 } }, line(1, [1, 1.2]), line(2, [1.2, 1.2])];
      writeFileSync(path.join(dir, 'models.ndjson'), lines.map((item) => JSON.stringify(item)).join('\n'));
      const folder = path.join(dir, 'runs', 'r-1-2-yunet-sface');
      mkdirSync(folder, { recursive: true });
      for (const name of ['anchor-overlay.jpg', 'fuzz-r-2.json']) writeFileSync(path.join(folder, name), '');
      const result = run('report', '--atlas', atlasFile(), '--summary-json', path.join(dir, 'summary.json'));
      expect(result.status, result.stderr).toBe(0);
      const summary = JSON.parse(readFileSync(path.join(dir, 'summary.json'), 'utf8'));
      expect(summary.recipes).toEqual([]);
      const [model] = summary.models;
      expect(model.recipes).toMatchObject([{ recipeId: 'r-1', trials: 2, escape: 0.75, secondsPerTrial: 0.5, best: { seed: 2 } }]);
      expect(model.materialised).toMatchObject([{ seed: 2, palette: ['#ff0000'], files: { ghostyle: 'runs/r-1-2-yunet-sface/fuzz-r-2.json' } }]);
   });
});
