import { describe, expect, it } from 'vitest';
import {
   analyse, dPrime, fpir, histogram, normalCdf, outcome, pca2, quantileSorted, ruleOfThree, searchProbe, summary,
} from '../../scripts-dev/false-positives/stats.mjs';

/** A 4-number descriptor: the identity on one axis, the pose as a small shift. */
function descriptor(identity, shift = 0) {
   const d = [0, 0, 0, 0];
   d[identity] = 1;
   d[3] = shift;
   return d;
}

function fixture() {
   const poses = [{ key: 'front', yaw: 0, pitch: 0 }, { key: 'left', yaw: -20, pitch: 0 }, { key: 'right', yaw: 20, pitch: 0 }];
   const dataset = {
      version: 'test', synthetic: true, poses,
      identities: ['a', 'b', 'c'].map((id) => ({ id, images: Object.fromEntries(poses.map((p) => [p.key, `${id}/${p.key}.jpg`])) })),
   };
   const images = [];
   dataset.identities.forEach((identity, i) => {
      poses.forEach((pose, k) => {
         const clean = descriptor(i, k * 0.1);
         images.push({
            identity: identity.id, pose: pose.key, headPose: { yaw: pose.yaw, pitch: pose.pitch, roll: 0 },
            clean: { detection: 'ok', score: 0.9, descriptor: clean },
            ghostyles: {
               // "swap" paints each face as the next identity; "hide" removes the face of identity a.
               swap: { detection: 'ok', score: 0.9, descriptor: descriptor((i + 1) % 3, k * 0.1) },
               hide: i === 0 ? { detection: 'lost', score: null, descriptor: null } : { detection: 'ok', score: 0.9, descriptor: clean },
            },
         });
      });
   });
   return { dataset, measurements: { tool: 'test', date: '2026-12-19', environment: {}, ghostyles: [{ id: 'swap', name: 'Swap', file: 'x' }, { id: 'hide', name: 'Hide', file: 'y' }], images } };
}

describe('false-positives stats: small functions', () => {
   it('gives the result of a search as the Makeup Lab reports it', () => {
      expect(outcome(null, 0.3)).toBe('noFace');
      expect(outcome(0.7, 0.8)).toBe('noMatch');
      expect(outcome(0.4, 0.8)).toBe('correct');
      expect(outcome(0.55, 0.5)).toBe('wrongPerson');
      expect(outcome(0.7, 0.5)).toBe('wrongPerson');
      expect(outcome(0.55, 0.5, 0.45)).toBe('noMatch');
      expect(outcome(0.6, null)).toBe('correct');
   });

   it('searches a probe in the gallery', () => {
      const templates = [descriptor(0), descriptor(1), descriptor(2)];
      const hit = searchProbe(descriptor(0, 0.1), 0, templates);
      expect(hit.own).toBeCloseTo(0.1, 6);
      expect(hit.others).toHaveLength(2);
      expect(hit.nearer).toBe(0);
      expect(hit.nearestOther).toBeCloseTo(Math.sqrt(2.01), 6);
      const swapped = searchProbe(descriptor(1), 0, templates);
      expect(swapped.nearer).toBe(1);
      expect(swapped.nearestOtherIndex).toBe(1);
      expect(searchProbe(null, 0, templates).own).toBeNull();
   });

   it('relates the false match rate to the gallery size', () => {
      expect(fpir(0, 1000)).toBe(0);
      expect(fpir(0.001, 1000)).toBeCloseTo(1 - 0.999 ** 1000, 12);
      expect(fpir(null, 10)).toBeNull();
      expect(ruleOfThree(4950)).toBeCloseTo(3 / 4950, 12);
   });

   it('summarises and bins distances', () => {
      expect(quantileSorted([1, 2, 3, 4], 0.5)).toBe(2.5);
      const s = summary([0.2, 0.4, null, 0.6]);
      expect(s.n).toBe(3);
      expect(s.median).toBe(0.4);
      expect(summary([]).n).toBe(0);
      const bins = histogram([0.01, 0.59, 0.6, 5], { min: 0, max: 1, step: 0.1 });
      expect(bins).toEqual([1, 0, 0, 0, 0, 1, 1, 0, 0, 1]);
      expect(dPrime({ n: 2, mean: 0.3, sd: 0.1 }, { n: 2, mean: 0.9, sd: 0.1 })).toBe(6);
      expect(normalCdf(0)).toBeCloseTo(0.5, 6);
      expect(normalCdf(-1.96)).toBeCloseTo(0.025, 3);
   });

   it('finds the two main axes of a set of points', () => {
      const rows = [];
      for (let i = -5; i <= 5; i += 1) for (let j = -1; j <= 1; j += 1) rows.push([i, j * 0.5, 0]);
      const { project, shares } = pca2(rows);
      expect(shares[0]).toBeGreaterThan(0.9);
      expect(shares[0] + shares[1]).toBeCloseTo(1, 3);
      expect(Math.abs(project([5, 0, 0])[0])).toBeCloseTo(5, 3);
   });
});

describe('false-positives stats: analyse', () => {
   const { dataset, measurements } = fixture();
   const results = analyse(dataset, measurements, { tool: 'test' });

   it('counts identities, probes and comparisons', () => {
      expect(results.counts.identities).toBe(3);
      expect(results.counts.cleanProbes).toBe(6);
      expect(results.counts.identityPairs).toBe(3);
      expect(results.counts.otherComparisons).toBe(12);
      expect(results.poses[1]).toMatchObject({ key: 'left', measuredYaw: -20, images: 3 });
   });

   it('matches each clean probe with its own identity', () => {
      const at060 = results.clean.thresholds[0];
      expect(at060.outcomes).toEqual({ correct: 6, wrongPerson: 0, noMatch: 0, noFace: 0 });
      expect(at060.falseMatches).toBe(0);
      expect(results.clean.rank1).toBe(1);
      expect(results.extrapolation[0].fmrUpperIfZero).toBe(1);
   });

   it('reports a Ghostyle that moves each face onto another identity as wrong person', () => {
      const swap = results.ghostyles.find((g) => g.id === 'swap');
      expect(swap.thresholds[0].outcomes.wrongPerson).toBe(6);
      expect(swap.rank1).toBe(0);
      expect(swap.paired.movedNearerToAnother).toBe(1);
   });

   it('reports a face that is not found as no face, not as a distance', () => {
      const hide = results.ghostyles.find((g) => g.id === 'hide');
      expect(hide.noFace).toBe(2);
      expect(hide.thresholds[0].outcomes).toEqual({ correct: 4, wrongPerson: 0, noMatch: 0, noFace: 2 });
      expect(hide.thresholds[0].missRate).toBeCloseTo(2 / 6, 4);
   });
});
