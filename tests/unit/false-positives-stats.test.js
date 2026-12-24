import { describe, expect, it } from 'vitest';
import {
   CALIBRATION_FMR, analyse, dPrime, fpir, histogram, normalCdf, outcome, pca2, quantileSorted, ruleOfThree, searchProbe, summary, thresholdAtFmr,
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

describe('false-positives stats: rules of the engine', () => {
   const { dataset, measurements } = fixture();
   /** The same faces as the output of an ONNX engine: templates of length 1, turned away from the axis of the identity by `angle`. */
   const unit = (angle) => {
      const copy = structuredClone(measurements);
      copy.engine = { id: 'yunet-sface', models: [{ file: 'sface.onnx', sha256: 'abc' }] };
      copy.images.forEach((row) => {
         const i = ['a', 'b', 'c'].indexOf(row.identity);
         const turned = descriptor(i).map((v) => v * Math.cos(angle));
         turned[3] = Math.sin(angle);
         if (row.pose !== 'front') row.clean.descriptor = turned;
      });
      return copy;
   };

   it('uses the rules of face-api for a file with no engine', () => {
      const plain = analyse(dataset, measurements, {});
      expect(plain.engine.id).toBe('face-api');
      expect(plain.matchThreshold).toBe(0.6);
      expect(plain.histogramSpec).toEqual({ min: 0, max: 1.4, step: 0.02 });
      expect(plain.clean.thresholds.map((row) => row.threshold)).toEqual([0.6, 0.55, 0.5, 0.45, 0.4]);
      expect(plain.fmrCurve[0].threshold).toBe(0.3);
      expect(plain.fmrCurve).toHaveLength(61);
   });

   it('gives another result for the same distance when the threshold is not 0.60', () => {
      // An angle of 50 degrees is a distance of 0.845: above 0.60 and below 1.128.
      const file = unit((50 * Math.PI) / 180);
      const sface = analyse(dataset, file, {});
      const { engine, ...noEngine } = file;
      const faceApi = analyse(dataset, noEngine, {});
      expect(sface.clean.own.median).toBeCloseTo(0.8452, 3);
      expect(sface.clean.own).toEqual(faceApi.clean.own);
      expect(sface.matchThreshold).toBe(1.128);
      expect(sface.clean.thresholds[0]).toMatchObject({ threshold: 1.128, outcomes: { correct: 6, wrongPerson: 0, noMatch: 0, noFace: 0 } });
      expect(faceApi.clean.thresholds[0]).toMatchObject({ threshold: 0.6, outcomes: { correct: 0, wrongPerson: 0, noMatch: 6, noFace: 0 } });
      expect(sface.clean.byPose.left.matched).toBe(1);
      expect(faceApi.clean.byPose.left.matched).toBe(0);
      // The threshold has three decimals: it is not a point of the curve, and it has a false match rate too.
      expect(sface.extrapolation[0]).toMatchObject({ threshold: 1.128, fmr: 0 });
      expect(sface.engine.models).toEqual([{ file: 'sface.onnx', sha256: 'abc' }]);
   });

   it('refuses an engine that it does not know', () => {
      expect(() => analyse(dataset, { ...measurements, engine: { id: 'pico' } }, {})).toThrow(/unknown engine pico/);
   });
});

describe('false-positives stats: calibrated threshold', () => {
   it('is the largest threshold with not more than 1 false match in 1000', () => {
      const sorted = Array.from({ length: 3000 }, (_, i) => 0.5 + i * 0.0003);
      const threshold = thresholdAtFmr(sorted);
      const falseMatches = (t) => sorted.filter((d) => d <= t).length;
      expect(falseMatches(threshold)).toBe(3);
      expect(falseMatches(threshold + 0.0003) / sorted.length).toBeGreaterThan(CALIBRATION_FMR);
      // Two persons with the same distance at the limit: both are out.
      const equal = sorted.map((d, i) => (i === 2 || i === 3 ? 0.51234567 : d)).sort((a, b) => a - b);
      expect(equal.filter((d) => d <= thresholdAtFmr(equal)).length / equal.length).toBeLessThanOrEqual(CALIBRATION_FMR);
   });

   it('is not there when the comparisons are too few to see 1 in 1000', () => {
      expect(thresholdAtFmr(Array.from({ length: 999 }, (_, i) => i))).toBeNull();
      const { dataset, measurements } = fixture();
      const { calibration } = analyse(dataset, measurements, {});
      expect(calibration).toMatchObject({ threshold: null, falseMatches: null, on: { faceSet: 'test', synthetic: true, identities: 3, comparisons: 12 } });
      expect(calibration.clean).toEqual({ probes: 6, detected: 1, detectedStandard: 1, first: 1, matched: null });
      // A probe with no face is not first and not matched: "hide" loses the two probes of one person of three.
      expect(calibration.ghostyles.find((row) => row.id === 'hide')).toMatchObject({ probes: 6, detected: 0.6667, first: 0.6667 });
      expect(calibration.ghostyles.find((row) => row.id === 'swap')).toMatchObject({ detected: 1, first: 0 });
   });
});

// ---------------------------------------------------------------------------
// Face sets of real persons: format 2, approximate poses, public numbers only
// ---------------------------------------------------------------------------

import {
   MIN_PUBLIC_CELL, MIN_PUBLIC_IDENTITIES, normaliseDataset, poseClass, publicResults,
} from '../../scripts-dev/false-positives/stats.mjs';

/** A deterministic descriptor of 8 numbers: one axis for each identity, a small shift for the head turn. */
function realDescriptor(identity, turn = 0) {
   const d = new Array(8).fill(0);
   d[identity % 8] = 1 + Math.floor(identity / 8);
   d[(identity + 3) % 8] += turn / 200;
   return d;
}

/** An export as gstmxx-backend writes it: each identity has its own pictures and angles. */
function realFixture(count = 12) {
   const angles = [[0.4, -0.9], [-22, 1], [19, -3], [2, 14], [-1, -15], [-17, 12], [3, 2]];
   const identities = [];
   const images = [];
   for (let i = 0; i < count; i += 1) {
      const id = String(i + 1).padStart(3, '0');
      // Identity 2 has the frontal picture only. Identity 3 has two more. The others have all seven.
      const use = i === 1 ? angles.slice(0, 1) : i === 2 ? angles.slice(0, 3) : angles;
      const frames = use.map(([yaw, pitch], k) => ({ file: `faces/${id}/frame-0${k}.jpg`, yaw, pitch, roll: 0, anchor: k === 0 }));
      identities.push({ id, faceSetId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, linkedResultId: i === 0 ? 'a1295f48-fd65-4d11-bb18-34b49d4cccb4' : null, frames });
      frames.forEach((frame, k) => {
         const clean = realDescriptor(i, Math.hypot(frame.yaw, frame.pitch));
         images.push({
            identity: id, pose: `frame-0${k}`, file: frame.file, headPose: { yaw: frame.yaw + 0.5, pitch: frame.pitch - 0.5, roll: 0 },
            clean: { detection: 'ok', score: 0.9, descriptor: clean },
            ghostyles: { hide: k === 1 ? { detection: 'lost', score: null, descriptor: null } : { detection: 'ok', score: 0.8, descriptor: clean.map((v, n) => (n === 7 ? v + 0.3 : v)) } },
         });
      });
   }
   return {
      dataset: { version: 'v0.2-test', format: 2, synthetic: false, exportedAt: '2026-12-20T10:00:00.000Z', identities },
      measurements: { tool: 'test', date: '2026-12-20', environment: { backend: 'webgl', detector: { inputSize: 416 }, userAgent: 'HeadlessChrome on the-researcher-laptop' }, ghostyles: [{ id: 'hide', name: 'Hide', file: 'ghostyles/hide.js' }], compositesFor: [], images },
   };
}

describe('false-positives stats: face sets of real persons (format 2)', () => {
   it('names a pose from its angles, with a zone where the head is not turned', () => {
      expect(poseClass(0, 0)).toBe('front');
      expect(poseClass(7.9, -7.9)).toBe('front');
      expect(poseClass(-20, 0)).toBe('left');
      expect(poseClass(20, 3)).toBe('right');
      expect(poseClass(2, 12)).toBe('up');
      expect(poseClass(-1, -12)).toBe('down');
      expect(poseClass(-15, 10)).toBe('up-left');
      expect(poseClass(15, -10)).toBe('down-right');
   });

   it('gives the two formats one shape', () => {
      const { dataset } = fixture();
      const one = normaliseDataset(dataset);
      expect(one.format).toBe(1);
      expect(one.identities[0]).toEqual({ id: 'a', template: 'front', images: [
         { key: 'front', file: 'a/front.jpg', pose: 'front', yaw: 0, pitch: 0 },
         { key: 'left', file: 'a/left.jpg', pose: 'left', yaw: -20, pitch: 0 },
         { key: 'right', file: 'a/right.jpg', pose: 'right', yaw: 20, pitch: 0 },
      ] });
      const two = normaliseDataset(realFixture().dataset);
      expect(two).toMatchObject({ format: 2, synthetic: false, version: 'v0.2-test' });
      expect(two.identities[0].template).toBe('frame-00');
      expect(two.identities[0].images.map((img) => img.pose)).toEqual(['front', 'left', 'right', 'up', 'down', 'up-left', 'front']);
      expect(two.identities[1].images).toHaveLength(1);
      expect(two.poses.map((p) => p.key)).toEqual(['front', 'left', 'right', 'up', 'down', 'up-left']);
      // The private ids of the export are not copied.
      expect(JSON.stringify(two)).not.toContain('00000000-0000-4000');
      expect(JSON.stringify(two)).not.toContain('a1295f48');
   });

   it('refuses a face set that is not well formed', () => {
      const broken = (change) => { const { dataset } = realFixture(3); change(dataset); return () => normaliseDataset(dataset); };
      expect(broken((d) => { d.identities[0].frames[0].anchor = false; })).toThrow(/frontal anchor/);
      expect(broken((d) => { d.identities[0].frames[1].anchor = true; })).toThrow(/frontal anchor/);
      expect(broken((d) => { d.identities[0].frames[1].file = '../../etc/passwd'; })).toThrow(/plain path/);
      expect(broken((d) => { d.identities[0].frames[1].file = '/etc/passwd'; })).toThrow(/plain path/);
      expect(broken((d) => { d.identities[0].frames = []; })).toThrow(/1 to 9/);
      expect(broken((d) => { d.identities[0].frames = Array.from({ length: 10 }, (_, k) => ({ file: `faces/001/frame-${k}.jpg`, yaw: k, pitch: 0, anchor: k === 0 })); })).toThrow(/1 to 9/);
      expect(broken((d) => { d.identities[1].id = d.identities[0].id; })).toThrow(/twice/);
      expect(broken((d) => { delete d.identities[0].frames[1].yaw; })).toThrow(/head angles/);
      expect(broken((d) => { d.identities = []; })).toThrow(/no identities/);
   });

   const { dataset, measurements } = realFixture();
   const results = analyse(dataset, measurements, { tool: 'test' });

   it('uses the frontal picture as the template and each other picture as a probe', () => {
      expect(results.counts).toMatchObject({ identities: 12, enrolled: 12, images: 1 + 3 + 10 * 7, cleanProbes: 0 + 2 + 10 * 6, identityPairs: 66, posesPerIdentity: null });
      expect(results.counts.imagesPerIdentity).toEqual({ min: 1, median: 7, max: 7 });
      expect(results.dataset).toEqual({ version: 'v0.2-test', synthetic: false, format: 2, exportedAt: '2026-12-20T10:00:00.000Z' });
      // An identity with the frontal picture only is in the gallery: each probe has 11 other templates.
      expect(results.counts.otherComparisons).toBe(62 * 11);
      expect(results.clean.thresholds[0].outcomes.correct).toBe(62);
      expect(results.clean.rank1).toBe(1);
   });

   it('groups the probes by the name of the pose and by the head turn from the template', () => {
      expect(Object.keys(results.clean.byPose)).toEqual(['front', 'left', 'right', 'up', 'down', 'up-left']);
      expect(results.clean.byPose.left.probes).toBe(11);
      expect(results.clean.byPose.front.probes).toBe(10); // a second picture near the frontal one
      expect(results.clean.byPose.up.probes).toBe(10);
      expect(results.clean.byTurn.map((bin) => [bin.from, bin.to, bin.probes])).toEqual([[0, 10, 10], [10, 20, 31], [20, 30, 21], [30, null, 0]]);
      const left = results.poses.find((p) => p.key === 'left');
      expect(left).toMatchObject({ targetYaw: null, declaredYaw: -22, measuredYaw: -21.5, images: 11 });
      expect(results.poses.find((p) => p.key === 'front').images).toBe(12 + 10);
   });

   it('pairs each painted probe with the clean picture of the same person and pose', () => {
      const hide = results.ghostyles[0];
      expect(hide.noFace).toBe(11); // the "left" picture of each identity that has one
      expect(hide.byPose.left).toMatchObject({ probes: 11, noFace: 11 });
      expect(hide.paired.n).toBe(62 - 11);
      expect(hide.paired.samePose.median).toBeCloseTo(0.3, 6);
   });

   it('says which measurement is missing when the face set changed after the measurement', () => {
      const stale = { ...measurements, images: measurements.images.filter((row) => row.identity !== '005') };
      expect(() => analyse(dataset, stale, {})).toThrow(/005\/frame-00.*Run measure again/);
      // A person who is not in the face set any more is not in the results, also when old rows are there.
      const smaller = { ...dataset, identities: dataset.identities.filter((identity) => identity.id !== '005') };
      const after = analyse(smaller, measurements, {});
      expect(after.counts.identities).toBe(11);
      expect(JSON.stringify(after.perIdentity)).not.toContain('"005"');
   });

   it('publishes sums and rates only', () => {
      const open = publicResults(results);
      expect(open.public).toBe(true);
      expect(open.counts.identities).toBe(12);
      expect(open.clean.thresholds[0].outcomes.correct).toBe(62);
      expect(open.ghostyles[0].noFaceRate).toBe(results.ghostyles[0].noFaceRate);
      expect(open.fmrCurve).toEqual(results.fmrCurve);
      expect(open.engine.id).toBe('face-api');
      for (const key of ['perIdentity', 'map', 'compositesFor', 'calibration']) expect(open).not.toHaveProperty(key);
      const text = JSON.stringify(open);
      for (const secret of ['frame-0', 'faceSetId', 'linkedResultId', '00000000-0000-4000', 'a1295f48', 'nearestTemplateId', 'descriptor', 'researcher-laptop', 'faces/']) expect(text).not.toContain(secret);
      // No list in the public file has one entry for each person or each picture.
      const lists = [];
      (function walk(value, where) {
         if (Array.isArray(value)) { lists.push([where, value.length]); value.forEach((item, i) => walk(item, `${where}[${i}]`)); } else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, `${where}.${k}`);
      }(open, ''));
      const perPerson = lists.filter(([where, length]) => [12, 62, 74].includes(length) && !/histogram|Histogram|fmrCurve/.test(where));
      expect(perPerson).toEqual([]);
   });

   it('shows only the size of a small group in the public file', () => {
      const open = publicResults(results);
      // 31 probes at 10-20 degrees: shown. No probe at 30 degrees or more: the size only.
      expect(open.clean.byTurn[1].own.median).toBe(results.clean.byTurn[1].own.median);
      expect(open.clean.byTurn[3]).toEqual({ from: 30, to: null, probes: 0, suppressed: true });
      expect(MIN_PUBLIC_CELL).toBe(5);
      const few = realFixture(12);
      // Only three persons look up-left.
      few.dataset.identities.forEach((identity, i) => { if (i > 5) identity.frames = identity.frames.filter((frame) => !(frame.yaw === -17)); });
      few.measurements.images = few.measurements.images.filter((row) => !(Number(row.identity) > 6 && row.pose === 'frame-05'));
      few.dataset.identities.forEach((identity) => { identity.frames.forEach((frame, k) => { frame.file = frame.file.replace(/frame-0\d/, `frame-0${k}`); }); });
      few.measurements.images = [];
      few.dataset.identities.forEach((identity, i) => identity.frames.forEach((frame, k) => {
         const clean = realDescriptor(i, Math.hypot(frame.yaw, frame.pitch));
         few.measurements.images.push({ identity: identity.id, pose: `frame-0${k}`, headPose: { yaw: frame.yaw, pitch: frame.pitch, roll: 0 }, clean: { detection: 'ok', score: 0.9, descriptor: clean }, ghostyles: { hide: { detection: 'ok', score: 0.9, descriptor: clean } } });
      }));
      const small = publicResults(analyse(few.dataset, few.measurements, {}));
      expect(small.clean.byPose['up-left']).toEqual({ probes: 4, suppressed: true });
      expect(small.poses.find((p) => p.key === 'up-left')).toEqual({ key: 'up-left', images: 4, suppressed: true });
      expect(small.clean.byPose.left.own.n).toBe(11);
   });

   it('gives no public file for a small number of persons', () => {
      const few = realFixture(MIN_PUBLIC_IDENTITIES - 1);
      const privateResults = analyse(few.dataset, few.measurements, {});
      expect(privateResults.counts.identities).toBe(9);
      expect(() => publicResults(privateResults)).toThrow(/fewer than 10/);
   });

   it('adds the map only on request, with no key of a picture and in another order', () => {
      const withMap = publicResults(results, { map: true });
      expect(withMap.map.clean).toHaveLength(12);
      expect(withMap.map.clean.every((identity) => Array.isArray(identity.poses))).toBe(true);
      expect(JSON.stringify(withMap.map)).not.toContain('frame-');
      const fronts = (list) => list.map((identity) => JSON.stringify(identity.front));
      const original = results.map.clean.map((identity, i) => JSON.stringify(identity[results.map.templateKeys[i]]));
      expect(fronts(withMap.map.clean).slice().sort()).toEqual(original.slice().sort());
      expect(fronts(withMap.map.clean)).not.toEqual(original);
      expect(withMap.map.clean.reduce((sum, identity) => sum + identity.poses.length, 0)).toBe(62);
   });
});
