/**
 * @module ghostyle-projector/draw
 * @description Paints the picture that the projector shows on the face: the
 * points of the face mesh, the contours of the face, and black on the eyes.
 * The module has no side effects at load and runs in Node for the unit tests.
 */
import { FACE_LANDMARK_COUNT, LEFT_EYE, RIGHT_EYE } from '../face-paint-mesh.mjs';

/**
 * Black is the absence of light of the projector. It is not a colour of the
 * interface, thus it is not a token of the palette.
 */
export const NO_LIGHT = '#000000';

/** Size of the black area on each eye, relative to the opening of the eye. */
export const EYE_MASK_SCALE = 2;

/** MediaPipe contours that help a person to check the alignment. A closed contour repeats its first point. */
export const CONTOURS = [
   // Face oval.
   [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
      152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10],
   // Lips.
   [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185, 61],
   // Eyebrows.
   [276, 283, 282, 295, 285],
   [46, 53, 52, 65, 55],
   // Ridge of the nose.
   [168, 6, 197, 195, 5, 4],
];

/**
 * What the projector shows.
 * @typedef {object} GuideOptions
 * @property {boolean} points Show the points of the face mesh.
 * @property {boolean} contours Show the contours of the face.
 * @property {boolean} hold Show the mark of a held picture: two bars in the lower left corner.
 * @property {string} light CSS colour of the projected light.
 */

/**
 * Paints one frame of the projector. The canvas is black where the
 * projector must send no light. The eyes are always black: the function
 * paints the black areas last, on top of all the other layers.
 * @param {CanvasRenderingContext2D} ctx Context of the projector canvas.
 * @param {?number[][]} mesh `[x, y]` of each mesh point in projector pixels, or null if there is no face.
 * @param {GuideOptions} options Layers and colour.
 */
export function drawGuide(ctx, mesh, { points, contours, hold, light }) {
   const { width, height } = ctx.canvas;
   ctx.save();
   ctx.setTransform(1, 0, 0, 1, 0, 0);
   ctx.globalCompositeOperation = 'source-over';
   ctx.fillStyle = NO_LIGHT;
   ctx.fillRect(0, 0, width, height);
   ctx.fillStyle = light;
   ctx.strokeStyle = light;

   if (mesh) {
      if (contours) {
         ctx.lineWidth = Math.max(1.5, height / 360);
         ctx.lineJoin = 'round';
         ctx.beginPath();
         for (const contour of CONTOURS) {
            contour.forEach((index, i) => {
               if (i === 0) ctx.moveTo(mesh[index][0], mesh[index][1]);
               else ctx.lineTo(mesh[index][0], mesh[index][1]);
            });
         }
         ctx.stroke();
      }
      if (points) {
         const radius = Math.max(1.5, height / 400);
         ctx.beginPath();
         for (let index = 0; index < Math.min(mesh.length, FACE_LANDMARK_COUNT); index += 1) {
            ctx.moveTo(mesh[index][0] + radius, mesh[index][1]);
            ctx.arc(mesh[index][0], mesh[index][1], radius, 0, 2 * Math.PI);
         }
         ctx.fill();
      }
      ctx.fillStyle = NO_LIGHT;
      for (const eye of [LEFT_EYE, RIGHT_EYE]) {
         const cx = eye.reduce((sum, index) => sum + mesh[index][0], 0) / eye.length;
         const cy = eye.reduce((sum, index) => sum + mesh[index][1], 0) / eye.length;
         ctx.beginPath();
         eye.forEach((index, i) => {
            const x = cx + (mesh[index][0] - cx) * EYE_MASK_SCALE;
            const y = cy + (mesh[index][1] - cy) * EYE_MASK_SCALE;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
         });
         ctx.closePath();
         ctx.fill();
      }
   }

   if (hold) {
      const unit = height / 40;
      ctx.fillStyle = light;
      ctx.fillRect(unit, height - 3 * unit, unit * 0.6, unit * 2);
      ctx.fillRect(unit * 2.2, height - 3 * unit, unit * 0.6, unit * 2);
   }
   ctx.restore();
}
