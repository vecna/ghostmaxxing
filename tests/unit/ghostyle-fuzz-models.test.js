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

   it('snapshots both remote lists, deduplicates, caps and reuses the snapshot', async () => {
      const dir = mkdtempSync(path.join(os.tmpdir(), 'catalog-'));
      try {
         const local = ghostyleList.resolveGhostyles(['all']);
         const base = JSON.parse(readFileSync(local[0].file, 'utf8'));
         const calls = [];
         const request = async (url) => {
            calls.push(String(url));
            const u = new URL(url);
            if (u.pathname === '/ghostyles.json') return Response.json(local.map(({ id, file }) => ({ id, url: file })));
            if (u.pathname === '/api/ghostyles') return Response.json({ items: [
               { id: local[0].id, url: `/files/${local[0].id}.json` },
               { id: 'remote-one', url: '/files/remote-one.json' },
               { id: 'remote-two', url: '/files/remote-two.json' },
            ], next_cursor: null });
            return Response.json({ ...base, id: u.pathname.split('/').pop().replace('.json', '') });
         };
         const ids = await ghostyleList.snapshotGhostyles(dir, local.length + 1, { origin: 'https://example.test', request });
         expect(ids).toEqual([...local.map((x) => x.id), 'remote-one']);
         expect(JSON.parse(readFileSync(path.join(dir, 'remote-one.json'), 'utf8')).id).toBe('remote-one');
         expect(calls).toHaveLength(local.length + 3);
         expect(calls.every((url) => url.startsWith('https://example.test/'))).toBe(true);
         expect(await ghostyleList.snapshotGhostyles(dir, 1, { request: () => { throw new Error('unexpected network'); } })).toEqual(ids);
      } finally {
         rmSync(dir, { recursive: true, force: true });
      }
   });

   it('does not finish a snapshot when the remote list fails', async () => {
      const dir = mkdtempSync(path.join(os.tmpdir(), 'catalog-'));
      try {
         await expect(ghostyleList.snapshotGhostyles(dir, 100, { origin: 'https://example.test', request: async () => new Response('', { status: 503 }) })).rejects.toThrow(/503/);
         expect(() => readFileSync(path.join(dir, '_manifest.json'))).toThrow();
      } finally {
         rmSync(dir, { recursive: true, force: true });
      }
   });

   it('reads all pages and rejects a Ghostyle URL outside the server', async () => {
      const dir = mkdtempSync(path.join(os.tmpdir(), 'catalog-pages-'));
      const badDir = mkdtempSync(path.join(os.tmpdir(), 'catalog-bad-'));
      try {
         const local = ghostyleList.resolveGhostyles(['all']);
         const base = JSON.parse(readFileSync(local[0].file, 'utf8'));
         const seen = [];
         const request = async (value) => {
            const url = new URL(value);
            seen.push(url.href);
            if (url.pathname === '/ghostyles.json') return Response.json([]);
            if (url.pathname === '/api/ghostyles') {
               return Response.json(url.searchParams.has('cursor')
                  ? { items: [{ id: 'remote-two', url: '/remote-two.json' }], next_cursor: null }
                  : { items: [{ id: 'catalog', url: '/catalog.json' }], next_cursor: 'next' });
            }
            return Response.json({ ...base, id: url.pathname.slice(1, -5) });
         };
         const ids = await ghostyleList.snapshotGhostyles(dir, 100, { origin: 'https://example.test', request });
         expect(ids.slice(-2)).toEqual(['catalog', 'remote-two']);
         expect(seen.filter((url) => url.includes('/api/ghostyles'))).toHaveLength(2);
         expect(JSON.parse(readFileSync(path.join(dir, 'catalog.json'), 'utf8')).id).toBe('catalog');
         await expect(ghostyleList.snapshotGhostyles(badDir, 100, {
            origin: 'https://example.test',
            request: async () => Response.json([{ id: 'remote-one', url: 'https://other.test/x.json' }]),
         })).rejects.toThrow(/unallowed URL/);
      } finally {
         rmSync(dir, { recursive: true, force: true });
         rmSync(badDir, { recursive: true, force: true });
      }
   });

   it('loads the snapshot helper in Node without browser module transforms', () => {
      const dir = mkdtempSync(path.join(os.tmpdir(), 'catalog-node-'));
      try {
         const script = "require('./scripts-dev/ghostyle-list.cjs').snapshotGhostyles(process.argv[1], 1, {request: async url => url.endsWith('/ghostyles.json') ? Response.json(require('./ghostyles.json')) : Response.json(require('.' + new URL(url).pathname))}).then(x => console.log(x.length)).catch(e => { console.error(e); process.exitCode = 1; })";
         const result = spawnSync(process.execPath, ['-e', script, dir], { encoding: 'utf8' });
         expect(result.status, result.stderr).toBe(0);
         expect(result.stdout.trim()).toBe('1');
      } finally {
         rmSync(dir, { recursive: true, force: true });
      }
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
      expect(trial('--color', 'red', '--palette', 'perceptual')).toMatch(/exclude each other/);
      expect(trial('--opacity', '80')).toMatch(/opacity/);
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

   it('rebuilds only HTML from a copied atlas and protects the old report if results disappear', () => {
      const atlas = JSON.parse(readFileSync(atlasFile(), 'utf8'));
      const folder = path.join(dir, 'atlas');
      mkdirSync(folder);
      mkdirSync(path.join(dir, 'video'));
      writeFileSync(path.join(dir, 'video', 'local.mp4'), '');
      atlas.source.file = 'old-job/video/old.mp4';
      atlas.presence.samples = [{ t: 0, present: true, yaw: -5, pitch: 0, roll: 0 }];
      atlas.imprints[0].descriptor = [12345];
      const rows = atlas.imprints.map(({ id, yaw }) => ({ id, yaw, detection: 'ok', dAtlas: 0.6, dPair: 0.65 }));
      const header = { type: 'model', engine: 'face-api', threshold: 0.6, clean: { imprints: 2, found: 2 } };
      const line = { type: 'pattern', engine: header.engine, pattern: { ghostyle: 'tiger' }, scores: scoreProfile(rows), rows };
      const files = {
         'job.json': JSON.stringify({ status: 'done', atlasDirName: 'atlas', video: { name: 'local.mp4' } }),
         'summary.json': JSON.stringify({ atlas: { imprints: 2 }, recipes: [], models: [{ ...header, ghostyles: [{ id: 'tiger' }] }] }),
         'atlas/pose-atlas.json': JSON.stringify(atlas),
         'atlas/models.ndjson': [header, line].map((item) => JSON.stringify(item)).join('\n'),
      };
      for (const [file, text] of Object.entries(files)) writeFileSync(path.join(dir, file), text);
      const rebuild = () => run('report', '--rebuild', '--atlas', path.join(folder, 'pose-atlas.json'));
      const result = rebuild();
      expect(result.status, result.stderr).toBe(0);
      const report = path.join(folder, 'report.html');
      const html = readFileSync(report, 'utf8');
      const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
      expect(html.slice(0, 512)).toContain(`<meta name="ghostyle-fuzz-version" content="${version}">`);
      const data = JSON.parse(/<script type="application\/json" id="data">(.*?)<\/script>/s.exec(html)[1]);
      expect(data.video).toBe('../video/local.mp4');
      expect(data.atlas.presence.samples).toEqual(atlas.presence.samples);
      expect(data.atlas.imprints[0]).not.toHaveProperty('descriptor');
      expect(data.models[0].patterns[0].rows[0].dPair).toBe(0.65);
      for (const [file, text] of Object.entries(files)) expect(readFileSync(path.join(dir, file), 'utf8')).toBe(text);
      writeFileSync(path.join(folder, 'models.ndjson'), JSON.stringify(header));
      expect(rebuild().status).not.toBe(0);
      expect(readFileSync(report, 'utf8')).toBe(html);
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
