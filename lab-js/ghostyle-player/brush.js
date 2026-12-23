/**
 * @module ghostyle-player/brush
 * @description
 * Brush of the Ghostyle Editor. The brush places each pointer sample on the
 * triangle of the MediaPipe mesh under the pointer, and writes it as a
 * Ghostyle point: the nearest mesh vertex and an offset in thousandths of
 * the UV map. A drag becomes a line, a click becomes a dot. The strokes are
 * Ghostyle shapes, so the UV renderer paints them on the face.
 */
import { paintableTriangles } from '../face-paint-mesh.mjs';
import { LIMITS, MAP_UNITS, MESH_POINT_COUNT, nearestPoint } from '../ghostyle-format.mjs';

/** Shortest pointer movement, in camera pixels, that adds a point to a line. */
export const SAMPLE_SPACING_PX = 2;

/**
 * Finds the visible camera image inside a centered object-fit: contain layer.
 * @param {DOMRect} bounds On-screen layer.
 * @param {number} width Source width.
 * @param {number} height Source height.
 * @returns {{left:number, top:number, width:number, height:number, scale:number}} Image bounds.
 */
export function containedFrame(bounds, width, height) {
   const scale = Math.min(bounds.width / width, bounds.height / height);
   return {
      left: bounds.left + (bounds.width - width * scale) / 2,
      top: bounds.top + (bounds.height - height * scale) / 2,
      width: width * scale,
      height: height * scale,
      scale,
   };
}

/**
 * Finds the UV coordinate under a camera position. When two projected
 * triangles cover the position, the one nearer to the camera wins.
 * @param {{x: number, y: number}} position Position in camera pixels.
 * @param {Array.<{x: number, y: number, z: (number|undefined)}>} mesh MediaPipe landmarks, normalised to the frame.
 * @param {number} width Camera width in pixels.
 * @param {number} height Camera height in pixels.
 * @param {number[][]} uv UV coordinates of the mesh vertices.
 * @param {number[][]} triangles Triangles that can carry paint.
 * @returns {?{u: number, v: number, scale: number}} The UV coordinate, and the
 *   thousandths of the UV map in one camera pixel at that place. Null outside the face.
 */
export function locateOnMesh(position, mesh, width, height, uv, triangles) {
   let best = null;
   for (const [a, b, c] of triangles) {
      const A = mesh[a];
      const B = mesh[b];
      const C = mesh[c];
      if (!A || !B || !C) continue;
      const ax = A.x * width; const ay = A.y * height;
      const bx = B.x * width; const by = B.y * height;
      const cx = C.x * width; const cy = C.y * height;
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(den) < 1e-9) continue;
      const wa = ((by - cy) * (position.x - cx) + (cx - bx) * (position.y - cy)) / den;
      const wb = ((cy - ay) * (position.x - cx) + (ax - cx) * (position.y - cy)) / den;
      const wc = 1 - wa - wb;
      if (wa < -1e-9 || wb < -1e-9 || wc < -1e-9) continue;
      const z = wa * (A.z ?? 0) + wb * (B.z ?? 0) + wc * (C.z ?? 0);
      if (best && z >= best.z) continue;
      const [ua, ub, uc] = [uv[a], uv[b], uv[c]];
      const uvArea = Math.abs((ub[1] - uc[1]) * (ua[0] - uc[0]) + (uc[0] - ub[0]) * (ua[1] - uc[1])) * MAP_UNITS * MAP_UNITS;
      best = {
         u: wa * ua[0] + wb * ub[0] + wc * uc[0],
         v: wa * ua[1] + wb * ub[1] + wc * uc[1],
         z,
         scale: Math.sqrt(uvArea / Math.abs(den)),
      };
   }
   return best && { u: best.u, v: best.v, scale: best.scale };
}

/**
 * Creates the brush. Pointer events arrive on the brush layer, which shows
 * the camera mirrored.
 * @param {HTMLCanvasElement} canvas Brush layer, with the camera dimensions.
 * @param {object} options Brush settings and callbacks.
 * @param {function(): {color: string, size: number, opacity: number}} options.settings
 *   Colour, line width in camera pixels and opacity of a new stroke.
 * @param {function(): ?object} options.getAtlas Returns the UV map, or null before it is loaded.
 * @param {function(): void} options.unavailable Called when there is no face to paint on.
 * @param {function(number): void} options.changed Called with the number of strokes after a change.
 * @returns {object} Brush operations.
 */
export function createBrush(canvas, { settings, getAtlas, unavailable, changed }) {
   const strokes = [];
   let gesture = null;
   let mesh = null;
   let triangles = null;
   let version = 0;
   let cached = { version: -1, shapes: [] };

   /** Converts pointer coordinates from the mirrored preview to camera pixels. */
   function point(event) {
      const frame = containedFrame(canvas.getBoundingClientRect(), canvas.width, canvas.height);
      const x = (event.clientX - frame.left) / frame.scale;
      const y = (event.clientY - frame.top) / frame.scale;
      if (x < 0 || x > canvas.width || y < 0 || y > canvas.height) return null;
      return { x: canvas.width - x, y };
   }

   /** Places a camera position on the face. */
   function locate(position) {
      const atlas = getAtlas();
      if (!atlas || !mesh) return null;
      triangles ??= paintableTriangles(atlas.triangles);
      const found = locateOnMesh(position, mesh, canvas.width, canvas.height, atlas.uv, triangles);
      return found && { ...found, point: nearestPoint(found.u, found.v, atlas.uv) };
   }

   /** Commits the active stroke when its gesture ends. */
   function finish(event) {
      if (!gesture || (event && gesture.pointerId !== event.pointerId)) return;
      strokes.push(gesture.shape);
      gesture = null;
      version += 1;
      changed(strokes.length);
   }

   canvas.addEventListener('pointerdown', event => {
      if (gesture || event.button !== 0) return;
      if (!mesh || !getAtlas()) return unavailable();
      const position = point(event);
      if (!position) return;
      const found = locate(position);
      if (!found) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      const { color, size, opacity } = settings();
      const lineWidth = Math.round(Math.min(LIMITS.length, Math.max(0.1, size * found.scale)) * 10) / 10;
      gesture = {
         pointerId: event.pointerId,
         last: position,
         shape: {
            points: [found.point],
            stroke: color,
            lineWidth,
            lineCap: 'round',
            lineJoin: 'round',
            ...(opacity < 1 && { globalAlpha: opacity }),
         },
      };
      version += 1;
   });
   canvas.addEventListener('pointermove', event => {
      if (gesture?.pointerId !== event.pointerId) return;
      const position = point(event);
      if (!position) return;
      if (Math.hypot(position.x - gesture.last.x, position.y - gesture.last.y) < SAMPLE_SPACING_PX) return;
      const found = locate(position);
      if (!found) return;
      gesture.shape.points.push(found.point);
      gesture.last = position;
      version += 1;
   });
   canvas.addEventListener('pointerup', finish);
   canvas.addEventListener('pointercancel', finish);
   canvas.addEventListener('lostpointercapture', finish);

   return {
      /**
       * Gives the brush the landmarks of the current frame.
       * @param {?object[]} landmarks MediaPipe landmarks, or null when no face is found.
       */
      update(landmarks) {
         mesh = landmarks?.length >= MESH_POINT_COUNT ? landmarks : null;
      },
      /** A number that changes each time the strokes change. */
      get version() { return version; },
      /**
       * The strokes as Ghostyle shapes, the stroke in progress included.
       * @returns {object[]} Shapes. The same array until the next change.
       */
      shapes() {
         if (cached.version !== version) {
            cached = { version, shapes: gesture ? [...strokes, gesture.shape] : strokes.slice() };
         }
         return cached.shapes;
      },
      /**
       * Changes the finished strokes, for example their colour.
       * @param {function(object[]): object[]} change Takes the strokes and returns the new ones.
       */
      edit(change) {
         strokes.splice(0, strokes.length, ...change(strokes));
         version += 1;
         changed(strokes.length);
      },
      /** Ends an active gesture when Brush is switched off. */
      finish,
      /** Removes the most recent stroke. */
      undo() {
         strokes.pop();
         version += 1;
         changed(strokes.length);
      },
      /** Removes the current drawing. */
      clear() {
         gesture = null;
         strokes.length = 0;
         version += 1;
         changed(0);
      },
   };
}
