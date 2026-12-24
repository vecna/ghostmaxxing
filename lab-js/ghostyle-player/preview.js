/** @module ghostyle-player/preview */
import { DETECTOR_OPTIONS, MODEL_URLS } from '../config.js';
import { MESH_POINT_COUNT } from '../ghostyle-format.mjs';
import { createUvRenderer } from '../ghostyle3d-uv-renderer.js';
import { paintLandmarks } from '../workshop/overlays.js';
import { drawCameraPart } from '../workshop/media.js';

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
   /** Opacity of each layer on the screen, in preview order. The makeup guide changes it. */
   const opacities = () => Object.values(layers).map(layer => Number(getComputedStyle(layer).opacity));

   return {
      /** The renderer, for tools that need its texture. */
      renderer: uv,

      /**
       * Redraws the Ghostyle layer. Without a Ghostyle or a mesh the layer is clear.
       * @param {HTMLVideoElement} video Camera.
       * @param {?object} ghostyle Ghostyle to paint.
       * @param {?object[]} mesh MediaPipe landmarks of the frame.
       */
      render(video, ghostyle, mesh) {
         const canvas = layers.uv;
         if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
         if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
         const ctx = canvas.getContext('2d');
         ctx.clearRect(0, 0, canvas.width, canvas.height);
         if (ghostyle && mesh) uv.render(ghostyle, ctx, mesh);
      },

      /** Renders the optional geometry over the current camera image. The mesh shows the points that a Ghostyle can use. */
      annotate(video, detection, mesh) {
         if (layers.points && !layers.points.hidden) paintLandmarks(layers.points, detection?.landmarks.positions, video);
         if (layers.mesh && !layers.mesh.hidden) paintLandmarks(layers.mesh, mesh?.slice(0, MESH_POINT_COUNT), video, true);
         if (layers.brush) {
            if (layers.brush.width !== video.videoWidth) layers.brush.width = video.videoWidth;
            if (layers.brush.height !== video.videoHeight) layers.brush.height = video.videoHeight;
         }
      },

      opacities,

      /**
       * Composites the camera and its layers as the screen shows them.
       * @param {HTMLVideoElement} video Camera.
       * @param {HTMLCanvasElement} canvas Target.
       * @param {?object} part Part of the picture that the screen shows, or null for no picture.
       * @param {boolean} [guide] Whether the Ghostyle is only a guide for real makeup. Then it is not in the result.
       */
      capture(video, canvas, part, guide = false) {
         const visible = opacities();
         if (guide) visible[Object.keys(layers).indexOf('uv')] = 0;
         drawCameraPart(video, canvas, Object.values(layers), visible, part);
      },
   };
}
