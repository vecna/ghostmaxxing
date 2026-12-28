/**
 * @module ghostmaxxing/baseline
 * @description
 * The clean reading of the face that Ghostyle Showroom and Ghostyle Editor
 * compare with. It takes about two seconds: the quality gate and the
 * collector of the Makeup Inspector accept five frames of a face without
 * makeup. The tool then saves it as a face (saved-faces/save.js).
 */
import { createBaselineCollector, createQualityGate } from '../realtime/realtime-capture.js';

const TARGET_SAMPLES = 5;
const MIN_MS = 2000;
const TIMEOUT_MS = 20000;
const MAX_SPREAD = 0.25;
/**
 * Looser than Realtime's gate. Realtime compares a session against its
 * baseline for an hour. Here the person only needs to be roughly centred.
 */
const GATE = {
   minScore: 0.6,
   minBoxWidthRatio: 0.14,
   maxRollDegrees: 15,
   maxYawOffset: 0.25,
   minLuma: 0.1,
   maxLuma: 0.92,
   maxClippedRatio: 0.12,
};
/**
 * Mean luma of the whole frame. Below it, a frame without a clear face is too
 * dark. It is the minimum that the Makeup Inspector accepts for a face. It was
 * compared only with photographs made darker: tutorials/research-to-be-done.md.
 */
const DARK_FRAME_LUMA = 0.18;
const HINTS = {
   detection: 'gx_hint_detection',
   confidence: 'gx_hint_detection',
   landmarks: 'gx_hint_detection',
   scale: 'gx_hint_scale',
   framing: 'gx_hint_framing',
   roll: 'gx_hint_roll',
   yaw: 'gx_hint_yaw',
   underexposed: 'gx_hint_dark',
   overexposed: 'gx_hint_bright',
};

/** What a person can do about a frame that is not good, as a key of i18n.js. */
function hintOf(verdict, gate) {
   const hint = HINTS[verdict.code] ?? 'gx_hint_detection';
   // In a dark room the model finds no face, so there is no face crop to measure.
   return hint === 'gx_hint_detection' && gate.frameLuma() < DARK_FRAME_LUMA ? 'gx_hint_dark' : hint;
}

/**
 * Creates the check of a camera frame: a face is there, and it is sufficiently
 * large, straight, frontal and well lit for a comparison.
 * @param {HTMLVideoElement} video Camera.
 * @returns {function(?object): string} Takes a detection, and gives an empty text for a good frame,
 *   or the key of the hint for the person.
 */
export function createFaceGate(video) {
   const gate = createQualityGate(video, GATE);
   return result => {
      const verdict = gate.evaluate(result);
      return verdict.ok ? '' : hintOf(verdict, gate);
   };
}

/**
 * Creates the collector of the clean reading.
 * @param {HTMLVideoElement} video Camera.
 * @returns {{start: function(): void, cancel: function(): void, offer: function(?object): object}} Collector.
 */
export function createFaceBaseline(video) {
   const gate = createQualityGate(video, GATE);
   const collector = createBaselineCollector({
      targetSamples: TARGET_SAMPLES, minDurationMs: MIN_MS, timeoutMs: TIMEOUT_MS, maxSpread: MAX_SPREAD,
   });
   /** True after a try without sufficient good frames. The next try then says it, until `cancel`. */
   let few = false;
   return {
      start: () => collector.start(),
      cancel() {
         few = false;
         collector.cancel();
      },
      /**
       * Offers the detection of one camera frame.
       * @param {?object} result face-api result of the frame, or null when no face was found.
       * @returns {{status: string, accepted: number, share: number, hint: string, baseline: (object|undefined)}}
       *   `status` is `done` with a `baseline`, `failed` when the time is over, `blocked` when the
       *   frame is not good. `share` is the progress from 0 to 1. `hint` is a key of i18n.js.
       */
      offer(result) {
         const verdict = gate.evaluate(result);
         const progress = collector.offer(verdict, result?.descriptor ?? []);
         let hint = 'gx_hint_hold';
         if (progress.status === 'failed') {
            few = progress.accepted < progress.target;
            hint = few ? 'gx_hint_few' : 'gx_hint_retry';
         } else if (progress.status === 'blocked') {
            hint = hintOf(verdict, gate);
            if (few && hint === 'gx_hint_detection') hint = 'gx_hint_few';
         } else if (progress.status === 'done') {
            few = false;
         }
         return { ...progress, share: progress.accepted / progress.target, hint };
      },
   };
}
