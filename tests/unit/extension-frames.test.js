import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import * as frames from '../../extension/lib/frames.js';
import { poseFromMatrix as fuzzerPose } from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';

const require = createRequire(import.meta.url);
const fuzzer = require('../../scripts-dev/localfuzzer/face-set-core.cjs');

/** A face of the FaceLandmarker answer: a box of landmarks and a rotation about the vertical axis. */
function face(x, y, size, yawDeg = 0, { width = 1280, height = 720 } = {}) {
   const a = (yawDeg * Math.PI) / 180;
   // Column-major rotation about Y, translation z = -40 (the face is in front of the camera).
   const data = [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, -40, 1];
   const corners = [[x, y], [x + size, y], [x, y + size], [x + size, y + size]].map(([px, py]) => ({ x: px / width, y: py / height, z: 0 }));
   return { landmarks: corners, matrix: { data } };
}
const answer = (...faces) => ({ faceLandmarks: faces.map((f) => f.landmarks), facialTransformationMatrixes: faces.map((f) => f.matrix) });

describe('extension face sets: the same rules as the Ghostyle Fuzzer', () => {
   it('uses the constants of the fuzzer, with 8 pictures at most', () => {
      for (const name of ['OUTPUT_SIDE', 'MIN_SIDE', 'MAX_BYTES', 'FACE_SHARE', 'MIN_POSE_GAP']) expect(frames[name], name).toBe(fuzzer[name]);
      expect(frames.MAX_FRAMES).toBe(8);
      expect(frames.MAX_FRAMES).toBeLessThanOrEqual(fuzzer.MAX_FRAMES);
   });

   it('cuts a face with the plan of the fuzzer', () => {
      for (const box of [{ x: 500, y: 200, width: 220, height: 260 }, { x: 5, y: 10, width: 300, height: 280 }, { x: 900, y: 500, width: 400, height: 380 }, { x: 10, y: 10, width: 60, height: 60 }]) {
         const mine = frames.cutPlan({ width: 1280, height: 720, box });
         const theirs = fuzzer.cutPlan({ width: 1280, height: 720, box });
         if (!theirs) { expect(mine).toBeNull(); continue; }
         const { left, top, ...same } = mine;
         expect(same).toEqual(theirs);
         expect(left).toBe(theirs.crop.x - theirs.pad.x);
         expect(top).toBe(theirs.crop.y - theirs.pad.y);
      }
   });

   it('reads the head angles with the formula of the fuzzer', () => {
      for (const yaw of [-40, -7.5, 0, 12, 33]) {
         const { matrix } = face(0, 0, 10, yaw);
         expect(frames.poseFromMatrix(matrix.data)).toEqual(fuzzerPose(matrix.data));
      }
   });
});

describe('extension face sets: faces of a captured tab', () => {
   it('refuses a small face and a face with a second face in its cut', () => {
      const faces = frames.readFaces(answer(face(100, 100, 40), face(500, 200, 200, 10), face(640, 220, 200, -20)), 1280, 720);
      expect(faces).toHaveLength(3);
      expect(faces[0].plan).toBeNull();
      expect(faces[1].alone).toBe(false);
      expect(faces[2].alone).toBe(false);
      const sorted = frames.sortFaces(faces);
      expect(sorted).toMatchObject({ small: 1, crowded: 2, known: 0 });
      expect(sorted.fresh).toEqual([]);
   });

   it('offers two faces that are far from each other', () => {
      const faces = frames.readFaces(answer(face(60, 200, 200, 10), face(980, 200, 200, 10)), 1280, 720);
      expect(faces.every((item) => item.alone)).toBe(true);
      // The same pose at two places: two actors can look the same way.
      expect(frames.sortFaces(faces).fresh).toHaveLength(2);
   });

   it('does not offer a pose that is kept, or a face that waits at the same place', () => {
      const [first] = frames.readFaces(answer(face(500, 200, 200, 10)), 1280, 720);
      const waiting = [{ ...first.pose, box: first.box }];
      const again = frames.readFaces(answer(face(510, 205, 200, 12)), 1280, 720);
      expect(frames.sortFaces(again, { waiting })).toMatchObject({ known: 1, fresh: [] });
      // The same face turned: a new pose.
      const turned = frames.readFaces(answer(face(510, 205, 200, 25)), 1280, 720);
      expect(frames.sortFaces(turned, { waiting }).fresh).toHaveLength(1);
      // The same pose at a different place is offered, but not when a kept picture has the pose.
      const moved = frames.readFaces(answer(face(900, 300, 200, 10)), 1280, 720);
      expect(frames.sortFaces(moved, { waiting }).fresh).toHaveLength(1);
      expect(frames.sortFaces(moved, { kept: [first.pose], waiting: [] })).toMatchObject({ known: 1, fresh: [] });
   });

   it('keeps a waiting face in its slot and replaces only an old one', () => {
      let slots = frames.placeWaiting([], [{ url: 'a' }, { url: 'b' }], 1000);
      expect(slots.map((item) => item && item.url)).toEqual(['a', 'b', null, null]);
      slots[0] = null; // the person kept "a"
      slots = frames.placeWaiting(slots, [{ url: 'c' }, { url: 'd' }, { url: 'e' }], 2000);
      expect(slots.map((item) => item && item.url)).toEqual(['c', 'b', 'd', 'e']);
      // Full, and no face is old: a new face waits for a later capture.
      expect(frames.placeWaiting(slots, [{ url: 'f' }], 3000).map((item) => item.url)).toEqual(['c', 'b', 'd', 'e']);
      // "b" is the oldest and is old enough.
      const later = frames.placeWaiting(slots, [{ url: 'f' }], 1000 + frames.WAITING_MS);
      expect(later.map((item) => item.url)).toEqual(['c', 'f', 'd', 'e']);
      expect(later[1].since).toBe(1000 + frames.WAITING_MS);
   });
});

describe('extension face sets: the package for the server', () => {
   const pictures = [
      { url: 'u1', yaw: 24, pitch: 2, roll: 1 }, { url: 'u2', yaw: -3, pitch: 4, roll: 0 },
      { url: 'u3', yaw: -30, pitch: -8, roll: null }, { url: 'u4', yaw: 2, pitch: -1.2, roll: 3.456 },
   ];

   it('puts the most frontal picture first, as the anchor', () => {
      const ordered = frames.orderForSend(pictures);
      expect(ordered.map((item) => item.url)).toEqual(['u4', 'u3', 'u2', 'u1']);
      expect(ordered.map((item) => item.file)).toEqual(['frame-00.jpg', 'frame-01.jpg', 'frame-02.jpg', 'frame-03.jpg']);
      expect(ordered.map((item) => item.anchor)).toEqual([true, false, false, false]);
      expect(frames.orderForSend(Array.from({ length: 12 }, (_, i) => ({ url: `p${i}`, yaw: i, pitch: 0 })))).toHaveLength(8);
   });

   it('builds a manifest that the server accepts: source film, a label, no address and no time', () => {
      const manifest = frames.buildManifest({ frames: frames.orderForSend(pictures), version: '0.1.0', actor: '  Ada \n Lovelace ', title: 'The\tEngine' });
      expect(manifest).toEqual({
         schemaVersion: '1',
         source: 'film',
         app: { name: 'ghostmaxxing-research-extension', version: '0.1.0' },
         label: { actor: 'Ada Lovelace', title: 'The Engine' },
         frames: [
            { file: 'frame-00.jpg', yaw: 2, pitch: -1.2, roll: 3.46, anchor: true },
            { file: 'frame-01.jpg', yaw: -30, pitch: -8, roll: null, anchor: false },
            { file: 'frame-02.jpg', yaw: -3, pitch: 4, roll: 0, anchor: false },
            { file: 'frame-03.jpg', yaw: 24, pitch: 2, roll: 1, anchor: false },
         ],
      });
      expect(JSON.stringify(manifest)).not.toMatch(/u\d|url|http|box|since/);
      expect(() => frames.buildManifest({ frames: [], version: '1', actor: 'a', title: 't' })).toThrow(/one picture/);
      expect(() => frames.buildManifest({ frames: frames.orderForSend(pictures), version: '1', actor: ' ', title: 't' })).toThrow(/name of the actor/);
      expect(() => frames.buildManifest({ frames: frames.orderForSend(pictures), version: '1', actor: 'a', title: '' })).toThrow(/title of the film/);
      expect(frames.cleanLabel('x'.repeat(200))).toHaveLength(frames.LABEL_MAX);
   });

   it('reads the bytes of a picture and refuses other data', () => {
      expect([...frames.dataUrlBytes('data:image/jpeg;base64,/9j/')]).toEqual([0xff, 0xd8, 0xff]);
      expect(() => frames.dataUrlBytes('https://example.org/a.jpg')).toThrow();
   });
});
