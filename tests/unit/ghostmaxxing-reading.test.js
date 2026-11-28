import { describe, expect, it } from 'vitest';
import {
   MATCH_THRESHOLD, NEAR_MARGIN, classifyReading, createReadingSmoother, statusForDistance,
} from '../../lab-js/ghostmaxxing/reading.js';

/** A valid 128-value descriptor at a known distance from the zero descriptor. */
function descriptor(distance = 0) {
   const values = new Float32Array(128);
   values[0] = distance;
   return values;
}

describe('reading bands at the 0.60 threshold', () => {
   it('uses 0.60 with the Lab margin for the near band', () => {
      expect(MATCH_THRESHOLD).toBe(0.6);
      expect(NEAR_MARGIN).toBe(0.05);
   });

   it('classifies distances like the other tools', () => {
      const baseline = descriptor(0);
      expect(classifyReading(descriptor(0.3), baseline)).toMatchObject({ status: 'matched' });
      expect(classifyReading(descriptor(0.59), baseline).status).toBe('matched');
      expect(classifyReading(descriptor(0.62), baseline).status).toBe('near');
      expect(classifyReading(descriptor(0.7), baseline).status).toBe('far');
      expect(classifyReading(descriptor(0.3), baseline).distance).toBeCloseTo(0.3, 5);
   });

   it('reports no face and no baseline separately', () => {
      expect(classifyReading(null, descriptor(0))).toEqual({ status: 'absent', distance: null });
      expect(classifyReading(descriptor(0.3), null)).toEqual({ status: 'empty', distance: null });
   });

   it('classifies a smoothed distance with the inclusive threshold', () => {
      expect(statusForDistance(0.6, true)).toBe('matched');
      expect(statusForDistance(0.6001, true)).toBe('near');
      expect(statusForDistance(MATCH_THRESHOLD + NEAR_MARGIN + 0.001, true)).toBe('far');
      expect(statusForDistance(null, true)).toBe('absent');
      expect(statusForDistance(0.2, false)).toBe('empty');
   });
});

describe('createReadingSmoother', () => {
   it('returns the median of the last three samples', () => {
      const smoother = createReadingSmoother();
      expect(smoother.push(0.4)).toBeCloseTo(0.4);
      expect(smoother.push(0.6)).toBeCloseTo(0.5);
      expect(smoother.push(0.9)).toBeCloseTo(0.6);
      expect(smoother.push(0.5)).toBeCloseTo(0.6);
   });

   it('ignores one missed frame and reports no face when most frames have none', () => {
      const smoother = createReadingSmoother();
      smoother.push(0.4);
      smoother.push(0.42);
      expect(smoother.push(null)).toBeCloseTo(0.41);
      expect(smoother.push(null)).toBeNull();
      smoother.reset();
      expect(smoother.push(null)).toBeNull();
      expect(smoother.push(0.3)).toBeNull();
      expect(smoother.push(0.3)).toBeCloseTo(0.3);
   });
});
