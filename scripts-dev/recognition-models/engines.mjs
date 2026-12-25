/**
 * @module recognition-models/engines
 * @description
 * The face-recognition models that a maintenance script can measure with.
 * Pure data and small functions: no DOM, no file, no model.
 *
 * An engine is a detector and a recognition model that work together. The
 * default is `face-api`, the model of the tools. The other two are ONNX
 * models. They are not in the repository or on the site: `setup.mjs` downloads
 * them. The Docker image has the files of `yunet-sface`. It does not have the
 * files of `scrfd-arcface`, which are for non-commercial research only: the
 * person downloads them from the page of the Ghostyle Fuzzer.
 *
 * Distances. `face-api` keeps its own scale. A template of an ONNX engine has
 * length 1, thus the Euclidean distance is `sqrt(2 - 2 * cosine)`: the order
 * is the same as with the cosine similarity, and for each engine a smaller
 * distance is a nearer face. Do not compare a distance of one engine with a
 * distance of another engine: the scales are different.
 */

import { MATCH_THRESHOLD } from '../ghostyle-fuzz/fuzz-core.mjs';

/** The engine of the tools. A script without `--engine` uses it. */
export const DEFAULT_ENGINE = 'face-api';

/** The Euclidean distance between two templates of length 1 with this cosine similarity. */
export function distanceFromCosine(cosine) {
   return Math.sqrt(Math.max(0, 2 - 2 * cosine));
}

/**
 * The threshold that OpenCV Zoo publishes for SFace is a cosine similarity of
 * 0.363 or a distance of 1.128 (models/face_recognition_sface/sface.py). The
 * two are the same limit.
 */
export const SFACE_COSINE_THRESHOLD = 0.363;

/** Scale of the statistics for templates of length 1: the largest possible distance is 2. */
const UNIT_SCALE = { histogram: { min: 0, max: 2, step: 0.02 }, curve: { from: 0.6, to: 1.6, step: 0.01 } };

/**
 * @typedef {object} EngineRules
 * What the statistics (`false-positives/stats.mjs`) must know about an engine.
 * @property {string} id Also the part of the file names: `measurements.<id>.json`.
 * @property {string} name
 * @property {string} label Short name, for the head of a column.
 * @property {string} detail One more fact for the head of a column.
 * @property {?number} publishedThreshold The threshold that the authors of the model publish, or null.
 * @property {number} matchThreshold A distance at or below it is a match.
 * @property {string} matchThresholdFrom Where `matchThreshold` comes from.
 * @property {number[]} thresholds The thresholds of the tables. The first one is `matchThreshold`.
 * @property {{min: number, max: number, step: number}} histogram
 * @property {{from: number, to: number, step: number}} curve The distances of the false match curve.
 */

/** @type {Record<string, EngineRules & {models: string[], detector?: object, recogniser?: object}>} */
export const ENGINES = {
   'face-api': {
      id: 'face-api',
      name: 'face-api: TinyFaceDetector and FaceRecognitionNet',
      label: 'face-api',
      detail: 'the model of the tools',
      models: [],
      publishedThreshold: MATCH_THRESHOLD,
      matchThreshold: MATCH_THRESHOLD,
      matchThresholdFrom: 'the match threshold of the tools',
      thresholds: [MATCH_THRESHOLD, 0.55, 0.5, 0.45, 0.4],
      histogram: { min: 0, max: 1.4, step: 0.02 },
      curve: { from: 0.3, to: 0.9, step: 0.01 },
   },
   'yunet-sface': {
      id: 'yunet-sface',
      name: 'YuNet and SFace',
      label: 'YuNet + SFace',
      detail: 'OpenCV Zoo',
      models: ['yunet.onnx', 'sface.onnx'],
      // YuNet reads BGR values from 0 to 255. SFace reads RGB values from 0 to 255.
      detector: { family: 'yunet', file: 'yunet.onnx', inputSize: 640, scoreThreshold: 0.6, nmsThreshold: 0.4, channels: 'bgr', mean: 0, scale: 1 },
      recogniser: { file: 'sface.onnx', inputSize: 112, channels: 'rgb', mean: 0, scale: 1 },
      publishedThreshold: 1.128,
      matchThreshold: 1.128,
      matchThresholdFrom: 'OpenCV Zoo',
      thresholds: [1.128, 1.1, 1.05, 1, 0.95],
      ...UNIT_SCALE,
   },
   'scrfd-arcface': {
      id: 'scrfd-arcface',
      name: 'SCRFD 500MF and ArcFace MobileFaceNet (InsightFace buffalo_s)',
      label: 'InsightFace',
      detail: 'SCRFD + ArcFace',
      models: ['scrfd.onnx', 'arcface.onnx'],
      detector: { family: 'scrfd', file: 'scrfd.onnx', inputSize: 640, scoreThreshold: 0.5, nmsThreshold: 0.4, channels: 'rgb', mean: 127.5, scale: 1 / 128 },
      recogniser: { file: 'arcface.onnx', inputSize: 112, channels: 'rgb', mean: 127.5, scale: 1 / 127.5 },
      // InsightFace publishes no threshold for this model. With 1.24 it has the same false match rate as
      // the other two at their thresholds: 5.5 % on the synthetic face set 0.1.
      publishedThreshold: null,
      matchThreshold: 1.24,
      matchThresholdFrom: 'calculated: the same false match rate as face-api at 0.60, on the synthetic face set 0.1',
      thresholds: [1.24, 1.2, 1.15, 1.1, 1.05],
      ...UNIT_SCALE,
   },
};

export const ENGINE_IDS = Object.keys(ENGINES);

/** @returns {EngineRules} The engine with this id. It throws for an id that is not in the list. */
export function getEngine(id = DEFAULT_ENGINE) {
   if (!Object.hasOwn(ENGINES, id)) throw new Error(`unknown engine ${id}. Engines: ${ENGINE_IDS.join(', ')}`);
   return ENGINES[id];
}

/**
 * The names of the files of one engine in the folder of a face set. The names
 * of face-api have no engine in them.
 */
export function engineFiles(id = DEFAULT_ENGINE) {
   const part = getEngine(id).id === DEFAULT_ENGINE ? '' : `.${id}`;
   return { measurements: `measurements${part}.json`, results: `results${part}.json`, publicResults: `results${part}.public.json` };
}
