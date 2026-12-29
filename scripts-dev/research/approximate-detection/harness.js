/**
 * @module research/approximate-detection/harness
 * @description
 * Browser side of measure.cjs. Exposes `window.ad`:
 *
 *   init    load face-api, MediaPipe FaceLandmarker, the renderer and the Ghostyles
 *   face    one image of a face: clean, then with each Ghostyle painted on it
 *   photo   one photo without a person
 *   check   the two passes of the tools on the same painted images, to compare
 *   control one image of a face, painted by the code of 19 December 2026
 *
 * The detector runs one time for each image, with the score threshold of
 * `init` (0.05), and the page returns each box. stats.mjs calculates the higher
 * thresholds from these boxes. A Ghostyle is painted as in
 * scripts-dev/false-positives/harness.js: with the mesh of the clean image and
 * the renderer of the tools.
 */

import {
   APPROXIMATE_DETECTOR_OPTIONS,
   DETECTOR_OPTIONS,
   MEDIAPIPE_FACE_LANDMARKER_URL,
   MEDIAPIPE_WASM_URL,
   MODEL_URLS,
} from '../../../lab-js/config.js';
import { FaceLandmarker, FilesetResolver } from '../../../lab-js/vendor/tasks-vision@0.10.35.js';
import { createUvRenderer } from '../../../lab-js/ghostyle3d-uv-renderer.js';
import { parseGhostyle } from '../../../lab-js/ghostyle-format.mjs';
import { poseFromMatrix, round } from '../../ghostyle-fuzz/fuzz-core.mjs';

const S = { landmarker: null, renderer: null, ghostyles: [], options: null, old: null };

async function loadCanvas(url) {
   const response = await fetch(url);
   if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
   const bitmap = await createImageBitmap(await response.blob());
   const canvas = document.createElement('canvas');
   canvas.width = bitmap.width;
   canvas.height = bitmap.height;
   canvas.getContext('2d', { willReadFrequently: true }).drawImage(bitmap, 0, 0);
   bitmap.close();
   return canvas;
}

/** The middle of two points. */
const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/**
 * Five points in pixels: the eye on the left of the image, the other eye, the
 * nose, the two corners of the mouth. An eye is the middle of its two corners.
 * The two models have different points, and these five are the same place.
 */
const fivePoints = (at, [a, b, c, d, nose, left, right]) =>
   [middle(at(a), at(b)), middle(at(c), at(d)), at(nose), at(left), at(right)].map((p) => p.map((v) => round(v, 2)));
const MEDIAPIPE_POINTS = [33, 133, 362, 263, 1, 61, 291];
const FACE_API_POINTS = [36, 39, 42, 45, 30, 48, 54];

/** The MediaPipe mesh, its box in pixels as [x, y, width, height], and the head pose. Null when there is no face. */
function mediapipe(canvas) {
   const result = S.landmarker.detect(canvas);
   const points = result.faceLandmarks && result.faceLandmarks[0];
   if (!points) return null;
   const matrix = result.facialTransformationMatrixes && result.facialTransformationMatrixes[0];
   const xs = points.map((p) => p.x * canvas.width);
   const ys = points.map((p) => p.y * canvas.height);
   const x = Math.min(...xs);
   const y = Math.min(...ys);
   return {
      points: points.map((p) => ({ x: p.x, y: p.y, z: p.z })),
      box: [x, y, Math.max(...xs) - x, Math.max(...ys) - y].map((v) => round(v, 2)),
      five: fivePoints((i) => [xs[i], ys[i]], MEDIAPIPE_POINTS),
      pose: matrix ? poseFromMatrix(Array.from(matrix.data)) : null,
   };
}

/** One pass of the detector. Each box has its score and, with `descriptors`, the descriptor of the face in it. */
async function detectAll(canvas, descriptors = true) {
   const task = faceapi.detectAllFaces(canvas, S.options);
   const found = descriptors ? await task.withFaceLandmarks().withFaceDescriptors() : await task;
   return found.map((item) => row(item)).sort((a, b) => b.score - a.score);
}

function row(item) {
   const detection = item.detection || item;
   const { x, y, width, height } = detection.box;
   return {
      score: round(detection.score, 6),
      box: [x, y, width, height].map((v) => round(v, 2)),
      ...(item.landmarks ? { five: fivePoints((i) => [item.landmarks.positions[i].x, item.landmarks.positions[i].y], FACE_API_POINTS) } : {}),
      ...(item.descriptor ? { descriptor: Array.from(item.descriptor, (v) => round(v, 6)) } : {}),
   };
}

function paint(canvas, points, ghostyle, render = S.renderer.render) {
   const painted = document.createElement('canvas');
   const overlay = document.createElement('canvas');
   painted.width = overlay.width = canvas.width;
   painted.height = overlay.height = canvas.height;
   render(ghostyle, overlay.getContext('2d'), points);
   const ctx = painted.getContext('2d', { willReadFrequently: true });
   ctx.drawImage(canvas, 0, 0);
   ctx.drawImage(overlay, 0, 0);
   return painted;
}

/** @param {{ghostyles: {id: string, url: string}[], scoreThreshold: number, old: ?{root: string, ghostyles: {id: string, url: string}[]}}} options */
async function init({ ghostyles, scoreThreshold, old = null }) {
   await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URLS.tiny),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URLS.landmarks),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URLS.recognition),
   ]);
   S.options = new faceapi.TinyFaceDetectorOptions({ inputSize: APPROXIMATE_DETECTOR_OPTIONS.inputSize, scoreThreshold });
   const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
   S.landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MEDIAPIPE_FACE_LANDMARKER_URL, delegate: 'CPU' },
      runningMode: 'IMAGE',
      numFaces: 1,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: true,
   });
   S.renderer = createUvRenderer({ atlas: await (await fetch('/data/face_canonical_uv.json')).json() });
   await S.renderer.ensureLoaded();
   S.ghostyles = [];
   for (const item of ghostyles) {
      const response = await fetch(item.url);
      if (!response.ok) throw new Error(`${item.id}: HTTP ${response.status}`);
      S.ghostyles.push({ id: item.id, ghostyle: parseGhostyle(await response.text()) });
   }
   if (old) {
      // Before 21 December 2026 a Ghostyle was a JavaScript module, and the paint went over the eyes and the mouth.
      const { createUvRenderer: createOldRenderer } = await import(`${old.root}lab-js/ghostyle3d-uv-renderer.js`);
      const renderer = createOldRenderer({ atlas: await (await fetch(`${old.root}data/face_canonical_uv.json`)).json() });
      await renderer.ensureLoaded();
      const modules = await Promise.all(old.ghostyles.map(async (item) => ({ id: item.id, module: await import(old.root + item.url) })));
      S.old = { modules, render: (module, ctx, points) => renderer.render(module, ctx, points, {}) };
   }
   document.getElementById('status').textContent = 'ready';
   return {
      backend: faceapi.tf.getBackend(),
      detector: { inputSize: S.options.inputSize, scoreThreshold: S.options.scoreThreshold },
      tools: {
         standard: { inputSize: DETECTOR_OPTIONS.inputSize, scoreThreshold: DETECTOR_OPTIONS.scoreThreshold },
         approximate: { inputSize: APPROXIMATE_DETECTOR_OPTIONS.inputSize, scoreThreshold: APPROXIMATE_DETECTOR_OPTIONS.scoreThreshold },
      },
      mediapipe: { runningMode: 'IMAGE', delegate: 'CPU' },
      userAgent: navigator.userAgent,
   };
}

/** One face, clean and painted. `mesh` of a painted image is the MediaPipe result on the painted image. */
async function face({ url }) {
   const canvas = await loadCanvas(url);
   const mp = mediapipe(canvas);
   const out = {
      width: canvas.width, height: canvas.height, headPose: mp && mp.pose, mesh: mp && mp.box, five: mp && mp.five, clean: await detectAll(canvas), painted: {},
   };
   if (!mp) return out;
   for (const { id, ghostyle } of S.ghostyles) {
      const painted = paint(canvas, mp.points, ghostyle);
      const seen = mediapipe(painted);
      out.painted[id] = { mesh: seen && seen.box, five: seen && seen.five, boxes: await detectAll(painted) };
   }
   return out;
}

/** One face, painted as in the stored measurement of 19 December 2026. */
async function control({ url }) {
   const canvas = await loadCanvas(url);
   const mp = mediapipe(canvas);
   const out = { mesh: mp && mp.box, painted: {} };
   if (mp) for (const { id, module } of S.old.modules) out.painted[id] = { boxes: await detectAll(paint(canvas, mp.points, module, S.old.render)) };
   return out;
}

/** One photo without a person: each box, and the MediaPipe box if MediaPipe finds a face. */
async function photo({ url }) {
   const canvas = await loadCanvas(url);
   const mp = mediapipe(canvas);
   return { width: canvas.width, height: canvas.height, mesh: mp && mp.box, boxes: await detectAll(canvas, false) };
}

/** What `detectSingleFace` of the tools gives with the two sets of options of lab-js/config.js. */
async function check({ url }) {
   const canvas = await loadCanvas(url);
   const mp = mediapipe(canvas);
   const single = async (image, options) => {
      const found = await faceapi.detectSingleFace(image, options).withFaceLandmarks().withFaceDescriptor();
      return found ? row(found) : null;
   };
   const both = async (image) => ({
      standard: await single(image, DETECTOR_OPTIONS),
      approximate: await single(image, APPROXIMATE_DETECTOR_OPTIONS),
   });
   const out = { clean: await both(canvas), painted: {} };
   if (mp) for (const { id, ghostyle } of S.ghostyles) out.painted[id] = await both(paint(canvas, mp.points, ghostyle));
   return out;
}

/** The painted image as a JPEG data URL, for a person who looks at the cases. */
async function render({ url, ghostyle: id }) {
   const canvas = await loadCanvas(url);
   const mp = mediapipe(canvas);
   const item = S.ghostyles.find((g) => g.id === id);
   return (item && mp ? paint(canvas, mp.points, item.ghostyle) : canvas).toDataURL('image/jpeg', 0.9);
}

window.ad = { init, face, control, photo, check, render };
window.adReady = true;
