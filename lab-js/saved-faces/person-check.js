/**
 * @module saved-faces/person-check
 * @description
 * Tells if the person in front of the camera is the person of the face in use.
 *
 * A tool that compares with one face shows "No match" for a good Ghostyle, and
 * also for a different person who sits down. The distance cannot tell the two
 * cases apart. Thus the tool looks at the camera picture without a Ghostyle,
 * before it gives a result: a person without makeup must match the face in
 * use. If not, the tool asks (saved-faces/question.js).
 *
 * A person who does not look at the camera gives no answer. The tool then says
 * what to do (`hint`), and does not show a good result.
 *
 * The rule: the median distance of three good frames, above the match
 * threshold. On videos of four persons without makeup it found a different
 * person in 315 of 315 cases, and it was wrong for the same person in 0 of 85.
 * One frame was not sufficient: 332 of 339, and wrong in 1 of 93.
 *
 * Real makeup can also give a large distance. Do not use the check while a
 * person applies real makeup.
 */
import { descriptorDistance } from '../face-descriptor.js';
import { MATCH_THRESHOLD } from '../workshop/recognition.js';

/** Good frames for one answer. */
const FRAMES = 3;
/** Shortest time between two frames, so that they are not the same picture. */
const FRAME_MS = 200;
/** Without sufficient good frames in this time, the tool shows the readings that are not a good result. */
const WAIT_MS = 4000;
/** The person can change while nobody is in the frame. */
const ABSENCE_MS = 1500;
/** The same, after a person said "It is me". */
const TRUSTED_ABSENCE_MS = 15000;
/** Two persons can also change places without an empty frame. */
const REPEAT_MS = 10000;
/** After a frame that is not good, the repeated look does not wait for the full time again. */
const RETRY_MS = 1000;

const median = values => [...values].sort((a, b) => a - b)[values.length >> 1];

/**
 * Creates the check. The states are `off`, `checking`, `same`, `different` and
 * `trusted`: the person said that the face is the right one.
 * @param {function(?object): string} gate Gives an empty text for a detection that is good for a
 *   comparison, or the key of a hint for the person (`createFaceGate` of ghostmaxxing/baseline.js).
 * @param {{once: boolean}} [options] `once` stops after the first answer `same`.
 * @returns {object} The check.
 */
export function createPersonCheck(gate, { once = false } = {}) {
   let state = 'off';
   let reference = null;
   let distances = [];
   let startedAt = 0;
   let lastFrame = -Infinity;
   let absentSince = null;
   let hint = '';

   function restart(now) {
      state = 'checking';
      distances = [];
      startedAt = now;
   }

   return {
      get state() { return state; },
      /** Key of the hint for the last frame, or an empty text for a good frame. */
      get hint() { return hint; },
      /**
       * Starts with a face that was saved before.
       * @param {ArrayLike<number>} descriptor Descriptor of the face in use.
       * @param {number} now Time in milliseconds.
       */
      begin(descriptor, now) {
         reference = descriptor;
         absentSince = null;
         restart(now);
      },
      /**
       * The tool took the face now, thus the person is the right one.
       * @param {ArrayLike<number>} descriptor Descriptor of the new face.
       * @param {number} now Time in milliseconds.
       */
      taken(descriptor, now) {
         reference = descriptor;
         absentSince = null;
         state = once ? 'off' : 'same';
         lastFrame = now;
      },
      /** The person said "It is me", or started real makeup. */
      trust() { if (state !== 'off') state = once ? 'off' : 'trusted'; },
      /** Ends the check. */
      stop() { state = 'off'; },
      /**
       * Tells if the check needs a detection of the camera picture without a Ghostyle.
       * @param {number} now Time in milliseconds.
       * @param {boolean} present Whether a face is in the frame.
       * @returns {boolean} The tool must call `offer`.
       */
      due(now, present) {
         if (state === 'off') return false;
         if (!present) {
            absentSince ??= now;
            return false;
         }
         const absence = absentSince === null ? 0 : now - absentSince;
         absentSince = null;
         if (state === 'same' && absence >= ABSENCE_MS) restart(now);
         if (state === 'trusted' && absence >= TRUSTED_ABSENCE_MS) restart(now);
         if (state === 'trusted') return false;
         return now - lastFrame >= (state === 'same' ? REPEAT_MS : FRAME_MS);
      },
      /**
       * Takes a detection of the camera picture without a Ghostyle.
       * @param {?object} result Standard detection with a descriptor, or null.
       * @param {number} now Time in milliseconds.
       * @returns {string} The state.
       */
      offer(result, now) {
         lastFrame = now;
         hint = gate(result);
         if (hint || !result?.descriptor) {
            if (state === 'same') lastFrame -= REPEAT_MS - RETRY_MS;
            return state;
         }
         const distance = descriptorDistance(result.descriptor, reference);
         if (state === 'same') {
            // One frame is not an answer. It is sufficient to look again.
            if (distance <= MATCH_THRESHOLD) return state;
            restart(now);
         }
         distances = [...distances, distance].slice(-FRAMES);
         if (distances.length < FRAMES) return state;
         if (median(distances) > MATCH_THRESHOLD) state = 'different';
         else state = once ? 'off' : 'same';
         return state;
      },
      /**
       * Tells if the tool must not show a result now.
       * @param {number} now Time in milliseconds.
       * @returns {boolean} Wait for the answer, or for the person.
       */
      blocks: now => state === 'different' || (state === 'checking' && now - startedAt < WAIT_MS),
   };
}
