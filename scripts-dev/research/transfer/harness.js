/**
 * @module research-transfer/harness
 * @description
 * Browser side of scripts-dev/research/transfer/transfer.mjs. It exposes
 * `window.rt`:
 *
 *   init          load one recognition engine (face-api with the vendored
 *                 build of the lab, or an ONNX engine), MediaPipe
 *                 FaceLandmarker and the canonical UV map
 *   addImage      load one clean image: its mesh, its scale in pixels for each
 *                 centimetre and its clean template. The template stays in
 *                 the page.
 *   triangleAreas the area of each mesh triangle of one image, in cm²
 *   measure       paint one Ghostyle on some images and compare each one with
 *                 the clean template of another image
 *   cleanDistances the distances between clean images, for the thresholds
 *   paintedArea   the painted area of one Ghostyle on some images, in cm²
 *   composite     one painted image as a JPEG data URL
 *   checkPasses   face-api only: compare the one run of this page with the
 *                 two runs of the tools, on painted images
 *
 * The paint is the one of the tools: `createUvRenderer` on the MediaPipe mesh
 * of the clean image. face-api has the two passes of the tools: the options
 * of the lab first, then a try with a score of 0.1. An ONNX engine has one
 * pass, and it measures the face that is on the MediaPipe mesh. This is the
 * method of scripts-dev/false-positives/harness.js, with one difference:
 * `describeWithFaceApi` does the two passes in one run.
 *
 * No image and no template leaves the page. The faces of this research are
 * generated faces.
 */

import {
   DETECTOR_OPTIONS,
   MEDIAPIPE_FACE_LANDMARKER_URL,
   MEDIAPIPE_WASM_URL,
   MODEL_URLS,
} from '../../../lab-js/config.js';
import { FaceLandmarker, FilesetResolver } from '../../../lab-js/vendor/tasks-vision@0.10.35.js';
import { createUvRenderer } from '../../../lab-js/ghostyle3d-uv-renderer.js';
import { parseGhostyle } from '../../../lab-js/ghostyle-format.mjs';
import { euclidean, irisScale, poseFromMatrix, round } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { boxOfMesh, createOnnxEngine } from '../../recognition-models/onnx.mjs';

const UV_PATH = '/data/face_canonical_uv.json';
const ORT_URL = '/node_modules/onnxruntime-web/dist/';
const WEAK_OPTIONS = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.1 });
/** Paint with less opacity than this does not count in the painted area. */
const VISIBLE_ALPHA = 128;

const S = { landmarker: null, renderer: null, uv: null, engine: null, images: new Map(), ghostyles: new Map() };

function status(text) {
   const el = document.getElementById('status');
   if (el) el.textContent = text;
}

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

function blankCanvas(like) {
   const canvas = document.createElement('canvas');
   canvas.width = like.width;
   canvas.height = like.height;
   return canvas;
}

/**
 * face-api on one canvas, with the two passes of the tools in one run: `ok`
 * with the score of the lab or more, `weak` with a score from 0.1, else `lost`.
 *
 * The tools run the detector a second time, with a score of 0.1, when the
 * first run finds no face. The two runs calculate the same boxes and
 * `detectSingleFace` gives the box with the highest score, thus one run with
 * 0.1 gives the same face: the score tells which pass of the tools found it.
 * A painted face needs the second pass often, and one run takes half the time.
 */
async function describeWithFaceApi(canvas) {
   const result = await faceapi.detectSingleFace(canvas, WEAK_OPTIONS).withFaceLandmarks().withFaceDescriptor();
   let detection = 'lost';
   if (result) detection = result.detection.score >= DETECTOR_OPTIONS.scoreThreshold ? 'ok' : 'weak';
   return { detection, score: result ? round(result.detection.score, 4) : null, descriptor: result ? Array.from(result.descriptor) : null };
}

/** The two passes as two runs, as `scripts-dev/false-positives/harness.js` does. For the check of `describeWithFaceApi`. */
async function describeInTwoPasses(canvas) {
   let result = await faceapi.detectSingleFace(canvas, DETECTOR_OPTIONS).withFaceLandmarks().withFaceDescriptor();
   let detection = result ? 'ok' : 'lost';
   if (!result) {
      result = await faceapi.detectSingleFace(canvas, WEAK_OPTIONS).withFaceLandmarks().withFaceDescriptor();
      if (result) detection = 'weak';
   }
   return { detection, score: result ? round(result.detection.score, 4) : null, descriptor: result ? Array.from(result.descriptor) : null };
}

async function loadFaceApi() {
   await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URLS.tiny),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URLS.landmarks),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URLS.recognition),
   ]);
   return {
      describe: describeWithFaceApi,
      info: () => ({
         backend: faceapi.tf && faceapi.tf.getBackend ? faceapi.tf.getBackend() : null,
         detector: { inputSize: DETECTOR_OPTIONS.inputSize, scoreThreshold: DETECTOR_OPTIONS.scoreThreshold },
      }),
      warmUp: (canvas) => faceapi.detectSingleFace(canvas, DETECTOR_OPTIONS),
   };
}

async function loadOnnx(engine, assetsUrl) {
   const model = await createOnnxEngine(engine, { ortUrl: ORT_URL, assetsUrl });
   return {
      describe: async (canvas, mesh) => {
         const { detection, score, descriptor } = await model.describe(canvas, mesh ? boxOfMesh(mesh, canvas.width, canvas.height) : null);
         return { detection, score: round(score, 4), descriptor };
      },
      info: () => model.info,
      warmUp: (canvas) => model.detect(canvas),
   };
}

/**
 * @param {{engine: object, assetsUrl: ?string}} options `engine` is an entry of
 *   `scripts-dev/recognition-models/engines.mjs`, or an entry with the same keys.
 *   An entry without a detector is face-api.
 */
async function init({ engine, assetsUrl = null }) {
   status('loading the recognition models');
   S.engine = engine.detector ? await loadOnnx(engine, assetsUrl) : await loadFaceApi();
   status('loading MediaPipe FaceLandmarker');
   const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
   S.landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MEDIAPIPE_FACE_LANDMARKER_URL, delegate: 'CPU' },
      runningMode: 'IMAGE',
      numFaces: 1,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: true,
   });
   S.uv = await (await fetch(UV_PATH)).json();
   S.renderer = createUvRenderer({ atlas: S.uv });
   await S.renderer.ensureLoaded();
   const warm = document.createElement('canvas');
   warm.width = 160; warm.height = 160;
   await S.engine.warmUp(warm);
   status('ready');
   return { ...S.engine.info(), userAgent: navigator.userAgent };
}

/**
 * Load one clean image. The answer has no template.
 *
 * @param {{key: string, url: string}} args
 * @returns {Promise<{key: string, mesh: boolean, pose: ?object, pxPerCm: ?number, detection: string, score: ?number, ms: number}>}
 */
async function addImage({ key, url }) {
   const started = performance.now();
   const canvas = await loadCanvas(url);
   const result = S.landmarker.detect(canvas);
   const landmarks = result.faceLandmarks && result.faceLandmarks[0];
   const mesh = landmarks ? landmarks.map((p) => ({ x: p.x, y: p.y, z: p.z })) : null;
   const matrix = result.facialTransformationMatrixes && result.facialTransformationMatrixes[0];
   const meshPx = mesh ? mesh.map((p) => ({ x: p.x * canvas.width, y: p.y * canvas.height })) : null;
   const clean = await S.engine.describe(canvas, mesh);
   S.images.set(key, { canvas, mesh, meshPx, pxPerCm: meshPx ? irisScale(meshPx).pxPerCm : null, clean });
   return {
      key,
      mesh: Boolean(mesh),
      pose: matrix ? poseFromMatrix(Array.from(matrix.data)) : null,
      pxPerCm: meshPx ? irisScale(meshPx).pxPerCm : null,
      detection: clean.detection,
      score: clean.score,
      ms: Math.round(performance.now() - started),
   };
}

function image(key) {
   const found = S.images.get(key);
   if (!found) throw new Error(`the image ${key} is not loaded`);
   return found;
}

/** The area of each triangle of the UV map on one image, in cm². The order is the one of the map. */
function triangleAreas({ key }) {
   const { meshPx, pxPerCm } = image(key);
   if (!meshPx) return null;
   return S.uv.triangles.map(([a, b, c]) => {
      const [p, q, r] = [meshPx[a], meshPx[b], meshPx[c]];
      if (!p || !q || !r) return 0;
      return round(Math.abs((q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y)) / 2 / (pxPerCm * pxPerCm), 5);
   });
}

/** One parsed Ghostyle for each text: the renderer keeps one texture for each object. */
function ghostyleOf(text) {
   let ghostyle = S.ghostyles.get(text);
   if (!ghostyle) {
      if (S.ghostyles.size > 400) S.ghostyles.clear();
      ghostyle = parseGhostyle(text);
      S.ghostyles.set(text, ghostyle);
   }
   return ghostyle;
}

/** The overlay of one Ghostyle on one image, and the painted image. */
function paint(ghostyle, { canvas, mesh }) {
   const overlay = blankCanvas(canvas);
   S.renderer.render(ghostyle, overlay.getContext('2d', { willReadFrequently: true }), mesh);
   const painted = blankCanvas(canvas);
   const ctx = painted.getContext('2d', { willReadFrequently: true });
   ctx.drawImage(canvas, 0, 0);
   ctx.drawImage(overlay, 0, 0);
   return { overlay, painted };
}

/**
 * Paint one Ghostyle on each probe image and compare it with the clean
 * template of its reference image. `ghostyle` null measures the clean probe.
 *
 * @param {{ghostyle: ?string, pairs: string[][]}} args `pairs` are `[probe key, reference key]`.
 * @returns {Promise<{rows: Array<[string, ?number, ?number]>, ms: number}>} For each pair: the
 *   detection (`ok`, `weak`, `lost`, `no-mesh`), the distance and the detection score.
 */
async function measure({ ghostyle = null, pairs }) {
   const started = performance.now();
   const parsed = ghostyle ? ghostyleOf(ghostyle) : null;
   const rows = [];
   for (const [probeKey, referenceKey] of pairs) {
      const probe = image(probeKey);
      const reference = image(referenceKey).clean.descriptor;
      let result;
      if (!parsed) result = probe.clean;
      else if (!probe.mesh) result = { detection: 'no-mesh', score: null, descriptor: null };
      else result = await S.engine.describe(paint(parsed, probe).painted, probe.mesh);
      const distance = result.descriptor && reference ? round(euclidean(result.descriptor, reference), 4) : null;
      rows.push([result.detection, distance, result.score]);
   }
   return { rows, ms: Math.round(performance.now() - started) };
}

/** The distance between the clean templates of each reference and each probe. Null without a face. */
function cleanDistances({ references, probes }) {
   return references.map((r) => probes.map((p) => {
      const [a, b] = [image(r).clean.descriptor, image(p).clean.descriptor];
      return a && b ? round(euclidean(a, b), 4) : null;
   }));
}

/**
 * The painted area of one Ghostyle on some images: the pixels of the overlay
 * with visible paint, with the scale of the irises.
 *
 * @returns {Array<{key: string, cm2: ?number}>}
 */
function paintedArea({ ghostyle, keys }) {
   const parsed = ghostyleOf(ghostyle);
   return keys.map((key) => {
      const item = image(key);
      if (!item.mesh) return { key, cm2: null };
      const { overlay } = paint(parsed, item);
      const data = overlay.getContext('2d').getImageData(0, 0, overlay.width, overlay.height).data;
      let pixels = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] >= VISIBLE_ALPHA) pixels += 1;
      return { key, cm2: round(pixels / (item.pxPerCm * item.pxPerCm), 2) };
   });
}

/** One painted image as a JPEG data URL, for a figure. `ghostyle` null gives the clean image. */
function composite({ ghostyle = null, key, quality = 0.88 }) {
   const item = image(key);
   const canvas = ghostyle && item.mesh ? paint(ghostyleOf(ghostyle), item).painted : item.canvas;
   return canvas.toDataURL('image/jpeg', quality);
}

/**
 * face-api only: paint one Ghostyle on some images and measure each one with
 * the one run of this page and with the two runs of the tools.
 *
 * @returns {Promise<{images: number, sameDetection: number, largestDifference: number, oneRunMs: number, twoRunsMs: number}>}
 *   `largestDifference`: the largest distance between the two templates of one image.
 */
async function checkPasses({ ghostyle, keys }) {
   const parsed = ghostyleOf(ghostyle);
   const result = { images: 0, sameDetection: 0, largestDifference: 0, oneRunMs: 0, twoRunsMs: 0 };
   for (const key of keys) {
      const item = image(key);
      if (!item.mesh) continue;
      const { painted } = paint(parsed, item);
      let started = performance.now();
      const one = await describeWithFaceApi(painted);
      result.oneRunMs += performance.now() - started;
      started = performance.now();
      const two = await describeInTwoPasses(painted);
      result.twoRunsMs += performance.now() - started;
      result.images += 1;
      if (one.detection === two.detection) result.sameDetection += 1;
      if (one.descriptor && two.descriptor) result.largestDifference = Math.max(result.largestDifference, euclidean(one.descriptor, two.descriptor));
   }
   return { ...result, oneRunMs: Math.round(result.oneRunMs), twoRunsMs: Math.round(result.twoRunsMs), largestDifference: round(result.largestDifference, 6) };
}

window.rt = { init, addImage, triangleAreas, measure, cleanDistances, paintedArea, composite, checkPasses };
window.rtReady = true;
