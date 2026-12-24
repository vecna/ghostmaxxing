import { readFileSync } from 'node:fs';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawFaceCheck } from '../../lab-js/face-check-canvas.mjs';
import { NO_FACE_COLOURS } from '../../lab-js/no-face.mjs';

const css = readFileSync('styles/tokens.css', 'utf8');
/** Reads a token as a page does: a reference to another token gives the value of that one. */
function token(name) {
   const value = css.match(new RegExp(`^\\s*${name}:\\s*([^;]+);`, 'm'))[1];
   const reference = value.match(/^var\((--[\w-]+)\)$/);
   return reference ? token(reference[1]) : value;
}
/** The channels of a CSS colour. */
function channels(colour) {
   const ctx = createCanvas(1, 1).getContext('2d');
   ctx.fillStyle = colour;
   ctx.fillRect(0, 0, 1, 1);
   return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
}
const CREAM = channels(token('--gm-cream'));
const STRIPES = Object.values(NO_FACE_COLOURS).map(channels);

/** Draws a reading on a white picture. Returns functions that read the parts of the mark. */
function draw(reading, words = 'Match', [width, height] = [1280, 720]) {
   const canvas = createCanvas(width, height);
   const ctx = canvas.getContext('2d');
   ctx.fillStyle = '#ffffff';
   ctx.fillRect(0, 0, width, height);
   const { x, y, side } = drawFaceCheck(ctx, reading, words, token);
   const pixel = (px, py) => [...ctx.getImageData(Math.round(px), Math.round(py), 1, 1).data].slice(0, 3);
   return {
      x, y, side, pixel,
      /** A place of a square where the check sign is not. */
      square: index => pixel(x + side * 0.2, y + index * side * 4 / 3 + side * 0.25),
      /** Tells if a square has the no-face stripes. */
      striped: index => {
         const { data } = ctx.getImageData(Math.round(x + side * 0.2), Math.round(y + index * side * 4 / 3 + side * 0.2), Math.round(side * 0.6), Math.round(side * 0.6));
         return STRIPES.every(colour => {
            for (let i = 0; i < data.length; i += 4) if (colour.every((value, k) => data[i + k] === value)) return true;
            return false;
         });
      },
      /** The top of the circle, over the number. */
      circle: () => pixel(x + side * (1 + 7 / 9 + 7 / 6), y + side * 0.45),
   };
}

beforeEach(() => {
   vi.stubGlobal('Path2D', Path2D);
   const create = document.createElement.bind(document);
   vi.spyOn(document, 'createElement').mockImplementation(name => (name === 'canvas' ? createCanvas(1, 1) : create(name)));
});
afterEach(() => {
   vi.unstubAllGlobals();
   vi.restoreAllMocks();
});

describe('the face check on a canvas', () => {
   it('has the colour of the result, and the check sign on the detection that found the face', () => {
      for (const [status, name] of [['matched', '--gm-tool-red'], ['near', '--gm-tool-yellow'], ['far', '--gm-tool-green']]) {
         const mark = draw({ status, detection: 'standard', distance: 0.61 });
         expect(mark.circle()).toEqual(channels(token(name)));
         expect(mark.square(0)).toEqual(CREAM);
         expect(mark.square(1)).not.toEqual(CREAM);
      }
      const approximate = draw({ status: 'far', detection: 'approximate', distance: 0.71 });
      expect([approximate.striped(0), approximate.striped(1)]).toEqual([true, false]);
      expect(approximate.square(1)).toEqual(CREAM);
   });

   it('has no result colour without a distance', () => {
      const lost = draw({ status: 'absent', detection: null, distance: null }, 'No face found');
      expect([lost.striped(0), lost.striped(1)]).toEqual([true, true]);
      const panel = lost.pixel(lost.x - 4, lost.y);
      expect(lost.circle()).toEqual(panel);
      const waiting = draw({ status: 'waiting', detection: null, distance: null }, 'Measuring…');
      expect([waiting.square(0), waiting.square(1), waiting.circle()]).toEqual([panel, panel, panel]);
      const partial = draw({ status: 'partial', detection: null, distance: null });
      expect([partial.striped(0), partial.striped(1), partial.circle()]).toEqual([true, false, panel]);
      const unsaved = draw({ status: 'empty', detection: 'standard', distance: null });
      expect([unsaved.square(0), unsaved.square(1), unsaved.circle()]).toEqual([CREAM, panel, panel]);
   });

   it('stays in the top right corner of a picture of each size, also with a long text', () => {
      const long = 'Nenhuma correspondência com o rosto da leitura de referência';
      for (const size of [[1280, 720], [468, 720], [1280, 80], [160, 120]]) {
         const mark = draw({ status: 'far', detection: 'standard', distance: 0.9 }, long, size);
         expect(mark.x).toBeGreaterThan(0);
         // The margin at the right and at the top stays clear.
         expect(mark.pixel(size[0] - 2, mark.y)).toEqual([255, 255, 255]);
         expect(mark.pixel(mark.x, 2)).toEqual([255, 255, 255]);
      }
   });
});
