/**
 * @module mediapipe-urls
 * @description
 * Local URLs of the vendored MediaPipe files. They are not in `config.js`,
 * because that module needs the global `faceapi`: a page that uses MediaPipe
 * only (`join-research/`) imports this module and does not load face-api.
 * `config.js` exports the same names for the tools.
 */

const VENDOR_ROOT_URL = new URL('./vendor/', import.meta.url).href;

/**
 * Vendored tasks-vision ES module path used for dynamic imports.
 *
 * @see lab-js/engine-3d.js – `loadMobileNet()` does `await import(MEDIAPIPE_TASKS_VISION_URL)`.
 * @see lab-js/mediapipe-loop.js – uses the same package for face landmarks.
 */
export const MEDIAPIPE_TASKS_VISION_URL = new URL('tasks-vision@0.10.35.js', VENDOR_ROOT_URL).href;

/**
 * Local URL of the MediaPipe WASM directory loaded by `FilesetResolver.forVisionTasks()`.
 */
export const MEDIAPIPE_WASM_URL = new URL('wasm', VENDOR_ROOT_URL).href;

/**
 * Local URL of the MediaPipe FaceLandmarker `.task` bundle (float16, 478 landmarks).
 */
export const MEDIAPIPE_FACE_LANDMARKER_URL = new URL('face_landmarker.task', VENDOR_ROOT_URL).href;

/**
 * Local URL of the MediaPipe ImageEmbedder model bundle (MobileNetV3 Small, float32).
 * Produces the embedding vector consumed by the 3D recognition pipeline.
 *
 * Used by the Video Analyser visual comparison.
 */
export const MEDIAPIPE_IMAGE_EMBEDDER_URL = new URL('mobilenet_v3_small.tflite', VENDOR_ROOT_URL).href;
