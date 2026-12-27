/**
 * @module ghostyle-fuzz/harness
 * @description
 * Browser side of scripts-dev/ghostyle-fuzz.cjs. Exposes `window.fuzz`, a set
 * of coarse steps the CLI calls through Playwright:
 *
 *   init        load face-api (the lab's vendored build and weights), MediaPipe
 *               FaceLandmarker and the canonical UV map
 *   scanFrames  MediaPipe on many frames: presence, pose, sharpness
 *   analyse     MediaPipe + face-api on candidate frames: imprints
 *   skinSwatch  median skin colour on the anchor frame
 *   loadAtlas   keep the atlas frames and meshes in memory for a run
 *   control     re-describe the clean frames: drift against the atlas
 *   designMakeup  search the makeup of one trial of a makeup recipe, or take a saved one
 *   runTrial    draw, paint and measure one trial
 *   materialise anchor picture + Ghostyle file of one trial
 *   loadModel   load one recognition model and describe the clean frames with it
 *   measurePattern  paint one trial or one Ghostyle file and measure it with that model
 *
 * Painting goes through the lab's own createUvRenderer (lab-js/
 * ghostyle3d-uv-renderer.js) and the composite is measured exactly like
 * engine.js compositeAndDetect: DETECTOR_OPTIONS first, a score-0.1 retry
 * second. The Ghostyle measured is the generated JSON object itself.
 */

import {
   DETECTOR_OPTIONS,
   MEDIAPIPE_FACE_LANDMARKER_URL,
   MEDIAPIPE_WASM_URL,
   MODEL_URLS,
} from '../../lab-js/config.js';
import { FaceLandmarker, FilesetResolver } from '../../lab-js/vendor/tasks-vision@0.10.35.js';
import { noFacePattern } from '../../lab-js/no-face.mjs';
import { createUvRenderer } from '../../lab-js/ghostyle3d-uv-renderer.js';
import { parseGhostyle } from '../../lab-js/ghostyle-format.mjs';
import { DEFAULT_ENGINE, getEngine } from '../recognition-models/engines.mjs';
import { boxOfMesh, createOnnxEngine } from '../recognition-models/onnx.mjs';
import * as core from './fuzz-core.mjs';
import * as makeup from './makeup-core.mjs';

const UV_PATH = '/data/face_canonical_uv.json';
const OTHER_FACES = '/scripts-dev/ghostyle-fuzz/other-faces.json';
const WEAK_OPTIONS = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.1 });

const S = {
   landmarker: null,
   uvData: null,
   renderer: null,
   headed: false,
   atlas: null,
   frames: [],          // per imprint: { canvas, meshObjects, descriptor }
   anchor: null,        // { meshPx, pxPerCm, triangles, uv }
   recipe: null,
   recipeId: null,
   // The Ghostyle of the current trial. The renderer keeps one texture for
   // each Ghostyle object, so a new trial paints a new texture.
   ghostyle: null,
   // The recognition model of loadModel: { describe, imprints }. The templates
   // of the clean frames stay here, in memory.
   model: null,
   // The designs of makeup recipes, by recipe id and seed, and what the search needs of the anchor.
   designs: new Map(),
   search: null,
};

const statusEl = () => document.getElementById('status');
function status(text) { const el = statusEl(); if (el) el.textContent = text; }

// ---------------------------------------------------------------------------
// Basics
// ---------------------------------------------------------------------------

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

function mediapipe(canvas) {
   const result = S.landmarker.detect(canvas);
   const landmarks = result.faceLandmarks && result.faceLandmarks[0];
   if (!landmarks) return null;
   const matrix = result.facialTransformationMatrixes && result.facialTransformationMatrixes[0];
   const mesh = landmarks.map((p) => [core.round(p.x, 5), core.round(p.y, 5), core.round(p.z, 5)]);
   const pose = matrix ? core.poseFromMatrix(Array.from(matrix.data)) : null;
   return { mesh, pose };
}

/** Image cues used to check the documented pose-sign conventions. */
function poseCues(meshPx) {
   const nose = meshPx[1];
   const left = meshPx[234];
   const right = meshPx[454];
   const width = core.dist2d(left, right) || 1;
   const eyes = { x: (meshPx[33].x + meshPx[263].x) / 2, y: (meshPx[33].y + meshPx[263].y) / 2 };
   const mouth = { x: (meshPx[13].x + meshPx[14].x) / 2, y: (meshPx[13].y + meshPx[14].y) / 2 };
   const outerRight = meshPx[33];
   const outerLeft = meshPx[263];
   return {
      yawCue: core.round((nose.x - (left.x + right.x) / 2) / width, 3),
      pitchCue: core.round((nose.y - eyes.y) / ((mouth.y - eyes.y) || 1), 3),
      rollCue: core.round((Math.atan2(outerLeft.y - outerRight.y, outerLeft.x - outerRight.x) * 180) / Math.PI, 2),
   };
}

/** Variance of the Laplacian on a 160-px grey crop around the face oval. */
function sharpness(canvas, meshPx) {
   const oval = core.LANDMARK_SETS.faceOval.map((i) => meshPx[i]);
   const xs = oval.map((p) => p.x);
   const ys = oval.map((p) => p.y);
   const x0 = Math.max(0, Math.min(...xs));
   const y0 = Math.max(0, Math.min(...ys));
   const w = Math.min(canvas.width, Math.max(...xs)) - x0;
   const h = Math.min(canvas.height, Math.max(...ys)) - y0;
   if (w < 8 || h < 8) return 0;
   const outW = 160;
   const outH = Math.max(8, Math.round((h / w) * outW));
   const tmp = document.createElement('canvas');
   tmp.width = outW;
   tmp.height = outH;
   const ctx = tmp.getContext('2d', { willReadFrequently: true });
   ctx.drawImage(canvas, x0, y0, w, h, 0, 0, outW, outH);
   const data = ctx.getImageData(0, 0, outW, outH).data;
   const grey = new Float32Array(outW * outH);
   for (let i = 0, j = 0; j < grey.length; i += 4, j += 1) grey[j] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
   return core.round(core.laplacianVariance(grey, outW, outH), 2);
}

async function describe(canvas, allowWeak) {
   let result = await faceapi.detectSingleFace(canvas, DETECTOR_OPTIONS).withFaceLandmarks().withFaceDescriptor();
   let detection = result ? 'ok' : 'lost';
   if (!result && allowWeak) {
      result = await faceapi.detectSingleFace(canvas, WEAK_OPTIONS).withFaceLandmarks().withFaceDescriptor();
      if (result) detection = 'weak';
   }
   return { result, detection };
}

function show(canvas, text) {
   if (!S.headed) return;
   const view = document.getElementById('view');
   if (view.width !== canvas.width || view.height !== canvas.height) {
      view.width = canvas.width;
      view.height = canvas.height;
   }
   view.getContext('2d').drawImage(canvas, 0, 0);
   status(text);
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

async function init({ gpu = false, headed = false } = {}) {
   S.headed = headed;
   status('loading face-api models');
   await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URLS.tiny),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URLS.landmarks),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URLS.recognition),
   ]);
   status('loading MediaPipe FaceLandmarker');
   const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
   S.landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MEDIAPIPE_FACE_LANDMARKER_URL, delegate: gpu ? 'GPU' : 'CPU' },
      runningMode: 'IMAGE',
      numFaces: 1,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: true,
   });
   const response = await fetch(UV_PATH);
   S.uvData = await response.json();
   S.renderer = createUvRenderer({ atlas: S.uvData });
   await S.renderer.ensureLoaded();
   // Warm-up so the first timing is not the shader compilation.
   const warm = document.createElement('canvas');
   warm.width = 160; warm.height = 160;
   await faceapi.detectSingleFace(warm, DETECTOR_OPTIONS);
   status('ready');
   return {
      backend: faceapi.tf && faceapi.tf.getBackend ? faceapi.tf.getBackend() : null,
      faceapiVersion: faceapi.version || null,
      triangles: S.uvData.numTriangles,
      userAgent: navigator.userAgent,
   };
}

/** MediaPipe on each frame: presence, pose, sharpness, scale. */
async function scanFrames(items) {
   const out = [];
   for (const item of items) {
      const canvas = await loadCanvas(item.url);
      const mp = mediapipe(canvas);
      if (!mp || !mp.pose) { out.push({ n: item.n, present: false }); continue; }
      const meshPx = core.meshToPx(mp.mesh, canvas.width, canvas.height);
      out.push({
         n: item.n,
         present: true,
         pose: mp.pose,
         sharpness: sharpness(canvas, meshPx),
         cues: poseCues(meshPx),
         ...core.irisScale(meshPx),
      });
      status(`scan frame ${item.n}`);
   }
   return out;
}

/** MediaPipe + face-api on candidate frames (lossless PNGs). */
async function analyse(items) {
   const out = [];
   for (const item of items) {
      const canvas = await loadCanvas(item.url);
      const mp = mediapipe(canvas);
      if (!mp || !mp.pose) { out.push({ key: item.key, mediapipe: false, faceapi: null }); continue; }
      const meshPx = core.meshToPx(mp.mesh, canvas.width, canvas.height);
      const { result } = await describe(canvas, false);
      out.push({
         key: item.key,
         mediapipe: true,
         width: canvas.width,
         height: canvas.height,
         pose: mp.pose,
         mesh: mp.mesh,
         sharpness: sharpness(canvas, meshPx),
         cues: poseCues(meshPx),
         ...core.irisScale(meshPx),
         faceapi: result ? {
            score: core.round(result.detection.score, 4),
            box: ['x', 'y', 'width', 'height'].reduce((acc, k) => ({ ...acc, [k]: core.round(result.detection.box[k], 1) }), {}),
            landmarks68: result.landmarks.positions.map((p) => [core.round(p.x, 1), core.round(p.y, 1)]),
            descriptor: Array.from(result.descriptor).map((v) => core.round(v, 6)),
         } : null,
      });
      show(canvas, `analysed ${item.key}: ${result ? `face-api ${result.detection.score.toFixed(2)}` : 'face-api found no face'}`);
   }
   return out;
}

/**
 * Skin swatch on the anchor: face oval above the nose base, minus eyes,
 * brows and lips (each grown by 2.5 mm); per-channel median in CIELAB.
 */
async function skinSwatch({ url, mesh, pxPerCm }) {
   const canvas = await loadCanvas(url);
   const meshPx = core.meshToPx(mesh, canvas.width, canvas.height);
   const hulls = core.regionHulls(meshPx);
   const mask = document.createElement('canvas');
   mask.width = canvas.width;
   mask.height = canvas.height;
   const m = mask.getContext('2d', { willReadFrequently: true });
   const path = (poly) => { m.beginPath(); poly.forEach((p, i) => (i ? m.lineTo(p.x, p.y) : m.moveTo(p.x, p.y))); m.closePath(); };
   m.fillStyle = '#fff';
   path(hulls.faceOval); m.fill();
   m.globalCompositeOperation = 'destination-out';
   m.lineWidth = 0.5 * pxPerCm;
   m.lineJoin = 'round';
   for (const poly of [...hulls.eyes, ...hulls.brows, ...hulls.lips]) { path(poly); m.fill(); m.stroke(); }
   // Below the nose base: beard, stubble and the shadow under the mouth are
   // not skin colour. Cut the half-plane under the line through landmark 2
   // (subnasale), parallel to the eye axis.
   const e0 = meshPx[33];
   const e1 = meshPx[263];
   const len = Math.hypot(e1.x - e0.x, e1.y - e0.y) || 1;
   const d = { x: (e1.x - e0.x) / len, y: (e1.y - e0.y) / len };
   let n = { x: -d.y, y: d.x };
   const chin = meshPx[152];
   const base = meshPx[2];
   if ((chin.x - base.x) * n.x + (chin.y - base.y) * n.y < 0) n = { x: -n.x, y: -n.y };
   const far = 4 * (canvas.width + canvas.height);
   path([
      { x: base.x - d.x * far, y: base.y - d.y * far },
      { x: base.x + d.x * far, y: base.y + d.y * far },
      { x: base.x + d.x * far + n.x * far, y: base.y + d.y * far + n.y * far },
      { x: base.x - d.x * far + n.x * far, y: base.y - d.y * far + n.y * far },
   ]);
   m.fill();
   const maskData = m.getImageData(0, 0, mask.width, mask.height).data;
   const pixels = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data;
   const lab = [];
   const R = []; const G = []; const B = [];
   for (let i = 0; i < maskData.length; i += 4) {
      if (maskData[i + 3] < 200) continue;
      const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
      lab.push(core.rgbToLab(rgb));
      R.push(rgb[0]); G.push(rgb[1]); B.push(rgb[2]);
   }
   const swatch = core.skinSwatchFromLab(lab);
   const rgbMedian = [core.median(R), core.median(G), core.median(B)].map(Math.round);
   // Preview: the pixels that entered the median, tinted green.
   const tinted = document.createElement('canvas');
   tinted.width = canvas.width;
   tinted.height = canvas.height;
   const tctx = tinted.getContext('2d');
   tctx.drawImage(mask, 0, 0);
   tctx.globalCompositeOperation = 'source-in';
   tctx.fillStyle = '#00ff88';
   tctx.fillRect(0, 0, tinted.width, tinted.height);
   const preview = document.createElement('canvas');
   preview.width = canvas.width;
   preview.height = canvas.height;
   const p = preview.getContext('2d');
   p.drawImage(canvas, 0, 0);
   p.globalAlpha = 0.4;
   p.drawImage(tinted, 0, 0);
   return { ...swatch, region: 'face oval above the nose base, minus eyes and brows (grown by 2.5 mm)', rgbMedianForDisplay: rgbMedian, hexForDisplay: core.rgbToHex(rgbMedian), maskPreview: preview.toDataURL('image/jpeg', 0.85) };
}

/** Keep the atlas in memory for a trial run. */
async function loadAtlas({ atlasUrl, recipe, recipeId }) {
   const response = await fetch(atlasUrl);
   const atlas = await response.json();
   const base = atlasUrl.replace(/[^/]*$/, '');
   S.atlas = atlas;
   S.recipe = recipe;
   S.recipeId = recipeId;
   S.designs.clear();
   S.search = null;
   S.frames = [];
   for (const imp of atlas.imprints) {
      const canvas = await loadCanvas(base + imp.framePath);
      S.frames.push({
         canvas,
         meshObjects: imp.mesh.map(([x, y, z]) => ({ x, y, z })),
         descriptor: imp.descriptor,
      });
      status(`loaded imprint ${imp.id}`);
   }
   const anchor = atlas.imprints.find((imp) => imp.id === atlas.anchorId);
   S.anchor = {
      meshPx: core.meshToPx(anchor.mesh, anchor.width, anchor.height),
      pxPerCm: anchor.pxPerCm,
      triangles: S.uvData.triangles,
      uv: S.uvData.uv,
      index: atlas.imprints.indexOf(anchor),
   };
   return { imprints: S.frames.length, anchorIndex: S.anchor.index };
}

/** Clean frames described again: drift of this environment against the atlas. */
async function control() {
   const out = [];
   for (let i = 0; i < S.frames.length; i += 1) {
      const { result } = await describe(S.frames[i].canvas, true);
      out.push(result ? core.round(core.euclidean(Array.from(result.descriptor), S.frames[i].descriptor), 6) : null);
   }
   return out;
}

function composite(frameIndex) {
   const frame = S.frames[frameIndex];
   const out = document.createElement('canvas');
   out.width = frame.canvas.width;
   out.height = frame.canvas.height;
   const overlay = document.createElement('canvas');
   overlay.width = out.width;
   overlay.height = out.height;
   S.renderer.render(S.ghostyle, overlay.getContext('2d'), frame.meshObjects);
   const ctx = out.getContext('2d');
   ctx.drawImage(frame.canvas, 0, 0);
   ctx.drawImage(overlay, 0, 0);
   return out;
}

/** The pattern of one trial: drawn from its seed, or the makeup that designMakeup searched. */
function drawPattern(seed) {
   if (S.recipe.shape !== 'makeup') return core.drawTrial(seed, S.recipe, S.anchor, S.atlas.skinSwatch.lab);
   const design = S.designs.get(`${S.recipeId}#${seed}`);
   if (!design) throw new Error(`the makeup of ${S.recipeId} seed ${seed} is not designed`);
   return {
      seed,
      strokes: [],
      shapes: makeup.planShapes(design.plan, design.kit, mirror()),
      palette: core.makeupPalette(makeup.planColours(design.plan, design.kit), S.atlas.skinSwatch.lab),
      coverage: design.coverage,
   };
}

function trialGhostyle(draw, measured = null) {
   return core.buildGhostyle({
      recipe: S.recipe,
      recipeId: S.recipeId,
      seed: draw.seed,
      strokes: draw.strokes,
      shapes: draw.shapes,
      palette: draw.palette,
      date: new Date().toISOString().slice(0, 10),
      uv: S.uvData.uv,
      atlasSource: S.atlas.source && S.atlas.source.file,
      measured,
   });
}

// ---------------------------------------------------------------------------
// Makeup recipes: the search
// ---------------------------------------------------------------------------

/** Paint with less opacity than this is not visible: it does not count in the coverage. */
const VISIBLE_ALPHA = 0.1;
const CROP = 150;
let mirrorOf = null;
const mirror = () => (mirrorOf ??= makeup.mirrorTable(S.uvData.uv));

/** The anchor with the shapes on it, and the paint alone. */
function paintAnchor(shapes) {
   const { canvas, meshObjects } = S.frames[S.anchor.index];
   const [out, overlay] = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }));
   S.renderer.render({ shapes }, overlay.getContext('2d', { willReadFrequently: true }), meshObjects);
   const ctx = out.getContext('2d', { willReadFrequently: true });
   ctx.drawImage(canvas, 0, 0);
   ctx.drawImage(overlay, 0, 0);
   return { out, overlay };
}

/** The input of the recognition network: the face of an image of the anchor, cut as face-api does. */
async function faceInput(canvas) {
   const [face] = await faceapi.extractFaces(canvas, [S.search.box]);
   return (await faceapi.toNetInput(face)).toBatchTensor(CROP, true);
}

/** FaceRecognitionNet from its input tensor, thus TensorFlow.js can calculate the gradient of each pixel. */
const recognise = (input) => faceapi.nets.faceRecognitionNet.forwardInput({ toBatchTensor: () => input });

/** The distance to the nearest clean pose, without the detector: the face does not move in the search. */
async function searchDistance(shapes) {
   const input = await faceInput(paintAnchor(shapes).out);
   const output = recognise(input);
   const descriptor = Array.from(await output.data());
   input.dispose();
   output.dispose();
   return Math.min(...S.atlas.imprints.map((imp) => core.euclidean(descriptor, imp.descriptor)));
}

/** What the search needs of the anchor: the place of the face and, for a heatmap, the area of each element in the input. */
async function prepareSearch() {
   if (S.search) return;
   const { result } = await describe(S.frames[S.anchor.index].canvas, true);
   if (!result) throw new Error('face-api does not find the clean anchor');
   S.search = { box: result.landmarks.align(null, { useDlibAlignment: true }), masks: null };
}

async function elementMasks(kit) {
   if (S.search.masks) return S.search.masks;
   const masks = {};
   for (const id of makeup.MAKEUP_ELEMENT_IDS) {
      const { overlay } = paintAnchor(makeup.elementShapes(id, makeup.elementColour(id, kit), makeup.MAKEUP_LEVELS, mirror()));
      const ctx = overlay.getContext('2d');
      const image = ctx.getImageData(0, 0, overlay.width, overlay.height);
      for (let i = 0; i < image.data.length; i += 4) { image.data.fill(image.data[i + 3], i, i + 3); image.data[i + 3] = 255; }
      ctx.putImageData(image, 0, 0);
      const input = await faceInput(overlay);
      masks[id] = await input.data();
      input.dispose();
   }
   S.search.masks = masks;
   return masks;
}

/** Margin of the loss of the article. */
const LOSS_MARGIN = 0.8;

/**
 * The element where the model looks: the mean strength of the gradient on its
 * pixels. The loss is that of the article, max(0, |a - n|² - |a - p|² + 0.8):
 * `a` is the painted face, `p` a clean pose of the person, and `n` another
 * person. Without `n` the heatmap is a different one.
 *
 * @param {object[]} shapes The makeup up to now.
 * @param {string[]} open Elements that can get more makeup.
 * @param {object} kit
 * @param {number[]} other Descriptor of the other person.
 */
async function strongestElement(shapes, open, kit, other) {
   const masks = await elementMasks(kit);
   const input = await faceInput(paintAnchor(shapes).out);
   const clean = faceapi.tf.tensor2d(S.atlas.imprints.map((imp) => imp.descriptor));
   const person = faceapi.tf.tensor2d([other]);
   const gradient = faceapi.tf.grad((x) => {
      const painted = recognise(x);
      return painted.sub(person).square().sum(1).mean().sub(painted.sub(clean).square().sum(1).mean()).add(LOSS_MARGIN).relu();
   })(input);
   const values = await gradient.data();
   [input, clean, person, gradient].forEach((tensor) => tensor.dispose());
   const strength = (mask) => {
      let sum = 0;
      let area = 0;
      for (let i = 0; i < mask.length; i += 1) { sum += Math.abs(values[i]) * mask[i]; area += mask[i]; }
      return area ? sum / area : 0;
   };
   return open.map((id) => [id, strength(masks[id])]).sort((a, b) => b[1] - a[1])[0][0];
}

/** Coverage and intensity of the paint on the face of the anchor. */
function paintMeasures(shapes) {
   const { out, overlay } = paintAnchor(shapes);
   const oval = core.regionHulls(S.anchor.meshPx).faceOval;
   const [xs, ys] = [oval.map((p) => p.x), oval.map((p) => p.y)];
   const x = Math.max(0, Math.floor(Math.min(...xs)));
   const y = Math.max(0, Math.floor(Math.min(...ys)));
   const box = [x, y, Math.min(out.width, Math.ceil(Math.max(...xs))) - x, Math.min(out.height, Math.ceil(Math.max(...ys))) - y];
   const [painted, clean, paint] = [out, S.frames[S.anchor.index].canvas, overlay].map((c) => c.getContext('2d').getImageData(...box).data);
   let inside = 0;
   let covered = 0;
   for (let row = 0; row < box[3]; row += 2) {
      for (let column = 0; column < box[2]; column += 2) {
         if (!core.pointInPolygon({ x: x + column, y: y + row }, oval)) continue;
         inside += 1;
         if (paint[(row * box[2] + column) * 4 + 3] >= VISIBLE_ALPHA * 255) covered += 1;
      }
   }
   return { coverage: inside ? core.round(covered / inside, 3) : 0, intensity: core.round(makeup.makeupIntensity(painted, clean), 3) };
}

/**
 * The makeup of one trial. The search looks at the anchor only and always asks
 * face-api: the other models of the job measure the same makeup, and that is
 * the test of the transfer from one model to another. It stops at the first
 * makeup that face-api does not match, or at the limit of the recipe.
 *
 * @param {{seed: number, saved?: ?object}} args `saved`: a design from an earlier call, to use again.
 * @returns {Promise<object>} The design. The CLI keeps it beside the atlas.
 */
async function designMakeup({ seed, saved = null }) {
   const key = `${S.recipeId}#${seed}`;
   if (saved) { S.designs.set(key, saved); return saved; }
   const started = performance.now();
   await prepareSearch();
   const rng = core.mulberry32(seed);
   const kit = makeup.drawKit(rng);
   const shapesOf = (plan) => makeup.planShapes(plan, kit, mirror());
   const others = S.recipe.search === 'heatmap' ? (await (await fetch(OTHER_FACES)).json()).descriptors : null;
   const other = others && others[Math.floor(rng() * others.length)];
   const plan = [];
   const distances = [];
   let end = 'limit of steps';
   while (plan.length < S.recipe.steps) {
      const open = makeup.openElements(plan);
      if (!open.length) { end = 'no element left'; break; }
      let next = open[0];
      let distance = null;
      if (S.recipe.search === 'random') next = open[Math.floor(rng() * open.length)];
      else if (S.recipe.search === 'heatmap') next = await strongestElement(shapesOf(plan), open, kit, other);
      else {
         for (const id of open) {
            const d = await searchDistance(shapesOf([...plan, id]));
            if (distance === null || d > distance) { distance = d; next = id; }
         }
      }
      plan.push(next);
      distance ??= await searchDistance(shapesOf(plan));
      distances.push(core.round(distance, 4));
      status(`makeup of seed ${seed}: step ${plan.length}, ${next}, distance ${distance.toFixed(3)}`);
      // The random control does not stop: it never has fewer steps than the search with the same seed.
      // Its intensity can be lower: compare the intensity of the two designs.
      if (S.recipe.search !== 'random' && distance > core.MATCH_THRESHOLD) {
         // The detector and the landmarks can also change with the paint: ask the complete pipeline.
         const { result } = await describe(paintAnchor(shapesOf(plan)).out, true);
         if (core.escapes(core.profileRow(S.atlas.imprints[S.anchor.index], result ? Array.from(result.descriptor) : null, S.atlas.imprints, result ? 'ok' : 'lost', null))) { end = 'no match'; break; }
      }
   }
   const design = { seed, recipeId: S.recipeId, search: S.recipe.search, kit, plan, distances, end, ...paintMeasures(shapesOf(plan)), ms: Math.round(performance.now() - started) };
   S.designs.set(key, design);
   return design;
}

/**
 * Draw, paint and measure one trial.
 *
 * @param {{seed: number, subset: number[], prune: ?{escape: number, worst: number, margin: number}}} args
 */
async function runTrial({ seed, subset = [], prune = null }) {
   const started = performance.now();
   const draw = drawPattern(seed);
   S.ghostyle = trialGhostyle(draw);
   const imprints = S.atlas.imprints;
   const order = subset.concat(imprints.map((_, i) => i).filter((i) => !subset.includes(i)));
   const rows = [];
   let pruned = false;
   for (let k = 0; k < order.length; k += 1) {
      const i = order[k];
      const canvas = composite(i);
      const { result, detection } = await describe(canvas, true);
      rows.push(core.profileRow(imprints[i], result ? Array.from(result.descriptor) : null, imprints, detection, result ? result.detection.score : null));
      show(canvas, `seed ${seed} · imprint ${imprints[i].id} (yaw ${imprints[i].yaw}°) · ${detection}${result ? ` · dAtlas ${rows[rows.length - 1].dAtlas}` : ''}`);
      if (prune && k === subset.length - 1) {
         const escaped = rows.filter((row) => core.escapes(row)).length / rows.length;
         const measured = rows.filter((row) => row.dAtlas !== null).map((row) => row.dAtlas);
         const worst = measured.length ? Math.min(...measured) : Infinity;
         if (escaped < prune.escape - prune.margin && worst < prune.worst) { pruned = true; break; }
      }
   }
   rows.sort((a, b) => a.id - b.id);
   return { seed, palette: draw.palette, strokes: draw.strokes, coverage: draw.coverage, rows, pruned, ms: Math.round(performance.now() - started) };
}

/** Anchor frame with the overlay, and the Ghostyle file, for one trial. */
async function materialise({ seed, measured = null, rows = [], threshold = core.MATCH_THRESHOLD }) {
   const draw = drawPattern(seed);
   S.ghostyle = trialGhostyle(draw, measured);
   const canvas = composite(S.anchor.index);
   show(canvas, `materialised seed ${seed}`);
   return { ghostyle: S.ghostyle, jpeg: canvas.toDataURL('image/jpeg', 0.9), sheet: contactSheet(rows, threshold) };
}

/**
 * Every imprint with the overlay, face-cropped, in a grid, labelled with
 * pose and result: the evidence that the overlay follows the skin.
 */
function contactSheet(rows, threshold) {
   const byId = new Map(rows.map((row) => [row.id, row]));
   const imprints = S.atlas.imprints;
   const cellW = 220;
   const cellH = 280;
   const cols = Math.min(6, imprints.length);
   const sheet = document.createElement('canvas');
   sheet.width = cols * cellW;
   sheet.height = Math.ceil(imprints.length / cols) * cellH;
   const ctx = sheet.getContext('2d');
   ctx.fillStyle = '#061f1a'; // --gm-tool-ground
   ctx.fillRect(0, 0, sheet.width, sheet.height);
   imprints.forEach((imp, i) => {
      const frame = composite(i);
      const meshPx = core.meshToPx(imp.mesh, imp.width, imp.height);
      const oval = core.LANDMARK_SETS.faceOval.map((k) => meshPx[k]);
      const xs = oval.map((p) => p.x);
      const ys = oval.map((p) => p.y);
      const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 1.25;
      const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
      const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
      const x = (i % cols) * cellW;
      const y = Math.floor(i / cols) * cellH;
      const side = cellW - 10;
      ctx.drawImage(frame, cx - size / 2, cy - (size * 1.1) / 2, size, size * 1.1, x + 5, y + 5, side, side * 1.1);
      const row = byId.get(imp.id);
      const verdict = !row ? '' : row.detection === 'lost' ? 'no face found' : `dAtlas ${row.dAtlas.toFixed(2)}${row.detection === 'weak' ? ' (weak)' : ''}`;
      const escaped = row && core.escapes(row, threshold);
      ctx.font = '12px ui-monospace, monospace';
      ctx.fillStyle = '#fff1cf'; // --gm-tool-text
      ctx.fillText(`#${imp.id} ${imp.t.toFixed(1)}s yaw ${imp.yaw.toFixed(0)} pitch ${imp.pitch.toFixed(0)}`, x + 6, y + side * 1.1 + 20);
      const lost = row && row.detection === 'lost';
      if (lost) { ctx.fillStyle = noFacePattern(ctx, 3); ctx.fillRect(x + 6, y + side * 1.1 + 26, 22, 12); }
      // --gm-tool-green: the identity moved. --gm-tool-red: a match.
      ctx.fillStyle = !row || lost ? '#fff1cf' : escaped ? '#86e2b2' : '#ff8b82';
      ctx.fillText(verdict, x + (lost ? 34 : 6), y + side * 1.1 + 36);
   });
   return sheet.toDataURL('image/jpeg', 0.85);
}

/**
 * Load one recognition model of `scripts-dev/recognition-models/engines.mjs`
 * and describe each clean frame of the atlas with it. The descriptors of one
 * model say nothing to another model, thus each model has its own clean
 * templates. They stay in this page: the answer has distances only.
 *
 * @param {{engine: string}} args
 * @returns {Promise<{info: object, clean: {id: number, detection: string, nearestOther: ?number}[]}>}
 *   `nearestOther`: distance to the nearest of the other clean poses.
 */
async function loadModel({ engine }) {
   const rules = getEngine(engine);
   let describeWith;
   let info;
   if (rules.id === DEFAULT_ENGINE) {
      info = { backend: faceapi.tf && faceapi.tf.getBackend ? faceapi.tf.getBackend() : null };
      describeWith = async (canvas) => {
         const { result, detection } = await describe(canvas, true);
         return { detection, score: result ? result.detection.score : null, descriptor: result ? Array.from(result.descriptor) : null };
      };
   } else {
      const model = await createOnnxEngine(rules, { ortUrl: '/node_modules/onnxruntime-web/dist/', assetsUrl: '/__models/' });
      info = model.info;
      describeWith = (canvas, i) => model.describe(canvas, boxOfMesh(S.frames[i].meshObjects, canvas.width, canvas.height));
   }
   const clean = [];
   for (let i = 0; i < S.frames.length; i += 1) {
      // The atlas already has the clean descriptors of face-api: a trial is measured with the same ones.
      const { descriptor, detection } = rules.id === DEFAULT_ENGINE ? { descriptor: S.frames[i].descriptor, detection: 'ok' } : await describeWith(S.frames[i].canvas, i);
      const { id, t, yaw, pitch } = S.atlas.imprints[i];
      clean.push({ id, t, yaw, pitch, noise: null, detection, descriptor });
      status(`${rules.id}: clean imprint ${id}`);
   }
   const found = clean.filter((imp) => imp.descriptor);
   core.noiseFloor(found).forEach((noise, i) => { found[i].noise = noise; });
   S.model = { describe: describeWith, clean, imprints: found };
   return {
      info,
      clean: clean.map((imp) => {
         const others = imp.descriptor ? found.filter((other) => other !== imp).map((other) => core.euclidean(imp.descriptor, other.descriptor)) : [];
         return { id: imp.id, detection: imp.detection, nearestOther: others.length ? core.round(Math.min(...others), 4) : null };
      }),
   };
}

/**
 * Paint one pattern on each frame and measure it with the model of
 * `loadModel`. The pattern is a trial of the current recipe (`seed`) or a
 * Ghostyle file (`url`). A pose where this model does not find the clean face
 * is not measured.
 *
 * @param {{seed?: number, url?: string}} args
 * @returns {Promise<{rows: object[], coverage: ?number, palette: ?object, ms: number}>} `coverage` and
 *   `palette` are those of the draw: a Ghostyle file has none.
 */
async function measurePattern({ seed = null, url = null }) {
   const started = performance.now();
   let draw = null;
   if (url) {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      S.ghostyle = parseGhostyle(await response.text());
   } else {
      draw = drawPattern(seed);
      S.ghostyle = trialGhostyle(draw);
   }
   const rows = [];
   for (let i = 0; i < S.frames.length; i += 1) {
      if (!S.model.clean[i].descriptor) continue;
      const canvas = composite(i);
      const { descriptor, detection, score } = await S.model.describe(canvas, i);
      const row = core.profileRow(S.model.clean[i], descriptor, S.model.imprints, detection, score);
      rows.push({ ...row, dPair: core.round(row.dPair, 4), dAtlas: core.round(row.dAtlas, 4) });
      show(canvas, `${url ?? `seed ${seed}`} · imprint ${row.id} (yaw ${row.yaw}°) · ${detection}${descriptor ? ` · dAtlas ${row.dAtlas}` : ''}`);
   }
   return { rows, coverage: draw ? draw.coverage : null, palette: draw ? draw.palette : null, ms: Math.round(performance.now() - started) };
}

/** The recipe of the next trials of measurePattern. */
function setRecipe({ recipe, recipeId }) { S.recipe = recipe; S.recipeId = recipeId; }

window.fuzz = { init, scanFrames, analyse, skinSwatch, loadAtlas, control, designMakeup, runTrial, materialise, loadModel, setRecipe, measurePattern };
window.fuzzReady = true;
status('harness loaded, waiting for the CLI');
