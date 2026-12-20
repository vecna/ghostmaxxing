/**
 * The face detector of the popup: MediaPipe FaceLandmarker on one image.
 *
 * MediaPipe Tasks Vision is a third-party library. Its release files are in
 * vendor/mediapipe/ without a change (see THIRD-PARTY.md). The code and the
 * WebAssembly module are in the package. The model is data: the popup
 * downloads it and keeps it in the cache of the browser.
 */

const CACHE_NAME = 'ghostmaxxing-research-model-v1';

/** The model file, from the cache when the browser has one. */
async function loadModel(url) {
   let cache = null;
   try {
      cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(url);
      if (hit) return new Uint8Array(await hit.arrayBuffer());
   } catch {
      cache = null; // No cache in this window: download each time.
   }
   const response = await fetch(url, { credentials: 'omit' });
   if (!response.ok) throw new Error(`The face model is not available (${response.status}).`);
   if (cache) await cache.put(url, response.clone()).catch(() => {});
   return new Uint8Array(await response.arrayBuffer());
}

/** The MediaPipe files of this package. The addresses are fixed and local. */
const WASM_LOADER = new URL('../vendor/mediapipe/wasm/vision_wasm_internal.js', import.meta.url).href;
const WASM_BINARY = new URL('../vendor/mediapipe/wasm/vision_wasm_internal.wasm', import.meta.url).href;

/**
 * @param {{modelUrl:string, faces?:number}} options
 * @returns {Promise<{detect:(image:ImageBitmap)=>object, close:()=>void}>}
 */
export async function createDetector({ modelUrl, faces = 4 }) {
   let vision;
   try {
      vision = await import('../vendor/mediapipe/vision_bundle.mjs');
   } catch {
      throw new Error('The MediaPipe files are not in this copy. Run: npm run extension:vendor');
   }
   const model = await loadModel(modelUrl);
   const landmarker = await vision.FaceLandmarker.createFromOptions(
      { wasmLoaderPath: WASM_LOADER, wasmBinaryPath: WASM_BINARY },
      {
         baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
         runningMode: 'IMAGE',
         numFaces: faces,
         outputFacialTransformationMatrixes: true,
      },
   );
   return {
      detect: (image) => landmarker.detect(image),
      close: () => landmarker.close(),
   };
}
