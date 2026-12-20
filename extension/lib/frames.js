/**
 * The pictures of a face set from a film: which faces of a captured tab are
 * usable, how to cut each picture, and the manifest for the server.
 *
 * Pure functions, no browser API and no network. The rules agree with the
 * Ghostyle Fuzzer (scripts-dev/localfuzzer/face-set-core.cjs) and the server
 * applies its own rules again (gstmxx-backend, lib/face-sets.js).
 *
 * There is no identity model here. MediaPipe gives the position of a face and
 * the head angles, not the person. The person who uses the extension selects
 * the pictures of one actor. This is deliberate: a face-recognition model
 * that selects the pictures would remove the pictures where the model fails,
 * and the research measures those cases.
 */

/** The popup shows 8 pictures at most. The server accepts 9. */
export const MAX_FRAMES = 8;
/** Faces that wait for a decision in the popup. */
export const MAX_CANDIDATES = 4;
/** Side of a sent picture in pixels, at most. A smaller cut is not made larger. */
export const OUTPUT_SIDE = 512;
/** The server refuses a picture below this side. */
export const MIN_SIDE = 160;
export const MAX_BYTES = 400 * 1024;
/** The face box takes this share of the side of the cut. The rest is the border. */
export const FACE_SHARE = 0.45;
/** Two poses nearer than this, in degrees, are the same pose for the research. */
export const MIN_POSE_GAP = 6;
/** Colour of the border where the cut goes out of the captured image. */
export const PAD_COLOUR = '#808080';
/** Characters of the name of the actor and of the title of the film, at most. */
export const LABEL_MAX = 80;
export const APP_NAME = 'ghostmaxxing-research-extension';
export const SOURCE = 'film';

const round = (value, digits = 2) => (Number.isFinite(value) ? Math.round(value * 10 ** digits) / 10 ** digits : null);

/**
 * Head pose from the facial transformation matrix of MediaPipe.
 * The same formula and signs as scripts-dev/ghostyle-fuzz/fuzz-core.mjs:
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
 * @returns {?{side:number, left:number, top:number, crop:object, pad:object, output:number}}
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
      side, left, top,
      crop: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
      pad: { x: x0 - left, y: y0 - top },
      output: Math.min(OUTPUT_SIDE, side),
   };
}

/**
 * The faces of one captured image, from the answer of the FaceLandmarker.
 *
 * `alone` is false when the centre of a different face is in the cut: the
 * server drops a picture with two faces.
 *
 * @param {{faceLandmarks?:Array, facialTransformationMatrixes?:Array}} result
 * @returns {Array<{box:object, pose:object, plan:?object, alone:boolean}>}
 */
export function readFaces(result, width, height) {
   const landmarks = (result && result.faceLandmarks) || [];
   const matrices = (result && result.facialTransformationMatrixes) || [];
   const faces = [];
   landmarks.forEach((points, index) => {
      const box = faceBox(points, width, height);
      const matrix = matrices[index] && matrices[index].data;
      if (!box || !matrix || matrix.length !== 16) return;
      const pose = poseFromMatrix(matrix);
      if (![pose.yaw, pose.pitch, pose.roll].every(Number.isFinite)) return;
      faces.push({ box, pose, plan: cutPlan({ width, height, box }) });
   });
   for (const face of faces) {
      face.alone = !face.plan || faces.every((other) => {
         if (other === face) return true;
         const cx = other.box.x + other.box.width / 2;
         const cy = other.box.y + other.box.height / 2;
         return cx < face.plan.left || cx > face.plan.left + face.plan.side || cy < face.plan.top || cy > face.plan.top + face.plan.side;
      });
   }
   return faces;
}

/** Distance between two head poses in degrees. Roll is not a different pose. */
export const poseGap = (a, b) => Math.hypot(a.yaw - b.yaw, a.pitch - b.pitch);

/** Share of the area that two boxes have in common, 0 to 1 (intersection over union). */
export function overlap(a, b) {
   const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
   const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
   if (width <= 0 || height <= 0) return 0;
   const common = width * height;
   return common / (a.width * a.height + b.width * b.height - common);
}

/** Two faces at the same place of the image, with this overlap or more, are one face that did not move. */
export const SAME_PLACE = 0.3;

/**
 * Sort the faces of one captured image.
 *
 * A face is `fresh` when it is large enough, alone in its cut, and new:
 *  - its pose is different from each kept picture. The kept pictures are one
 *    actor, and a second picture with the same pose adds nothing.
 *  - it is not a face that waits already: the same pose at the same place.
 *    A different actor can have the same pose, thus the place counts here.
 *
 * @param {Array} faces from readFaces
 * @param {{kept?:Array<{yaw:number, pitch:number}>, waiting?:Array<{yaw:number, pitch:number, box:object}>}} shown
 * @returns {{fresh:Array, small:number, crowded:number, known:number}}
 */
export function sortFaces(faces, { kept = [], waiting = [] } = {}) {
   const out = { fresh: [], small: 0, crowded: 0, known: 0 };
   const seen = waiting.filter(Boolean).map((item) => ({ pose: item, box: item.box }));
   for (const face of faces) {
      if (!face.plan) { out.small += 1; continue; }
      if (!face.alone) { out.crowded += 1; continue; }
      const isKept = kept.some((pose) => poseGap(pose, face.pose) < MIN_POSE_GAP);
      const isWaiting = seen.some((item) => poseGap(item.pose, face.pose) < MIN_POSE_GAP && item.box && overlap(item.box, face.box) >= SAME_PLACE);
      if (isKept || isWaiting) { out.known += 1; continue; }
      seen.push({ pose: face.pose, box: face.box });
      out.fresh.push(face);
   }
   return out;
}

/** A waiting face can be replaced when it is older than this, in milliseconds. */
export const WAITING_MS = 6000;

/**
 * Put new faces in the slots of the popup. A slot keeps its position: a new
 * face goes to an empty slot, or replaces the oldest face when that face has
 * waited long enough. A face that the person looks at does not move.
 *
 * @param {Array<?{since:number}>} slots MAX_CANDIDATES entries, null for an empty slot
 * @param {Array<object>} pictures new faces
 * @param {number} now milliseconds
 * @returns {Array<?object>} the new slots; `since` is set on each new face
 */
export function placeWaiting(slots, pictures, now) {
   const next = Array.from({ length: MAX_CANDIDATES }, (_, index) => slots[index] || null);
   for (const picture of pictures) {
      let target = next.indexOf(null);
      if (target < 0) {
         const oldest = next.reduce((best, item, index) => (item.since < next[best].since ? index : best), 0);
         if (now - next[oldest].since < WAITING_MS) continue;
         target = oldest;
      }
      next[target] = { ...picture, since: now };
   }
   return next;
}

/**
 * The order of the pictures for the server: the most frontal picture first,
 * as the anchor, then from the left pose to the right pose.
 *
 * @param {Array<{yaw:number, pitch:number, roll:?number}>} frames
 * @returns {Array} The same objects with `file` and `anchor`.
 */
export function orderForSend(frames) {
   const list = frames.slice(0, MAX_FRAMES);
   if (!list.length) return [];
   const frontal = (frame) => Math.hypot(frame.yaw, frame.pitch);
   const anchor = list.reduce((best, frame) => (frontal(frame) < frontal(best) ? frame : best), list[0]);
   const rest = list.filter((frame) => frame !== anchor).sort((a, b) => a.yaw - b.yaw || a.pitch - b.pitch);
   return [anchor, ...rest].map((frame, index) => ({ ...frame, file: `frame-${String(index).padStart(2, '0')}.jpg`, anchor: index === 0 }));
}

/** One line of a label: no control characters, single spaces, a length limit. */
export function cleanLabel(value) {
   // eslint-disable-next-line no-control-regex
   return String(value == null ? '' : value).normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LABEL_MAX);
}

/**
 * The manifest that goes to the server with the pictures: the head angles of
 * each picture, the name of the actor and the title of the film. It has no
 * address of the page and no time.
 *
 * @param {{frames:Array, version:string, actor:string, title:string}} input frames from orderForSend
 */
export function buildManifest({ frames, version, actor, title }) {
   if (!Array.isArray(frames) || !frames.length) throw new Error('Select one picture or more.');
   if (frames.length > MAX_FRAMES) throw new Error(`A face set has ${MAX_FRAMES} pictures at most.`);
   if (frames.filter((frame) => frame.anchor).length !== 1) throw new Error('The frontal picture is necessary.');
   const label = { actor: cleanLabel(actor), title: cleanLabel(title) };
   if (!label.actor) throw new Error('Write the name of the actor.');
   if (!label.title) throw new Error('Write the title of the film.');
   return {
      schemaVersion: '1',
      source: SOURCE,
      app: { name: APP_NAME, version: String(version || '') },
      label,
      frames: frames.map((frame) => ({ file: frame.file, yaw: round(frame.yaw), pitch: round(frame.pitch), roll: round(frame.roll), anchor: frame.anchor === true })),
   };
}

/** The bytes of a `data:` address with base64 content. */
export function dataUrlBytes(url) {
   const comma = String(url).indexOf(',');
   if (comma < 0 || !/^data:[^,]*;base64$/.test(String(url).slice(0, comma))) throw new Error('unexpected picture data');
   const text = atob(String(url).slice(comma + 1));
   const bytes = new Uint8Array(text.length);
   for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
   return bytes;
}
