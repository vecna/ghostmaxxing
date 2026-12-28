/**
 * @module join-research/frames
 * @description
 * The pictures of a face set from a camera: which head pose the person has,
 * when a picture can be taken, how to cut it, and the manifest for the server.
 *
 * Pure functions, no browser API and no network. The rules of the cut agree
 * with the Ghostyle Fuzzer (`scripts-dev/localfuzzer/face-set-core.cjs`): a
 * unit test compares the two. The server applies its own rules again
 * (`gstmxx-backend`, `lib/face-sets.js`).
 */

/** The consent text version that this page knows. The text comes from the server. */
export const CONSENT_VERSION = 'faces-2026-12-v1';
export const APP_NAME = 'ghostmaxxing-join-research';
export const MAX_FRAMES = 9;
/** Side of a sent picture in pixels, at most. A smaller cut is not made larger. */
export const OUTPUT_SIDE = 512;
/** The server refuses a picture below this side. */
export const MIN_SIDE = 160;
export const MAX_BYTES = 400 * 1024;
/** The face box takes this share of the side of the cut. The rest is the border. */
export const FACE_SHARE = 0.45;
/** Two poses nearer than this, in degrees, are the same pose for the research. */
export const MIN_POSE_GAP = 6;
/** Colour of the border where the cut goes out of the camera image. */
export const PAD_COLOUR = '#808080';

/**
 * The head poses of a face set, in the order of the instructions. `key` is the
 * name that the research uses (`poseClass` in `scripts-dev/false-positives/stats.mjs`):
 * the side of the camera image where the nose points. `side` and `height` are
 * the signs of yaw and pitch. The page shows the camera as a mirror, thus the
 * nose goes to the other side there: `row` and `column` are the place in the
 * 3 x 3 grid of the page.
 */
export const POSES = Object.freeze([
   { key: 'front', side: 0, height: 0 },
   { key: 'right', side: 1, height: 0 },
   { key: 'left', side: -1, height: 0 },
   { key: 'up', side: 0, height: 1 },
   { key: 'down', side: 0, height: -1 },
   { key: 'up-right', side: 1, height: 1 },
   { key: 'up-left', side: -1, height: 1 },
   { key: 'down-right', side: 1, height: -1 },
   { key: 'down-left', side: -1, height: -1 },
].map((pose) => Object.freeze({ ...pose, row: 2 - pose.height, column: 2 - pose.side })));

/** Limits of the frontal picture, in degrees from the camera axis. */
export const FRONT_YAW = 8;
export const FRONT_PITCH = 15;
/** Below this turn from the frontal picture, an axis is "not turned". */
export const STRAIGHT = 8;
/** From this turn on, an axis is "turned". Between the two, the pose has no name. A chin moves less than a head turns. */
export const TURNED_YAW = 12;
export const TURNED_PITCH = 10;
/** Above this turn, the landmarks of the hidden side are not reliable. */
export const TURNED_TOO_FAR = 40;
/** A head is still when the readings of this time stay inside `STILL_DEGREES`. */
export const STILL_MS = 300;
export const STILL_DEGREES = 3;
const STILL_READINGS = 3;

const round = (value, digits = 2) => (Number.isFinite(value) ? Math.round(value * 10 ** digits) / 10 ** digits : null);

/**
 * Head pose from the facial transformation matrix of MediaPipe.
 * The same formula and signs as `scripts-dev/ghostyle-fuzz/fuzz-core.mjs`:
 * yaw > 0 when the nose points to the right of the image, pitch > 0 when the
 * chin goes up, roll > 0 when the head tilts clockwise.
 *
 * @param {ArrayLike<number>} data 16 numbers.
 * @returns {{yaw:number, pitch:number, roll:number}} Degrees.
 */
export function poseFromMatrix(data) {
   const columnMajor = Math.abs(data[14]) >= Math.abs(data[11]);
   const R = (i, j) => (columnMajor ? data[j * 4 + i] : data[i * 4 + j]);
   const deg = 180 / Math.PI;
   const yaw = Math.asin(Math.max(-1, Math.min(1, -R(2, 0)))) * deg;
   const pitch = Math.atan2(R(2, 1), R(2, 2)) * deg;
   const roll = Math.atan2(R(1, 0), R(0, 0)) * deg;
   return { yaw: round(yaw), pitch: round(-pitch), roll: round(-roll) };
}

/**
 * The box around the landmarks of one face, in pixels of the image.
 * @param {Array<{x:number, y:number}>} landmarks Normalised to 0..1.
 * @returns {?{x:number, y:number, width:number, height:number}}
 */
export function faceBox(landmarks, width, height) {
   if (!Array.isArray(landmarks) || !landmarks.length) return null;
   let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
   for (const point of landmarks) {
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
      x0 = Math.min(x0, point.x); x1 = Math.max(x1, point.x);
      y0 = Math.min(y0, point.y); y1 = Math.max(y1, point.y);
   }
   return { x: x0 * width, y: y0 * height, width: (x1 - x0) * width, height: (y1 - y0) * height };
}

/**
 * The square cut around one face. Same rule as the Ghostyle Fuzzer.
 *
 * The cut can go out of the image when the face is near an edge. Then `pad`
 * says where the part of the image goes in the square, and the rest is grey.
 *
 * @returns {?{side:number, crop:object, pad:object, output:number}}
 *   null when the face is too small or the box is not usable.
 */
export function cutPlan({ width, height, box }) {
   const W = Math.floor(width);
   const H = Math.floor(height);
   if (!box || ![box.x, box.y, box.width, box.height, W, H].every(Number.isFinite) || box.width <= 0 || box.height <= 0 || W <= 0 || H <= 0) return null;
   const side = Math.ceil(Math.max(box.width, box.height) / FACE_SHARE);
   if (side < MIN_SIDE) return null;
   const left = Math.round(box.x + box.width / 2 - side / 2);
   const top = Math.round(box.y + box.height / 2 - side / 2);
   const x0 = Math.max(0, left);
   const y0 = Math.max(0, top);
   const x1 = Math.min(W, left + side);
   const y1 = Math.min(H, top + side);
   if (x1 - x0 < 2 || y1 - y0 < 2) return null;
   return {
      side,
      crop: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
      pad: { x: x0 - left, y: y0 - top },
      output: Math.min(OUTPUT_SIDE, side),
   };
}

/**
 * One reading of the camera.
 *
 * @typedef {object} CameraReading
 * @property {?string} problem `no-face`, `more-faces`, `outside` (a part of the
 *   face is out of the image), `far` (the face is too small) or null.
 * @property {object} [pose] The angles of the head, when the face can be measured.
 * @property {object} [box] The face in the image, in pixels.
 * @property {object} [plan] The part of the image to save, when there is no problem.
 */

/**
 * One reading of the camera, from the answer of the FaceLandmarker.
 *
 * @param {object} result The answer of the FaceLandmarker.
 * @param {Array} [result.faceLandmarks]
 * @param {Array} [result.facialTransformationMatrixes]
 * @param {number} width Pixels of the camera image.
 * @param {number} height Pixels of the camera image.
 * @returns {CameraReading}
 */
export function readCamera(result, width, height) {
   const faces = (result && result.faceLandmarks) || [];
   if (!faces.length) return { problem: 'no-face' };
   if (faces.length > 1) return { problem: 'more-faces' };
   const box = faceBox(faces[0], width, height);
   const matrix = result.facialTransformationMatrixes && result.facialTransformationMatrixes[0] && result.facialTransformationMatrixes[0].data;
   if (!box || !matrix || matrix.length !== 16) return { problem: 'no-face' };
   const pose = poseFromMatrix(matrix);
   if (![pose.yaw, pose.pitch, pose.roll].every(Number.isFinite)) return { problem: 'no-face' };
   if (box.x < 0 || box.y < 0 || box.x + box.width > width || box.y + box.height > height) return { problem: 'outside', pose, box };
   const plan = cutPlan({ width, height, box });
   if (!plan) return { problem: 'far', pose, box };
   return { problem: null, pose, box, plan };
}

/** Distance between two head poses in degrees. Roll is not a different pose. */
export const poseGap = (a, b) => Math.hypot(a.yaw - b.yaw, a.pitch - b.pitch);

function sign(turn, turned) {
   const size = Math.abs(turn);
   if (size <= STRAIGHT) return 0;
   if (size < turned || size > TURNED_TOO_FAR) return null;
   return Math.sign(turn);
}

/**
 * The name of a head pose. The frontal picture comes first: the other poses
 * are the turn from it, because a camera above or below the eyes changes the
 * angles of each picture by the same quantity.
 *
 * @param {{yaw:number, pitch:number}} pose
 * @param {?{yaw:number, pitch:number}} front Pose of the frontal picture, or null before it.
 * @returns {?string} A `key` of `POSES`, or null when the pose is between two names.
 */
export function poseKey(pose, front) {
   if (!front) return Math.abs(pose.yaw) <= FRONT_YAW && Math.abs(pose.pitch) <= FRONT_PITCH ? 'front' : null;
   const side = sign(pose.yaw - front.yaw, TURNED_YAW);
   const height = sign(pose.pitch - front.pitch, TURNED_PITCH);
   if (side === null || height === null) return null;
   return POSES.find((item) => item.side === side && item.height === height).key;
}

/**
 * The guide of the camera step. It gets each reading and tells which pose is
 * next and when to take a picture. It accepts the poses in any order after the
 * frontal picture. It takes a picture only when the head is still, because a
 * movement makes the picture less sharp.
 */
export function createGuide() {
   const taken = new Map();
   let still = [];

   const front = () => (taken.has('front') ? taken.get('front') : null);
   const next = () => (POSES.find((pose) => !taken.has(pose.key)) || { key: null }).key;

   return {
      /**
       * @param {CameraReading} reading From `readCamera`.
       * @param {number} now Milliseconds.
       * @returns {{problem:?string, next:?string, current:?string, take:?string}}
       *   `current` is the pose of this reading. `take` is the pose to save now.
       */
      read(reading, now) {
         if (reading.problem) {
            still = [];
            return { problem: reading.problem, next: next(), current: null, take: null };
         }
         const { pose } = reading;
         still = still.filter((item) => poseGap(item.pose, pose) <= STILL_DEGREES);
         still.push({ pose, now });
         const current = poseKey(pose, front());
         const isStill = still.length >= STILL_READINGS && now - still[0].now >= STILL_MS;
         const isNew = current && !taken.has(current) && [...taken.values()].every((item) => poseGap(item, pose) >= MIN_POSE_GAP);
         return { problem: null, next: next(), current, take: isStill && isNew ? current : null };
      },
      /** Record that the picture of this pose is saved. */
      took(key, pose) { taken.set(key, { yaw: pose.yaw, pitch: pose.pitch }); still = []; },
      next,
      get count() { return taken.size; },
      get done() { return taken.size === POSES.length; },
   };
}

/**
 * The manifest that goes to the server with the pictures. It has the head
 * angles of each picture and the version of the consent text. It has no name,
 * no time and no data of the device.
 *
 * @param {{frames:Array<{key:string, yaw:number, pitch:number, roll:?number}>, version:string, consent:boolean}} input
 * @returns {object} The manifest. `frames[i].file` is the file name of `input.frames[i]` in the order of `orderForSend`.
 */
export function buildManifest({ frames, version, consent }) {
   if (consent !== true) throw new Error('consent is necessary');
   if (!Array.isArray(frames) || !frames.length || frames.length > MAX_FRAMES) throw new Error(`a face set has 1 to ${MAX_FRAMES} pictures`);
   if (frames[0].key !== 'front' || frames.filter((frame) => frame.key === 'front').length !== 1) throw new Error('the frontal picture is necessary, and it is the first one');
   return {
      schemaVersion: '1',
      consentVersion: CONSENT_VERSION,
      consent: true,
      app: { name: APP_NAME, version: String(version || '') },
      frames: frames.map((frame, index) => ({
         file: frameFile(index),
         yaw: round(frame.yaw),
         pitch: round(frame.pitch),
         roll: round(frame.roll),
         anchor: index === 0,
      })),
   };
}

/** The name of a picture in the package. The server accepts only this form. */
export const frameFile = (index) => `frame-${String(index).padStart(2, '0')}.jpg`;

/** The order of `POSES`: the frontal picture first. */
export function orderForSend(frames) {
   const place = (frame) => POSES.findIndex((pose) => pose.key === frame.key);
   return [...frames].sort((a, b) => place(a) - place(b));
}
