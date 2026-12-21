import { t } from './i18n.js';
import { faceOpenings, paintableTriangles } from './face-paint-mesh.mjs';
import { TEXTURE_SIZE, paintGhostyle } from './ghostyle-format.mjs';

/**
 * @module ghostyle3d-uv-renderer
 * @description
 * Paints a Ghostyle on the face. The renderer paints the Ghostyle one time
 * on a UV texture of `TEXTURE_SIZE` pixels, then maps each triangle of the
 * texture onto the same triangle of the MediaPipe mesh in each frame. The
 * eyes and the mouth stay clear. The module has no side effects at load.
 */

/**
 * Creates a UV renderer.
 *
 * @param {object} options - Input geometry and optional renderer services.
 * @param {string} [options.uvPath] - URL to load when an atlas is not already available.
 * @param {object} [options.atlas] - Preloaded canonical geometry shared with UV tools.
 * @param {function(string): void} [options.log] - Diagnostic callback.
 * @returns {{ ensureLoaded: (function(): Promise<void>), atlas: (function(): ?object), render: (function(object, CanvasRenderingContext2D, any[], object=): void), texture: (function(object, object=): ?HTMLCanvasElement) }}
 */
export function createUvRenderer(options) {
   const uvPath = options && options.uvPath;
   const log = (options && options.log) ? options.log : () => {};

   if (!uvPath && !options?.atlas) throw new Error(t('uv_path_required_error'));

   function resolveUvPath(path) {
      try {
         return new URL(path).href;
      } catch {
         const base =
            (typeof document !== 'undefined' && document.baseURI && document.baseURI !== 'about:blank')
               ? document.baseURI
               : (typeof window !== 'undefined' && window.location && window.location.href && window.location.href !== 'about:blank')
                  ? window.location.href
                  : import.meta.url;
         return new URL(path, base).href;
      }
   }

   let uvData = options?.atlas ?? null;
   let loadPromise = null;
   let paintable = null;

   function ensureLoaded() {
      if (uvData) return Promise.resolve();
      if (loadPromise) return loadPromise;

      loadPromise = fetch(resolveUvPath(uvPath))
         .then((response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
         })
         .then((data) => {
            uvData = data;
            log(t('uv_map_loaded_log', { landmarks: data.numLandmarks, triangles: data.numTriangles }));
         })
         .catch((err) => {
            console.error(t('console_uv_load_error'), err);
            log(t('uv_map_load_error_log', { message: err.message }));
            loadPromise = null;
         });

      return loadPromise;
   }

   // One texture for each Ghostyle object and colour mode. A WeakMap keeps no
   // Ghostyle in memory after the tool drops it.
   const cache = new WeakMap();

   /** Inverts the colours of the painted pixels and keeps their opacity. */
   function invertColours(ctx) {
      const image = ctx.getImageData(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
      const data = image.data;
      for (let i = 0; i < data.length; i += 4) {
         if (data[i + 3] === 0) continue;
         data[i] = 255 - data[i];
         data[i + 1] = 255 - data[i + 1];
         data[i + 2] = 255 - data[i + 2];
      }
      ctx.putImageData(image, 0, 0);
   }

   /**
    * Returns the UV texture of a Ghostyle, painted on the first call.
    *
    * @param {object} ghostyle - A valid Ghostyle.
    * @param {{invert: (boolean|undefined)}} [settings] - `invert` inverts the colours.
    * @returns {?HTMLCanvasElement} The texture, or null before the atlas is loaded.
    */
   function texture(ghostyle, settings = {}) {
      if (!uvData || !ghostyle) return null;
      const mode = settings.invert ? 'inverted' : 'normal';
      let entries = cache.get(ghostyle);
      if (!entries) {
         entries = {};
         cache.set(ghostyle, entries);
      }
      if (!entries[mode]) {
         const canvas = document.createElement('canvas');
         canvas.width = TEXTURE_SIZE;
         canvas.height = TEXTURE_SIZE;
         const ctx = canvas.getContext('2d', { willReadFrequently: Boolean(settings.invert) });
         try {
            paintGhostyle(ctx, ghostyle, uvData.uv, TEXTURE_SIZE);
            if (settings.invert) invertColours(ctx);
         } catch (err) {
            console.error(t('console_uv_paint_error'), err);
         }
         entries[mode] = canvas;
      }
      return entries[mode];
   }

   /**
    * Paints a Ghostyle on the face in one frame.
    *
    * @param {object} ghostyle - A valid Ghostyle.
    * @param {CanvasRenderingContext2D} ctx - Context of the frame canvas.
    * @param {Array<{x:number,y:number}>} landmarks - MediaPipe landmarks, normalised to the frame.
    * @param {{invert: (boolean|undefined)}} [settings] - `invert` inverts the colours.
    */
   function render(ghostyle, ctx, landmarks, settings = {}) {
      if (!ghostyle || !Array.isArray(ghostyle.shapes)) return;
      if (!uvData) { ensureLoaded(); return; }
      if (!landmarks || !ctx) return;

      const openings = faceOpenings(landmarks);
      if (!openings) return;
      const tex = { canvas: texture(ghostyle, settings) };
      const texSize = TEXTURE_SIZE;
      const w = ctx.canvas.width;
      const h = ctx.canvas.height;
      const uv = uvData.uv;
      const tri = paintable ??= paintableTriangles(uvData.triangles);

      ctx.save();
      // Projected triangles can overlap near the eyelids or lips. Clip the
      // entire effect to keep the openings clear even in those frames.
      for (const loop of openings) {
         ctx.beginPath();
         ctx.rect(0, 0, w, h);
         ctx.moveTo(loop[0].x * w, loop[0].y * h);
         for (const point of loop.slice(1)) ctx.lineTo(point.x * w, point.y * h);
         ctx.closePath();
         ctx.clip('evenodd');
      }

      for (let i = 0; i < tri.length; i++) {
         const t = tri[i];
         const ia = t[0], ib = t[1], ic = t[2];
         const la = landmarks[ia], lb = landmarks[ib], lc = landmarks[ic];
         if (!la || !lb || !lc) continue;
         const ua = uv[ia], ub = uv[ib], uc = uv[ic];
         if (!ua || !ub || !uc) continue;

         const tAx = ua[0] * texSize, tAy = ua[1] * texSize;
         const tBx = ub[0] * texSize, tBy = ub[1] * texSize;
         const tCx = uc[0] * texSize, tCy = uc[1] * texSize;
         const sAx = la.x * w, sAy = la.y * h;
         const sBx = lb.x * w, sBy = lb.y * h;
         const sCx = lc.x * w, sCy = lc.y * h;

         // Affine map M with M * t_i = s_i for i in A, B, C.
         const det = (tAx - tCx) * (tBy - tCy) - (tBx - tCx) * (tAy - tCy);
         if (Math.abs(det) < 1e-6) continue;

         const inv = 1 / det;
         const m11 = ((sAx - sCx) * (tBy - tCy) - (sBx - sCx) * (tAy - tCy)) * inv;
         const m12 = ((sBx - sCx) * (tAx - tCx) - (sAx - sCx) * (tBx - tCx)) * inv;
         const m13 = sCx - m11 * tCx - m12 * tCy;
         const m21 = ((sAy - sCy) * (tBy - tCy) - (sBy - sCy) * (tAy - tCy)) * inv;
         const m22 = ((sBy - sCy) * (tAx - tCx) - (sAy - sCy) * (tBx - tCx)) * inv;
         const m23 = sCy - m21 * tCx - m22 * tCy;

         ctx.save();
         ctx.beginPath();
         ctx.moveTo(sAx, sAy);
         ctx.lineTo(sBx, sBy);
         ctx.lineTo(sCx, sCy);
         ctx.closePath();
         ctx.clip();
         // setTransform(a, b, c, d, e, f) is the matrix [a c e; b d f; 0 0 1].
         ctx.setTransform(m11, m21, m12, m22, m13, m23);
         ctx.drawImage(tex.canvas, 0, 0);
         ctx.restore();
      }
      ctx.restore();
   }

   return {
      ensureLoaded,
      /** The UV map, or null before it is loaded. */
      atlas: () => uvData,
      render,
      texture
   };
}
