import { describe, expect, it } from 'vitest';
import {
   appendReading,
   classifyRecognition,
   HISTORY_MS,
   readDetections,
   recognitionView,
   SAMPLE_EXPIRY_MS,
} from '../../lab-js/workshop/recognition.js';

/** Creates a descriptor with one varying coordinate for exact boundary checks. */
function descriptor(value) {
   return [value, ...Array(127).fill(0)];
}

const faces = [
   { id: 0, descriptor: descriptor(0) },
   { id: 7, descriptor: descriptor(2) },
];

describe('workshop recognition', () => {
   it.each([
      [0.6, 'matched', 0],
      [0.601, 'near', 0],
      [0.65, 'near', 0],
      [0.66, 'far', 0],
      [1.9, 'matched', 7],
      [1.3, 'far', 7],
      [1, 'far', 0],
   ])('classifies %s as %s and reports the actual candidate ID', (value, status, id) => {
      const verdict = classifyRecognition({ descriptor: descriptor(value), faces });
      expect(verdict).toMatchObject({ status, id });
      expect(verdict.distance).toBeCloseTo(Math.abs(value - faces.find(face => face.id === id).descriptor[0]));
   });

   it('distinguishes an empty archive from frames without a detection', () => {
      expect(classifyRecognition({ descriptor: null, faces: [] })).toEqual({
         status: 'empty', id: null, distance: null,
      });
      expect(classifyRecognition({ descriptor: null, faces })).toEqual({
         status: 'absent', id: null, distance: null,
      });
   });

   it('tells why a frame has no face, also without a saved face', () => {
      for (const archive of [faces, []]) {
         expect(readDetections({ result: null, detection: 'none', faces: archive }).status).toBe('absent');
         expect(readDetections({ result: null, detection: 'no-subject', faces: archive }).status).toBe('noface');
         expect(readDetections({ result: null, detection: 'standard-none', faces: archive }).status).toBe('partial');
      }
      const result = { descriptor: descriptor(1) };
      expect(readDetections({ result, detection: 'approximate', faces })).toEqual({
         status: 'far', id: 0, distance: 1, detection: 'approximate',
      });
      expect(readDetections({ result, detection: 'approximate', faces: [] })).toEqual({
         status: 'empty', id: null, distance: null, detection: 'approximate',
      });
   });

   it('shows where the standard detection found no face without a cut in the segment', () => {
      const result = { descriptor: descriptor(1) };
      const history = ['standard', 'approximate', 'approximate', 'standard', 'approximate', 'standard']
         .reduce((current, detection, index) => appendReading(current, readDetections({ result, detection, faces }), index * 300), null);
      const view = recognitionView(history, 1700);
      expect(view.segments.map(({ status, from, to }) => [status, from, to])).toEqual([['far', 0, 1700]]);
      expect(view.misses.map(({ detection, from, to }) => [detection, from, to])).toEqual([
         ['approximate', 300, 900], ['approximate', 1200, 1500],
      ]);
      // With "No face found" the segment has the stripes itself.
      const lost = appendReading(history, readDetections({ result: null, detection: 'none', faces }), 1800);
      expect(recognitionView(lost, 2000).misses.at(-1).to).toBe(1500);
   });

   it('preserves a same-color ID change, coalesces repeats and clips to a real eight seconds', () => {
      const readings = [
         [100, 0], [1000, 0], [1500, 2], [2800, 2], [4000, null], [5000, null],
         [6000, 0.62], [7000, 0.62], [8000, 0.70], [9000, 0.70],
      ];
      const end = 9200;
      const history = readings.reduce((current, [at, value]) => {
         const reading = classifyRecognition({ descriptor: value === null ? null : descriptor(value), faces });
         return appendReading(current, reading, at);
      }, null);
      const view = recognitionView(history, end);
      expect(view.segments.map(({ status, id, from, to }) => [status, id, from, to])).toEqual([
         ['matched', 0, end - HISTORY_MS, 1500],
         ['matched', 7, 1500, 4000],
         ['absent', null, 4000, 6000],
         ['near', 0, 6000, 8000],
         ['far', 0, 8000, end],
      ]);
      expect(view.reading).toMatchObject({ status: 'far', id: 0 });
   });

   it('leaves a gap after stalled inference and expires all history', () => {
      const red = classifyRecognition({ descriptor: descriptor(0), faces });
      const first = appendReading(null, red, 100);
      const next = appendReading(first, red, 4000);
      expect(recognitionView(first, 3000).reading).toBeNull();
      expect(recognitionView(next, 4100).segments.map(segment => [segment.from, segment.to]))
         .toEqual([[100, 100 + SAMPLE_EXPIRY_MS], [4000, 4100]]);
      expect(recognitionView(next, 20000)).toEqual({ reading: null, segments: [], misses: [] });
   });
});
