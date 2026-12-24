/** @module workshop/recognition */
import { DETECTION } from '../face-check.mjs';
import { descriptorDistance, isFaceDescriptor } from '../face-descriptor.js';

export const MATCH_THRESHOLD = 0.6;
export const NEAR_MARGIN = 0.05;
export const HISTORY_MS = 8000;
/**
 * How long a reading stays valid. A sample with the approximate detection took
 * up to 1.6 seconds on a computer without a GPU: the next one must arrive first.
 */
export const SAMPLE_EXPIRY_MS = 2500;

/**
 * Result of comparing the current observation with the numbered archive.
 * @typedef {object} RecognitionReading
 * @property {string} status Matched, near, far, absent, noface, partial or empty.
 * @property {?number} id The closest face ID if one can be measured.
 * @property {?number} distance Euclidean distance to that face.
 * @property {string} [detection] The try that found the face, or why there is no face: a value of `DETECTION`.
 */

/**
 * Ordered changes observed over a rolling time window.
 * @typedef {object} RecognitionHistory
 * @property {RecognitionReading} reading Latest observation.
 * @property {number} at Timestamp of the latest observation in milliseconds.
 * @property {object[]} segments Intervals grouped by verdict and face ID.
 * @property {object[]} tries Intervals grouped by detection.
 */

/**
 * Recognition data clipped to the current time window.
 * @typedef {object} RecognitionView
 * @property {?RecognitionReading} reading Current unexpired observation.
 * @property {object[]} segments Visible intervals.
 * @property {object[]} misses Visible intervals where the standard detection found no face, but the verdict does not tell it.
 */

/** The status of a frame without a face, for each result of the detections. */
const NO_FACE_STATUS = Object.freeze({
   [DETECTION.none]: 'absent',
   [DETECTION.noSubject]: 'noface',
   [DETECTION.standardNone]: 'partial',
});

/** The detections that `misses` shows. For the other ones, the verdict is enough. */
const MISSES = new Set([DETECTION.approximate, DETECTION.standardNone]);

/**
 * Classifies one observation against the closest saved face.
 * @param {object} options The current model sample and comparison settings.
 * @param {ArrayLike<number>|null} options.descriptor The detected descriptor, or null if absent.
 * @param {Array<{id: number, descriptor: ArrayLike<number>}>} options.faces The local archive.
 * @param {number} [options.threshold] The inclusive match boundary.
 * @param {number} [options.nearMargin] Distance above threshold treated as near.
 * @returns {RecognitionReading} Verdict and candidate.
 */
export function classifyRecognition({
   descriptor,
   faces,
   threshold = MATCH_THRESHOLD,
   nearMargin = NEAR_MARGIN,
}) {
   if (!faces.length) return { status: 'empty', id: null, distance: null };
   if (!isFaceDescriptor(descriptor)) return { status: 'absent', id: null, distance: null };

   let id = null;
   let distance = Infinity;
   for (const face of faces) {
      if (!isFaceDescriptor(face.descriptor)) continue;
      const candidate = descriptorDistance(descriptor, face.descriptor);
      if (candidate < distance || (candidate === distance && face.id < id)) {
         distance = candidate;
         id = face.id;
      }
   }
   if (id === null) return { status: 'empty', id: null, distance: null };
   const status = distance <= threshold ? 'matched' : distance <= threshold + nearMargin ? 'near' : 'far';
   return { status, id, distance };
}

/**
 * Reads the result of the two detections of one frame. Without a face the
 * status tells why, also when there is no saved face. With a face and no saved
 * face the status is `empty`: there is nothing to compare with.
 * @param {object} options Detections and archive.
 * @param {?object} options.result Detection with a descriptor, or null for no face.
 * @param {string} options.detection Value of `DETECTION`.
 * @param {Array<{id: number, descriptor: ArrayLike<number>}>} options.faces The local archive.
 * @returns {RecognitionReading} Verdict, candidate and detection.
 */
export function readDetections({ result, detection, faces }) {
   const status = NO_FACE_STATUS[detection];
   if (status) return { status, id: null, distance: null, detection };
   return { ...classifyRecognition({ descriptor: result?.descriptor, faces }), detection };
}

/**
 * Prolongs the last interval of a track, or starts a new one.
 * @param {object[]} track Intervals in the order of time.
 * @param {object} value What the new interval shows. An interval with the same values continues.
 * @param {number} from End of the last interval.
 * @param {number} at Time of the observation. After `from`, there is a gap.
 * @returns {object[]} The track without the intervals that are too old.
 */
function prolong(track, value, from, at) {
   const kept = track.filter(interval => interval.to >= at - HISTORY_MS);
   const last = kept.at(-1);
   if (last) kept[kept.length - 1] = { ...last, to: from };
   if (!last || from < at || Object.keys(value).some(key => last[key] !== value[key])) {
      kept.push({ ...value, from: at, to: at });
   }
   return kept;
}

/**
 * Appends a timestamped observation, retaining only the recent timeline.
 * Consecutive readings with the same verdict and ID form one segment. Long
 * breaks between observations remain gaps rather than extending the old verdict.
 * The detections have their own track: a face near the detection threshold
 * changes the detection often, and must not cut the segments.
 * @param {?RecognitionHistory} history Previous history.
 * @param {RecognitionReading} reading Result from readDetections.
 * @param {number} at Monotonic time in milliseconds.
 * @returns {RecognitionHistory} Updated history.
 */
export function appendReading(history, reading, at) {
   if (history && at < history.at) return history;
   const from = history ? Math.min(at, history.at + SAMPLE_EXPIRY_MS) : at;
   return {
      reading,
      at,
      segments: prolong(history?.segments ?? [], { status: reading.status, id: reading.id }, from, at),
      tries: prolong(history?.tries ?? [], { detection: reading.detection }, from, at),
   };
}

/**
 * Clips the scrollback to the current eight-second window and expires stale readings.
 * @param {?RecognitionHistory} history Recorded observations.
 * @param {number} now Monotonic time in milliseconds.
 * @returns {RecognitionView} Current result and visible intervals.
 */
export function recognitionView(history, now) {
   if (!history) return { reading: null, segments: [], misses: [] };
   const start = now - HISTORY_MS;
   const expiresAt = history.at + SAMPLE_EXPIRY_MS;
   const clip = track => track
      .map(interval => ({
         ...interval,
         startedAt: interval.from,
         from: Math.max(interval.from, start),
         to: Math.min(interval === track.at(-1) ? expiresAt : interval.to, now),
      }))
      .filter(interval => interval.to > interval.from);
   return {
      reading: now <= expiresAt ? history.reading : null,
      segments: clip(history.segments),
      misses: clip(history.tries).filter(interval => MISSES.has(interval.detection)),
   };
}
