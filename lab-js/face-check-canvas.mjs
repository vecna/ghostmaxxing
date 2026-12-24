/**
 * @module face-check-canvas
 * @description
 * The face check for a canvas, for a picture that leaves the page: a video has
 * no HTML. It is the mark of styles/face-check.css, with the words of the
 * result below it, on a panel. The measures are those of the CSS, for a square
 * of 18px.
 */
import { DETECTION, faceCheckState } from './face-check.mjs';
import { noFacePattern } from './no-face.mjs';

/** Colour token of the circle for each status with a distance. */
const RESULT = Object.freeze({ matched: '--gm-tool-red', near: '--gm-tool-yellow', far: '--gm-tool-green' });

/**
 * Draws the face check in the top right corner of a picture.
 * @param {CanvasRenderingContext2D} context Context of the picture.
 * @param {object} reading Reading of a tool: `status`, `detection`, `distance`.
 * @param {string} words The result in words, already translated.
 * @param {function(string): string} token Reads a custom property of the page, such as `--gm-cream`.
 * @returns {{x: number, y: number, side: number}} Top left corner of the mark and side of one square, in canvas pixels.
 */
export function drawFaceCheck(context, reading, words, token) {
   const { detection, status } = faceCheckState(reading);
   const found = [DETECTION.standard, DETECTION.approximate].indexOf(detection);
   const { width, height } = context.canvas;
   const side = Math.max(10, Math.round(Math.min(width, height) / 18));
   const gap = side / 3;
   const link = side * 7 / 9;
   const line = side / 9;
   const inset = side * 0.4;
   const margin = side / 2;
   const circle = side * 2 + gap;
   const textHeight = side * 0.9;
   const ink = token('--gm-ink');
   const cream = token('--gm-cream');
   const grey = token('--gm-tool-grey');

   context.save();
   context.font = `700 ${Math.round(side * 0.62)}px ${token('--sans')}`;
   const textWidth = Math.min(context.measureText(words).width, width - 2 * (margin + inset));
   const panelWidth = Math.max(side + link + circle, textWidth) + 2 * inset;
   context.fillStyle = token('--gm-tool-ground');
   context.globalAlpha = 0.8;
   context.fillRect(width - margin - panelWidth, margin, panelWidth, circle + textHeight + 2 * inset);
   context.globalAlpha = 1;
   const right = width - margin - inset;
   const x = right - circle - link - side;
   const y = margin + inset;
   context.fillStyle = cream;
   context.textAlign = 'right';
   context.textBaseline = 'middle';
   context.fillText(words, right, y + circle + inset / 2 + textHeight / 2, textWidth);

   context.lineWidth = line;
   /** Draws a border inside its edge, as CSS does. A dashed one is a step that the tool did not do. */
   function border(path, colour, dashed = false) {
      context.save();
      context.strokeStyle = dashed ? cream : colour;
      if (dashed) {
         context.globalAlpha = 0.45;
         context.setLineDash([line * 2, line * 1.5]);
      }
      context.stroke(path);
      context.restore();
   }

   for (const [index, top] of [y, y + side + gap].entries()) {
      const edge = new Path2D();
      edge.rect(x + line / 2, top + line / 2, side - line, side - line);
      if (index === found) {
         context.fillStyle = cream;
         context.fillRect(x, top, side, side);
         const check = new Path2D();
         check.moveTo(x + side * 0.25, top + side * 0.5);
         check.lineTo(x + side * 0.43, top + side * 0.7);
         check.lineTo(x + side * 0.75, top + side * 0.28);
         border(check, ink);
      } else if (detection === DETECTION.none || index < found || (detection === DETECTION.standardNone && index === 0)) {
         context.fillStyle = noFacePattern(context, Math.max(2, Math.round(side * 4 / 18)));
         context.fillRect(x, top, side, side);
         border(edge, ink);
      } else if (detection === DETECTION.noSubject) {
         context.fillStyle = grey;
         context.globalAlpha = 0.35;
         context.fillRect(x, top, side, side);
         context.globalAlpha = 1;
         border(edge, grey);
      } else {
         border(edge, '', true);
      }
   }

   const centre = { x: right - circle / 2, y: y + circle / 2 };
   if (status) {
      const from = y + found * (side + gap) + side / 2;
      const path = new Path2D();
      path.moveTo(x + side, from);
      path.lineTo(x + side + link / 2, from);
      path.lineTo(x + side + link / 2, centre.y);
      path.lineTo(right - circle, centre.y);
      border(path, cream);
   }
   const ring = new Path2D();
   ring.arc(centre.x, centre.y, (circle - line) / 2, 0, Math.PI * 2);
   if (status) {
      context.fillStyle = token(RESULT[status]);
      context.fill(ring);
   }
   border(ring, ink, !status);
   if (status && Number.isFinite(reading.distance)) {
      context.fillStyle = ink;
      context.font = `700 ${Math.round(side * 0.6)}px ${token('--mono')}`;
      context.textAlign = 'center';
      context.fillText(reading.distance.toFixed(2), centre.x, centre.y);
   }
   context.restore();
   return { x, y, side };
}
