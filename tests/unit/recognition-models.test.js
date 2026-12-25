import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseGhostyle } from '../../lab-js/ghostyle-format.mjs';
import { euclidean, MATCH_THRESHOLD } from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';
import {
   DEFAULT_ENGINE, ENGINES, ENGINE_IDS, SFACE_COSINE_THRESHOLD, distanceFromCosine, engineFiles, getEngine,
} from '../../scripts-dev/recognition-models/engines.mjs';
import {
   ALIGNED_POINTS, boxOfMesh, decodeSCRFD, decodeYuNet, nms, overlap, pickFace, similarityTransform, unitTemplate,
} from '../../scripts-dev/recognition-models/onnx.mjs';
import { checkModels, installModels, sha256, unzipEntry } from '../../scripts-dev/recognition-models/models.mjs';

const face = (x, y, size, score) => ({ box: { x, y, width: size, height: size }, score, points: [] });

describe('recognition models: detections', () => {
   it('keeps the best of the detections that overlap, and each face in another place', () => {
      const best = face(0, 0, 20, 0.9);
      const same = face(1, 1, 20, 0.8);
      const other = face(50, 50, 20, 0.7);
      expect(nms([same, other, best])).toEqual([best, other]);
      expect(overlap(best.box, other.box)).toBe(0);
      expect(overlap(best.box, best.box)).toBe(1);
   });

   it('selects the face on the mesh, also when another face has a higher score', () => {
      const wall = face(400, 10, 60, 0.95);
      const person = face(100, 100, 200, 0.7);
      const mesh = boxOfMesh([{ x: 0.22, y: 0.24 }, { x: 0.55, y: 0.56 }], 512, 512);
      expect(pickFace([wall, person], mesh)).toBe(person);
      // Without a mesh there is only the score.
      expect(pickFace([wall, person])).toBe(wall);
      // A detection in another place is not this person: the face is not found.
      expect(pickFace([wall], mesh)).toBeNull();
      expect(pickFace([])).toBeNull();
      expect(pickFace([], mesh)).toBeNull();
   });

   it('reads scores and boxes of SCRFD from the shape of the tensors', () => {
      // The scores of stride 8 and the boxes of stride 16 have the same number of values.
      const output = {};
      for (const stride of [8, 16, 32]) {
         const n = (640 / stride) ** 2 * 2;
         output[`b${stride}`] = { dims: [n, 4], data: new Float32Array(n * 4).fill(2) };
         output[`s${stride}`] = { dims: [n, 1], data: new Float32Array(n) };
         output[`k${stride}`] = { dims: [n, 10], data: new Float32Array(n * 10).fill(1) };
      }
      // Cell (3, 1) of stride 16, second anchor.
      output.s16.data[(1 * 40 + 3) * 2 + 1] = 0.9;
      const found = decodeSCRFD(output, { inputSize: 640, scoreThreshold: 0.5, ratio: 2 });
      expect(found).toHaveLength(1);
      expect(found[0].box).toEqual({ x: (48 - 32) / 2, y: (16 - 32) / 2, width: 32, height: 32 });
      expect(found[0].points).toHaveLength(5);
      expect(found[0].points[4]).toEqual({ x: (48 + 16) / 2, y: (16 + 16) / 2 });
      delete output.k32;
      expect(() => decodeSCRFD(output)).toThrow(/stride 32/);
   });

   it('reads the centre and the size of a face from the output of YuNet', () => {
      const output = {};
      for (const stride of [8, 16, 32]) {
         const n = (640 / stride) ** 2;
         output[`cls_${stride}`] = { dims: [1, n, 1], data: new Float32Array(n) };
         output[`obj_${stride}`] = { dims: [1, n, 1], data: new Float32Array(n).fill(1) };
         output[`bbox_${stride}`] = { dims: [1, n, 4], data: new Float32Array(n * 4) };
         output[`kps_${stride}`] = { dims: [1, n, 10], data: new Float32Array(n * 10) };
      }
      const cell = 2 * 20 + 5; // column 5, row 2 of stride 32
      output.cls_32.data[cell] = 0.81;
      output.bbox_32.data.set([0.5, 0.5, Math.log(4), Math.log(2)], cell * 4);
      const found = decodeYuNet(output, { inputSize: 640, scoreThreshold: 0.6, ratio: 1 });
      expect(found).toHaveLength(1);
      expect(found[0].score).toBeCloseTo(0.9, 6);
      expect(found[0].box.width).toBeCloseTo(128, 4);
      expect(found[0].box.height).toBeCloseTo(64, 4);
      expect(found[0].box.x + found[0].box.width / 2).toBeCloseTo(5.5 * 32, 4);
      expect(found[0].box.y + found[0].box.height / 2).toBeCloseTo(2.5 * 32, 4);
      expect(decodeYuNet(output, { scoreThreshold: 0.95 })).toEqual([]);
   });
});

describe('recognition models: alignment and templates', () => {
   it('finds a known rotation, scale and shift from five points', () => {
      const from = [[1, 0], [0, 1], [2, 2], [0, 3], [4, 1]].map(([x, y]) => ({ x, y }));
      const to = from.map((p) => ({ x: 2 * p.x - 3 * p.y + 5, y: 3 * p.x + 2 * p.y + 7 }));
      similarityTransform(from, to).forEach((value, i) => expect(value).toBeCloseTo([2, 3, -3, 2, 5, 7][i], 10));
      similarityTransform(ALIGNED_POINTS, ALIGNED_POINTS).forEach((value, i) => expect(value).toBeCloseTo([1, 0, 0, 1, 0, 0][i], 10));
      expect(() => similarityTransform(new Array(5).fill({ x: 1, y: 1 }), to)).toThrow(/same point/);
   });

   it('gives templates of length 1, where a smaller distance is a larger cosine', () => {
      const query = unitTemplate(Float32Array.of(3, 4, 0));
      expect(Math.hypot(...query)).toBeCloseTo(1, 12);
      const near = unitTemplate([30, 38, 5]);
      const far = unitTemplate([1, -2, 9]);
      const cosine = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
      for (const other of [near, far]) expect(euclidean(query, other)).toBeCloseTo(distanceFromCosine(cosine(query, other)), 12);
      expect(cosine(query, near)).toBeGreaterThan(cosine(query, far));
      expect(euclidean(query, near)).toBeLessThan(euclidean(query, far));
      expect(() => unitTemplate([0, 0])).toThrow(/not valid/);
      expect(() => unitTemplate([1, NaN])).toThrow(/not valid/);
   });

   it('has the two published limits of SFace as one threshold', () => {
      expect(ENGINES['yunet-sface'].publishedThreshold).toBe(1.128);
      expect(distanceFromCosine(SFACE_COSINE_THRESHOLD)).toBeCloseTo(1.128, 2);
   });
});

describe('recognition models: engines', () => {
   it('uses the match threshold and the file names of the tools for face-api', () => {
      expect(getEngine().id).toBe(DEFAULT_ENGINE);
      expect(getEngine().matchThreshold).toBe(MATCH_THRESHOLD);
      expect(engineFiles()).toEqual({ measurements: 'measurements.json', results: 'results.json', publicResults: 'results.public.json' });
      expect(engineFiles('yunet-sface')).toEqual({ measurements: 'measurements.yunet-sface.json', results: 'results.yunet-sface.json', publicResults: 'results.yunet-sface.public.json' });
      expect(() => getEngine('toString')).toThrow(/unknown engine/);
   });

   it('gives each engine its rules, with the match threshold first', () => {
      for (const id of ENGINE_IDS) {
         const engine = getEngine(id);
         expect(engine.id).toBe(id);
         expect(engine.thresholds[0]).toBe(engine.matchThreshold);
         expect(engine.matchThresholdFrom).toBeTruthy();
         expect(engine.histogram.max).toBeGreaterThan(engine.matchThreshold);
      }
   });

   it('has a SHA-256, a licence and a source for each model file', () => {
      const lock = JSON.parse(readFileSync('scripts-dev/recognition-models/models.lock.json', 'utf8'));
      expect(Object.keys(lock).sort()).toEqual(ENGINE_IDS.flatMap((id) => ENGINES[id].models).sort());
      for (const entry of Object.values(lock)) {
         expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/);
         expect(entry.license).toBeTruthy();
         expect(entry.sources.length).toBeGreaterThan(0);
         for (const source of entry.sources) expect(new URL(source.url).protocol).toBe('https:');
      }
   });

   it('has in the Docker image the files of YuNet and SFace, the same as in the lock, and no other model file', () => {
      const lock = JSON.parse(readFileSync('scripts-dev/recognition-models/models.lock.json', 'utf8'));
      const added = [...readFileSync('Dockerfile', 'utf8').matchAll(/^ADD .*--checksum=sha256:([0-9a-f]{64}) \\\n\s+(\S+) \\\n\s+(\S+)$/gm)].map(([, hash, url, target]) => ({ hash, url, target }));
      expect(added).toEqual(ENGINES['yunet-sface'].models.map((file) => ({ hash: lock[file].sha256, url: lock[file].sources[0].url, target: `scripts-dev/recognition-models/assets/${file}` })));
      expect(readFileSync('Dockerfile', 'utf8').match(/^ADD /gm)).toHaveLength(added.length);
   });

   it('keeps the model files of this computer out of Git and out of the Docker image', () => {
      expect(readFileSync('.gitignore', 'utf8').split('\n')).toContain('/scripts-dev/recognition-models/assets/');
      const docker = readFileSync('.dockerignore', 'utf8').split('\n');
      // The last rule that applies to a path wins.
      expect(docker.indexOf('scripts-dev/recognition-models/assets/')).toBeGreaterThan(docker.indexOf('!scripts-dev/'));
   });
});

/** A zip archive with one compressed file in a folder. */
function zipWith(name, content) {
   const data = deflateRawSync(content);
   const file = Buffer.from(name);
   const local = Buffer.alloc(30);
   local.writeUInt32LE(0x04034b50, 0);
   local.writeUInt16LE(8, 8);
   local.writeUInt16LE(file.length, 26);
   const central = Buffer.alloc(46);
   central.writeUInt32LE(0x02014b50, 0);
   central.writeUInt16LE(8, 10);
   central.writeUInt32LE(data.length, 20);
   central.writeUInt32LE(content.length, 24);
   central.writeUInt16LE(file.length, 28);
   const end = Buffer.alloc(22);
   end.writeUInt32LE(0x06054b50, 0);
   end.writeUInt16LE(1, 10);
   end.writeUInt32LE(30 + file.length + data.length, 16);
   return Buffer.concat([local, file, data, central, file, end]);
}

describe('recognition models: download', () => {
   const detector = Buffer.from('the detector');
   const recogniser = Buffer.from('the recogniser');
   const lock = {
      'scrfd.onnx': { sha256: sha256(detector), license: 'x', sources: [{ url: 'https://one.test/a' }, { url: 'https://two.test/models.zip', entry: 'det.onnx' }] },
      'arcface.onnx': { sha256: sha256(recogniser), license: 'x', sources: [{ url: 'https://one.test/b' }] },
   };
   let assets;
   beforeEach(() => { assets = mkdtempSync(path.join(os.tmpdir(), 'models-')); });
   afterEach(() => { rmSync(assets, { recursive: true, force: true }); });

   it('uses the next source when the first one is not available', async () => {
      const asked = [];
      const download = async (url) => {
         asked.push(url);
         if (url.endsWith('/a')) throw new Error('HTTP 403');
         return url.endsWith('.zip') ? zipWith('models/det.onnx', detector) : recogniser;
      };
      await installModels('scrfd-arcface', { assets, lock, download });
      expect(asked).toEqual(['https://one.test/a', 'https://two.test/models.zip', 'https://one.test/b']);
      expect(checkModels('scrfd-arcface', { folders: [assets], lock })).toEqual([{ file: 'scrfd.onnx', sha256: sha256(detector) }, { file: 'arcface.onnx', sha256: sha256(recogniser) }]);
      // A second run downloads nothing.
      await installModels('scrfd-arcface', { assets, lock, download });
      expect(asked).toHaveLength(3);
   });

   it('does not write a file with another content', async () => {
      await expect(installModels('scrfd-arcface', { assets, lock, download: async () => Buffer.from('changed') })).rejects.toThrow(/scrfd\.onnx: no source gave the file/);
      expect(readdirSync(assets)).toEqual([]);
   });

   it('finds a file in the second folder, and downloads only what no folder has', async () => {
      const [first, second] = ['one', 'two'].map((name) => path.join(assets, name));
      mkdirSync(first);
      writeFileSync(path.join(first, 'scrfd.onnx'), detector);
      const asked = [];
      await installModels('scrfd-arcface', { assets: second, folders: [first, second], lock, download: async (url, onBytes) => { asked.push(url); onBytes(1, 2); return recogniser; }, onBytes: (state) => asked.push(state) });
      expect(asked).toEqual(['https://one.test/b', { file: 'arcface.onnx', received: 1, total: 2 }]);
      expect(readdirSync(second)).toEqual(['arcface.onnx']);
      expect(checkModels('scrfd-arcface', { folders: [first, second], lock })).toHaveLength(2);
   });

   it('refuses to measure with a file that is not there or was changed', () => {
      expect(() => checkModels('scrfd-arcface', { folders: [assets], lock })).toThrow(/setup\.mjs scrfd-arcface/);
      writeFileSync(path.join(assets, 'scrfd.onnx'), 'changed');
      expect(() => checkModels('scrfd-arcface', { folders: [assets], lock })).toThrow(/not the one of models\.lock\.json/);
      expect(checkModels('face-api', { folders: [assets], lock })).toEqual([]);
   });

   it('refuses an archive without the file', () => {
      expect(() => unzipEntry(zipWith('models/det.onnx', detector), 'other.onnx')).toThrow(/no file other\.onnx/);
      expect(() => unzipEntry(Buffer.from('this is not a zip archive at all'), 'det.onnx')).toThrow(/not a zip/);
   });
});

describe('controls of a measurement with several models', () => {
   const folder = 'scripts-dev/false-positives/controls';
   const controls = readdirSync(folder).filter((name) => name.endsWith('.json')).map((name) => ({ name, ghostyle: parseGhostyle(readFileSync(path.join(folder, name), 'utf8')) }));

   it('are valid files that are not in the gallery', () => {
      const gallery = JSON.parse(readFileSync('ghostyles.json', 'utf8')).map((entry) => entry.id);
      expect(controls).toHaveLength(5);
      for (const { name, ghostyle } of controls) {
         expect(`${ghostyle.id}.json`).toBe(name);
         expect(gallery).not.toContain(ghostyle.id);
      }
   });

   it('have the recipes of the Ghostyles that they are compared with', () => {
      const recipes = (list) => new Set(list.map((ghostyle) => JSON.stringify(ghostyle.generator.recipe)));
      const fuzzer = readdirSync('ghostyles').filter((name) => name.startsWith('fuzz-')).map((name) => JSON.parse(readFileSync(path.join('ghostyles', name), 'utf8')));
      const random = controls.map((item) => item.ghostyle).filter((ghostyle) => ghostyle.id.startsWith('control-random-'));
      expect(random).toHaveLength(4);
      expect(recipes(random)).toEqual(recipes(fuzzer));
   });
});

describe('false-positives.cjs --engine', () => {
   const run = (...args) => spawnSync(process.execPath, ['scripts-dev/false-positives.cjs', ...args], { encoding: 'utf8' });

   it('does not measure real persons with an engine whose files the backend on line does not delete', () => {
      const folder = mkdtempSync(path.join(os.tmpdir(), 'face-set-'));
      try {
         mkdirSync(path.join(folder, 'faces'));
         writeFileSync(path.join(folder, 'faces', 'frame-00.jpg'), 'x');
         writeFileSync(path.join(folder, 'dataset.json'), JSON.stringify({ version: 'v0.2', format: 2, synthetic: false, identities: [{ id: '001', frames: [{ file: 'faces/frame-00.jpg', yaw: 0, pitch: 0, anchor: true }] }] }));
         for (const engine of ENGINE_IDS.filter((id) => id !== DEFAULT_ENGINE)) {
            const result = run('measure', '--dataset', folder, '--engine', engine);
            expect(result.status).toBe(1);
            expect(result.stderr).toMatch(/synthetic face sets only/);
         }
         expect(readdirSync(folder).sort()).toEqual(['dataset.json', 'faces']);
      } finally {
         rmSync(folder, { recursive: true, force: true });
      }
   });

   it('refuses an unknown engine, and an engine for the method page', () => {
      expect(run('measure', '--engine', 'pico').status).toBe(1);
      expect(run('page', '--engine', 'yunet-sface').stderr).toMatch(/--engine is for measure and analyse/);
   });
});
