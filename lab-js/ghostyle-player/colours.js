/**
 * @module ghostyle-player/colours
 * @description
 * The colours of a Ghostyle, for the colour buttons of the Editor. A colour is
 * in the shapes: `fill`, `stroke`, `shadowColor` and the stops of a gradient.
 * The colour of an eraser has no effect, so it is not in the list.
 *
 * A Ghostyle of the Fuzzer also has a list of colours in `generator.palette`.
 * That list is a record: the colours that the Fuzzer could use. The renderer
 * does not read it. A person who changes it in the JSON text wants other
 * colours on the face, so `changedColours` finds the change and the Editor
 * makes it in the shapes.
 *
 * The browser reads the CSS colours: each function takes a Canvas 2D context.
 */
import { hasPaint, isCssColor } from '../ghostyle-format.mjs';

const PAINTS = ['fill', 'stroke', 'shadowColor'];

/**
 * Reads a CSS colour.
 * @param {string} value CSS colour.
 * @param {CanvasRenderingContext2D} ctx Any 2D context. Its `fillStyle` changes.
 * @returns {{hex: string, alpha: number}} The colour as `#rrggbb`, and its opacity from 0 to 1.
 */
export function readColour(value, ctx) {
   ctx.fillStyle = '#000000';
   ctx.fillStyle = value;
   const text = String(ctx.fillStyle);
   if (text.startsWith('#')) return { hex: text.toLowerCase(), alpha: 1 };
   const [red, green, blue, alpha = 1] = text.match(/[\d.]+/g).map(Number);
   return { hex: '#' + [red, green, blue].map(hexPair).join(''), alpha };
}

function hexPair(value) {
   return Math.round(value).toString(16).padStart(2, '0');
}

/** Gives each colour of a shape to `change`, and returns the shape with the results. */
function mapShape(shape, change) {
   if (!hasPaint(shape)) return shape;
   const next = { ...shape };
   for (const key of PAINTS) {
      const paint = shape[key];
      if (typeof paint === 'string') next[key] = change(paint);
      else if (paint) next[key] = { ...paint, addColorStop: paint.addColorStop.map(([offset, colour]) => [offset, change(colour)]) };
   }
   return next;
}

/**
 * Lists the colours of the shapes, in the order of the file. Colours that
 * differ in their opacity only are one colour. A transparent colour is not in
 * the list.
 * @param {object[]} shapes Shapes of a Ghostyle.
 * @param {CanvasRenderingContext2D} ctx Any 2D context.
 * @returns {string[]} Colours as `#rrggbb`.
 */
export function listColours(shapes, ctx) {
   const found = new Set();
   for (const shape of shapes) {
      mapShape(shape, colour => {
         const { hex, alpha } = readColour(colour, ctx);
         if (alpha > 0) found.add(hex);
         return colour;
      });
   }
   return [...found];
}

/**
 * Changes colours in the shapes. The opacity of each colour stays.
 * @param {object[]} shapes Shapes of a Ghostyle.
 * @param {Map<string, string>} changes New colour for each old colour, as `#rrggbb`.
 * @param {CanvasRenderingContext2D} ctx Any 2D context.
 * @returns {object[]} New shapes.
 */
export function replaceColours(shapes, changes, ctx) {
   return shapes.map(shape => mapShape(shape, colour => {
      const { hex, alpha } = readColour(colour, ctx);
      const next = alpha > 0 ? changes.get(hex) : undefined;
      if (!next) return colour;
      return alpha < 1 ? next + hexPair(alpha * 255) : next;
   }));
}

/**
 * Compares the list of colours in `generator.palette` of two versions of a Ghostyle.
 * @param {object} before Ghostyle before the change.
 * @param {object} after Ghostyle after the change.
 * @param {CanvasRenderingContext2D} ctx Any 2D context.
 * @returns {Map<string, string>} New colour for each old colour, as `#rrggbb`. Empty when
 *   the lists are equal, or when they do not have the same number of colours.
 * @throws {Error} When a changed value is not a CSS colour. The format does not check this list.
 */
export function changedColours(before, after, ctx) {
   const [old, next] = [before, after].map(ghostyle => ghostyle.generator.palette);
   const changes = new Map();
   if (!Array.isArray(old) || !Array.isArray(next) || old.length !== next.length) return changes;
   old.forEach((colour, i) => {
      if (colour === next[i] || !isCssColor(colour)) return;
      if (!isCssColor(next[i])) throw new Error(`generator.palette[${i}]: "${next[i]}" is not a supported CSS colour`);
      const [from, to] = [colour, next[i]].map(value => readColour(value, ctx).hex);
      if (from !== to) changes.set(from, to);
   });
   return changes;
}
