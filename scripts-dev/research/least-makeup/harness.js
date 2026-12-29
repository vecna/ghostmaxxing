/**
 * @module research/least-makeup/harness
 * @description
 * Browser side of `least-makeup.cjs`. It paints a pattern on the three poses
 * of one face, and gives the detection and the distance from the clean frontal
 * image, with the painted area and the contrast of the paint.
 *
 * The paint and the measurement are the same as in
 * `scripts-dev/false-positives/harness.js`: the renderer of the lab on the
 * MediaPipe mesh of the clean image, the two detection thresholds of the tools
 * for face-api, and one threshold for an ONNX engine. The descriptors stay in the
 * memory of this page: no function gives them to the script.
 */

import { DETECTOR_OPTIONS, MEDIAPIPE_FACE_LANDMARKER_URL, MEDIAPIPE_WASM_URL, MODEL_URLS } from '../../../lab-js/config.js';
import { FaceLandmarker, FilesetResolver } from '../../../lab-js/vendor/tasks-vision@0.10.35.js';
import { createUvRenderer } from '../../../lab-js/ghostyle3d-uv-renderer.js';
import { faceOpenings } from '../../../lab-js/face-paint-mesh.mjs';
import { parseGhostyle } from '../../../lab-js/ghostyle-format.mjs';
import { deltaE2000, dist2d, euclidean, irisScale, meshToPx, pointInPolygon, regionHulls, rgbToLab, round, skinSwatchFromLab } from '../../ghostyle-fuzz/fuzz-core.mjs';
import { DEFAULT_ENGINE, getEngine } from '../../recognition-models/engines.mjs';
import { boxOfMesh, createOnnxEngine } from '../../recognition-models/onnx.mjs';
import { checkGroups, patternShapes, splitShapes } from './core.mjs';

const WEAK_OPTIONS = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.1 });
/** Paint with less opacity than this does not count, as in the coverage of the Ghostyle Fuzzer. */
const VISIBLE_ALPHA = 0.1 * 255;
const STEP = 2;

const S = { landmarker: null, renderer: null, describe: null, info: null, ghostyles: {}, uv: null, face: null };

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

/**
 * The two passes of the tools (0.5, then 0.1) in one. The detector gives the
 * same boxes for each threshold, and the tools keep the box with the highest
 * score: thus one pass at 0.1 finds the same face, and its score tells which
 * of the two passes finds it.
 */
async function describeWithFaceApi(canvas) {
   const result = await faceapi.detectSingleFace(canvas, WEAK_OPTIONS).withFaceLandmarks().withFaceDescriptor();
   if (!result) return { detection: 'lost', score: null, descriptor: null };
   const { score } = result.detection;
   return { detection: score > DETECTOR_OPTIONS.scoreThreshold ? 'ok' : 'weak', score, descriptor: result.descriptor };
}

async function loadEngine(id) {
   if (id === DEFAULT_ENGINE) {
      await Promise.all([
         faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URLS.tiny),
         faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URLS.landmarks),
         faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URLS.recognition),
      ]);
      S.describe = describeWithFaceApi;
      S.info = { backend: faceapi.tf.getBackend() };
      return;
   }
   const model = await createOnnxEngine(getEngine(id), { ortUrl: '/node_modules/onnxruntime-web/dist/', assetsUrl: '/scripts-dev/recognition-models/assets/' });
   S.describe = (canvas, mesh) => model.describe(canvas, boxOfMesh(mesh, canvas.width, canvas.height));
   S.info = model.info;
}

/** @param {{engine: string, ghostyles: {id: string, url: string, groups: object[]}[]}} options */
async function init({ engine, ghostyles }) {
   if (engine) await loadEngine(engine);
   const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
   S.landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MEDIAPIPE_FACE_LANDMARKER_URL, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1,
   });
   const atlas = await (await fetch('/data/face_canonical_uv.json')).json();
   S.uv = atlas.uv;
   S.renderer = createUvRenderer({ atlas });
   for (const { id, url, groups, split } of ghostyles) {
      const ghostyle = splitShapes(parseGhostyle(await (await fetch(url)).text()), split);
      checkGroups(ghostyle, groups);
      S.ghostyles[id] = { ghostyle, groups };
   }
   return { ...S.info, userAgent: navigator.userAgent };
}

/**
 * The points of the face oval on a grid, and the colour of the skin: the
 * median of the oval above the base of the nose, without the eyes and the
 * brows, on the clean image. The Ghostyle Fuzzer uses the same region.
 */
function sampleFace(canvas, mesh) {
   const px = meshToPx(mesh.map(({ x, y, z }) => [x, y, z]), canvas.width, canvas.height);
   const hulls = regionHulls(px);
   const oval = hulls.faceOval;
   const { data, width } = context(canvas).getImageData(0, 0, canvas.width, canvas.height);
   const margin = 0.25 * irisScale(px).pxPerCm;
   const near = (point, hull) => pointInPolygon(point, hull) || hull.some((a, i) => {
      const b = hull[(i + 1) % hull.length];
      const length = dist2d(a, b) || 1;
      const t = Math.max(0, Math.min(1, ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / length ** 2));
      return dist2d(point, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }) <= margin;
   });
   const noseBase = px[2].y;
   const excluded = [...hulls.eyes, ...hulls.brows];
   const points = [];
   const lab = [];
   const [xs, ys] = [oval.map((p) => p.x), oval.map((p) => p.y)];
   for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(canvas.height, Math.max(...ys)); y += STEP) {
      for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(width, Math.max(...xs)); x += STEP) {
         if (!pointInPolygon({ x, y }, oval)) continue;
         const at = (y * width + x) * 4;
         points.push(at);
         if (y < noseBase && !excluded.some((hull) => near({ x, y }, hull))) lab.push(rgbToLab([data[at], data[at + 1], data[at + 2]]));
      }
   }
   return { points, skin: skinSwatchFromLab(lab).lab };
}

/** Load the poses of one face. The first pose is the reference. */
async function loadFace({ poses }) {
   const face = { poses: {}, reference: null };
   for (const [key, url] of Object.entries(poses)) {
      const canvas = await loadCanvas(url);
      const mesh = S.landmarker.detect(canvas).faceLandmarks?.[0]?.map(({ x, y, z }) => ({ x, y, z }));
      if (!mesh || !faceOpenings(mesh)) throw new Error(`${url}: MediaPipe finds no face`);
      face.poses[key] = { canvas, mesh, ...sampleFace(canvas, mesh) };
   }
   if (S.describe) {
      const front = Object.values(face.poses)[0];
      face.reference = (await S.describe(front.canvas, front.mesh)).descriptor;
      if (!face.reference) throw new Error('the model finds no face on the clean reference image');
   }
   S.face = face;
   return { skin: Object.fromEntries(Object.entries(face.poses).map(([key, pose]) => [key, pose.skin])) };
}

/** Painted area and contrast. The contrast is the mean over the painted points, against the skin colour of the same image. */
function paintMeasures(painted, overlay, opacity, { points, skin }) {
   const image = context(painted).getImageData(0, 0, painted.width, painted.height).data;
   const paint = context(overlay).getImageData(0, 0, painted.width, painted.height).data;
   const cache = new Map();
   let covered = 0;
   let deltaL = 0;
   let deltaE = 0;
   for (const at of points) {
      if (paint[at + 3] * opacity < VISIBLE_ALPHA) continue;
      covered += 1;
      const colour = (image[at] << 16) | (image[at + 1] << 8) | image[at + 2];
      let c = cache.get(colour);
      if (!c) {
         const lab = rgbToLab([image[at], image[at + 1], image[at + 2]]);
         c = [Math.abs(lab[0] - skin[0]), deltaE2000(lab, skin)];
         cache.set(colour, c);
      }
      deltaL += c[0];
      deltaE += c[1];
   }
   return { coverage: covered / points.length, deltaL: covered ? deltaL / covered : 0, deltaE: covered ? deltaE / covered : 0 };
}

/** The opacity is for the complete paint: a part under another one does not show through. */
function paint(pose, shapes, opacity = 1) {
   const overlay = newCanvas(pose.canvas.width, pose.canvas.height);
   const painted = newCanvas(pose.canvas.width, pose.canvas.height);
   if (shapes.length) S.renderer.render({ shapes }, context(overlay), pose.mesh);
   context(painted).drawImage(pose.canvas, 0, 0);
   context(painted).globalAlpha = opacity;
   context(painted).drawImage(overlay, 0, 0);
   context(painted).globalAlpha = 1;
   return { painted, overlay };
}

/** Each pattern on each pose of the loaded face. */
async function measure({ ghostyle: id, patterns }) {
   const { ghostyle, groups } = S.ghostyles[id];
   const rows = [];
   for (const pattern of patterns) {
      const shapes = patternShapes(ghostyle, groups, pattern, S.uv);
      const row = { poses: {} };
      for (const [key, pose] of Object.entries(S.face.poses)) {
         const { painted, overlay } = paint(pose, shapes, pattern.opacity);
         const { detection, score, descriptor } = await S.describe(painted, pose.mesh);
         const p = paintMeasures(painted, overlay, pattern.opacity ?? 1, pose);
         row.poses[key] = {
            found: Boolean(descriptor), detection, score: score === null ? null : round(score, 4),
            distance: descriptor ? round(euclidean(descriptor, S.face.reference), 6) : null,
            coverage: round(p.coverage, 5), deltaL: round(p.deltaL, 3), deltaE: round(p.deltaE, 3),
         };
      }
      rows.push(row);
   }
   return rows;
}

/** A pattern on one pose, as a picture. */
function picture({ ghostyle: id, pattern, pose }) {
   const { ghostyle, groups } = S.ghostyles[id];
   return paint(S.face.poses[pose], patternShapes(ghostyle, groups, pattern, S.uv), pattern.opacity).painted.toDataURL('image/png');
}

window.lm = { init, loadFace, measure, picture };
window.lmReady = true;
