/**
 * @module ghostyle-player/brush
 * @description
 * Brush and eraser of the Ghostyle Editor. The tool places each pointer sample on the
 * triangle of the MediaPipe mesh under the pointer, and writes it as a
 * Ghostyle point: the nearest mesh vertex and an offset in thousandths of
 * the UV map. A drag becomes a line, a click becomes a dot. The strokes are
 * Ghostyle shapes, so the UV renderer paints them on the face. A stroke of the
 * eraser is a shape too: it removes the paint of the shapes before it.
 */
import { paintableTriangles } from '../face-paint-mesh.mjs';
import { ERASE, LIMITS, MAP_UNITS, MESH_POINT_COUNT, nearestPoint } from '../ghostyle-format.mjs';

/** Shortest pointer movement that adds a point to a line: in camera pixels, or in screen pixels on an enlarged picture. */
export const SAMPLE_SPACING_PX = 2;

/**
 * A line has one width on the UV map, so its width on the face changes a
 * little from place to place. The eraser must not remove more than its ring
 * shows: when the difference is larger than this factor, its line continues
 * as another shape with the correct width.
 */
const WIDTH_TOLERANCE = 1.25;

/** Line width in thousandths of the UV map, at a place that `locateOnMesh` found. */
function widthAt(found, size) {
   return Math.round(Math.min(LIMITS.length, Math.max(0.1, size * found.scale)) * 10) / 10;
}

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
 * @param {function(): ?{size: number, erase: (boolean|undefined), color: (string|undefined), opacity: (number|undefined)}} options.settings
 *   Line width in camera pixels of a new stroke, then `erase`, or its colour and opacity. Null for no stroke.
 * @param {function(): ?object} options.getAtlas Returns the UV map, or null before it is loaded.
 * @param {function(): void} options.unavailable Called when there is no face to paint on.
 * @param {function(number): void} options.changed Called with the number of strokes after a change.
 * @returns {object} Brush operations.
 */
export function createBrush(canvas, { settings, getAtlas, unavailable, changed }) {
   /** Finished strokes. Each one is a list of shapes: Undo removes all of them. */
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
      return { x: canvas.width - x, y, spacing: SAMPLE_SPACING_PX / Math.max(1, frame.scale) };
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
      strokes.push(gesture.shapes);
      gesture = null;
      version += 1;
      changed(strokes.length);
   }

   canvas.addEventListener('pointerdown', event => {
      // Shift and a drag move the picture (view.js).
      if (gesture || event.button !== 0 || event.shiftKey) return;
      if (!mesh || !getAtlas()) return unavailable();
      const position = point(event);
      if (!position) return;
      const found = locate(position);
      if (!found) return;
      const chosen = settings();
      if (!chosen) return;
      const { size, erase = false, color, opacity } = chosen;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      gesture = {
         pointerId: event.pointerId,
         last: position,
         size,
         erase,
         shapes: [{
            points: [found.point],
            // A shape must have a colour. The colour of an eraser has no effect.
            stroke: erase ? '#000000' : color,
            lineWidth: widthAt(found, size),
            lineCap: 'round',
            lineJoin: 'round',
            ...(erase ? { globalCompositeOperation: ERASE } : opacity < 1 && { globalAlpha: opacity }),
         }],
      };
      version += 1;
   });
   canvas.addEventListener('pointermove', event => {
      if (gesture?.pointerId !== event.pointerId) return;
      const position = point(event);
      if (!position) return;
      if (Math.hypot(position.x - gesture.last.x, position.y - gesture.last.y) < position.spacing) return;
      const found = locate(position);
      if (!found) return;
      const shape = gesture.shapes.at(-1);
      const lineWidth = widthAt(found, gesture.size);
      if (gesture.erase && Math.max(lineWidth / shape.lineWidth, shape.lineWidth / lineWidth) > WIDTH_TOLERANCE) {
         gesture.shapes.push({ ...shape, points: [shape.points.at(-1), found.point], lineWidth });
      } else {
         shape.points.push(found.point);
      }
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
            cached = { version, shapes: (gesture ? [...strokes, gesture.shapes] : strokes).flat() };
         }
         return cached.shapes;
      },
      /**
       * Changes the finished strokes, for example their colour.
       * @param {function(object[]): object[]} change Takes the shapes of a stroke and returns the new ones.
       */
      edit(change) {
         strokes.splice(0, strokes.length, ...strokes.map(change));
         version += 1;
         changed(strokes.length);
      },
      /**
       * Puts other strokes in the place of the current ones.
       * @param {object[][]} others Strokes that this function returned before, or an empty list.
       * @returns {object[][]} The strokes that were there, the one in progress included.
       */
      replace(others) {
         finish();
         const before = strokes.splice(0, strokes.length, ...others);
         version += 1;
         changed(strokes.length);
         return before;
      },
      /** Ends an active gesture when the tool changes. */
      finish,
      /** Drops an active gesture: the pointer does something else now. */
      cancel() {
         if (!gesture) return;
         gesture = null;
         version += 1;
      },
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
