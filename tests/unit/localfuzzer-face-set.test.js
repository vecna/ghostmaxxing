import { describe, expect, it } from 'vitest';
import faceSet from '../../scripts-dev/localfuzzer/face-set-core.cjs';

/** An imprint as ghostyle-fuzz.cjs writes it, with the private fields that must never be sent. */
function imprint(id, yaw, pitch, extra = {}) {
   return {
      id, t: id * 0.5, frame: id * 15, yaw, pitch, roll: 1.234, bin: [0, 0], width: 1280, height: 720, score: 0.9,
      box: { x: 500, y: 200, width: 200, height: 220 }, sharpness: 100, framePath: `frames/imprint-${String(id).padStart(4, '0')}.png`,
      descriptor: [0.1, 0.2], landmarks68: [[1, 2]], mesh: [[0.1, 0.2, 0.3]], cues: {}, ...extra,
   };
}

describe('localfuzzer face set for the false-positive research', () => {
   it('sends 9 pictures at most, the frontal anchor first, then the most different poses', () => {
      const imprints = [];
      let id = 0;
      for (let yaw = -40; yaw <= 40; yaw += 10) for (let pitch = -20; pitch <= 20; pitch += 10) imprints.push(imprint(id++, yaw, pitch));
      const anchor = imprints.find((imp) => imp.yaw === 0 && imp.pitch === 0);
      const frames = faceSet.selectFrames({ anchorId: anchor.id, imprints });
      expect(frames).toHaveLength(9);
      expect(faceSet.MAX_FRAMES).toBe(9);
      expect(frames[0]).toMatchObject({ file: 'frame-00.jpg', anchor: true, imprintId: anchor.id, yaw: 0, pitch: 0 });
      expect(frames.filter((frame) => frame.anchor)).toHaveLength(1);
      expect(frames.map((frame) => frame.file)).toEqual(['00', '01', '02', '03', '04', '05', '06', '07', '08'].map((n) => `frame-${n}.jpg`));
      // The second picture is a corner of the pose range, not a neighbour of the anchor.
      expect(Math.abs(frames[1].yaw)).toBe(40);
      expect(Math.abs(frames[1].pitch)).toBe(20);
      expect(new Set(frames.map((frame) => `${frame.yaw},${frame.pitch}`)).size).toBe(9);
      expect(faceSet.selectFrames({ anchorId: anchor.id, imprints }, { max: 50 })).toHaveLength(9);
   });

   it('accepts a video with few poses and drops poses that repeat the frontal one', () => {
      const atlas = { anchorId: 0, imprints: [imprint(0, 0, 0), imprint(1, 1, -1), imprint(2, 2, 3), imprint(3, 20, 0)] };
      const frames = faceSet.selectFrames(atlas);
      expect(frames.map((frame) => frame.imprintId)).toEqual([0, 3]);
      expect(faceSet.selectFrames({ anchorId: 0, imprints: [imprint(0, 0, 0)] })).toHaveLength(1);
   });

   it('gives no face set when the frontal face is too small or the atlas is damaged', () => {
      const small = imprint(0, 0, 0, { box: { x: 10, y: 10, width: 40, height: 44 } });
      expect(faceSet.selectFrames({ anchorId: 0, imprints: [small, imprint(1, 20, 0)] })).toEqual([]);
      expect(faceSet.selectFrames({ anchorId: 7, imprints: [imprint(0, 0, 0)] })).toEqual([]);
      expect(faceSet.selectFrames(null)).toEqual([]);
      const outside = imprint(1, 25, 0, { framePath: '../../video/me.mp4' });
      expect(faceSet.selectFrames({ anchorId: 0, imprints: [imprint(0, 0, 0), outside] })).toHaveLength(1);
   });

   it('cuts a square around the face with a border, and pads where the video frame ends', () => {
      const inside = faceSet.cutPlan(imprint(0, 0, 0));
      expect(inside.side).toBe(Math.ceil(220 / faceSet.FACE_SHARE));
      expect(inside.crop.width).toBe(inside.side);
      expect(inside.crop.height).toBe(inside.side);
      expect(inside.pad).toEqual({ x: 0, y: 0 });
      expect(inside.output).toBe(Math.min(512, inside.side));
      // The face is in the centre of the cut.
      expect(Math.abs(inside.crop.x + inside.side / 2 - 600)).toBeLessThanOrEqual(1);
      expect(Math.abs(inside.crop.y + inside.side / 2 - 310)).toBeLessThanOrEqual(1);

      // A selfie: the face fills a narrow frame. The cut is wider than the frame.
      const selfie = faceSet.cutPlan({ width: 480, height: 864, box: { x: 18, y: 239.3, width: 394.7, height: 390.9 } });
      expect(selfie.side).toBe(878);
      expect(selfie.crop.x).toBe(0);
      expect(selfie.crop.width).toBe(480);
      expect(selfie.crop.height).toBeLessThanOrEqual(864);
      expect(selfie.pad.x).toBeGreaterThan(0);
      expect(selfie.pad.x + selfie.crop.width).toBeLessThanOrEqual(selfie.side);
      expect(selfie.pad.y + selfie.crop.height).toBeLessThanOrEqual(selfie.side);
      expect(selfie.output).toBe(512);

      expect(faceSet.cutPlan({ width: 100, height: 100, box: null })).toBeNull();
      expect(faceSet.cutPlan({ width: 1280, height: 720, box: { x: 0, y: 0, width: 0, height: 10 } })).toBeNull();
   });

   it('builds ffmpeg arguments that write one JPEG with no metadata', () => {
      const selfie = faceSet.cutPlan({ width: 480, height: 864, box: { x: 18, y: 239.3, width: 394.7, height: 390.9 } });
      const args = faceSet.ffmpegArgs('/data/job/atlas/frames/imprint-0008.png', selfie, '/data/job/face-set/frame-00.jpg');
      const filter = args[args.indexOf('-vf') + 1];
      expect(filter).toMatch(/^crop=480:\d+:0:\d+,pad=878:878:\d+:\d+:color=0x808080,scale=512:512:flags=lanczos$/);
      expect(args.slice(args.indexOf('-map_metadata'), args.indexOf('-map_metadata') + 2)).toEqual(['-map_metadata', '-1']);
      expect(args).toContain('-bitexact');
      expect(args[args.length - 1]).toBe('/data/job/face-set/frame-00.jpg');
      const plain = faceSet.ffmpegArgs('a.png', { side: 400, crop: { x: 10, y: 20, width: 400, height: 400 }, pad: { x: 0, y: 0 }, output: 400 }, 'b.jpg', 6);
      expect(plain[plain.indexOf('-vf') + 1]).toBe('crop=400:400:10:20');
      expect(plain[plain.indexOf('-q:v') + 1]).toBe('6');
   });

   it('puts only file names and head angles in the manifest', () => {
      const atlas = { anchorId: 0, imprints: [imprint(0, 0.123, -0.456), imprint(1, 25, 5), imprint(2, -25, 5)] };
      const frames = faceSet.selectFrames(atlas);
      const job = { id: '20261201-101010-abcd', label: 'Diana at home', geometryVersion: 2, video: { original: 'Diana.mp4', name: 'diana.mp4' }, atlasDirName: 'Diana_abcd', plan: { preset: 'quick', atlas: { sampleFps: 15, bin: 10, anchorWindow: '0-2' } } };
      const manifest = faceSet.buildManifest({ frames, version: '1.4.0', job, fuzzerResultId: 'A1295F48-FD65-4D11-BB18-34B49D4CCCB4' });
      expect(manifest).toEqual({
         schemaVersion: '1', consentVersion: 'faces-2026-12-v1', consent: true,
         app: { name: 'ghostmaxxing-localfuzzer', version: '1.4.0' },
         method: { geometryVersion: 2, atlas: { sampleFps: 15, bin: 10 } },
         fuzzerResultId: 'a1295f48-fd65-4d11-bb18-34b49d4cccb4',
         frames: [
            { file: 'frame-00.jpg', yaw: 0.12, pitch: -0.46, roll: 1.23, anchor: true },
            { file: 'frame-01.jpg', yaw: frames[1].yaw, pitch: 5, roll: 1.23, anchor: false },
            { file: 'frame-02.jpg', yaw: frames[2].yaw, pitch: 5, roll: 1.23, anchor: false },
         ],
      });
      const json = JSON.stringify(manifest);
      for (const secret of ['Diana', 'diana', 'abcd', 'descriptor', 'mesh', 'landmarks', 'imprint', 'box', '"t"', 'sharpness']) expect(json).not.toContain(secret);
      expect(faceSet.buildManifest({ frames, version: '1.4.0', job }).fuzzerResultId).toBeNull();
   });

   it('refuses a manifest with no anchor, with 10 pictures or with a bad result ID', () => {
      const frames = Array.from({ length: 10 }, (_, i) => ({ file: `frame-${String(i).padStart(2, '0')}.jpg`, yaw: i, pitch: 0, roll: 0, anchor: i === 0 }));
      expect(() => faceSet.buildManifest({ frames, version: '1', job: {} })).toThrow(/9 pictures/);
      expect(() => faceSet.buildManifest({ frames: frames.slice(1, 4), version: '1', job: {} })).toThrow(/frontal/);
      expect(() => faceSet.buildManifest({ frames: [], version: '1', job: {} })).toThrow(/select/);
      expect(() => faceSet.buildManifest({ frames: [{ ...frames[0], file: '../job.json' }], version: '1', job: {} })).toThrow(/name/);
      expect(() => faceSet.buildManifest({ frames: frames.slice(0, 2), version: '1', job: {}, fuzzerResultId: 'me@example.org' })).toThrow(/result ID/);
   });

   it('checks the consent answer of the server and knows one version only', () => {
      const answer = { ok: true, consentVersion: 'faces-2026-12-v1', researchUrl: 'https://ghostmaxxing.vecna.eu/research-false-positives.html', text: ['I send up to 9 pictures.', 'This is the only use.'], limits: { maxFrames: 9, pendingDays: 30, other: 'x' } };
      expect(faceSet.readConsent(answer)).toEqual({ consentVersion: 'faces-2026-12-v1', text: answer.text, researchUrl: answer.researchUrl, limits: { maxFrames: 9, pendingDays: 30 }, supported: true });
      expect(faceSet.readConsent({ ...answer, consentVersion: 'faces-2027-03-v2' }).supported).toBe(false);
      expect(() => faceSet.readConsent({ ...answer, text: [] })).toThrow(/consent text/);
      expect(() => faceSet.readConsent({ ...answer, text: 'I agree' })).toThrow(/consent text/);
      expect(() => faceSet.readConsent({ ...answer, researchUrl: 'javascript:alert(1)' })).toThrow(/web address/);
      expect(() => faceSet.readConsent({ ...answer, researchUrl: undefined })).toThrow(/link/);
      expect(() => faceSet.readConsent(null)).toThrow();
   });

   it('keeps the delete token away from the page', () => {
      const receipt = { faceSetId: 'a1295f48-fd65-4d11-bb18-34b49d4cccb4', deleteToken: 'SECRET-TOKEN-VALUE', status: 'pending', sent: 3 };
      const shown = faceSet.publicReceipt(receipt);
      expect(JSON.stringify(shown)).not.toContain('SECRET');
      expect(shown).toEqual({ faceSetId: receipt.faceSetId, status: 'pending', sent: 3, canDelete: true });
      expect(faceSet.publicReceipt(null)).toBeNull();
      expect(faceSet.isLive(receipt)).toBe(true);
      expect(faceSet.isLive({ ...receipt, status: 'approved' })).toBe(true);
      for (const status of ['deleted', 'rejected', 'expired']) expect(faceSet.isLive({ ...receipt, status })).toBe(false);
      expect(faceSet.isLive({ faceSetId: receipt.faceSetId, status: 'pending' })).toBe(false);
      expect(faceSet.isLive(null)).toBe(false);
   });
});
