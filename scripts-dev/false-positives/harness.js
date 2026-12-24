/**
 * @module false-positives/harness
 * @description
 * Browser side of scripts-dev/false-positives.cjs. Exposes `window.fp`:
 *
 *   init     load the recognition engine (face-api with the lab's vendored
 *            build and weights, or an ONNX engine of
 *            scripts-dev/recognition-models), MediaPipe FaceLandmarker, the
 *            canonical UV map and the Ghostyles to test
 *   probe    one image: head pose, detection, estimated age. No descriptor.
 *            The synthetic face generator uses it to calibrate the poses.
 *   measure  one image: head pose, the clean descriptor, and one descriptor
 *            for each Ghostyle painted on the face
 *
 * A Ghostyle is painted with the lab's own createUvRenderer
 * (lab-js/ghostyle3d-uv-renderer.js) on the MediaPipe mesh of the clean
 * image. With face-api the composite is measured like engine.js
 * compositeAndDetect and like the Ghostyle Fuzzer: DETECTOR_OPTIONS first, a
 * score-0.1 retry second. An ONNX engine has one pass, and it measures the face
 * that is on the MediaPipe mesh.
 */

import {
   DETECTOR_OPTIONS,
   MEDIAPIPE_FACE_LANDMARKER_URL,
   MEDIAPIPE_WASM_URL,
   MODEL_URLS,
} from '../../lab-js/config.js';
import { FaceLandmarker, FilesetResolver } from '../../lab-js/vendor/tasks-vision@0.10.35.js';
import { createUvRenderer } from '../../lab-js/ghostyle3d-uv-renderer.js';
import { parseGhostyle } from '../../lab-js/ghostyle-format.mjs';
import { poseFromMatrix, round } from '../ghostyle-fuzz/fuzz-core.mjs';
import { DEFAULT_ENGINE, getEngine } from '../recognition-models/engines.mjs';
import { boxOfMesh, createOnnxEngine } from '../recognition-models/onnx.mjs';

const UV_PATH = '/data/face_canonical_uv.json';
const WEAK_OPTIONS = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.1 });

const ORT_URL = '/node_modules/onnxruntime-web/dist/';
const MODELS_URL = '/scripts-dev/recognition-models/assets/';

const S = { landmarker: null, renderer: null, ghostyles: [], age: false, engine: null };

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

/** MediaPipe mesh (normalised) and head pose in degrees, or null when no face is found. */
function mediapipe(canvas) {
   const result = S.landmarker.detect(canvas);
   const landmarks = result.faceLandmarks && result.faceLandmarks[0];
   if (!landmarks) return null;
   const matrix = result.facialTransformationMatrixes && result.facialTransformationMatrixes[0];
   return {
      meshObjects: landmarks.map((p) => ({ x: p.x, y: p.y, z: p.z })),
      pose: matrix ? poseFromMatrix(Array.from(matrix.data)) : null,
   };
}

/** face-api on one canvas: `ok` with the lab's detector options, `weak` with the 0.1 retry, else `lost`. */
async function describeWithFaceApi(canvas) {
   let result = await faceapi.detectSingleFace(canvas, DETECTOR_OPTIONS).withFaceLandmarks().withFaceDescriptor();
   let detection = result ? 'ok' : 'lost';
   if (!result) {
      result = await faceapi.detectSingleFace(canvas, WEAK_OPTIONS).withFaceLandmarks().withFaceDescriptor();
      if (result) detection = 'weak';
   }
   return {
      detection,
      score: result ? round(result.detection.score, 4) : null,
      descriptor: result ? Array.from(result.descriptor, (v) => round(v, 6)) : null,
   };
}

/** Load face-api. `describe` and `info` are the two things that each engine gives. */
async function loadFaceApi(age) {
   const nets = [
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URLS.tiny),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URLS.landmarks),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URLS.recognition),
   ];
   if (age) nets.push(faceapi.nets.ageGenderNet.loadFromUri(MODEL_URLS.ageGender));
   await Promise.all(nets);
   return {
      describe: describeWithFaceApi,
      info: () => ({
         backend: faceapi.tf && faceapi.tf.getBackend ? faceapi.tf.getBackend() : null,
         detector: { inputSize: DETECTOR_OPTIONS.inputSize, scoreThreshold: DETECTOR_OPTIONS.scoreThreshold },
      }),
      warmUp: (canvas) => faceapi.detectSingleFace(canvas, DETECTOR_OPTIONS),
   };
}

/** Load an ONNX engine. The answer of `describe` has the same form and the same rounding as with face-api. */
async function loadOnnx(id) {
   const model = await createOnnxEngine(getEngine(id), { ortUrl: ORT_URL, assetsUrl: MODELS_URL });
   return {
      describe: async (canvas, mesh) => {
         const { detection, score, descriptor } = await model.describe(canvas, mesh ? boxOfMesh(mesh, canvas.width, canvas.height) : null);
         return { detection, score: round(score, 4), descriptor: descriptor && descriptor.map((v) => round(v, 6)) };
      },
      info: () => model.info,
      warmUp: (canvas) => model.detect(canvas),
   };
}

/**
 * @param {{ghostyles: {id: string, url: string}[], age: boolean, engine: string}} options
 *   `engine` is an id of `scripts-dev/recognition-models/engines.mjs`.
 */
async function init({ ghostyles = [], age = false, engine = DEFAULT_ENGINE } = {}) {
   status('loading the recognition models');
   S.engine = engine === DEFAULT_ENGINE ? await loadFaceApi(age) : await loadOnnx(engine);
   S.age = age;
   status('loading MediaPipe FaceLandmarker');
   const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
   S.landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MEDIAPIPE_FACE_LANDMARKER_URL, delegate: 'CPU' },
      runningMode: 'IMAGE',
      numFaces: 1,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: true,
   });
   const uvData = await (await fetch(UV_PATH)).json();
   S.renderer = createUvRenderer({ atlas: uvData });
   await S.renderer.ensureLoaded();
   S.ghostyles = [];
   for (const item of ghostyles) {
      const response = await fetch(item.url);
      if (!response.ok) throw new Error(`${item.id}: HTTP ${response.status}`);
      S.ghostyles.push({ id: item.id, ghostyle: parseGhostyle(await response.text()) });
   }
   const warm = document.createElement('canvas');
   warm.width = 160; warm.height = 160;
   await S.engine.warmUp(warm);
   status('ready');
   return {
      ...S.engine.info(),
      ghostyles: S.ghostyles.map((g) => g.id),
      userAgent: navigator.userAgent,
   };
}

/** Pose, detection and estimated age of one image. */
async function probe({ url }) {
   const canvas = await loadCanvas(url);
   const mp = mediapipe(canvas);
   let chain = faceapi.detectSingleFace(canvas, DETECTOR_OPTIONS);
   const result = S.age ? await chain.withAgeAndGender() : await chain;
   const detection = S.age ? result && result.detection : result;
   return {
      pose: mp ? mp.pose : null,
      score: detection ? round(detection.score, 4) : null,
      age: S.age && result ? round(result.age, 1) : null,
   };
}

/**
 * The clean descriptor of one image and one descriptor for each Ghostyle.
 *
 * @param {{url: string, composites: boolean}} args `composites` also returns each painted image as a JPEG data URL.
 */
async function measure({ url, composites = false }) {
   const canvas = await loadCanvas(url);
   const mp = mediapipe(canvas);
   const mesh = mp ? mp.meshObjects : null;
   const out = { width: canvas.width, height: canvas.height, pose: mp ? mp.pose : null, clean: await S.engine.describe(canvas, mesh), ghostyles: {} };
   for (const ghostyle of S.ghostyles) {
      if (!mp) { out.ghostyles[ghostyle.id] = { detection: 'no-mesh', score: null, descriptor: null }; continue; }
      const painted = document.createElement('canvas');
      painted.width = canvas.width;
      painted.height = canvas.height;
      const overlay = document.createElement('canvas');
      overlay.width = canvas.width;
      overlay.height = canvas.height;
      S.renderer.render(ghostyle.ghostyle, overlay.getContext('2d'), mp.meshObjects);
      const ctx = painted.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(canvas, 0, 0);
      ctx.drawImage(overlay, 0, 0);
      const row = await S.engine.describe(painted, mesh);
      if (composites) row.jpeg = painted.toDataURL('image/jpeg', 0.85);
      out.ghostyles[ghostyle.id] = row;
   }
   return out;
}

window.fp = { init, probe, measure };
window.fpReady = true;
