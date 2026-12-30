/**
 * @module research/minified-recipes/harness
 * @description
 * Browser side of `minified-recipes.mjs`. The Ghostyle Fuzzer draws the random
 * patterns of a recipe on one video. This page draws them on the frontal image
 * of a generated face, with the same functions of `fuzz-core.mjs`, and
 * measures them on the poses of that face. The descriptors stay in the memory
 * of this page.
 */

import { DETECTOR_OPTIONS, MEDIAPIPE_FACE_LANDMARKER_URL, MEDIAPIPE_WASM_URL, MODEL_URLS } from '../../../lab-js/config.js';
import { FaceLandmarker, FilesetResolver } from '../../../lab-js/vendor/tasks-vision@0.10.35.js';
import { createUvRenderer } from '../../../lab-js/ghostyle3d-uv-renderer.js';
import { buildGhostyle, dist2d, drawTrial, euclidean, irisScale, meshToPx, pointInPolygon, regionHulls, rgbToLab, round, skinSwatchFromLab } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { DEFAULT_ENGINE, getEngine } from '../../recognition-models/engines.mjs';
import { boxOfMesh, createOnnxEngine } from '../../recognition-models/onnx.mjs';

const WEAK_OPTIONS = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.1 });
const S = { landmarker: null, renderer: null, describe: null, uvData: null, face: null };

function newCanvas(width, height) {
   const canvas = Object.assign(document.createElement('canvas'), { width, height });
   canvas.getContext('2d', { willReadFrequently: true });
   return canvas;
}
const context = (canvas) => canvas.getContext('2d', { willReadFrequently: true });

async function loadCanvas(url) {
   const response = await fetch(url);
   if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
   const bitmap = await createImageBitmap(await response.blob());
   const canvas = newCanvas(bitmap.width, bitmap.height);
   context(canvas).drawImage(bitmap, 0, 0);
   bitmap.close();
   return canvas;
}

/** One pass at 0.1 in the place of the two passes at 0.5 and 0.1: the same face (see the report of least-makeup). */
async function describeWithFaceApi(canvas) {
   const result = await faceapi.detectSingleFace(canvas, WEAK_OPTIONS).withFaceLandmarks().withFaceDescriptor();
   if (!result) return { detection: 'lost', descriptor: null };
   return { detection: result.detection.score > DETECTOR_OPTIONS.scoreThreshold ? 'ok' : 'weak', descriptor: result.descriptor };
}

async function init({ engine }) {
   if (engine === DEFAULT_ENGINE) {
      await Promise.all([
         faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URLS.tiny),
         faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URLS.landmarks),
         faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URLS.recognition),
      ]);
      S.describe = describeWithFaceApi;
   } else if (engine) {
      const model = await createOnnxEngine(getEngine(engine), { ortUrl: '/node_modules/onnxruntime-web/dist/', assetsUrl: '/scripts-dev/recognition-models/assets/' });
      S.describe = (canvas, mesh) => model.describe(canvas, boxOfMesh(mesh, canvas.width, canvas.height));
   }
   const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
   S.landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MEDIAPIPE_FACE_LANDMARKER_URL, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1,
   });
   S.uvData = await (await fetch('/data/face_canonical_uv.json')).json();
   S.renderer = createUvRenderer({ atlas: S.uvData });
}

/** The colour of the skin on the frontal image: the median of the oval above the base of the nose, without eyes and brows, as in the Ghostyle Fuzzer. */
function skinOf(canvas, px) {
   const hulls = regionHulls(px);
   const margin = 0.25 * irisScale(px).pxPerCm;
   const near = (point, hull) => pointInPolygon(point, hull) || hull.some((a, i) => {
      const b = hull[(i + 1) % hull.length];
      const length = dist2d(a, b) || 1;
      const t = Math.max(0, Math.min(1, ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / length ** 2));
      return dist2d(point, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }) <= margin;
   });
   const { data, width, height } = context(canvas).getImageData(0, 0, canvas.width, canvas.height);
   const lab = [];
   for (let y = 0; y < Math.min(height, px[2].y); y += 2) {
      for (let x = 0; x < width; x += 2) {
         if (!pointInPolygon({ x, y }, hulls.faceOval) || [...hulls.eyes, ...hulls.brows].some((hull) => near({ x, y }, hull))) continue;
         const at = (y * width + x) * 4;
         lab.push(rgbToLab([data[at], data[at + 1], data[at + 2]]));
      }
   }
   return skinSwatchFromLab(lab).lab;
}

async function loadFace({ poses }) {
   const face = { poses: {} };
   for (const [key, url] of Object.entries(poses)) {
      const canvas = await loadCanvas(url);
      const mesh = S.landmarker.detect(canvas).faceLandmarks?.[0]?.map(({ x, y, z }) => ({ x, y, z }));
      if (!mesh) throw new Error(`${url}: MediaPipe finds no face`);
      face.poses[key] = { canvas, mesh };
   }
   const [front] = Object.values(face.poses);
   const meshPx = meshToPx(front.mesh.map(({ x, y, z }) => [x, y, z]), front.canvas.width, front.canvas.height);
   face.anchor = { meshPx, pxPerCm: irisScale(meshPx).pxPerCm, triangles: S.uvData.triangles, uv: S.uvData.uv };
   face.skin = skinOf(front.canvas, meshPx);
   if (S.describe) {
      face.reference = (await S.describe(front.canvas, front.mesh)).descriptor;
      if (!face.reference) throw new Error('the model finds no face on the clean reference image');
   }
   S.face = face;
}

function paint(pose, ghostyle) {
   const [overlay, painted] = [0, 1].map(() => newCanvas(pose.canvas.width, pose.canvas.height));
   if (ghostyle) S.renderer.render(ghostyle, context(overlay), pose.mesh);
   context(painted).drawImage(pose.canvas, 0, 0);
   context(painted).drawImage(overlay, 0, 0);
   return painted;
}

function patternOf({ recipe, seed }) {
   const draw = drawTrial(seed, recipe, S.face.anchor, S.face.skin);
   return { coverage: draw.coverage, ghostyle: buildGhostyle({ recipe, recipeId: recipe.name, seed, strokes: draw.strokes, palette: draw.palette, date: '2026-12-29', uv: S.uvData.uv }) };
}

/** One random pattern (or the clean face, without a recipe) on each pose of the loaded face. `coverage` is the one of the Ghostyle Fuzzer. */
async function measure({ recipe = null, seed = 0 }) {
   const { coverage, ghostyle } = recipe ? patternOf({ recipe, seed }) : { coverage: 0, ghostyle: null };
   const row = { coverage, poses: {} };
   for (const [key, pose] of Object.entries(S.face.poses)) {
      const { detection, descriptor } = await S.describe(paint(pose, ghostyle), pose.mesh);
      row.poses[key] = { found: Boolean(descriptor), detection, distance: descriptor ? round(euclidean(descriptor, S.face.reference), 6) : null };
   }
   return row;
}

const picture = ({ recipe, seed }) => paint(Object.values(S.face.poses)[0], patternOf({ recipe, seed }).ghostyle).toDataURL('image/png');

window.mr = { init, loadFace, measure, picture };
window.mrReady = true;
