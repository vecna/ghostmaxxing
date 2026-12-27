import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as frames from '../../lab-js/join-research/frames.js';
import * as api from '../../lab-js/join-research/api.js';
import * as receipts from '../../lab-js/join-research/receipts.js';
import { messages } from '../../lab-js/i18n.js';
import { poseFromMatrix as fuzzerPose } from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';
import { poseClass } from '../../scripts-dev/false-positives/stats.mjs';

const require = createRequire(import.meta.url);
const fuzzer = require('../../scripts-dev/localfuzzer/face-set-core.cjs');
const BACKEND_RULES = '../../../gstmxx-backend/lib/face-sets.js';
const hasBackend = existsSync(new URL(BACKEND_RULES, import.meta.url));

const ID = '2a04956a-d129-48b5-a7e0-333b40d88618';
const TOKEN = 'zbWpbX3HQMdhDBzxxPl8m6ax4aibBvjFfRepDabt7VU';

/** A FaceLandmarker answer: boxes of landmarks, and a rotation about the vertical axis. */
function answer(...faces) {
   const [width, height] = [1280, 720];
   return {
      faceLandmarks: faces.map(([x, y, size]) => [[x, y], [x + size, y], [x, y + size], [x + size, y + size]].map(([px, py]) => ({ x: px / width, y: py / height, z: 0 }))),
      facialTransformationMatrixes: faces.map(([, , , yaw = 0]) => {
         const a = (yaw * Math.PI) / 180;
         return { data: [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, -40, 1] };
      }),
   };
}

describe('join the research: the same rules as the Ghostyle Fuzzer', () => {
   it('has the constants and the cut of the fuzzer', () => {
      for (const name of ['CONSENT_VERSION', 'MAX_FRAMES', 'OUTPUT_SIDE', 'MIN_SIDE', 'MAX_BYTES', 'FACE_SHARE', 'MIN_POSE_GAP']) expect(frames[name], name).toBe(fuzzer[name]);
      for (const box of [{ x: 500, y: 200, width: 220, height: 260 }, { x: 5, y: 10, width: 300, height: 280 }, { x: 900, y: 500, width: 400, height: 380 }, { x: 10, y: 10, width: 60, height: 60 }]) {
         expect(frames.cutPlan({ width: 1280, height: 720, box })).toEqual(fuzzer.cutPlan({ width: 1280, height: 720, box }));
      }
   });

   it('reads the head angles with the formula of the fuzzer', () => {
      for (const yaw of [-40, -7.5, 0, 12, 33]) {
         const { data } = answer([0, 0, 10, yaw]).facialTransformationMatrixes[0];
         expect(frames.poseFromMatrix(data)).toEqual(fuzzerPose(data));
      }
   });

   it('gives each pose the name that the research gives to its angles', () => {
      const front = { yaw: 0, pitch: 0 };
      for (const pose of frames.POSES) {
         const angles = { yaw: pose.side * 20, pitch: pose.height * 15 };
         expect(frames.poseKey(angles, front)).toBe(pose.key);
         expect(poseClass(angles.yaw, angles.pitch)).toBe(pose.key);
      }
   });
});

describe('join the research: the camera', () => {
   it('tells why a picture is not possible', () => {
      const problem = (...faces) => frames.readCamera(answer(...faces), 1280, 720).problem;
      expect(problem()).toBe('no-face');
      expect(problem([200, 200, 200], [700, 200, 200])).toBe('more-faces');
      expect(problem([-30, 200, 200])).toBe('outside');
      expect(problem([200, 200, 40])).toBe('far');
      expect(problem([500, 200, 200])).toBeNull();
   });

   it('measures the other poses from the frontal picture, not from the camera axis', () => {
      const front = { yaw: 3, pitch: -12 };
      expect(frames.poseKey({ yaw: 3, pitch: -12 }, front)).toBe('front');
      expect(frames.poseKey({ yaw: 3, pitch: 2 }, front)).toBe('up');
      expect(frames.poseKey({ yaw: 13, pitch: -12 }, front)).toBeNull(); // between two names
      expect(frames.poseKey({ yaw: 60, pitch: -12 }, front)).toBeNull(); // turned too far
   });

   it('takes a picture only when the head is still, the frontal one first, and each pose one time', () => {
      const guide = frames.createGuide();
      const at = (yaw, pitch) => ({ problem: null, pose: { yaw, pitch, roll: 0 } });
      let now = 0;
      const hold = (yaw, pitch, readings = 8) => {
         let take = null;
         for (let i = 0; i < readings && !take; i += 1) { now += 60; take = guide.read(at(yaw, pitch), now).take; }
         if (take) guide.took(take, { yaw, pitch });
         return take;
      };
      expect(hold(20, 0)).toBeNull();
      expect(guide.next()).toBe('front');
      // A head that moves gives no picture.
      for (let yaw = -8; yaw <= 8; yaw += 4) { now += 60; expect(guide.read(at(yaw, 0), now).take).toBeNull(); }
      expect(hold(0, 0)).toBe('front');
      expect(hold(0, 0)).toBeNull();
      expect(guide.next()).toBe('right');
      // The other poses are accepted in any order.
      expect(hold(-20, 0)).toBe('left');
      expect(guide.next()).toBe('right');
      now += 60;
      expect(guide.read({ problem: 'no-face' }, now)).toMatchObject({ problem: 'no-face', take: null, next: 'right' });
      for (const pose of frames.POSES.filter((item) => !['front', 'left'].includes(item.key))) expect(hold(pose.side * 20, pose.height * 15)).toBe(pose.key);
      expect(guide.done).toBe(true);
      expect(guide.next()).toBeNull();
   });

   it('puts a turn to the left of the person at the left of the mirror', () => {
      const place = Object.fromEntries(frames.POSES.map((pose) => [pose.key, [pose.row, pose.column]]));
      expect(place.front).toEqual([2, 2]);
      expect(place.right).toEqual([2, 1]); // the nose goes to the right of the camera image
      expect(place['up-left']).toEqual([1, 3]);
      expect(new Set(Object.values(place).map(String)).size).toBe(9);
   });
});

const picture = (key, yaw = 0, pitch = 0) => ({ key, yaw, pitch, roll: 0.123, blob: new Blob(['x'], { type: 'image/jpeg' }) });

describe('join the research: the package', () => {
   it('makes a manifest with the frontal picture first, and only with consent', () => {
      const list = frames.orderForSend([picture('up', 1, 14), picture('front'), picture('left', -20)]);
      expect(list.map((item) => item.key)).toEqual(['front', 'left', 'up']);
      const manifest = frames.buildManifest({ frames: list, version: '1.5.3', consent: true });
      expect(manifest.frames.map((item) => [item.file, item.anchor])).toEqual([['frame-00.jpg', true], ['frame-01.jpg', false], ['frame-02.jpg', false]]);
      expect(Object.keys(manifest).sort()).toEqual(['app', 'consent', 'consentVersion', 'frames', 'schemaVersion']);
      expect(() => frames.buildManifest({ frames: list, version: '1.5.3', consent: false })).toThrow();
      expect(() => frames.buildManifest({ frames: [picture('left', -20)], version: '1.5.3', consent: true })).toThrow();
   });

   it.runIf(hasBackend)('makes a manifest that the backend accepts, and translates the consent text of the backend', () => {
      const rules = require(BACKEND_RULES);
      const manifest = frames.buildManifest({ frames: [picture('front'), picture('left', -20)], version: '1.5.3', consent: true });
      expect(rules.normalizeManifest(manifest)).toMatchObject({ source: 'volunteer', app: { version: '1.5.3' }, linkedResultId: null });
      // An older backend has no name for this page. Then it records the name of the fuzzer.
      expect([frames.APP_NAME, undefined]).toContain(rules.WEB_APP_NAME);
      expect(rules.CONSENT_TEXT.map((_, index) => messages[`join_consent_${index + 1}`].en)).toEqual([...rules.CONSENT_TEXT]);
      expect(messages[`join_consent_${rules.CONSENT_TEXT.length + 1}`]).toBeUndefined();
   });
});

const reply = (status, body) => vi.fn(async () => ({ ok: status < 300, status, statusText: '', json: async () => body }));

describe('join the research: the server', () => {
   it('does not support a consent text with a different version', async () => {
      const limits = { pendingDays: 30 };
      expect(await api.getConsent(reply(200, { ok: true, consentVersion: frames.CONSENT_VERSION, text: ['a'], limits }))).toEqual({ supported: true, text: ['a'], pendingDays: 30 });
      expect((await api.getConsent(reply(200, { ok: true, consentVersion: 'faces-2030-01-v9', text: ['a'], limits }))).supported).toBe(false);
      await expect(api.getConsent(reply(200, { ok: true, consentVersion: frames.CONSENT_VERSION }))).rejects.toThrow();
   });

   it('sends the pictures with the manifest and makes a receipt', async () => {
      const request = reply(201, { ok: true, faceSetId: ID, deleteToken: TOKEN, status: 'pending', accepted: 1, dropped: [{ file: 'frame-01.jpg', reason: 'no-face' }], pendingDays: 30 });
      const receipt = await api.sendFaceSet({ frames: [picture('front'), picture('left', -20)], version: '1.5.3', consent: true }, request);
      const [url, options] = request.mock.calls[0];
      expect(new URL(url).pathname).toBe('/api/face-sets');
      expect(options.method).toBe('POST');
      expect(options.body.getAll('frames').map((file) => file.name)).toEqual(['frame-00.jpg', 'frame-01.jpg']);
      expect(receipt).toMatchObject({ faceSetId: ID, deleteToken: TOKEN, sent: 2, accepted: 1, dropped: ['no-face'], pendingDays: 30 });
   });

   it('sends nothing without consent', async () => {
      const request = reply(201, {});
      await expect(api.sendFaceSet({ frames: [picture('front')], version: '1.5.3', consent: false }, request)).rejects.toThrow();
      expect(request).not.toHaveBeenCalled();
   });

   it('gives the status of a refusal, and 0 when there is no answer', async () => {
      const list = { frames: [picture('front')], version: '1.5.3', consent: true };
      await expect(api.sendFaceSet(list, reply(429, { ok: false, message: 'Too many' }))).rejects.toMatchObject({ status: 429, message: 'Too many' });
      await expect(api.sendFaceSet(list, vi.fn(async () => { throw new TypeError('failed'); }))).rejects.toMatchObject({ status: 0 });
   });

   it('deletes with the token in a header, also when the pictures are already removed', async () => {
      const request = reply(200, { ok: true });
      await api.deleteFaceSet({ faceSetId: ID, deleteToken: TOKEN }, request);
      const [url, options] = request.mock.calls[0];
      expect(options).toMatchObject({ method: 'DELETE', headers: { 'X-Delete-Token': TOKEN } });
      expect(url).not.toContain(TOKEN);
      await api.deleteFaceSet({ faceSetId: ID, deleteToken: TOKEN }, reply(410, { ok: false }));
      await expect(api.deleteFaceSet({ faceSetId: ID, deleteToken: TOKEN }, reply(403, { ok: false }))).rejects.toMatchObject({ status: 403 });
   });
});

describe('join the research: the receipts', () => {
   beforeEach(() => localStorage.clear());

   it('keeps, replaces and removes a receipt', () => {
      expect(receipts.keepReceipt({ faceSetId: ID, deleteToken: TOKEN, status: 'pending' })).toBe(true);
      receipts.keepReceipt({ faceSetId: ID, deleteToken: TOKEN, status: 'deleted' });
      expect(receipts.loadReceipts()).toEqual([{ faceSetId: ID, deleteToken: TOKEN, status: 'deleted' }]);
      receipts.forgetReceipt(ID);
      expect(receipts.loadReceipts()).toEqual([]);
   });

   it('tells when the browser storage does not work', () => {
      const broken = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
      expect(receipts.keepReceipt({ faceSetId: ID, deleteToken: TOKEN }, broken)).toBe(false);
   });

   it('goes in a private link and comes back, with the token after the #', () => {
      const link = new URL(receipts.receiptLink({ faceSetId: ID, deleteToken: TOKEN }, { origin: 'https://ghostmaxxing.vecna.eu', pathname: '/join-research.html' }));
      expect(link.search).toBe('');
      expect(link.pathname).toBe('/join-research.html');
      expect(receipts.receiptFromHash(link.hash)).toEqual({ faceSetId: ID, deleteToken: TOKEN });
      for (const hash of ['', '#receipt=', `#receipt=${ID}`, '#receipt=x.y', '#receipt=%E0%A4%A', '#join-start']) expect(receipts.receiptFromHash(hash)).toBeNull();
   });
});

describe('join the research: the page', () => {
   it('has the English words of i18n.js in the markup, for a browser without JavaScript', () => {
      const page = new DOMParser().parseFromString(readFileSync('join-research.html', 'utf8'), 'text/html');
      const text = page.querySelectorAll('[data-i18n], [data-i18n-html]');
      expect(text.length).toBeGreaterThan(20);
      for (const node of text) {
         const key = node.dataset.i18n || node.dataset.i18nHtml;
         expect(messages[key], key).toBeDefined();
         expect(node.dataset.i18n ? node.textContent : node.innerHTML, key).toBe(messages[key].en);
      }
   });

   it('loads no face-recognition model', () => {
      expect(readFileSync('join-research.html', 'utf8')).not.toMatch(/face-api/);
      for (const name of ['main', 'camera', 'api', 'frames', 'receipts']) expect(readFileSync(`lab-js/join-research/${name}.js`, 'utf8')).not.toMatch(/from '[^']*(config|media)\.js'/);
   });
});
