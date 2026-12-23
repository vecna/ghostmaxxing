/**
 * @module ghostyle-transfer/flat
 * @description Paints a Ghostyle on a flat face shape, without a photo.
 * The picture is the UV map of the mesh, with the forehead at the top. The
 * module has no side effects at load and runs in Node for the unit tests.
 */
import { faceOpenings } from '../face-paint-mesh.mjs';
import { paintGhostyle } from '../ghostyle-format.mjs';

// MediaPipe contour of the face, in order.
const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
   152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
// The ridge of the nose and its base. They show where the centre of the face is.
const NOSE = [[168, 6, 197, 195, 5, 4], [98, 97, 2, 326, 327]];

/**
 * Colours of the flat view. Each is a CSS colour.
 * @typedef {object} FlatColours
 * @property {string} ground Colour around the face shape, and of the eyes and the mouth.
 * @property {string} face Colour of the face shape.
 * @property {string} line Colour of the guide lines.
 */

/**
 * Paints the Ghostyle on a face shape, then the guide lines. The eyes and the
 * mouth stay clear, as on a face. The face shape goes under the paint, so an
 * eraser of the Ghostyle and its blend modes do not change it.
 * @param {CanvasRenderingContext2D} ctx Context of a square canvas.
 * @param {?object} ghostyle A valid Ghostyle, or null for the empty face shape.
 * @param {number[][]} uv UV coordinates of the mesh vertices.
 * @param {FlatColours} colours Colours of the view.
 */
export function drawFlatGhostyle(ctx, ghostyle, uv, { ground, face, line }) {
   const size = ctx.canvas.width;
   // The V axis of the UV map goes up. The Y axis of a canvas goes down.
   const point = index => [uv[index][0] * size, (1 - uv[index][1]) * size];
   const trace = (indices, close) => {
      indices.forEach((index, i) => {
         const [x, y] = point(index);
         if (i === 0) ctx.moveTo(x, y);
         else ctx.lineTo(x, y);
      });
      if (close) ctx.closePath();
   };
   const openings = faceOpenings(uv.map(([u, v]) => ({ x: u, y: 1 - v }))) ?? [];
   const traceOpenings = () => {
      for (const loop of openings) {
         loop.forEach(({ x, y }, i) => {
            if (i === 0) ctx.moveTo(x * size, y * size);
            else ctx.lineTo(x * size, y * size);
         });
         ctx.closePath();
      }
   };

   ctx.save();
   ctx.clearRect(0, 0, size, size);
   if (ghostyle) {
      ctx.save();
      ctx.translate(0, size);
      ctx.scale(1, -1);
      paintGhostyle(ctx, ghostyle, uv, size);
      ctx.restore();
   }
   ctx.globalCompositeOperation = 'destination-over';
   ctx.beginPath();
   trace(FACE_OVAL, true);
   ctx.fillStyle = face;
   ctx.fill();
   ctx.fillStyle = ground;
   ctx.fillRect(0, 0, size, size);
   ctx.globalCompositeOperation = 'source-over';

   ctx.beginPath();
   traceOpenings();
   ctx.fillStyle = ground;
   ctx.fill();

   ctx.beginPath();
   trace(FACE_OVAL, true);
   traceOpenings();
   for (const polyline of NOSE) trace(polyline, false);
   ctx.strokeStyle = line;
   ctx.lineWidth = Math.max(1, size / 360);
   ctx.lineJoin = 'round';
   ctx.stroke();
   ctx.restore();
}
