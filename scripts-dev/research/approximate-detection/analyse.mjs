#!/usr/bin/env node
/**
 * Reads the raw files of measure.cjs and writes results.json: each number of
 * tutorials/research-approximate-detection.md comes from it.
 *
 * Usage: node scripts-dev/research/approximate-detection/analyse.mjs [--output <folder of the raw files>] [--dataset <folder>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
   EYE_LIMIT, MATCH_THRESHOLD, SCORE_THRESHOLDS, STANDARD_THRESHOLD,
   atThreshold, centreInside, confusion, distance, eyeError, overlap, quantile, shareByIdentity, twoPasses, wilson,
} from './stats.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const argument = (name, value) => { const at = process.argv.indexOf(name); return path.resolve(at > 0 ? process.argv[at + 1] : value); };
const RAW = argument('--output', path.join(ROOT, 'experiments/approximate-detection'));
const DATASET = argument('--dataset', path.join(ROOT, '../gstmxx-backend/storage/research/false-positives/v0.1'));
/** The overlap that the report proposes, and the cuts that the sweep tests. */
const IOU_RULE = 0.55;
const IOU_CUTS = Array.from({ length: 15 }, (_, i) => Number((0.1 + i * 0.05).toFixed(2)));

const readLines = (name) => fs.readFileSync(path.join(RAW, `${name}.ndjson`), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const r = (value, digits = 4) => (value === null || value === undefined ? null : Number(value.toFixed(digits)));
const share = (rows, yes, all) => { const s = shareByIdentity(rows, yes, all); return { k: s.k, n: s.n, share: r(s.share), interval: s.interval && s.interval.map((v) => r(v)) }; };
const spread = (values) => ({ n: values.length, min: r(quantile(values, 0)), p05: r(quantile(values, 0.05)), median: r(quantile(values, 0.5)), p95: r(quantile(values, 0.95)), max: r(quantile(values, 1)) });

// ---------------------------------------------------------------------------
// One row for each painted image
// ---------------------------------------------------------------------------

const faces = readLines('faces');
const templates = new Map(faces.filter((f) => f.pose === 'front').map((f) => [f.identity, f.clean[0].descriptor]));

/** What the analysis needs of one detection. `reference` is the clean image: its MediaPipe box and eyes. */
function describe(detection, face, painted) {
   if (!detection) return null;
   const own = distance(detection.descriptor, templates.get(face.identity));
   let nearer = 0;
   for (const [identity, descriptor] of templates) if (identity !== face.identity && distance(detection.descriptor, descriptor) < own) nearer += 1;
   return {
      score: detection.score,
      ...overlap(detection.box, face.mesh),
      centre: centreInside(detection.box, face.mesh),
      width: detection.box[2] / face.mesh[2],
      areaToClean: (detection.box[2] * detection.box[3]) / (face.clean[0].box[2] * face.clean[0].box[3]),
      eyes: detection.five ? eyeError(detection.five, face.five) : null,
      liveIou: painted.mesh ? overlap(detection.box, painted.mesh).iou : null,
      cleanIou: overlap(detection.box, face.clean[0].box).iou,
      own,
      ownClean: distance(detection.descriptor, face.clean[0].descriptor),
      nearer,
   };
}

const painted = faces.flatMap((face) => Object.entries(face.painted).map(([ghostyle, image]) => ({
   identity: face.identity, pose: face.pose, ghostyle, file: face.file,
   mediapipe: image.mesh ? overlap(image.mesh, face.mesh).iou : null,
   mediapipeEyes: image.five ? eyeError(image.five, face.five) : null,
   boxes: image.boxes.map((box) => describe(box, face, image)),
})));
const ids = [...new Set(painted.map((p) => p.ghostyle))];
const onFace = (face) => face.eyes <= EYE_LIMIT;
const follows = (face, cut = IOU_RULE) => face.iou >= cut;

// ---------------------------------------------------------------------------
// 1. Control: the stored measurement of 19 December 2026
// ---------------------------------------------------------------------------

function counts(rows, threshold = 0.1) {
   const read = rows.map((row) => twoPasses(row.boxes, threshold));
   const second = read.filter((x) => x.detection === 'approximate').map((x) => x.face);
   return {
      images: rows.length,
      standard: read.filter((x) => x.detection === 'standard').length,
      approximate: second.length,
      none: read.filter((x) => x.detection === 'none').length,
      medianScore: r(quantile(second.map((f) => f.score), 0.5)),
      scoreTo020: second.filter((f) => f.score <= 0.2).length,
   };
}

const stored = readJson(path.join(DATASET, 'measurements.json'));
const storedIds = Object.keys(stored.images[0].ghostyles);
const storedByFile = new Map(stored.images.map((image) => [image.file, image]));
const storedScores = stored.images.flatMap((image) => Object.values(image.ghostyles)).filter((g) => g.detection === 'weak').map((g) => g.score);
const byFile = new Map(faces.map((f) => [f.file, f]));
const old = readLines('control').flatMap((face) => Object.entries(face.painted).map(([ghostyle, image], i) => {
   const clean = byFile.get(face.file);
   return {
      identity: face.identity, ghostyle, file: face.file, stored: storedByFile.get(face.file).ghostyles[storedIds[i]],
      boxes: image.boxes.map((box) => describe(box, clean, { mesh: null })),
   };
}));
const NAMES = { standard: 'ok', approximate: 'weak', none: 'lost' };
const oldRead = old.map((row) => ({ ...row, ...twoPasses(row.boxes, 0.1) }));
const scoreChange = oldRead.filter((x) => x.face && x.stored.score !== null).map((x) => Math.abs(x.face.score - x.stored.score));
const oldSecond = oldRead.filter((x) => x.detection === 'approximate');
const control = {
   stored: {
      images: stored.images.length * storedIds.length, approximate: storedScores.length, medianScore: r(quantile(storedScores, 0.5)),
      scoreTo020: storedScores.filter((s) => s <= 0.2).length, scoreBelow020: storedScores.filter((s) => s < 0.2).length,
   },
   oldPaint: { ...counts(old), sameResultAsStored: oldRead.filter((x) => NAMES[x.detection] === x.stored.detection).length, largestScoreChange: r(Math.max(...scoreChange), 6) },
   newPaint: counts(painted),
   byGhostyle: ids.map((id) => ({
      id,
      oldPaint: counts(old.filter((x) => x.ghostyle === id)),
      newPaint: counts(painted.filter((x) => x.ghostyle === id)),
   })),
   oldPaintByOverlap: {
      all: share(oldSecond, (x) => follows(x.face)),
      byGhostyle: ids.map((id) => ({ id, ...share(oldSecond.filter((x) => x.ghostyle === id), (x) => follows(x.face)) })),
      score010To020: share(oldSecond.filter((x) => x.face.score <= 0.2), (x) => follows(x.face)),
      standard: share(oldRead.filter((x) => x.detection === 'standard'), (x) => follows(x.face)),
   },
};

// ---------------------------------------------------------------------------
// 2. The reference: clean images, and MediaPipe on the painted images
// ---------------------------------------------------------------------------

const cleanBoxes = faces.map((f) => ({ identity: f.identity, ...overlap(f.clean[0].box, f.mesh), eyes: eyeError(f.clean[0].five, f.five), score: f.clean[0].score }));
const reference = {
   cleanImages: faces.length,
   cleanFound: faces.filter((f) => f.clean[0]?.score > STANDARD_THRESHOLD).length,
   cleanIou: spread(cleanBoxes.map((b) => b.iou)),
   cleanEyes: spread(cleanBoxes.map((b) => b.eyes)),
   mediapipeOnPainted: {
      images: painted.length, found: painted.filter((p) => p.mediapipe !== null).length,
      iou: spread(painted.filter((p) => p.mediapipe !== null).map((p) => p.mediapipe)),
      eyes: spread(painted.filter((p) => p.mediapipeEyes !== null).map((p) => p.mediapipeEyes)),
   },
   eyeHistogram: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75, 1, 2, Infinity].map((from, i, list) => (i + 1 < list.length
      ? { from, to: list[i + 1] === Infinity ? null : list[i + 1], boxes: painted.flatMap((p) => p.boxes).filter((b) => b.eyes >= from && b.eyes < list[i + 1]).length } : null)).filter(Boolean),
};

// ---------------------------------------------------------------------------
// 3. Photos without a person
// ---------------------------------------------------------------------------

const empty = readLines('empty');
const groups = ['no-face', 'face-like'];
const emptyAt = (threshold) => Object.fromEntries(groups.map((group) => {
   const rows = empty.filter((e) => e.group === group);
   const k = rows.filter((e) => atThreshold(e.boxes, threshold).length).length;
   const both = rows.filter((e) => e.mesh && atThreshold(e.boxes, threshold).length).length;
   const accepted = rows.filter((e) => e.mesh && atThreshold(e.boxes, threshold).some((b, i) => i === 0 && overlap(b.box, e.mesh).iou >= IOU_RULE)).length;
   return [group, { n: rows.length, photosWithFace: k, interval: wilson(k, rows.length).map((v) => r(v)), boxes: rows.reduce((sum, e) => sum + atThreshold(e.boxes, threshold).length, 0), withMediapipe: both, withRule: accepted }];
}));
const photos = {
   n: Object.fromEntries(groups.map((g) => [g, empty.filter((e) => e.group === g).length])),
   mediapipe: Object.fromEntries(groups.map((g) => [g, empty.filter((e) => e.group === g && e.mesh).map((e) => e.file)])),
   highestScores: empty.filter((e) => e.boxes.length).map((e) => ({ file: e.file, group: e.group, score: r(e.boxes[0].score), mediapipe: Boolean(e.mesh), iou: e.mesh ? r(overlap(e.boxes[0].box, e.mesh).iou) : null })).sort((a, b) => b.score - a.score),
};

// ---------------------------------------------------------------------------
// 4. Each score threshold
// ---------------------------------------------------------------------------

function thresholdRow(threshold, rows) {
   const read = rows.map((row) => ({ ...row, ...twoPasses(row.boxes, threshold) }));
   const second = read.filter((x) => x.detection === 'approximate');
   const good = (x) => x.face && onFace(x.face);
   return {
      threshold,
      secondTry: second.length,
      secondTryOnFace: share(second, good),
      secondTryAccepted: second.filter((x) => follows(x.face)).length,
      acceptedOffFace: second.filter((x) => follows(x.face) && !good(x)).length,
      rejectedOnFace: second.filter((x) => !follows(x.face) && good(x)).length,
      imagesWithFace: share(read, (x) => Boolean(x.face)),
      imagesWithFaceOnFace: share(read, good),
      matchOnFace: share(second, (x) => x.face.own <= MATCH_THRESHOLD, good),
      matchOffFace: share(second, (x) => x.face.own <= MATCH_THRESHOLD, (x) => !good(x)),
   };
}
const thresholds = SCORE_THRESHOLDS.map((t) => ({ ...thresholdRow(t, painted), empty: emptyAt(t) }));
const thresholdsByGhostyle = ids.map((id) => ({ id, rows: SCORE_THRESHOLDS.map((t) => thresholdRow(t, painted.filter((p) => p.ghostyle === id))) }));

/** Between two thresholds: each score band on its own. */
const bands = [[0.05, 0.1], [0.1, 0.15], [0.15, 0.2], [0.2, 0.3], [0.3, 0.4], [0.4, 0.5], [0.5, 1]].map(([from, to]) => {
   const rows = painted.filter((p) => p.boxes[0] && p.boxes[0].score > from && p.boxes[0].score <= to).map((p) => ({ ...p, face: p.boxes[0] }));
   return { from, to, onFace: share(rows, (x) => onFace(x.face)), byGhostyle: ids.map((id) => ({ id, ...share(rows.filter((x) => x.ghostyle === id), (x) => onFace(x.face)) })) };
});

// ---------------------------------------------------------------------------
// 5. The rule for the overlap
// ---------------------------------------------------------------------------

/** Each image where a face is found at 0.05, with the face that the tool uses. */
const used = painted.filter((p) => p.boxes[0]).map((p) => ({ ...p, face: p.boxes[0] }));
const approximateOnly = used.filter((p) => p.face.score <= STANDARD_THRESHOLD);
const judge = (rows, accept) => confusion(rows.map((x) => ({ accept: accept(x.face), onFace: onFace(x.face) })));
const errors = (c) => c.wronglyAccepted + c.wronglyRejected;
const sweep = (rows) => IOU_CUTS.map((cut) => ({ cut, ...judge(rows, (f) => f.iou >= cut) }));

const identities = [...new Set(painted.map((p) => p.identity))].sort();
const half = new Set(identities.filter((_, i) => i % 2 === 0));
const fine = Array.from({ length: 81 }, (_, i) => Number((0.1 + i * 0.01).toFixed(2)));
const train = approximateOnly.filter((x) => half.has(x.identity));
const test = approximateOnly.filter((x) => !half.has(x.identity));
const trainErrors = fine.map((cut) => ({ cut, errors: errors(judge(train, (f) => f.iou >= cut)) }));
const least = Math.min(...trainErrors.map((x) => x.errors));

const rules = {
   images: approximateOnly.length,
   iou: sweep(approximateOnly),
   liveIou: { cut: IOU_RULE, ...judge(approximateOnly, (f) => f.liveIou !== null && f.liveIou >= IOU_RULE), sameAnswerAsClean: approximateOnly.filter((x) => (x.face.liveIou !== null && x.face.liveIou >= IOU_RULE) === follows(x.face)).length },
   centreInside: judge(approximateOnly, (f) => f.centre),
   anyOverlap: judge(approximateOnly, (f) => f.iou > 0),
   insideHalf: judge(approximateOnly, (f) => f.inside >= 0.5),
   split: {
      identities: [half.size, identities.length - half.size],
      images: [train.length, test.length],
      leastErrorsOnFirstHalf: least,
      cutsWithLeastErrors: trainErrors.filter((x) => x.errors === least).map((x) => x.cut),
      ruleOnSecondHalf: judge(test, (f) => follows(f)),
   },
   /** The proposal, for the second try: which part of the accepted faces is on the face, and which part of the faces on the face it accepts. */
   proposal: [0.05, 0.1, 0.15, 0.2].map((threshold) => {
      const rows = approximateOnly.filter((x) => x.face.score > threshold);
      return {
         threshold,
         acceptedOnFace: share(rows, (x) => onFace(x.face), (x) => follows(x.face)),
         onFaceAccepted: share(rows, (x) => follows(x.face), (x) => onFace(x.face)),
         offFaceRejected: share(rows, (x) => !follows(x.face), (x) => !onFace(x.face)),
      };
   }),
   addedBetween005And010: (() => { const rows = approximateOnly.filter((x) => x.face.score <= 0.1 && follows(x.face)); return share(rows, (x) => onFace(x.face)); })(),
   boxWidth: [['onFace', onFace], ['offFace', (f) => !onFace(f)]].map(([name, is]) => ({ name, partOfMeshWidth: spread(used.filter((x) => x.face.score > 0.1 && is(x.face)).map((x) => x.face.width)) })),
   cleanRejected: cleanBoxes.filter((b) => b.iou < IOU_RULE).length,
   eyeLimits: [0.15, 0.2, 0.25, 0.3, 0.4].map((limit) => ({ limit, ...confusion(approximateOnly.map((x) => ({ accept: follows(x.face), onFace: x.face.eyes <= limit }))) })),
   standard: { images: used.length - approximateOnly.length, onFace: share(used.filter((x) => x.face.score > STANDARD_THRESHOLD), (x) => onFace(x.face)), ...judge(used.filter((x) => x.face.score > STANDARD_THRESHOLD), (f) => follows(f)) },
   standardByGhostyle: ids.map((id) => ({ id, ...share(used.filter((x) => x.face.score > STANDARD_THRESHOLD && x.ghostyle === id), (x) => onFace(x.face)) })),
   /** The rule on all the boxes of the image, not only on the one with the highest score. */
   anotherBox: SCORE_THRESHOLDS.slice(0, 2).map((t) => ({
      threshold: t,
      images: painted.filter((p) => p.boxes[0]?.score > t && !follows(p.boxes[0]) && p.boxes.slice(1).some((b) => b.score > t && follows(b))).length,
      onFace: painted.filter((p) => p.boxes[0]?.score > t && !follows(p.boxes[0]) && p.boxes.slice(1).some((b) => b.score > t && follows(b) && onFace(b))).length,
   })),
   wrongCases: approximateOnly.filter((x) => follows(x.face) !== onFace(x.face)).map((x) => ({ file: x.file, ghostyle: x.ghostyle, score: r(x.face.score), iou: r(x.face.iou), eyes: r(x.face.eyes), distance: r(x.face.own), areaToClean: r(x.face.areaToClean), accepted: follows(x.face) })).sort((a, b) => a.iou - b.iou),
};

// ---------------------------------------------------------------------------
// 6. The distance to the same identity
// ---------------------------------------------------------------------------

const distances = [['onFace', onFace], ['offFace', (f) => !onFace(f)]].map(([name, test_]) => {
   const rows = used.filter((x) => x.face.score > 0.1 && test_(x.face));
   const turned = rows.filter((x) => x.pose !== 'front');
   return {
      name,
      all: spread(rows.map((x) => x.face.own)),
      toCleanImageOfSamePose: spread(rows.map((x) => x.face.ownClean)),
      match: share(rows, (x) => x.face.own <= MATCH_THRESHOLD),
      nearestIsOwn: share(turned, (x) => x.face.nearer === 0),
   };
});
const cleanTurned = faces.filter((f) => f.pose !== 'front').map((f) => ({ identity: f.identity, own: distance(f.clean[0].descriptor, templates.get(f.identity)) }));

/** The four results of a reading, now and with the proposal. */
function outcome(read) {
   const shares = { match: 0, noMatch: 0, none: 0 };
   for (const face of read) { if (!face) shares.none += 1; else if (face.own <= MATCH_THRESHOLD) shares.match += 1; else shares.noMatch += 1; }
   return shares;
}
const readings = ids.map((id) => {
   const rows = painted.filter((p) => p.ghostyle === id);
   const pass = (threshold, rule) => outcome(rows.map((p) => { const { face, detection } = twoPasses(p.boxes, threshold); return rule(face, detection) ? face : null; }));
   return {
      id, images: rows.length,
      now: pass(0.1, (f) => f),
      ruleOnSecondTry: pass(0.1, (f, d) => f && (d === 'standard' || follows(f))),
      ruleOnBoth: pass(0.1, (f) => f && follows(f)),
      ruleOnBothAt005: pass(0.05, (f) => f && follows(f)),
   };
});

// ---------------------------------------------------------------------------
// 7. The check: one pass at 0.05 against the two passes of the tools
// ---------------------------------------------------------------------------

const checkRows = readLines('check').flatMap((c) => {
   const face = byFile.get(c.file);
   return [[c.clean, face.clean], ...Object.entries(c.painted).map(([id, x]) => [x, face.painted[id].boxes])];
});
const agree = (single, boxes, threshold) => {
   const [top] = atThreshold(boxes, threshold);
   if (!single || !top) return { same: !single && !top, score: 0, box: 0, descriptor: 0 };
   return { same: true, score: Math.abs(single.score - top.score), box: Math.max(...single.box.map((v, i) => Math.abs(v - top.box[i]))), descriptor: distance(single.descriptor, top.descriptor) };
};
const check = Object.fromEntries([['standard', 0.5], ['approximate', 0.1]].map(([name, t]) => {
   const rows = checkRows.map(([tools, boxes]) => agree(tools[name], boxes, t));
   return [name, { images: rows.length, facesFound: checkRows.filter(([tools]) => tools[name]).length, sameAnswer: rows.filter((x) => x.same).length, largestScoreChange: Math.max(...rows.map((x) => x.score)), largestBoxChangePx: Math.max(...rows.map((x) => x.box)), largestDescriptorChange: r(Math.max(...rows.map((x) => x.descriptor)), 6) }];
}));

const results = {
   date: new Date().toISOString().slice(0, 10),
   environment: readJson(path.join(RAW, 'faces.environment.json')),
   rule: { iou: IOU_RULE, eyeLimit: EYE_LIMIT, matchThreshold: MATCH_THRESHOLD },
   sample: { identities: identities.length, cleanImages: faces.length, paintedImages: painted.length, detectionsAt005: painted.reduce((sum, p) => sum + p.boxes.length, 0) },
   check, control, reference, photos, thresholds, thresholdsByGhostyle, bands, rules,
   distances: { clean: { all: spread(cleanTurned.map((x) => x.own)), match: share(cleanTurned, (x) => x.own <= MATCH_THRESHOLD) }, painted: distances },
   readings,
};
fs.writeFileSync(path.join(HERE, 'results.json'), `${JSON.stringify(results, null, 1)}\n`);

/** One line for each painted image, for a person who wants to check a case. No descriptor. */
const columns = ['file', 'ghostyle', 'detection', 'score', 'iou', 'iouLive', 'eyes', 'distance', 'boxes'];
fs.writeFileSync(path.join(RAW, 'painted.csv'), `${columns.join(',')}\n${painted.map((p) => {
   const { face, detection } = twoPasses(p.boxes, 0.05);
   return [p.file, p.ghostyle, detection, ...(face ? [face.score, face.iou, face.liveIou, face.eyes, face.own].map((v) => r(v)) : ['', '', '', '', '']), p.boxes.length].join(',');
}).join('\n')}\n`);
process.stdout.write(`${faces.length} clean and ${painted.length} painted images, ${empty.length} photos -> results.json\n`);
