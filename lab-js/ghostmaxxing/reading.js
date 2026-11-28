/** @module ghostmaxxing/reading */
import { classifyRecognition, NEAR_MARGIN } from '../workshop/recognition.js';

/** dlib's documented default distance for "same person", used by Realtime and the fuzzer. */
export const MATCH_THRESHOLD = 0.6;
export { NEAR_MARGIN };

/**
 * Classifies the current descriptor against the clean baseline taken at the start.
 * Statuses and colours are the Lab's: matched, near, far, absent (no face found)
 * and empty (no baseline).
 * @param {?ArrayLike<number>} descriptor Descriptor of the measured frame, or null.
 * @param {?ArrayLike<number>} baseline Descriptor of the clean face, or null.
 * @returns {{status: string, distance: ?number}} Verdict and distance.
 */
export function classifyReading(descriptor, baseline) {
   const faces = baseline ? [{ id: 0, descriptor: baseline }] : [];
   const { status, distance } = classifyRecognition({ descriptor, faces, threshold: MATCH_THRESHOLD });
   return { status, distance };
}

/**
 * Steadies the displayed reading with the median of the last few samples.
 * A frame without a face is kept as a sample, so one missed frame does not
 * switch the box to "no face found".
 * @param {number} [size=3] Samples kept.
 * @returns {{push: Function, reset: Function}} Smoother.
 */
export function createReadingSmoother(size = 3) {
   let samples = [];
   return {
      /**
       * Adds one measurement.
       * @param {?number} distance Distance, or null when no face was found.
       * @returns {?number} Median distance, or null when most samples had no face.
       */
      push(distance) {
         samples = [...samples, Number.isFinite(distance) ? distance : null].slice(-size);
         const found = samples.filter(value => value !== null).sort((a, b) => a - b);
         if (found.length * 2 <= samples.length) return null;
         const middle = Math.floor(found.length / 2);
         return found.length % 2 ? found[middle] : (found[middle - 1] + found[middle]) / 2;
      },
      reset() { samples = []; },
   };
}

/**
 * Classifies an already measured distance, for the smoothed value.
 * @param {?number} distance Median distance, or null for no face.
 * @param {boolean} hasBaseline Whether a clean baseline exists.
 * @returns {string} matched, near, far, absent or empty.
 */
export function statusForDistance(distance, hasBaseline) {
   if (!hasBaseline) return 'empty';
   if (!Number.isFinite(distance)) return 'absent';
   if (distance <= MATCH_THRESHOLD) return 'matched';
   return distance <= MATCH_THRESHOLD + NEAR_MARGIN ? 'near' : 'far';
}

/**
 * Draws the camera frame and the Ghostyle layers in camera coordinates, so the
 * recognition model sees the face with the overlay on it.
 * @param {HTMLVideoElement} video Live camera.
 * @param {HTMLCanvasElement[]} layers Overlay canvases, back to front.
 * @param {HTMLCanvasElement} canvas Target canvas.
 * @returns {HTMLCanvasElement} The target canvas.
 */
export function compositeFrame(video, layers, canvas) {
   const { videoWidth: width, videoHeight: height } = video;
   if (canvas.width !== width) canvas.width = width;
   if (canvas.height !== height) canvas.height = height;
   const context = canvas.getContext('2d');
   context.drawImage(video, 0, 0, width, height);
   for (const layer of layers) {
      if (layer.width && layer.height) context.drawImage(layer, 0, 0, width, height);
   }
   return canvas;
}
