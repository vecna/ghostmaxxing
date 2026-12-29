/**
 * @module research/skin-tone/harness
 * @description
 * Browser side of `skin-tone.mjs`. It exposes `window.skin`:
 *
 *   init       load face-api, the two ONNX engines, MediaPipe and the Ghostyles
 *   look       one image: head pose, estimated age, L* of the skin, clean detection
 *   open       one face: the frontal image, and its templates at one skin level
 *   measure    one other head pose of this face, at the same level, clean and with each paint
 *   picture    the pixels of one painted image, to look at it
 *
 * The three engines measure the same canvas. The detections and the templates
 * have the rules of the tools and of `recognition-models/onnx.mjs`. One thing
 * is new: a detection below the threshold of its model still gives its score,
 * and the result is still `lost`.
 */

import { APPROXIMATE_DETECTOR_OPTIONS, DETECTOR_OPTIONS, MEDIAPIPE_FACE_LANDMARKER_URL, MEDIAPIPE_WASM_URL, MODEL_URLS } from '../../../lab-js/config.js';
import { FaceLandmarker, FilesetResolver } from '../../../lab-js/vendor/tasks-vision@0.10.35.js';
import { createUvRenderer } from '../../../lab-js/ghostyle3d-uv-renderer.js';
import { parseGhostyle } from '../../../lab-js/ghostyle-format.mjs';
import { convexHull, euclidean, pointInPolygon, poseFromMatrix, round } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { getEngine } from '../../recognition-models/engines.mjs';
import { boxOfMesh, createOnnxEngine, overlap } from '../../recognition-models/onnx.mjs';
import { lightnessStats, paintContrast, relightSkin, withFixedDifference } from './skin-core.mjs';

const ORT_URL = '/node_modules/onnxruntime-web/dist/';
const MODELS_URL = '/scripts-dev/recognition-models/assets/';
const ONNX = ['yunet-sface', 'scrfd-arcface'];
/** The lowest detection score that is read. It never makes a face `found`. */
const FLOOR = 0.02;
/** Centres of the two cheeks and of the forehead on the mesh. */
const PATCHES = [50, 280, 151];
const PATCH_RADIUS = 0.07;

const S = { landmarker: null, renderer: null, ghostyles: new Map(), engines: {}, face: null, floorOptions: null };

function newCanvas(width, height) {
   const canvas = document.createElement('canvas');
   canvas.width = width;
   canvas.height = height;
   return canvas;
}
const context = (canvas) => canvas.getContext('2d', { willReadFrequently: true });
const pixels = (canvas) => context(canvas).getImageData(0, 0, canvas.width, canvas.height);

async function loadCanvas(url) {
   const response = await fetch(url);
   if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
   const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
   const canvas = newCanvas(bitmap.width, bitmap.height);
   context(canvas).drawImage(bitmap, 0, 0);
   bitmap.close();
   return canvas;
}

/** face-api: the standard detection, then the approximate one, as in the tools. A single pass gives the two answers. */
async function describeWithFaceApi(canvas, meshBox) {
   const full = await faceapi.detectSingleFace(canvas, S.floorOptions).withFaceLandmarks().withFaceDescriptor();
   if (!full || full.detection.score < APPROXIMATE_DETECTOR_OPTIONS.scoreThreshold) return { found: 'lost', score: full ? full.detection.score : null, template: null };
   const { box, score } = full.detection;
   return {
      found: score >= DETECTOR_OPTIONS.scoreThreshold ? 'ok' : 'weak',
      score,
      overlap: meshBox ? overlap(box, meshBox) : null,
      template: Array.from(full.descriptor),
   };
}

/** An ONNX engine with its own threshold. A second engine object with the threshold `FLOOR` gives the score of a lost face. */
async function loadOnnx(id) {
   const engine = getEngine(id);
   const urls = { ortUrl: ORT_URL, assetsUrl: MODELS_URL };
   const standard = await createOnnxEngine(engine, urls);
   const floor = await createOnnxEngine({ ...engine, detector: { ...engine.detector, scoreThreshold: FLOOR } }, urls);
   return async (canvas, meshBox) => {
      const row = await standard.describe(canvas, meshBox);
      if (row.detection === 'ok') return { found: 'ok', score: row.score, template: row.descriptor };
      const near = (await floor.detect(canvas)).filter((face) => overlap(face.box, meshBox) >= 0.2);
      return { found: 'lost', score: near.length ? Math.max(...near.map((face) => face.score)) : null, template: null };
   };
}

/**
 * @param {{ghostyles: {id: string, text: string}[], wasm: ?string, engines: boolean}} options
 *   `wasm`: URL of the WASM files of TensorFlow.js. Without it, face-api runs on WebGL as in the tools.
 */
async function init({ ghostyles = [], wasm = null, engines = true } = {}) {
   S.floorOptions = new faceapi.TinyFaceDetectorOptions({ inputSize: DETECTOR_OPTIONS.inputSize, scoreThreshold: FLOOR });
   if (wasm) {
      faceapi.tf.setWasmPaths(wasm);
      if (!(await faceapi.tf.setBackend('wasm'))) throw new Error('the WASM backend of TensorFlow.js did not start');
      await faceapi.tf.ready();
   }
   await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URLS.tiny),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URLS.landmarks),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URLS.recognition),
      faceapi.nets.ageGenderNet.loadFromUri(MODEL_URLS.ageGender),
   ]);
   S.engines = { 'face-api': describeWithFaceApi };
   if (engines) for (const id of ONNX) S.engines[id] = await loadOnnx(id);
   const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
   S.landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MEDIAPIPE_FACE_LANDMARKER_URL, delegate: 'CPU' },
      runningMode: 'IMAGE',
      numFaces: 1,
      outputFacialTransformationMatrixes: true,
   });
   S.renderer = createUvRenderer({ atlas: await (await fetch('/data/face_canonical_uv.json')).json() });
   for (const { id, text } of ghostyles) S.ghostyles.set(id, parseGhostyle(text));
   return { backend: faceapi.tf.getBackend(), engines: Object.keys(S.engines), userAgent: navigator.userAgent };
}

/** The mesh and the skin of one image. `mask`: red = weight of the skin, green = skin of the face, blue = 10 × class of the parser. */
async function readImage({ url, mask }) {
   const canvas = await loadCanvas(url);
   const { width, height } = canvas;
   const found = S.landmarker.detect(canvas);
   const mesh = found.faceLandmarks?.[0]?.map(({ x, y, z }) => ({ x, y, z }));
   if (!mesh) return { canvas, mesh: null };
   const points = mesh.map((p) => ({ x: p.x * width, y: p.y * height }));
   const matrix = found.facialTransformationMatrixes?.[0];
   const image = { canvas, mesh, points, meshBox: boxOfMesh(mesh, width, height), pose: matrix ? poseFromMatrix(Array.from(matrix.data)) : null };
   if (!mask) return image;
   const parsed = pixels(await loadCanvas(mask)).data;
   const hull = convexHull(points.slice(0, 468));
   const inFace = new Uint8Array(width * height);
   for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) inFace[y * width + x] = pointInPolygon({ x: x + 0.5, y: y + 0.5 }, hull) ? 1 : 0;
   image.weights = Uint8Array.from({ length: width * height }, (_, i) => parsed[4 * i]);
   image.isSkin = (i) => inFace[i] === 1 && parsed[4 * i + 1] >= 230;
   image.faceArea = inFace.reduce((sum, v) => sum + v, 0);
   image.glasses = inFace.reduce((sum, v, i) => sum + (v && Math.round(parsed[4 * i + 2] / 10) === 6 ? 1 : 0), 0) / image.faceArea;
   let hat = 0;
   for (let i = 2; i < parsed.length; i += 4) if (Math.round(parsed[i] / 10) === 18) hat += 1;
   image.hat = hat / image.faceArea;
   const faceWidth = image.meshBox.width;
   const centres = PATCHES.map((index) => points[index]);
   const data = pixels(canvas).data;
   image.skin = lightnessStats(data, image.isSkin);
   image.patches = lightnessStats(data, (i) => image.isSkin(i) && centres.some((c) => Math.hypot((i % width) - c.x, Math.floor(i / width) - c.y) < PATCH_RADIUS * faceWidth));
   return image;
}

async function describeAll(canvas, meshBox) {
   const out = {};
   for (const [id, describe] of Object.entries(S.engines)) out[id] = await describe(canvas, meshBox);
   return out;
}

/** The age that the model of face-api estimates on the box of the mesh. The other output of this model is not read. */
async function estimateAge(image) {
   const { x, y, width, height } = image.meshBox;
   const side = Math.max(width, height) * 1.2;
   const crop = newCanvas(224, 224);
   context(crop).drawImage(image.canvas, x + width / 2 - side / 2, y + height / 2 - side / 2, side, side, 0, 0, 224, 224);
   const { age } = await faceapi.nets.ageGenderNet.predictAgeAndGender(crop);
   return age;
}

async function look({ url, mask = null, age = false }) {
   const image = await readImage({ url, mask });
   if (!image.mesh) return { pose: null, score: null, age: null };
   const detection = await faceapi.detectSingleFace(image.canvas, DETECTOR_OPTIONS);
   const short = (stats) => (stats ? { ...stats, L: round(stats.L, 2), p10: round(stats.p10, 2), p90: round(stats.p90, 2) } : undefined);
   return {
      pose: image.pose,
      score: detection ? round(detection.score, 4) : null,
      age: age ? round(await estimateAge(image), 1) : null,
      ...(mask ? { skin: short(image.skin), patches: short(image.patches), skinShare: round(image.skin.pixels / image.faceArea, 3), glasses: round(image.glasses, 4), hat: round(image.hat, 4) } : {}),
   };
}

/** One image at one level: its own L* (`null`), or the L* that the skin must get. */
function atLevel(image, level) {
   if (level === null) return { canvas: image.canvas, skinL: image.skin.L, clipped: 0 };
   const { width, height } = image.canvas;
   const source = pixels(image.canvas);
   const changed = relightSkin(source.data, image.weights, image.skin.L, level);
   const canvas = newCanvas(width, height);
   context(canvas).putImageData(new ImageData(changed.rgba, width, height), 0, 0);
   return { canvas, skinL: lightnessStats(changed.rgba, image.isSkin).L, clipped: changed.clipped };
}

const cachedImages = new Map();
async function cachedImage(files) {
   if (!cachedImages.has(files.url)) {
      if (cachedImages.size > 3) cachedImages.clear();
      cachedImages.set(files.url, await readImage(files));
   }
   return cachedImages.get(files.url);
}

/** What is saved for one engine. The templates stay in the page, except the ones of a clean image. */
function row(id, result, references, withTemplate) {
   const out = { found: result.found, score: round(result.score, 4) };
   if (result.overlap !== undefined) out.overlap = round(result.overlap, 3);
   for (const [name, reference] of Object.entries(references)) {
      const template = reference[id].template;
      out[name] = result.template && template ? round(euclidean(result.template, template), 4) : null;
   }
   if (withTemplate) out.template = result.template && result.template.map((v) => round(v, 5));
   return out;
}
const rows = (results, references, withTemplate) => Object.fromEntries(Object.entries(results).map(([id, result]) => [id, row(id, result, references, withTemplate)]));

/** The frontal image of one face at one level. Its templates are the reference of the next calls of `measure`. */
async function open({ face, front, level }) {
   const image = await cachedImage(front);
   if (S.face?.id !== face) S.face = { id: face, original: await describeAll(image.canvas, image.meshBox) };
   const version = atLevel(image, level);
   S.face.reference = level === null ? S.face.original : await describeAll(version.canvas, image.meshBox);
   return { skinL: round(version.skinL, 2), clipped: round(version.clipped, 4), engines: rows(S.face.reference, { toOriginal: S.face.original }, true) };
}

function paint(image, version, ghostyle, delta) {
   const { width, height } = version.canvas;
   const changed = delta === null ? { ghostyle, limited: false } : withFixedDifference(ghostyle, version.skinL, delta);
   const overlay = newCanvas(width, height);
   S.renderer.render(changed.ghostyle, context(overlay), image.mesh);
   const canvas = newCanvas(width, height);
   context(canvas).drawImage(version.canvas, 0, 0);
   context(canvas).drawImage(overlay, 0, 0);
   return { canvas, limited: changed.limited, ...paintContrast(pixels(overlay).data, version.skinL, image.faceArea) };
}

/**
 * @param {{files: {url: string, mask: string}, level: ?number, conditions: {ghostyle: ?string, delta: ?number}[]}} args
 *   A condition without a Ghostyle is the clean image. `delta` null: the colours of the Ghostyle.
 */
async function measure({ files, level, conditions }) {
   const image = await cachedImage(files);
   const version = atLevel(image, level);
   const out = [];
   for (const { ghostyle, delta } of conditions) {
      const painted = ghostyle ? paint(image, version, S.ghostyles.get(ghostyle), delta) : null;
      const results = await describeAll(painted ? painted.canvas : version.canvas, image.meshBox);
      out.push({
         ghostyle,
         delta,
         skinL: round(version.skinL, 2),
         clipped: round(version.clipped, 4),
         ...(painted ? { contrast: round(painted.contrast, 2), signed: round(painted.signed, 2), area: round(painted.area, 3), limited: painted.limited } : {}),
         engines: rows(results, { distance: S.face.reference, toOriginal: S.face.original }, !painted),
      });
   }
   return out;
}

async function picture({ files, level, ghostyle = null, delta = null }) {
   const image = await cachedImage(files);
   const version = atLevel(image, level);
   return (ghostyle ? paint(image, version, S.ghostyles.get(ghostyle), delta).canvas : version.canvas).toDataURL('image/png');
}

window.skin = { init, look, open, measure, picture };
document.getElementById('status').textContent = 'ready';
window.skinReady = true;
