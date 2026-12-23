/**
 * @module ghostmaxxing/occlusion
 * @description
 * Estimates how much of the face is covered, for the makeup guide.
 *
 * MediaPipe FaceLandmarker returns all 478 points even when a hand hides half
 * of the face: it guesses the hidden ones and reports no per-point visibility.
 * The repository vendors no hand model. So this module does not detect hands.
 * It detects CHANGE at the face points:
 *
 *   1. the colour under a subset of mesh points is sampled every frame. Because
 *      the samples follow the mesh, head movement is already compensated;
 *   2. each sample is compared with a slowly updated reference for that point;
 *   3. the median difference over all points is subtracted, which removes a
 *      change of light or exposure that affects the whole face;
 *   4. the points that still differ by more than a tolerance count as covered.
 *
 * Limits, stated plainly:
 *   - a hand with the same colour and brightness as the skin under it changes
 *     little and can be missed;
 *   - turning the head, a moving shadow or a strong reflection change many
 *     points and count as cover;
 *   - fresh paint counts as cover until the reference has absorbed it, which
 *     takes a few seconds (REFERENCE_SETTLE_MS);
 *   - a hand that stays still is absorbed in the same way, and the guide
 *     returns.
 * The tolerance and timings below were chosen by reasoning, not tuned on
 * recordings of people applying makeup.
 */

/** Share of sampled points that must be covered before the guide fades. */
export const OCCLUSION_FADE_AT = 0.2;
/** Share below which the guide may return. Lower than the fade level to avoid flicker. */
export const OCCLUSION_RESTORE_AT = 0.12;
/** Consecutive clear estimates needed before the guide returns. */
export const OCCLUSION_RESTORE_FRAMES = 3;
/** Colour difference (0 to 255 scale, after light compensation) that marks a point as covered. */
export const COLOUR_TOLERANCE = 30;
/** Weight of brightness against the two colour channels in that difference. */
export const LUMA_WEIGHT = 0.6;
/** Time constant with which the reference follows the picture. */
export const REFERENCE_SETTLE_MS = 2500;
/** Width of the reduced frame the samples are read from. */
export const SAMPLE_WIDTH = 160;
/** Every n-th mesh point is sampled. */
export const SAMPLE_STEP = 3;
/** Points of the face mesh without the ten iris points. */
export const FACE_POINT_COUNT = 468;

/**
 * Collects the mesh points that move or change colour on their own (lips and
 * eyes), so that speaking or blinking is not read as cover.
 * @param {?object} topology MediaPipe FaceLandmarker class with its connection lists.
 * @returns {Set<number>} Point indices to leave out.
 */
export function unstablePoints(topology) {
   const excluded = new Set();
   for (const name of ['FACE_LANDMARKS_LIPS', 'FACE_LANDMARKS_LEFT_EYE', 'FACE_LANDMARKS_RIGHT_EYE']) {
      for (const connection of topology?.[name] ?? []) {
         excluded.add(connection.start);
         excluded.add(connection.end);
      }
   }
   return excluded;
}

/**
 * Chooses the mesh points to sample.
 * @param {Set<number>} [excluded] Points to leave out.
 * @param {number} [step] Sampling step.
 * @param {number} [count] Number of mesh points.
 * @returns {number[]} Point indices.
 */
export function samplePoints(excluded = new Set(), step = SAMPLE_STEP, count = FACE_POINT_COUNT) {
   const indices = [];
   for (let index = 0; index < count; index += step) {
      if (!excluded.has(index)) indices.push(index);
   }
   return indices;
}

/**
 * Reads brightness and colour under each chosen mesh point.
 * @param {{data: Uint8ClampedArray, width: number, height: number}} image Reduced camera frame.
 * @param {Array<{x: number, y: number}>} mesh Normalised mesh landmarks.
 * @param {number[]} indices Points to sample.
 * @returns {Float32Array} Y, Cb, Cr per point. NaN marks a point outside the frame.
 */
export function sampleFace(image, mesh, indices) {
   const { data, width, height } = image;
   const samples = new Float32Array(indices.length * 3).fill(Number.NaN);
   for (let n = 0; n < indices.length; n += 1) {
      const point = mesh[indices[n]];
      if (!point) continue;
      const cx = Math.round(point.x * width);
      const cy = Math.round(point.y * height);
      if (cx < 1 || cy < 1 || cx >= width - 1 || cy >= height - 1) continue;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
         for (let dx = -1; dx <= 1; dx += 1) {
            const offset = ((cy + dy) * width + cx + dx) * 4;
            r += data[offset];
            g += data[offset + 1];
            b += data[offset + 2];
         }
      }
      r /= 9;
      g /= 9;
      b /= 9;
      samples[n * 3] = 0.299 * r + 0.587 * g + 0.114 * b;
      samples[n * 3 + 1] = -0.168736 * r - 0.331264 * g + 0.5 * b;
      samples[n * 3 + 2] = 0.5 * r - 0.418688 * g - 0.081312 * b;
   }
   return samples;
}

/** Median of the finite values in a list, or 0 for none. */
function median(values) {
   const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
   if (!sorted.length) return 0;
   const middle = Math.floor(sorted.length / 2);
   return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Estimates the share of sampled points that are covered.
 * @param {?Float32Array} reference Reference samples, as returned by sampleFace.
 * @param {?Float32Array} current Samples of the current frame.
 * @param {object} [options] Tolerances.
 * @param {number} [options.tolerance] Difference that marks a point as covered.
 * @param {number} [options.lumaWeight] Weight of brightness in the difference.
 * @returns {{fraction: number, compared: number}} Covered share (0 to 1) and points compared.
 *   Without a reference the share is 0. Without a current sample (no face mesh) it is 1.
 */
export function estimateOcclusion(reference, current, { tolerance = COLOUR_TOLERANCE, lumaWeight = LUMA_WEIGHT } = {}) {
   if (!current) return { fraction: 1, compared: 0 };
   if (!reference || reference.length !== current.length) return { fraction: 0, compared: 0 };
   const count = current.length / 3;
   const deltas = [[], [], []];
   for (let n = 0; n < count; n += 1) {
      for (let channel = 0; channel < 3; channel += 1) {
         deltas[channel].push(current[n * 3 + channel] - reference[n * 3 + channel]);
      }
   }
   const shift = deltas.map(median);
   let compared = 0;
   let covered = 0;
   for (let n = 0; n < count; n += 1) {
      const dy = deltas[0][n] - shift[0];
      const db = deltas[1][n] - shift[1];
      const dr = deltas[2][n] - shift[2];
      if (!Number.isFinite(dy + db + dr)) continue;
      compared += 1;
      if (Math.sqrt(lumaWeight * dy * dy + db * db + dr * dr) > tolerance) covered += 1;
   }
   return { fraction: compared ? covered / compared : 1, compared };
}

/**
 * Moves the reference towards the current frame.
 * @param {?Float32Array} reference Previous reference, or null to start one.
 * @param {Float32Array} current Samples of the current frame.
 * @param {number} elapsedMs Time since the previous update.
 * @param {number} [settleMs] Time constant.
 * @returns {Float32Array} Updated reference.
 */
export function blendReference(reference, current, elapsedMs, settleMs = REFERENCE_SETTLE_MS) {
   if (!reference || reference.length !== current.length) return Float32Array.from(current);
   const rate = 1 - Math.exp(-Math.max(0, elapsedMs) / settleMs);
   const next = new Float32Array(current.length);
   for (let index = 0; index < current.length; index += 1) {
      const before = reference[index];
      const now = current[index];
      if (!Number.isFinite(now)) next[index] = before;
      else if (!Number.isFinite(before)) next[index] = now;
      else next[index] = before + (now - before) * rate;
   }
   return next;
}

/**
 * Decides whether the guide is shown. It hides as soon as the covered share
 * reaches the fade level and returns after a few clear estimates in a row.
 * @param {object} [options] Levels.
 * @param {number} [options.fadeAt] Share that hides the guide.
 * @param {number} [options.restoreAt] Share below which it may return.
 * @param {number} [options.restoreFrames] Clear estimates needed to return.
 * @returns {{update: Function, reset: Function}} Fade controller.
 */
export function createGuideFade({
   fadeAt = OCCLUSION_FADE_AT,
   restoreAt = OCCLUSION_RESTORE_AT,
   restoreFrames = OCCLUSION_RESTORE_FRAMES,
} = {}) {
   let visible = true;
   let clear = 0;
   return {
      /**
       * Takes one estimate.
       * @param {number} fraction Covered share, 0 to 1.
       * @returns {boolean} Whether the guide is visible.
       */
      update(fraction) {
         if (fraction >= fadeAt) {
            visible = false;
            clear = 0;
         } else if (!visible && fraction <= restoreAt) {
            clear += 1;
            if (clear >= restoreFrames) visible = true;
         } else if (!visible) {
            clear = 0;
         }
         return visible;
      },
      reset() {
         visible = true;
         clear = 0;
      },
   };
}

/**
 * Creates the makeup guide of a live camera: it tells when the Ghostyle must
 * fade, because a hand or a brush covers a part of the face.
 * @param {HTMLVideoElement} video Camera.
 * @returns {object} Guide.
 */
export function createMakeupGuide(video) {
   const canvas = document.createElement('canvas');
   const context = canvas.getContext('2d', { willReadFrequently: true });
   const fade = createGuideFade();
   let indices = null;
   let reference = null;
   let fraction = 0;
   let updatedAt = 0;

   return {
      /** Covered share of the last frame, from 0 to 1. */
      get fraction() { return fraction; },
      /**
       * Chooses the points to sample when the mesh model is ready.
       * @param {object} topology MediaPipe FaceLandmarker class with its connection lists.
       */
      setTopology(topology) { indices = samplePoints(unstablePoints(topology)); },
      /** Forgets the reference, for the start of the makeup. */
      reset() {
         reference = null;
         fraction = 0;
         updatedAt = 0;
         fade.reset();
      },
      /**
       * Takes one camera frame.
       * @param {?Array<{x: number, y: number}>} mesh Mesh of the frame, or null without a face.
       * @param {number} now Time in milliseconds.
       * @returns {boolean} Whether the Ghostyle is visible.
       */
      update(mesh, now) {
         let current = null;
         if (mesh && indices) {
            const width = SAMPLE_WIDTH;
            const height = Math.max(1, Math.round(width * video.videoHeight / video.videoWidth));
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            context.drawImage(video, 0, 0, width, height);
            current = sampleFace(context.getImageData(0, 0, width, height), mesh, indices);
         }
         fraction = estimateOcclusion(reference, current).fraction;
         const visible = fade.update(fraction);
         if (current) {
            reference = blendReference(reference, current, updatedAt ? now - updatedAt : 0);
            updatedAt = now;
         }
         return visible;
      },
   };
}
