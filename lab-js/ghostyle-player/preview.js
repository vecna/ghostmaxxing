/** @module ghostyle-player/preview */
import { DETECTOR_OPTIONS, MODEL_URLS } from '../config.js';
import { createUvRenderer } from '../ghostyle3d-uv-renderer.js';
import { paintLandmarks } from '../workshop/overlays.js';
import { drawCameraLayers } from '../workshop/media.js';

/** URL of the canonical UV map of the MediaPipe face mesh. */
export const UV_MAP_URL = new URL('../../data/face_canonical_uv.json', import.meta.url).href;

/**
 * Loads face detection and 2D landmarks. The 2D landmarks are those that the
 * recognition model sees; the Editor shows them as a diagnostic layer.
 * @param {object} api face-api or a test double.
 * @returns {Promise<Function>} A detector that returns geometry for one frame.
 */
export async function loadLandmarks2d(api) {
   await Promise.all([
      api.nets.tinyFaceDetector.loadFromUri(MODEL_URLS.tiny),
      api.nets.faceLandmark68Net.loadFromUri(MODEL_URLS.landmarks),
   ]);
   return async video => api.detectSingleFace(video, DETECTOR_OPTIONS).withFaceLandmarks();
}

/**
 * Draws the selected Ghostyle on the face mesh.
 * @param {object} layers Preview canvases with camera dimensions. `uv` receives the Ghostyle.
 * @param {object} [options] Renderer options.
 * @param {object} [options.atlas] UV map already loaded.
 * @returns {object} Preview, diagnostics, and compositing operations.
 */
export function createPreview(layers, { atlas } = {}) {
   const uv = createUvRenderer(atlas ? { atlas } : { uvPath: UV_MAP_URL });

   return {
      /** The renderer, for tools that need its texture. */
      renderer: uv,

      /**
       * Redraws the Ghostyle layer. Without a Ghostyle or a mesh the layer is clear.
       * @param {HTMLVideoElement} video Camera.
       * @param {?object} ghostyle Ghostyle to paint.
       * @param {?object[]} mesh MediaPipe landmarks of the frame.
       * @param {{invert: (boolean|undefined)}} [settings] Colour settings.
       */
      render(video, ghostyle, mesh, settings = {}) {
         const canvas = layers.uv;
         if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
         if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
         const ctx = canvas.getContext('2d');
         ctx.clearRect(0, 0, canvas.width, canvas.height);
         if (ghostyle && mesh) uv.render(ghostyle, ctx, mesh, settings);
      },

      /** Renders the optional geometry annotations over the current camera image. */
      annotate(video, detection, mesh) {
         if (layers.points && !layers.points.hidden) paintLandmarks(layers.points, detection?.landmarks.positions, video);
         if (layers.mesh && !layers.mesh.hidden) paintLandmarks(layers.mesh, mesh, video, true);
         if (layers.brush) {
            if (layers.brush.width !== video.videoWidth) layers.brush.width = video.videoWidth;
            if (layers.brush.height !== video.videoHeight) layers.brush.height = video.videoHeight;
         }
      },

      /** Composites the camera, the Ghostyle, the diagnostics and the brush in preview order. */
      capture(video, canvas) {
         drawCameraLayers(video, canvas, Object.values(layers));
      },
   };
}
