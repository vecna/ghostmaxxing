// A descriptor of a real person must not go to the disk, also when the command
// stops before the end. These tests start the real command
// (scripts-dev/false-positives.cjs) with invented descriptors and look at each
// file in its folders: the face set, the home, the temporary and the current folder.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { assertPublicResults } from '../../scripts-dev/false-positives/stats.mjs';
import { ENGINE_IDS, engineFiles } from '../../scripts-dev/recognition-models/engines.mjs';
import fake from './false-positives-fake-harness.cjs';

const PROGRAM = path.resolve('tests/unit/false-positives-fake-harness.cjs');
const GHOSTYLE = 'fuzz-three-bands-opaque-1044';
const ANGLES = [[0, 0], [-20, 0], [20, 0]];

let root;
let folder;
let pictures;

/** Write a face set of format 2. `synthetic` is the only difference between the two kinds. */
function faceSet(count, synthetic = false) {
   const identities = Array.from({ length: count }, (_, i) => {
      const id = String(i + 1).padStart(3, '0');
      mkdirSync(path.join(folder, 'faces', id), { recursive: true });
      return { id, faceSetId: `00000000-0000-4000-8000-${id.padStart(12, '0')}`, frames: ANGLES.map(([yaw, pitch], k) => ({ file: `faces/${id}/frame-0${k}.jpg`, yaw, pitch, anchor: k === 0 })) };
   });
   pictures = identities.flatMap((identity) => identity.frames.map((frame) => frame.file));
   for (const file of pictures) writeFileSync(path.join(folder, file), 'picture');
   writeFileSync(path.join(folder, 'dataset.json'), JSON.stringify({ version: 'test', format: 2, synthetic, identities }));
}

/** Each file below the test folder, with its content. */
function disk() {
   const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => !entry.isDirectory());
   return Object.fromEntries(files.map((entry) => path.join(entry.parentPath, entry.name)).sort().map((file) => [path.relative(root, file), readFileSync(file, 'latin1')]));
}

/** Start the command. `signal` stops it when the harness waits in the middle of the face set. */
function start(command, { args = [], harness = {}, node = [], env = {}, signal } = {}) {
   return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [...node, PROGRAM, command, '--dataset', folder, '--ghostyles', GHOSTYLE, ...args], {
         cwd: path.join(root, 'cwd'),
         env: { PATH: process.env.PATH, HOME: path.join(root, 'home'), TMPDIR: path.join(root, 'tmp'), FAKE_HARNESS: JSON.stringify(harness), ...env },
      });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (data) => { stdout += data; if (signal && stdout.includes('waiting')) child.kill(signal); });
      child.stderr.on('data', (data) => { stderr += data; });
      child.on('error', reject);
      child.on('close', (status, endedBy) => resolve({ status, endedBy, stdout, stderr }));
   });
}

/** True if the text has five consecutive numbers of one descriptor, also when they are rounded to three decimals. */
function hasDescriptor(text) {
   const numbers = (text.match(/-?\d*\.\d+(?:e[-+]?\d+)?/gi) || []).map(Number);
   return pictures.some((file) => ['', GHOSTYLE].some((paint) => {
      const descriptor = fake.fakeDescriptor(file, paint);
      return numbers.some((_, at) => descriptor.some((__, k) => k + 5 <= descriptor.length && [0, 1, 2, 3, 4].every((n) => Math.abs(numbers[at + n] - descriptor[k + n]) < 0.0006)));
   }));
}

beforeEach(() => {
   root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'real-persons-')));
   folder = path.join(root, 'face-set');
   for (const name of ['face-set', 'home', 'tmp', 'cwd']) mkdirSync(path.join(root, name));
});
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

describe('false-positives.cjs with real persons', () => {
   it('writes the public file only, and a write in a different place stops the command', async () => {
      faceSet(12);
      const before = disk();
      const target = path.join(folder, 'results.public.json');
      // The permission model of Node.js refuses each other write, also of a file that is deleted before the end.
      const node = ['--permission', '--allow-fs-read=*', `--allow-fs-write=${target}`, ...(process.allowedNodeEnvironmentFlags.has('--allow-net') ? ['--allow-net'] : [])];
      const { status, stdout, stderr } = await start('measure', { node });
      expect(stderr).not.toMatch(/false-positives:/);
      expect(status).toBe(0);
      const { 'face-set/results.public.json': written, ...others } = disk();
      expect(others).toEqual(before);
      expect(assertPublicResults(JSON.parse(written)).counts).toMatchObject({ identities: 12, images: 36 });
      for (const text of [written, stdout, stderr]) expect(hasDescriptor(text)).toBe(false);
   });

   it.each(['SIGINT', 'SIGTERM', 'SIGKILL'])('leaves nothing on the disk when %s stops it in the middle', async (signal) => {
      faceSet(12);
      const before = disk();
      const { status, stdout, stderr } = await start('measure', { harness: { hangAt: 20 }, signal });
      expect(status).not.toBe(0);
      expect(stdout).toContain('waiting');
      expect(disk()).toEqual(before);
      expect(hasDescriptor(stdout + stderr)).toBe(false);
   });

   it('leaves nothing on the disk or in the error text when the browser fails in the middle', async () => {
      faceSet(12);
      const before = disk();
      const { status, stdout, stderr } = await start('measure', { harness: { failAt: 20 } });
      expect(status).toBe(1);
      expect(stderr).toContain('bad tensor');
      expect(disk()).toEqual(before);
      expect(hasDescriptor(stdout + stderr)).toBe(false);
   });

   it.each([1, 2, 9])('shows the numbers in the terminal and writes no file for %i persons', async (count) => {
      faceSet(count);
      const before = disk();
      const { status, stdout, stderr } = await start('measure');
      expect(stderr).not.toMatch(/false-positives:/);
      expect(status).toBe(0);
      expect(stdout).toMatch(/clean: own distance median 0\.\d+/);
      expect(stdout).toMatch(new RegExp(`${GHOSTYLE}: own median`));
      expect(disk()).toEqual(before);
      expect(hasDescriptor(stdout + stderr)).toBe(false);
   });

   it.each(ENGINE_IDS)('measures with %s', async (engine) => {
      faceSet(10);
      const before = Object.keys(disk());
      const { status } = await start('measure', { args: ['--engine', engine] });
      expect(status).toBe(0);
      const { publicResults } = engineFiles(engine);
      expect(Object.keys(disk())).toEqual([...before, `face-set/${publicResults}`].sort());
      expect(JSON.parse(readFileSync(path.join(folder, publicResults), 'utf8')).engine.id).toBe(engine);
   });

   it('does not count a person who deletes the face set during the measurement', async () => {
      faceSet(12);
      const { status } = await start('measure', { harness: { deleteAt: 20 } });
      expect(status).toBe(0);
      expect(JSON.parse(readFileSync(path.join(folder, 'results.public.json'), 'utf8')).counts).toMatchObject({ identities: 11, images: 33 });
   });

   it('refuses the debug log of Playwright, which has the answers of the browser', async () => {
      faceSet(1);
      for (const DEBUG of ['pw:protocol', '*', 'other,pw:channel']) {
         const { status, stderr } = await start('measure', { env: { DEBUG } });
         expect(status).toBe(1);
         expect(stderr).toMatch(/DEBUG/);
      }
   });

   it('refuses analyse, and names the private files of an earlier version', async () => {
      faceSet(1);
      for (const name of ['measurements.json', 'measurements.yunet-sface.json', 'results.json', 'results.public.json']) writeFileSync(path.join(folder, name), '{}');
      expect(await start('analyse')).toMatchObject({ status: 1, stderr: expect.stringMatching(/synthetic face sets/) });
      const { stdout } = await start('measure');
      expect(stdout).toContain('measurements.json, measurements.yunet-sface.json, results.json. Delete them');
      expect(existsSync(path.join(folder, 'measurements.json'))).toBe(true);
   });
});

describe('false-positives.cjs with a synthetic face set', () => {
   it('writes the measurements and the results, and the check of this file finds the descriptors there', async () => {
      faceSet(3, true);
      const before = Object.keys(disk());
      expect((await start('measure')).status).toBe(0);
      expect((await start('analyse')).status).toBe(0);
      expect(Object.keys(disk())).toEqual([...before, 'face-set/measurements.json', 'face-set/results.json'].sort());
      expect(hasDescriptor(readFileSync(path.join(folder, 'measurements.json'), 'utf8'))).toBe(true);
      expect(hasDescriptor(fake.fakeDescriptor(pictures[4]).slice(40, 60).map((v) => v.toFixed(3)).join(' '))).toBe(true);
      expect(hasDescriptor(readFileSync(path.join(folder, 'results.json'), 'utf8'))).toBe(false);
   });
});
