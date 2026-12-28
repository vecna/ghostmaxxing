import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const camera = { verdict: null, luma: 0.4 };
vi.mock('../../lab-js/realtime/realtime-capture.js', async original => ({
   ...await original(),
   createQualityGate: () => ({ evaluate: () => camera.verdict, frameLuma: () => camera.luma }),
}));
const { createFaceBaseline, createFaceGate } = await import('../../lab-js/ghostmaxxing/baseline.js');

const GOOD = { ok: true, code: '', reason: '' };
const bad = code => ({ ok: false, code, reason: code });
const FACE = { descriptor: [0, 0] };

/** Offers one frame each half second. */
function offerFor(reading, ms, result = null) {
   let progress;
   for (let time = 0; time < ms; time += 500) {
      vi.advanceTimersByTime(500);
      progress = reading.offer(result);
      if (progress.status === 'failed' || progress.status === 'done') break;
   }
   return progress;
}

describe('clean reading of Ghostyle Showroom and Ghostyle Editor', () => {
   beforeEach(() => {
      vi.useFakeTimers();
      camera.verdict = bad('detection');
      camera.luma = 0.4;
   });
   afterEach(() => vi.useRealTimers());

   test.each(['detection', 'confidence', 'landmarks'])('asks for light when a dark frame has no clear face (%s)', code => {
      const gate = createFaceGate(null);
      camera.verdict = bad(code);
      expect(gate(null)).toBe('gx_hint_detection');
      camera.luma = 0.1;
      expect(gate(null)).toBe('gx_hint_dark');
   });

   test('keeps the other hints in a dark frame, because the face was found', () => {
      const gate = createFaceGate(null);
      camera.luma = 0.1;
      camera.verdict = bad('scale');
      expect(gate(FACE)).toBe('gx_hint_scale');
      camera.verdict = GOOD;
      expect(gate(FACE)).toBe('');
   });

   test('says after a failed try that the good frames were too few, until the reading is cancelled', () => {
      const reading = createFaceBaseline(null);
      reading.start();
      expect(reading.offer(null).hint).toBe('gx_hint_detection');
      expect(offerFor(reading, 30000)).toMatchObject({ status: 'failed', accepted: 0, hint: 'gx_hint_few' });
      reading.start();
      expect(reading.offer(null)).toMatchObject({ status: 'blocked', hint: 'gx_hint_few' });
      camera.luma = 0.1;
      expect(reading.offer(null).hint).toBe('gx_hint_dark');
      camera.luma = 0.4;
      reading.cancel();
      reading.start();
      expect(reading.offer(null).hint).toBe('gx_hint_detection');
   });

   test('says that the reading was not steady only when the good frames are too different', () => {
      const reading = createFaceBaseline(null);
      camera.verdict = GOOD;
      reading.start();
      let progress;
      for (let frame = 0; frame < 5; frame += 1) {
         progress = reading.offer({ descriptor: [frame, 0] });
         vi.advanceTimersByTime(500);
      }
      expect(progress).toMatchObject({ status: 'failed', accepted: 5, hint: 'gx_hint_retry' });
      reading.start();
      expect(offerFor(reading, 5000, FACE).status).toBe('done');
   });
});
