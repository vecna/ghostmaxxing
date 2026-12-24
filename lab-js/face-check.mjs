/**
 * @module face-check
 * @description
 * The face check: the two detections and the result of the matching, as one
 * mark. The style is in styles/face-check.css.
 *
 * A tool does the standard detection first (score threshold 0.5). Only when it
 * finds no face, the tool does the approximate detection (score threshold
 * 0.1). The matching needs a face, thus it has a result only after one of the
 * two detections found one.
 *
 * This module has no model in it. The caller gives the two detectors.
 */

/** The values of `data-detection`. */
export const DETECTION = Object.freeze({
   standard: 'standard',
   approximate: 'approximate',
   none: 'none',
   standardNone: 'standard-none',
   noSubject: 'no-subject',
});

/** The statuses of a reading that have a distance. */
const MEASURED = new Set(['matched', 'near', 'far']);

/**
 * Does the standard detection, then the approximate detection if the first
 * found no face.
 *
 * With a score threshold of 0.1 the detector can find a face in an image
 * without a person. A tool that reads a camera gives `seesFace`: a different
 * model that tells if there is a face. The function asks it only when the
 * standard detection finds no face, and before the approximate detection.
 * @param {Function} standard Detector with the standard score threshold.
 * @param {Function} approximate Detector with the low score threshold.
 * @param {*} frame Image, canvas or video.
 * @param {function(*): ?boolean} [seesFace] Tells if a face is in the frame, or null when it cannot tell.
 * @returns {Promise<{result: ?object, detection: string}>} The detection and the try that found it.
 */
export async function detectInTwoPasses(standard, approximate, frame, seesFace = () => true) {
   const first = await standard(frame);
   if (first) return { result: first, detection: DETECTION.standard };
   const seen = seesFace(frame);
   if (seen === null) return { result: null, detection: DETECTION.standardNone };
   if (!seen) return { result: null, detection: DETECTION.noSubject };
   const second = await approximate(frame);
   if (second) return { result: second, detection: DETECTION.approximate };
   return { result: null, detection: DETECTION.none };
}

/**
 * The state of the mark for a reading.
 * @param {object} reading Reading of a tool.
 * @param {string} reading.status matched, near, far, absent, noface, partial, empty or a status without a measurement.
 * @param {?string} [reading.detection] The try that found the face, for a status with a distance and for `empty`.
 * @returns {{detection: ?string, status: ?string}} Values of `data-detection` and `data-status`, or null for none.
 */
export function faceCheckState({ status, detection = null }) {
   if (MEASURED.has(status)) {
      return { detection: detection === DETECTION.approximate ? DETECTION.approximate : DETECTION.standard, status };
   }
   if (status === 'absent') return { detection: DETECTION.none, status: null };
   if (status === 'noface') return { detection: DETECTION.noSubject, status: null };
   // The standard detection found no face, and the tool did not do the approximate detection.
   if (status === 'partial') return { detection: DETECTION.standardNone, status: null };
   // A detection found a face, but there is no saved face to compare with: no matching.
   if (status === 'empty' && (detection === DETECTION.standard || detection === DETECTION.approximate)) {
      return { detection, status: null };
   }
   return { detection: null, status: null };
}

/**
 * The key of the sentence that says the state of the two detections.
 * @param {?string} detection Value of `data-detection`, or null.
 * @returns {string} Key in lab-js/i18n.js.
 */
export function faceCheckLabelKey(detection) {
   return {
      [DETECTION.standard]: 'face_check_standard',
      [DETECTION.approximate]: 'face_check_approximate',
      [DETECTION.none]: 'face_check_none',
      [DETECTION.standardNone]: 'face_check_standard_none',
      [DETECTION.noSubject]: 'face_check_no_subject',
   }[detection] ?? 'face_check_idle';
}

/**
 * Makes the mark: two squares, the line and the circle.
 * @param {Document} doc Document.
 * @param {string} [size] `large`, `medium` or `small`. The default size has no name.
 * @returns {HTMLElement} The mark, without a state.
 */
export function createFaceCheck(doc, size = '') {
   const mark = doc.createElement('span');
   mark.className = 'gm-check' + (size ? ' gm-check--' + size : '');
   mark.setAttribute('role', 'img');
   for (const part of ['pass', 'pass', 'link', 'result']) {
      const node = doc.createElement('span');
      node.className = 'gm-check__' + part;
      mark.append(node);
   }
   return mark;
}

/**
 * Writes a reading on the mark.
 * @param {HTMLElement} mark Element of `createFaceCheck`, or the same markup in a page.
 * @param {object} reading Reading: `status`, `detection`, `distance`.
 * @param {Function} translate The `t` of lab-js/i18n.js.
 * @param {string} [verdict] The words of the result, already translated.
 * @returns {{detection: ?string, status: ?string}} The state that was written.
 */
export function updateFaceCheck(mark, reading, translate, verdict = '') {
   const state = faceCheckState(reading);
   if (state.detection) mark.dataset.detection = state.detection;
   else delete mark.dataset.detection;
   if (state.status) mark.dataset.status = state.status;
   else delete mark.dataset.status;
   const distance = state.status && Number.isFinite(reading.distance) ? reading.distance.toFixed(2) : '';
   mark.querySelector('.gm-check__result').textContent = distance;
   const words = [translate(faceCheckLabelKey(state.detection))];
   if (state.status && verdict) words.push(verdict + (distance ? ' ' + distance : '') + '.');
   const label = words.join(' ');
   mark.setAttribute('aria-label', label);
   mark.title = label;
   return state;
}
