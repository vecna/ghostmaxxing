/**
 * @module ghostyle-player/pointer
 * @description
 * What the Editor shows at the pointer, over the camera picture:
 *
 *   - With the brush or the eraser: a ring as wide as the line.
 *   - Without a tool and with the 3D points on: the number of the nearest mesh
 *     point. A click gives that number to the page, which copies it. The JSON
 *     text uses these numbers in `points`.
 *
 * The two marks are HTML elements over the picture, so they keep their size
 * when the picture is enlarged, and they are not in an image or a video.
 */
import { MESH_POINT_COUNT } from '../ghostyle-format.mjs';
import { containedFrame } from './brush.js';

/** Largest distance, in screen pixels, between the pointer and a mesh point. A finger is less exact. */
export const REACH_PX = Object.freeze({ mouse: 24, touch: 32 });
/** Space for the number at the right of a point, in screen pixels. */
const LABEL_PX = 56;

/**
 * Finds the mesh points that the camera can see: those with a triangle that
 * faces it. When the head turns, the other points are behind the face.
 * @param {Array<{x: number, y: number}>} mesh MediaPipe landmarks.
 * @param {number[][]} uv UV coordinates of the mesh vertices. In the UV map all triangles face the viewer.
 * @param {number[][]} triangles Triangles of the mesh.
 * @returns {Set<number>} Vertex numbers.
 */
export function facingVertices(mesh, uv, triangles) {
   const facing = new Set();
   for (const triangle of triangles) {
      const [a, b, c] = triangle.map(index => mesh[index]);
      const [p, q, r] = triangle.map(index => uv[index]);
      const onScreen = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      const onMap = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
      // The V axis goes up and the Y axis goes down, so the two areas have different signs.
      if (onScreen * onMap < 0) for (const index of triangle) facing.add(index);
   }
   return facing;
}

/**
 * Finds the mesh point nearest to a position.
 * @param {{x: number, y: number}} position Position in camera pixels.
 * @param {Array<{x: number, y: number}>} mesh MediaPipe landmarks, normalised to the frame.
 * @param {{width: number, height: number}} camera Camera dimensions.
 * @param {number} reach Largest distance in camera pixels.
 * @param {function(number): boolean} [usable] Tells if a vertex can be the result.
 * @returns {?number} Vertex number from 0 to 467, or null.
 */
export function nearestVertex(position, mesh, { width, height }, reach, usable = () => true) {
   let best = null;
   let bestDistance = reach;
   for (let index = 0; index < MESH_POINT_COUNT; index += 1) {
      const distance = Math.hypot(mesh[index].x * width - position.x, mesh[index].y * height - position.y);
      if (distance <= bestDistance && usable(index)) {
         best = index;
         bestDistance = distance;
      }
   }
   return best;
}

/**
 * Follows the pointer over the camera picture.
 * @param {object} parts Parts of the page.
 * @param {HTMLElement} parts.picture Element with the camera and its layers.
 * @param {HTMLCanvasElement} parts.layer A layer with the camera dimensions, mirrored as the camera.
 * @param {HTMLElement} parts.ring Mark for the width of the line.
 * @param {HTMLElement} parts.point Mark for a mesh point. Its text is the number.
 * @param {function(): ?object} parts.getAtlas Returns the UV map, or null before it is loaded.
 * @param {function(): {size: ?number, mesh: ?object[]}} parts.look What to show now: the width of the
 *   line in camera pixels, or else the landmarks to choose from. Null for nothing.
 * @param {function(number): void} parts.picked Called with the number of the point that the person clicks.
 * @returns {{update: function(): void, vertex: ?number}} Operations. Call `update` for each frame.
 */
export function createPointer({ picture, layer, ring, point, getAtlas, look, picked }) {
   let last = null;
   let vertex = null;

   function update() {
      const { size, mesh } = last ? look() : {};
      vertex = null;
      if (size || mesh) {
         const bounds = picture.parentElement.getBoundingClientRect();
         const frame = containedFrame(layer.getBoundingClientRect(), layer.width, layer.height);
         const place = (mark, x, y) => { mark.style.translate = `${x - bounds.left}px ${y - bounds.top}px`; };
         if (size) {
            ring.style.setProperty('--size', size * frame.scale + 'px');
            place(ring, last.x, last.y);
         } else {
            const atlas = getAtlas();
            const facing = atlas && facingVertices(mesh, atlas.uv, atlas.triangles);
            const position = { x: layer.width - (last.x - frame.left) / frame.scale, y: (last.y - frame.top) / frame.scale };
            vertex = nearestVertex(position, mesh, layer, last.reach / frame.scale, facing ? index => facing.has(index) : undefined);
            if (vertex !== null) {
               const x = frame.left + (1 - mesh[vertex].x) * frame.width;
               point.firstElementChild.textContent = vertex;
               point.toggleAttribute('data-left', x > bounds.right - LABEL_PX);
               place(point, x, frame.top + mesh[vertex].y * frame.height);
            }
         }
      }
      ring.hidden = !size;
      point.hidden = vertex === null;
   }

   function follow(event) {
      last = { x: event.clientX, y: event.clientY, reach: event.pointerType === 'touch' ? REACH_PX.touch : REACH_PX.mouse };
   }
   picture.addEventListener('pointerdown', follow);
   picture.addEventListener('pointermove', follow);
   picture.addEventListener('pointerleave', event => {
      // The number stays after a finger goes up: the finger covered it.
      if (event.pointerType !== 'touch' || look().size) last = null;
   });
   picture.addEventListener('click', event => {
      // A click does not tell in each browser if it comes from a finger.
      last = { reach: REACH_PX.mouse, ...last, x: event.clientX, y: event.clientY };
      update();
      if (vertex !== null) picked(vertex);
   });

   return {
      update,
      /** The number that the page shows now, or null. */
      get vertex() { return vertex; },
   };
}
