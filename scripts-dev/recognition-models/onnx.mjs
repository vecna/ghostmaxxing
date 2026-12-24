/**
 * @module recognition-models/onnx
 * @description
 * The ONNX engines of `engines.mjs` in a browser: YuNet with SFace, and SCRFD
 * with ArcFace. Each one finds the faces, aligns the selected face on five
 * points, and gives a template of length 1.
 *
 * The functions before `createOnnxEngine` are pure: they need no browser and
 * no model. Unit tests: `tests/unit/recognition-models.test.js`.
 *
 * Coordinates are pixels of the image. A face is
 * `{ box: {x, y, width, height}, score, points: {x, y}[5] }`. The points are
 * the eye on the left side of the image, the other eye, the nose, and the two
 * corners of the mouth from left to right.
 */

const STRIDES = [8, 16, 32];

/** The five points of an aligned face of 112 × 112 pixels (InsightFace and OpenCV use the same ones). */
export const ALIGNED_POINTS = [
   { x: 38.2946, y: 51.6963 }, { x: 73.5318, y: 51.5014 }, { x: 56.0252, y: 71.7366 }, { x: 41.5493, y: 92.3655 }, { x: 70.7299, y: 92.2041 },
];

/**
 * The smallest overlap between a detection and the face mesh that makes them
 * the same face. The two boxes of one face never agree fully: a detector box
 * has a part of the forehead that the mesh does not have.
 */
export const SAME_FACE_OVERLAP = 0.2;

/** Intersection over union of two boxes, from 0 to 1. */
export function overlap(a, b) {
   const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
   const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
   const both = width * height;
   const all = a.width * a.height + b.width * b.height - both;
   return all > 0 ? both / all : 0;
}

/** Non-maximum suppression: of the detections that overlap, keep the one with the highest score. */
export function nms(faces, threshold = 0.4) {
   const kept = [];
   for (const face of [...faces].sort((a, b) => b.score - a.score)) {
      if (kept.every((other) => overlap(face.box, other.box) <= threshold)) kept.push(face);
   }
   return kept;
}

/** The smallest box with all the points of a mesh. `points` are normalised from 0 to 1. */
export function boxOfMesh(points, width, height) {
   const xs = points.map((p) => p.x * width);
   const ys = points.map((p) => p.y * height);
   const x = Math.min(...xs);
   const y = Math.min(...ys);
   return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/**
 * The detection to measure. With a mesh box, it is the detection that covers
 * the mesh best: a detection in another place is not this person, and then the
 * face is not found. Without a mesh box, it is the detection with the highest
 * score, as `detectSingleFace` of face-api does.
 *
 * @param {object[]} faces
 * @param {?object} meshBox Box of the MediaPipe mesh of the same image, or null.
 * @returns {?object}
 */
export function pickFace(faces, meshBox = null) {
   let best = null;
   let bestValue = meshBox ? SAME_FACE_OVERLAP : -Infinity;
   for (const face of faces) {
      const value = meshBox ? overlap(face.box, meshBox) : face.score;
      if (value >= bestValue && (best === null || value > bestValue)) { best = face; bestValue = value; }
   }
   return best;
}

/**
 * The rotation, scale and shift that puts five points on five other points
 * with the smallest squared error, in the order of `CanvasRenderingContext2D.setTransform`.
 */
export function similarityTransform(from, to) {
   if (from.length !== 5 || to.length !== 5) throw new Error('the alignment needs five points');
   const mean = (list, key) => list.reduce((sum, p) => sum + p[key], 0) / 5;
   const fx = mean(from, 'x');
   const fy = mean(from, 'y');
   const tx = mean(to, 'x');
   const ty = mean(to, 'y');
   let size = 0;
   let a = 0;
   let b = 0;
   for (let i = 0; i < 5; i += 1) {
      const x = from[i].x - fx;
      const y = from[i].y - fy;
      const u = to[i].x - tx;
      const v = to[i].y - ty;
      size += x * x + y * y;
      a += x * u + y * v;
      b += x * v - y * u;
   }
   if (size < 1e-8) throw new Error('the five points of the face are the same point');
   a /= size;
   b /= size;
   return [a, b, -b, a, tx - a * fx + b * fy, ty - b * fx - a * fy];
}

/** The same direction with length 1. It throws for a template with no direction. */
export function unitTemplate(values) {
   const length = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0));
   if (!Number.isFinite(length) || length === 0) throw new Error('the model gave a template that is not valid');
   return Array.from(values, (v) => v / length);
}

/**
 * The faces in the output of SCRFD: two anchors for each cell, and distances
 * from the anchor to the four sides and to the five points.
 *
 * @param {Record<string, {dims: number[], data: ArrayLike<number>}>} output
 * @param {{inputSize: number, scoreThreshold: number, ratio: number}} options `ratio` is input pixels for each image pixel.
 */
export function decodeSCRFD(output, { inputSize = 640, scoreThreshold = 0.5, ratio = 1 } = {}) {
   const tensors = Object.values(output);
   const faces = [];
   for (const stride of STRIDES) {
      const side = inputSize / stride;
      const anchors = side * side * 2;
      // The last dimension is necessary: the scores of one stride can have the same number of values as the boxes of the next one.
      const find = (n) => tensors.find((t) => t.data.length === anchors * n && t.dims.at(-1) === n);
      const [score, box, points] = [find(1), find(4), find(10)];
      if (!score || !box || !points) throw new Error(`the output of SCRFD has no layer for stride ${stride}`);
      for (let i = 0; i < anchors; i += 1) {
         if (score.data[i] < scoreThreshold) continue;
         const cell = Math.floor(i / 2);
         const x = (cell % side) * stride;
         const y = Math.floor(cell / side) * stride;
         const [left, top, right, bottom] = [0, 1, 2, 3].map((k) => box.data[i * 4 + k] * stride);
         faces.push({
            box: { x: (x - left) / ratio, y: (y - top) / ratio, width: (left + right) / ratio, height: (top + bottom) / ratio },
            score: score.data[i],
            points: ALIGNED_POINTS.map((_, k) => ({ x: (x + points.data[i * 10 + k * 2] * stride) / ratio, y: (y + points.data[i * 10 + k * 2 + 1] * stride) / ratio })),
         });
      }
   }
   return faces;
}

/** The faces in the output of YuNet: one anchor for each cell, with the centre and the logarithm of the size. */
export function decodeYuNet(output, { inputSize = 640, scoreThreshold = 0.6, ratio = 1 } = {}) {
   const limit = (v) => Math.max(0, Math.min(1, v));
   const faces = [];
   for (const stride of STRIDES) {
      const side = inputSize / stride;
      const [cls, obj, box, points] = ['cls', 'obj', 'bbox', 'kps'].map((name) => output[`${name}_${stride}`]);
      if (!cls || !obj || !box || !points) throw new Error(`the output of YuNet has no layer for stride ${stride}`);
      for (let i = 0; i < cls.data.length; i += 1) {
         const score = Math.sqrt(limit(cls.data[i]) * limit(obj.data[i]));
         if (score < scoreThreshold) continue;
         const column = i % side;
         const row = Math.floor(i / side);
         const width = Math.exp(box.data[i * 4 + 2]) * stride;
         const height = Math.exp(box.data[i * 4 + 3]) * stride;
         faces.push({
            box: {
               x: ((column + box.data[i * 4]) * stride - width / 2) / ratio,
               y: ((row + box.data[i * 4 + 1]) * stride - height / 2) / ratio,
               width: width / ratio,
               height: height / ratio,
            },
            score,
            points: ALIGNED_POINTS.map((_, k) => ({ x: ((column + points.data[i * 10 + k * 2]) * stride) / ratio, y: ((row + points.data[i * 10 + k * 2 + 1]) * stride) / ratio })),
         });
      }
   }
   return faces;
}

const DECODERS = { scrfd: decodeSCRFD, yunet: decodeYuNet };

// ---------------------------------------------------------------------------
// Browser
// ---------------------------------------------------------------------------

function newCanvas(size) {
   const canvas = document.createElement('canvas');
   canvas.width = size;
   canvas.height = size;
   return canvas;
}

/** The pixels of a square canvas as a tensor 1 × 3 × size × size, with the channels and the scale of the model. */
function toTensor(ort, canvas, { channels, mean, scale }) {
   const size = canvas.width;
   const area = size * size;
   const pixels = canvas.getContext('2d').getImageData(0, 0, size, size).data;
   const order = channels === 'bgr' ? [2, 1, 0] : [0, 1, 2];
   const values = new Float32Array(3 * area);
   for (let c = 0; c < 3; c += 1) for (let i = 0; i < area; i += 1) values[c * area + i] = (pixels[4 * i + order[c]] - mean) * scale;
   return new ort.Tensor('float32', values, [1, 3, size, size]);
}

/**
 * Load one ONNX engine.
 *
 * @param {object} engine An entry of `ENGINES` with `detector` and `recogniser`.
 * @param {{ortUrl: string, assetsUrl: string}} urls Folders of `onnxruntime-web/dist/` and of the model files, with a slash at the end.
 * @returns {Promise<{info: object, describe: (canvas: HTMLCanvasElement, meshBox?: ?object) => Promise<{detection: 'ok'|'lost', score: ?number, descriptor: ?number[]}>}>}
 */
export async function createOnnxEngine(engine, { ortUrl, assetsUrl }) {
   const ort = await import(`${ortUrl}ort.wasm.min.mjs`);
   ort.env.wasm.wasmPaths = ortUrl;
   ort.env.wasm.numThreads = 1;
   const open = (file) => ort.InferenceSession.create(`${assetsUrl}${file}`, { executionProviders: ['wasm'] });
   const detector = await open(engine.detector.file);
   const recogniser = await open(engine.recogniser.file);
   const run = async (session, tensor) => session.run({ [session.inputNames[0]]: tensor });

   async function detect(image) {
      const { inputSize, scoreThreshold, nmsThreshold, family } = engine.detector;
      const canvas = newCanvas(inputSize);
      const ctx = canvas.getContext('2d');
      const ratio = Math.min(inputSize / image.width, inputSize / image.height);
      ctx.fillStyle = 'black';
      ctx.fillRect(0, 0, inputSize, inputSize);
      ctx.drawImage(image, 0, 0, Math.round(image.width * ratio), Math.round(image.height * ratio));
      const output = await run(detector, toTensor(ort, canvas, engine.detector));
      return nms(DECODERS[family](output, { inputSize, scoreThreshold, ratio }), nmsThreshold);
   }

   async function describe(image, meshBox = null) {
      const face = pickFace(await detect(image), meshBox);
      // There is no second pass here: the approximate detection is a function of the tools with face-api.
      if (!face) return { detection: 'lost', score: null, descriptor: null };
      const crop = newCanvas(engine.recogniser.inputSize);
      const ctx = crop.getContext('2d');
      ctx.setTransform(...similarityTransform(face.points, ALIGNED_POINTS));
      ctx.drawImage(image, 0, 0);
      const output = await run(recogniser, toTensor(ort, crop, engine.recogniser));
      return { detection: 'ok', score: face.score, descriptor: unitTemplate(Object.values(output)[0].data) };
   }

   return {
      detect,
      describe,
      info: {
         backend: 'onnx-wasm',
         runtime: `onnxruntime-web ${ort.env.versions.web || ort.env.versions.common}`,
         detector: { inputSize: engine.detector.inputSize, scoreThreshold: engine.detector.scoreThreshold },
      },
   };
}
